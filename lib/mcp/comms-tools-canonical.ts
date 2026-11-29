// lib/mcp/comms-tools-canonical.ts
//
// I-6 canonical communication tools: prepare_email (drafting context), preview_email
// (render the exact email + mint a PERSISTENT, bound approval the user must
// independently confirm), send_email (send only after that human confirmation, via
// the REAL OutboundEmailQueue through the restricted role). Canonical counterpart to
// the synthetic comms-tools.ts. The sender + recipient address are resolved
// SERVER-SIDE (never AI-supplied); the approval is bound to the EXACT resolved
// recipient ADDRESS, sender, reply-to, subject, body and sign-off, and execution is
// refused if any of those changed since preview; a milestone preview token is NOT an
// email approval, so Claude cannot approve the email it just drafted; acceptance is
// never delivery.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { ResolvedSender } from "@/lib/email/agency-sender";
import { consumeAndExecute, createPersistentApproval, hashPayload } from "@/lib/mcp/actions/persistence";
import { resolveRecipient, enqueueInTx, commSourceId, commEmailType } from "@/lib/mcp/comms/canonical-send";
import { CanonicalSaleReader } from "@/lib/mcp/repo/sale-reader";
import { extractFirstName } from "@/lib/contacts/displayName";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

// Bumped to v2 when the bound payload gained the resolved recipient ADDRESS, reply-to
// and sign-off (2026-11-29). A pre-v2 proposed approval can never match a v2 send.
const EMAIL_STATE_VERSION = "email-v2";

// The resolved sender identity for a sale. `fromHeader` is the exact RFC "Name <addr>"
// From header the send will use; it is what we bind + display, so execution can never
// silently substitute a different sender.
interface ResolvedSenderIdentity {
  fromHeader: string | null; // exact From header the email sends with
  fromEmail: string | null;  // bare address parsed from the header (for display only)
  display: string | null;    // human-readable sender name
  replyTo: string | null;
  visibleEmail: string | null;
}

// Parse an RFC "Display Name <addr@host>" header into its parts (bare header → address).
function parseFrom(header: string | null | undefined): { display: string | null; email: string | null } {
  if (!header) return { display: null, email: null };
  const m = header.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) return { display: (m[1] || "").replace(/^"|"$/g, "").trim() || null, email: m[2].trim() };
  return { display: null, email: header.includes("@") ? header.trim() : null };
}

// Resolve the authorised sender for a sale through the restricted transaction, using the
// REAL resolver with its proper typed `ResolvedSender` result (not an untyped bag of
// non-existent keys). This is the single place the sender is computed for the context
// tool, the bound approval and the send-time revalidation, so all three agree.
async function resolveSenderIdentity(tx: Prisma.TransactionClient, saleId: string): Promise<ResolvedSenderIdentity> {
  const { resolveAgencySenderForTransaction } = await import("@/lib/email/agency-sender");
  const s: ResolvedSender = await resolveAgencySenderForTransaction(saleId, undefined, tx);
  const parsed = parseFrom(s.from);
  return {
    fromHeader: s.from ?? null,
    fromEmail: parsed.email,
    display: parsed.display ?? s.brandName ?? null,
    replyTo: s.replyTo ?? null,
    visibleEmail: s.visibleEmail ?? parsed.email ?? null,
  };
}

// Resolve the agent/agency sign-off phrase (e.g. "Kind regards") via the REAL sign-off
// resolver — keyed on the acting user, with the per-client sign-off for external
// progression businesses. Privileged read of the ACTING USER's own setting (not tenant
// data). Deterministic + best-effort: the same value at preview and send so the bound
// sign-off matches; a resolver hiccup yields a stable fallback at both points.
async function resolveSignOff(actorUserId: string, agencyId: string | undefined, progressionBusinessId: string | null): Promise<string> {
  try {
    const { resolveSignOffPhrase } = await import("@/lib/email/resolve-sign-off");
    return await resolveSignOffPhrase({ userId: actorUserId, agencyId: agencyId ?? null, progressionBusinessId });
  } catch {
    return "Kind regards";
  }
}

// The exact-email payload bound into the approval — identical construction in
// preview_email and send_email so the hash matches ONLY for the same email to the same
// resolved address from the same resolved sender/reply-to with the same sign-off. Any
// change (recipient address edited, sender/reply-to config changed, sign-off changed,
// subject/body changed) produces a different hash and execution is refused.
function emailPayloadHash(p: {
  recipientContactId: string;
  recipientEmail: string | null;
  subject: string;
  body: string;
  from: string | null;
  replyTo: string | null;
  signOff: string;
}): string {
  return hashPayload({
    recipientContactId: p.recipientContactId,
    recipientEmail: p.recipientEmail,
    subject: p.subject,
    body: p.body,
    from: p.from,
    replyTo: p.replyTo,
    signOff: p.signOff,
  });
}

function firstName(name: string): string {
  return extractFirstName(name) || "there";
}

export function registerCanonicalCommsTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;
  const progressionBusinessId = scope.kind === "business" ? scope.businessId : null;
  // Build the public, clickable approval URL (PUBLIC_BASE_URL + the one-time ref). The
  // confirming user is NOT in the link — they authenticate independently on the page.
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // ── prepare_email: drafting context (no raw recipient address) ──
  server.registerTool(
    "prepare_email",
    {
      title: "Prepare to email a client",
      description: "Gather the context to draft a personalised email to one party on a sale: their preferred name, the resolved authorised sender identity and sign-off, the relevant facts, and whether they've opted out. Returns NO raw recipient address. After drafting, call preview_email.",
      inputSchema: { ...saleRef, recipientContactId: z.string().min(1).describe("A contact id (ref) from get_sale_contacts") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok) return out(`No recipient found: ${r.reason}`);
      const detail = (await new CanonicalSaleReader(mcp, scope).getSale(saleId)) as { address?: string; status?: string; tenure?: string; purchaseMethod?: string } | null;
      if (!detail) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      // Agency-specific drafting context: resolve the authorised sender identity (restricted
      // role) + the sign-off phrase (the acting user's own) so the DRAFT is signed off and
      // voiced as the file actually sends. Best-effort: a resolver hiccup must not block
      // drafting (the real sender is still resolved and BOUND server-side at preview/send).
      // The raw sending address is included (it's the agency's own); the recipient's raw
      // address is NOT surfaced here.
      let sender: ResolvedSenderIdentity = { fromHeader: null, fromEmail: null, display: null, replyTo: null, visibleEmail: null };
      try {
        sender = await mcp.withScope(scope, (tx) => resolveSenderIdentity(tx, saleId));
      } catch { /* best-effort drafting context only */ }
      const signOff = await resolveSignOff(actor.userId, agencyId, progressionBusinessId);
      const speakAs = sender.display ?? "the agency's authorised sender";
      return out(
        `Context for drafting an email to ${firstName(r.name)} on ${detail.address ?? saleId}. Draft the subject and body yourself, then call preview_email. We resolve the authorised sender and the recipient's real address when sending; you never supply them. Write as ${speakAs} and sign off "${signOff}".${r.suppressed ? ` NOTE: ${r.reason}; a send will be refused.` : ""}${!r.email ? " NOTE: no email on record for this recipient; a send will be refused." : ""}`,
        {
          recipient: { ref: String(a.recipientContactId), preferredName: firstName(r.name), role: r.roleType, hasEmail: !!r.email, suppressed: r.suppressed },
          facts: { address: detail.address ?? null, status: detail.status ?? null, tenure: detail.tenure ?? null, purchaseMethod: detail.purchaseMethod ?? null },
          sender: { from: sender.fromHeader, name: sender.display, replyTo: sender.replyTo, signOff },
          guidance: `Personalised, plain English, no exclamation marks, no system self-references (VOICE.md). Write in the agency's voice as ${speakAs} and end with the sign-off "${signOff}". Keep it specific to this sale.`,
        },
      );
    },
  );

  // ── preview_email: render the exact email + mint a bound, persistent approval ──
  server.registerTool(
    "preview_email",
    {
      title: "Preview an email before sending",
      description: "Render the exact email (resolved recipient address, authorised sender, reply-to, subject, body, sign-off) and, if sendable, return a one-time approvalRef bound to ALL of those. This is NOT approval — the user must independently confirm it in TSP (you cannot approve your own email). If the recipient's address, the sender, the reply-to or the sign-off changes before you send, the send is refused. Pass milestoneCode to link the email to a milestone's notification coverage.",
      inputSchema: { ...saleRef, recipientContactId: z.string().min(1), subject: z.string().min(1), body: z.string().min(1), milestoneCode: z.string().optional().describe("Link this email to a milestone, e.g. PM14") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok) return out(`No recipient found: ${r.reason}. No approval issued.`);
      if (!r.email) return out(`${firstName(r.name)} has no email address on record, so this cannot be sent. No approval issued.`);
      if (r.suppressed) return out(`${firstName(r.name)}: ${r.reason}. We won't send this. No approval issued.`);

      // Resolve the authorised sender server-side (restricted role) + the sign-off, and
      // bind the EXACT resolved recipient address, sender, reply-to, subject, body and
      // sign-off into the approval.
      const sender = await mcp.withScope(scope, (tx) => resolveSenderIdentity(tx, saleId));
      const signOff = await resolveSignOff(actor.userId, agencyId, progressionBusinessId);
      const detail = (await new CanonicalSaleReader(mcp, scope).getSale(saleId)) as { address?: string } | null;
      const payloadHash = emailPayloadHash({
        recipientContactId: String(a.recipientContactId),
        recipientEmail: r.email,
        subject: String(a.subject),
        body: String(a.body),
        from: sender.fromHeader,
        replyTo: sender.replyTo,
        signOff,
      });
      // The IMMUTABLE display stored on the approval — derived from the SAME inputs as the
      // bound payload, so the approval page shows EXACTLY what will be sent, including the
      // real destination address and the exact sender/reply-to.
      const display = {
        kind: "email" as const,
        propertyAddress: detail?.address ?? saleId,
        heading: `Send an email to ${firstName(r.name)}`,
        rows: [
          { label: "From", value: sender.fromHeader ?? "the agency's authorised sender" },
          { label: "Reply-to", value: sender.replyTo ?? "the agency's authorised sender" },
          { label: "To", value: `${r.name} <${r.email}>` },
          { label: "Cc", value: "none" },
          { label: "Subject", value: String(a.subject) },
          { label: "Sign-off", value: signOff },
        ],
        body: String(a.body),
        bodyLabel: "Message",
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, { action: "send_email", agencyId, saleId, payloadHash, stateVersion: EMAIL_STATE_VERSION }, display);
      const url = approvalUrl(ref);
      return out(
        `Previewed the email to ${firstName(r.name)} on ${saleId}. It is NOT sent yet. Give the user this secure approval link to review and approve it in TSP — you cannot approve it yourself:\n${url ?? "(approval link unavailable)"}\nAfter they approve, call send_email with this approvalRef. You can also call check_approval_status to see whether they've approved. The link expires in ${Math.round(expiresInS / 60)} minutes.`,
        {
          email: { toName: firstName(r.name), toAddress: "resolved + bound server-side", from: sender.fromHeader, replyTo: sender.replyTo, subject: a.subject, body: a.body, signOff, milestoneCode: a.milestoneCode ?? null },
          approvalRef: ref,
          approvalUrl: url,
          requiresUserConfirmation: true,
        },
      );
    },
  );

  // ── check_approval_status: read-only; does NOT execute or mutate anything ──
  server.registerTool(
    "check_approval_status",
    {
      title: "Check an approval's status",
      description: "Report whether a proposed action (from preview_email or preview_milestone_confirmation) is pending, approved, rejected, expired or executed — WITHOUT attempting to execute it. Use this to see if the user has approved the link you gave them.",
      inputSchema: { approvalRef: z.string().min(1) },
    },
    async (a) => {
      const { readPersistentApprovalStatus } = await import("@/lib/mcp/actions/persistence");
      const s = await readPersistentApprovalStatus(mcp, actor.userId, String(a.approvalRef));
      const human: Record<string, string> = {
        pending: "Pending — the user has not approved it yet. Wait for them to open the link and approve.",
        approved: "Approved — you may now execute the action (call send_email / confirm_milestone with this approvalRef).",
        rejected: "Rejected — the user declined. Do NOT execute; ask them how to proceed.",
        expired: "Expired — the window passed. Re-run the preview to propose it again.",
        executed: "Already executed — the action is done; do not repeat it.",
        unknown: "Unknown approval reference.",
      };
      return out(human[s.status] ?? s.status, { status: s.status });
    },
  );

  // ── send_email: send ONLY after the user independently confirmed this exact email ──
  server.registerTool(
    "send_email",
    {
      title: "Send an approved email",
      description: "Send the previewed email using its approvalRef. Succeeds only if the USER independently confirmed this exact recipient address, sender, reply-to, subject, body and sign-off in TSP — you cannot approve it yourself, and the send is refused if any of those changed since preview. Durable + idempotent through the real outbound queue on the restricted connection: a retry cannot send a second email. Returns the queue status; acceptance is NOT delivery — delivery/bounce follow via the existing SendGrid webhook.",
      inputSchema: { ...saleRef, recipientContactId: z.string().min(1), subject: z.string().min(1), body: z.string().min(1), milestoneCode: z.string().optional(), approvalRef: z.string().min(1).describe("From preview_email (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok || !r.email) return out(r.ok ? `${firstName(r.name)} has no email on record — cannot send.` : `No recipient found: ${r.reason}.`);
      if (r.suppressed) return out(`${firstName(r.name)}: ${r.reason}. Not sent.`);

      const emailType = commEmailType(a.milestoneCode ? String(a.milestoneCode) : undefined);
      const sourceId = commSourceId(saleId, a.milestoneCode ? String(a.milestoneCode) : undefined);
      // Revalidate the authorised sender + sign-off NOW (restricted role) and bind the
      // approval check to the SAME resolved recipient ADDRESS, sender, reply-to, subject,
      // body and sign-off as preview: if the recipient's address was edited, or the
      // sender/reply-to config or the sign-off changed since preview, the recomputed hash
      // won't match the approval's and consumeAndExecute rejects it (no stale/substituted send).
      const sender = await mcp.withScope(scope, (tx) => resolveSenderIdentity(tx, saleId));
      const signOff = await resolveSignOff(actor.userId, agencyId, progressionBusinessId);
      const payloadHash = emailPayloadHash({
        recipientContactId: String(a.recipientContactId),
        recipientEmail: r.email,
        subject: String(a.subject),
        body: String(a.body),
        from: sender.fromHeader,
        replyTo: sender.replyTo,
        signOff,
      });
      try {
        const res = (await consumeAndExecute(
          mcp, scope, actor.userId,
          {
            ref: String(a.approvalRef),
            expected: { action: "send_email", agencyId, saleId, payloadHash, stateVersion: EMAIL_STATE_VERSION },
            idempotencyKey: `email:bespoke:${saleId}:${String(a.recipientContactId)}:${hashPayload({ s: a.subject, b: a.body })}`,
          },
          async (tx) => {
            const enq = await enqueueInTx(tx, { emailType, sourceId, recipientEmail: r.email!, recipientContactId: String(a.recipientContactId), subject: String(a.subject), body: String(a.body), saleId });
            return { result: { queueId: enq.queueId, sender: enq.sender }, summary: `queued ${enq.queueId}` };
          },
        )) as { queueId: string | null; sender: string | null };
        return out(`Email to ${firstName(r.name)} handed to the outbound queue on the restricted connection. This is acceptance, NOT confirmed delivery — delivery/bounce arrive via the existing webhook.`, {
          queueId: res.queueId, sender: res.sender, milestoneCode: a.milestoneCode ?? null, confirmedDelivery: false,
          note: "Delivery is only ever the queue/webhook truth; never inferred from acceptance.",
        });
      } catch (err) {
        return out(`Not sent: ${(err as Error).message}`, { sent: false });
      }
    },
  );
}

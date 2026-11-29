// lib/mcp/comms-tools-canonical.ts
//
// I-6 canonical communication tools: prepare_email (drafting context), preview_email
// (render the exact email + mint a PERSISTENT, bound approval the user must
// independently confirm), send_email (send only after that human confirmation, via
// the REAL OutboundEmailQueue through the restricted role). Canonical counterpart to
// the synthetic comms-tools.ts. The sender + recipient address are resolved
// SERVER-SIDE (never AI-supplied); the approval is bound to the exact recipient,
// sender, subject and body; a milestone preview token is NOT an email approval, so
// Claude cannot approve the email it just drafted; acceptance is never delivery.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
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

const EMAIL_STATE_VERSION = "email-v1";
// The exact-email payload bound into the approval — identical construction in
// preview_email and send_email so the hash matches only for the SAME email. The
// server-resolved `from` is included so a sender-config change between preview and
// send invalidates the approval (revalidation before execution).
function emailPayloadHash(recipientContactId: string, subject: string, body: string, from: string | null): string {
  return hashPayload({ recipientContactId, subject, body, from });
}
function firstName(name: string): string {
  return extractFirstName(name) || "there";
}

export function registerCanonicalCommsTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;
  // Build the public, clickable approval URL (PUBLIC_BASE_URL + the one-time ref). The
  // confirming user is NOT in the link — they authenticate independently on the page.
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // ── prepare_email: drafting context (no raw address) ──
  server.registerTool(
    "prepare_email",
    {
      title: "Prepare to email a client",
      description: "Gather the context to draft a personalised email to one party on a sale: their preferred name, the resolved authorised sender, the relevant facts, and whether they've opted out. Returns NO raw address. After drafting, call preview_email.",
      inputSchema: { ...saleRef, recipientContactId: z.string().min(1).describe("A contact id (ref) from get_sale_contacts") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok) return out(`No recipient found: ${r.reason}`);
      const detail = (await new CanonicalSaleReader(mcp, scope).getSale(saleId)) as { address?: string; status?: string; tenure?: string; purchaseMethod?: string } | null;
      if (!detail) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      // Agency-specific drafting context: resolve the authorised sender identity +
      // signature + agency name (read-only, restricted role) so the DRAFT is signed off
      // and voiced as the agency, matching what the file would actually send. Best-effort:
      // a resolver hiccup must not block drafting (the real sender is still resolved and
      // bound SERVER-SIDE at send time). The raw sending address is NOT surfaced here.
      let senderContext: { display: string | null; signature: string | null; agencyName: string | null } = { display: null, signature: null, agencyName: null };
      try {
        senderContext = await mcp.withScope(scope, async (tx) => {
          const { resolveAgencySenderForTransaction } = await import("@/lib/email/agency-sender");
          const s = (await resolveAgencySenderForTransaction(saleId, undefined, tx)) as Record<string, unknown>;
          const agency = agencyId ? await tx.agency.findFirst({ where: { id: agencyId }, select: { name: true } }) : null;
          return {
            display: (s.display ?? s.fromName ?? null) as string | null,
            signature: (s.signature ?? s.emailSignature ?? null) as string | null,
            agencyName: agency?.name ?? null,
          };
        });
      } catch { /* best-effort drafting context only */ }
      return out(
        `Context for drafting an email to ${firstName(r.name)} on ${detail.address ?? saleId}. Draft the subject and body yourself, then call preview_email. We resolve the authorised sender and real address when sending; you never supply them. Write as ${senderContext.display ?? senderContext.agencyName ?? "the agency's authorised sender"} and sign off accordingly.${r.suppressed ? ` NOTE: ${r.reason}; a send will be refused.` : ""}${!r.email ? " NOTE: no email on record for this recipient; a send will be refused." : ""}`,
        {
          recipient: { ref: String(a.recipientContactId), preferredName: firstName(r.name), role: r.roleType, hasEmail: !!r.email, suppressed: r.suppressed },
          facts: { address: detail.address ?? null, status: detail.status ?? null, tenure: detail.tenure ?? null, purchaseMethod: detail.purchaseMethod ?? null },
          sender: { from: senderContext.display, signature: senderContext.signature, agency: senderContext.agencyName },
          guidance: "Personalised, plain English, no exclamation marks, no system self-references (VOICE.md). Write in the agency's voice and sign off as the sender above. Keep it specific to this sale.",
        },
      );
    },
  );

  // ── preview_email: render the exact email + mint a bound, persistent approval ──
  server.registerTool(
    "preview_email",
    {
      title: "Preview an email before sending",
      description: "Render the exact email (resolved recipient, authorised sender, subject, body) and, if sendable, return a one-time approvalRef bound to this exact recipient, sender, subject and body. This is NOT approval — the user must independently confirm it in TSP (you cannot approve your own email). Pass milestoneCode to link the email to a milestone's notification coverage.",
      inputSchema: { ...saleRef, recipientContactId: z.string().min(1), subject: z.string().min(1), body: z.string().min(1), milestoneCode: z.string().optional().describe("Link this email to a milestone, e.g. PM14") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok) return out(`No recipient found: ${r.reason}. No approval issued.`);
      if (!r.email) return out(`${firstName(r.name)} has no email address on record, so this cannot be sent. No approval issued.`);
      if (r.suppressed) return out(`${firstName(r.name)}: ${r.reason}. We won't send this. No approval issued.`);

      // Resolve the authorised sender server-side (restricted role) and bind it.
      const { fromEmail, sender } = await mcp.withScope(scope, async (tx) => {
        const res = await enqueueInTxDryRun(tx, saleId);
        return res;
      });
      const detail = (await new CanonicalSaleReader(mcp, scope).getSale(saleId)) as { address?: string } | null;
      const payloadHash = emailPayloadHash(String(a.recipientContactId), String(a.subject), String(a.body), fromEmail);
      // The IMMUTABLE display stored on the approval — derived from the SAME inputs as
      // the bound payload, so the approval page shows exactly what will be sent.
      const display = {
        kind: "email" as const,
        propertyAddress: detail?.address ?? saleId,
        heading: `Send an email to ${firstName(r.name)}`,
        rows: [
          { label: "From", value: sender ?? "the agency's authorised sender" },
          { label: "To", value: `${r.name} <${r.email}>` },
          { label: "Cc", value: "none" },
          { label: "Subject", value: String(a.subject) },
          { label: "Signature", value: `Sent as ${sender ?? "the agency's authorised sender"}` },
        ],
        body: String(a.body),
        bodyLabel: "Message",
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, { action: "send_email", agencyId, saleId, payloadHash, stateVersion: EMAIL_STATE_VERSION }, display);
      const url = approvalUrl(ref);
      return out(
        `Previewed the email to ${firstName(r.name)} on ${saleId}. It is NOT sent yet. Give the user this secure approval link to review and approve it in TSP — you cannot approve it yourself:\n${url ?? "(approval link unavailable)"}\nAfter they approve, call send_email with this approvalRef. You can also call check_approval_status to see whether they've approved. The link expires in ${Math.round(expiresInS / 60)} minutes.`,
        {
          email: { toName: firstName(r.name), toAddress: "resolved server-side on send", from: sender, subject: a.subject, body: a.body, milestoneCode: a.milestoneCode ?? null },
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
      description: "Send the previewed email using its approvalRef. Succeeds only if the USER independently confirmed this exact recipient, sender, subject and body in TSP — you cannot approve it yourself. Durable + idempotent through the real outbound queue on the restricted connection: a retry cannot send a second email. Returns the queue status; acceptance is NOT delivery — delivery/bounce follow via the existing SendGrid webhook.",
      inputSchema: { ...saleRef, recipientContactId: z.string().min(1), subject: z.string().min(1), body: z.string().min(1), milestoneCode: z.string().optional(), approvalRef: z.string().min(1).describe("From preview_email (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok || !r.email) return out(r.ok ? `${firstName(r.name)} has no email on record — cannot send.` : `No recipient found: ${r.reason}.`);
      if (r.suppressed) return out(`${firstName(r.name)}: ${r.reason}. Not sent.`);

      const emailType = commEmailType(a.milestoneCode ? String(a.milestoneCode) : undefined);
      const sourceId = commSourceId(saleId, a.milestoneCode ? String(a.milestoneCode) : undefined);
      // Revalidate the authorised sender NOW (restricted role) and bind the approval
      // check to the SAME recipient/sender/subject/body as preview: if the sender
      // config changed since preview, the recomputed hash won't match the approval's
      // and consumeAndExecute rejects it (no stale send).
      const boundFrom = await mcp.withScope(scope, async (t) => (await enqueueInTxDryRun(t, saleId)).fromEmail);
      const payloadHash = emailPayloadHash(String(a.recipientContactId), String(a.subject), String(a.body), boundFrom);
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

// Resolve ONLY the authorised sender for a sale (no enqueue) — used by preview and by
// the send-time revalidation to compute the bound `from`. Reuses the real resolver.
async function enqueueInTxDryRun(tx: import("@prisma/client").Prisma.TransactionClient, saleId: string): Promise<{ fromEmail: string | null; sender: string | null }> {
  const { resolveAgencySenderForTransaction } = await import("@/lib/email/agency-sender");
  const s = (await resolveAgencySenderForTransaction(saleId, undefined, tx)) as Record<string, unknown>;
  const fromEmail = (s.fromEmail ?? s.from ?? s.replyTo ?? null) as string | null;
  const senderDisplay = (s.display ?? s.fromName ?? null) as string | null;
  return { fromEmail, sender: senderDisplay ?? fromEmail };
}

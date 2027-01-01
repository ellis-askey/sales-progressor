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
import { agentMail, agentTarget } from "./actions/chain-agent-mail";
import { prepareAgentMail, reviewAgentMail } from "@/lib/services/mcp-chain-agent-mail";
import { nudgeDirection, nudgeOptions, prepareNudge, reviewNudge } from "@/lib/services/mcp-onward-mail";
import { composeOptions, prepareCompose, reviewedCompose, prepareSurveyAccess, surveyAccessOptions } from "@/lib/services/mcp-composed-mail";
import { chainComposer } from "@/lib/services/mcp-chain-composer";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { ResolvedSender } from "@/lib/email/agency-sender";
import { consumeAndExecute, createPersistentApproval, hashPayload, recordPersistentAudit, listPendingApprovals } from "@/lib/mcp/actions/persistence";
import { resolveRecipient, enqueueInTx, loadQueueServices, userCommSourceId, commEmailType } from "@/lib/mcp/comms/canonical-send";
import { CanonicalSaleReader } from "@/lib/mcp/repo/sale-reader";
import { extractFirstName } from "@/lib/contacts/displayName";

const accountSteps = [
  "register", "signIn", "password", "providerSignup", "directorInvite", "teamInvite",
  "moveInvite", "chainInvite", "security", "data", "mobileAlerts", "cookies", "firstSale",
] as const;
export type AccountStep = (typeof accountSteps)[number];

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

// Bumped to v2 when the bound payload gained the resolved recipient ADDRESS, reply-to
// and sign-off (2026-11-29). A pre-v2 proposed approval can never match a v2 send.
const EMAIL_STATE_VERSION = "email-v3";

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
  chaseTaskId: string | null;
  milestoneCode: string | null;
}): string {
  return hashPayload({
    recipientContactId: p.recipientContactId,
    recipientEmail: p.recipientEmail,
    subject: p.subject,
    body: p.body,
    from: p.from,
    replyTo: p.replyTo,
    signOff: p.signOff,
    // A genuine chase binds its chase task into the approval (so the downstream applyChaseToTask
    // is part of what the human approves); a bespoke email binds null → no chase advance.
    chaseTaskId: p.chaseTaskId,
    milestoneCode: p.milestoneCode,
  });
}

function firstName(name: string): string {
  return extractFirstName(name) || "there";
}

export function registerCanonicalCommsTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string, permissions?: string[]): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;
  const composeContext = { mcp, scope, actor, baseUrl };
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
      title: "Prepare to email a client or chain agent",
      description: "For a shared chain message give chain with shareLatest true only when asked to share this sale’s progress. Choose from the returned agent and solicitor refs. Pass these as to, cc or bcc and the returned chain inside compose on preview_email. Use the suggested subject or the user’s own. Write just the message. TSP inserts any requested progress. For a chase to another agent use chainChase alone with the saleRef. Choose kind neighbour and direction onward (above) or related (below) with optional stepCode, or kind exchange with a nodeRef from get_chain_checkins. Read the proposed subject, next step, names and resend warning. For the surveyor email give surveyAccess with one of seller, buyer, keys or other as access. No recipient, address or message needed. For a client’s other move, give recipientContactId and reminder onward for the seller or related for the buyer. This returns the applicable setup or update wording. Use the nudge object, subject and body for preview_email. Omit recipientContactId for the named recipient choices for the current sale. Pass to with those refs to check for a conversation to continue. Use compose on preview_email for joint recipients, Cc, Bcc, scheduling or replies. With one recipientContactId, gather the context to draft a personalised email to one party on a sale: their preferred name, the resolved authorised sender identity and sign-off, the relevant facts, and whether they've opted out. Returns NO raw recipient address. After drafting, call preview_email.",
      inputSchema: { ...saleRef, chain: chainComposer.optional(), chainChase: agentTarget.optional(), surveyAccess: surveyAccessOptions.optional(), recipientContactId: z.string().min(1).optional(), reminder: nudgeDirection.optional(), to: z.array(z.string().min(1)).max(100).optional() },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      if (a.chain) {
        if (a.chainChase || a.surveyAccess || a.recipientContactId || a.reminder) return out("Prepare a chain message separately from a chase or client email.");
        return prepareCompose(composeContext,saleId,a.to ?? [],a.chain);
      }
      if (a.chainChase) return prepareAgentMail(composeContext, a);
      if (a.surveyAccess) return prepareSurveyAccess(composeContext, a);
      if (a.reminder) return prepareNudge(composeContext, a);
      if (!a.recipientContactId) return prepareCompose(composeContext, saleId, a.to ?? []);
      if (a.to) return out("Provide only the To choices when checking for a conversation.");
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
      description: "For a group chain email pass compose.chain from prepare_email, recipient refs and a plain message. Confirm names and any progress in TSP. For a single agent chase, use chainChase from prepare_email. Set copyClients to true only if asked to include the named clients. A repeat within six hours requires an explicit resend and a fresh review. Provide plain subject and body without a signature. For TSP to draft only, use the draft option with a tone, no subject or body. For a surveyor access email use only saleRef and surveyAccess, with optional otherNote for other access and optional scheduledFor. Review the firm's address, buyer copy and any phone number privately in TSP. All other emails need subject and body. For a linked move reminder, pass recipientContactId and nudge from prepare_email. Edit only subject, nudge.lead and body. Review one client at a time. Never add a portal link. For the TSP composer, set compose.to and optional cc and bcc to choices from prepare_email. Include compose.scheduledFor for a future time and compose.threadRef only to continue a matching conversation. Omit recipientContactId and chase or milestone fields when using compose. Render the exact email (resolved recipient address, authorised sender, reply-to, subject, body, sign-off) and, if sendable, return a one-time approvalRef bound to ALL of those. This is NOT approval — the user must independently confirm it in TSP (you cannot approve your own email). If the recipient's address, the sender, the reply-to, the sign-off or the chase binding changes before you send, the send is refused. Pass milestoneCode to link the email to a milestone's notification coverage (this does NOT advance a chase). To perform a GENUINE chase, pass chaseTaskId (from get_sale_tasks) — only then does the chase count advance and the reminder reschedule on send.",
      inputSchema: { ...saleRef, chainChase: agentMail.optional(), recipientContactId: z.string().min(1).optional(), nudge: nudgeOptions.optional(), compose: composeOptions.optional(), surveyAccess: surveyAccessOptions.optional(), subject: z.string().min(1).optional(), body: z.string().min(1).optional(), milestoneCode: z.string().optional().describe("Link this email to a milestone's notification coverage, e.g. PM14 — does NOT advance a chase"), chaseTaskId: z.string().optional().describe("GENUINE CHASE ONLY: the chase task id from get_sale_tasks this email chases; advances chaseCount + reschedules the reminder on send. Omit for a bespoke email — a milestone reference alone is NOT a chase.") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      if (a.chainChase) return reviewAgentMail(composeContext, a);
      if (a.surveyAccess) return reviewedCompose(composeContext, a);
      if (!a.subject || !a.body) return out("Include both the subject and message.");
      if (a.nudge) return reviewNudge(composeContext, a);
      if (a.compose) return reviewedCompose(composeContext, a);
      if (!a.recipientContactId) return out("Choose a current recipient or use the named choices from prepare_email.");
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok) return out(`No recipient found: ${r.reason}. No approval issued.`);
      if (!r.email) return out(`${firstName(r.name)} has no email address on record, so this cannot be sent. No approval issued.`);
      if (r.suppressed) return out(`${firstName(r.name)}: ${r.reason}. We won't send this. No approval issued.`);

      // A GENUINE chase binds an existing chase task (validated to this sale under the restricted
      // role). Milestone reference != chase: only a chaseTaskId advances the chase on send.
      const chaseTaskId = a.chaseTaskId ? String(a.chaseTaskId) : null;
      let chaseCode: string | null = null;
      if (chaseTaskId) {
        const ct = await mcp.withScope(scope, (tx) => tx.chaseTask.findFirst({ where: { id: chaseTaskId, transactionId: saleId }, select: { id: true, reminderLog: { select: { reminderRule: { select: { targetMilestoneCode: true } } } } } }));
        if (!ct) return out(`That chase task isn't on this sale (or is out of scope). No approval issued.`);
        chaseCode = ct.reminderLog?.reminderRule?.targetMilestoneCode ?? null;
      }

      // Resolve the authorised sender server-side (restricted role) + the sign-off, and
      // bind the EXACT resolved recipient address, sender, reply-to, subject, body, sign-off
      // AND the chase binding into the approval.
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
        chaseTaskId,
        milestoneCode: a.milestoneCode || null,
      });
      // The IMMUTABLE display stored on the approval — derived from the SAME inputs as the
      // bound payload, so the approval page shows EXACTLY what will be sent, including the
      // real destination address and the exact sender/reply-to, and whether it is a chase.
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
          ...(a.milestoneCode ? [{ label: "Milestone", value: a.milestoneCode }] : []),
          ...(chaseTaskId ? [{ label: "Chase", value: `Advances the chase for ${chaseCode ?? "this step"} (count + reminder) on send` }] : []),
        ],
        body: String(a.body),
        bodyLabel: "Message",
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, { action: "send_email", agencyId, saleId, payloadHash, stateVersion: EMAIL_STATE_VERSION }, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(
        `Previewed the ${chaseTaskId ? "chase " : ""}email to ${firstName(r.name)} on ${saleId}. It is NOT sent yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); they review and approve it in TSP, you cannot approve it yourself:\n${url ? `[Open for approval](${url})` : "(approval link unavailable)"}\nAfter they approve, call send_email with this approvalRef${chaseTaskId ? " and the SAME chaseTaskId" : ""}. The link expires in ${Math.round(expiresInS / 60)} minutes.`,
        {
          email: { toName: firstName(r.name), toAddress: "resolved + bound server-side", from: sender.fromHeader, replyTo: sender.replyTo, subject: a.subject, body: a.body, signOff, milestoneCode: a.milestoneCode ?? null, chaseTaskId, chaseAdvancesReminder: !!chaseTaskId },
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
      const s = await readPersistentApprovalStatus(mcp, actor.userId, String(a.approvalRef), { scope, grantId: actor.grantId, permissions });
      const human: Record<string, string> = {
        pending: "Pending — the user has not approved it yet. Wait for them to open the link and approve, before the approval window expires.",
        approved: "Approved — you may now execute: call the EXECUTE tool matching the preview that minted this approval (e.g. send_email, confirm_milestone, reverse_milestone, undo_milestone, set_not_required, invite_to_portal, create_sale, amend_sale_details) with this approvalRef. Note: approval and execution have SEPARATE deadlines; once approved there is a short execution window, so execute promptly.",
        rejected: "Rejected — the user declined. Do NOT execute; ask them how to proceed.",
        expired: "Expired — the window passed. Re-run the preview to propose it again.",
        executed: "Already executed — the action is done; do not repeat it.",
        unknown: "Unknown approval reference.",
      };
      return out(human[s.status] ?? s.status, { status: s.status });
    },
  );

  // ── list_pending_approvals: scoped approval discovery ACROSS conversations (Phase 0 R2) ──
  server.registerTool(
    "list_pending_approvals",
    {
      title: "List your still-open approvals",
      description: "List approvals you previously proposed that are still actionable (pending the user's approval, or approved and still within the execution window), newest first. Use this to pick up an approval link the user approved in an EARLIER conversation, so you don't lose it when a new chat starts. Scoped to your own approvals only. Executed, rejected and expired approvals are omitted. Read-only.",
      inputSchema: {},
    },
    async () => {
      const items = await listPendingApprovals(mcp, actor.userId, 25, { scope, grantId: actor.grantId, permissions });
      // Attach the recoverable approval link so a fresh conversation can re-present it without the raw ref.
      const enriched = items.map((it) => ({ ...it, approvalUrl: it.status === "pending" ? approvalUrl(it.ref) : null }));
      const lines = enriched.map((it) => {
        const what = it.heading ?? it.action;
        const where = it.propertyAddress ? ` — ${it.propertyAddress}` : "";
        const deadline = it.status === "pending"
          ? `awaiting approval, link expires ${new Date(it.approvalExpiresAt).toISOString().slice(0, 16).replace("T", " ")} UTC`
          : `approved; execute before ${it.executionDeadline ? new Date(it.executionDeadline).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "the short execution window closes"}`;
        const link = it.status === "pending" && it.approvalUrl ? `\n  Link: [Open for approval](${it.approvalUrl})` : "";
        return `• ${what}${where}\n  ${it.summary ?? ""}\n  (${deadline})${link}`;
      });
      const note = enriched.length
        ? `${enriched.length} open approval(s), newest first:\n${lines.join("\n")}\n\nNote: an approval has TWO deadlines — the pending window to approve the link, and (once approved) a short window to execute. 'pending' needs the user to open the link; 'approved' is ready for you to execute with its ref.`
        : `No open approvals. Nothing is awaiting the user's approval or ready to execute right now.`;
      return out(note, { count: enriched.length, approvals: enriched });
    },
  );

  // ── get_connection_info: authenticated identity + environment awareness (Phase 0 R2) ──
  server.registerTool(
    "get_connection_info",
    {
      title: "Who am I connected as, and in which environment",
      description: "Report the authenticated identity this connection acts as (your name, agency/business and visibility scope), and the environment it is operating in, including whether MCP-originated emails are delivered or intercepted. Use this to confirm you are acting as the right person and to set expectations about whether sends actually go out. To check a safe place to continue in TSP, use accountStep instead. Use firstSale for an empty Hub, first sale or claimed file. This gives guidance only. Never pass an invitation link, email, password, code or any payment details. Read-only.",
      inputSchema: { accountStep: z.enum(accountSteps).optional() },
    },
    async ({ accountStep }) => {
      if (accountStep) {
        if (!baseUrl) return out("Open TSP directly. No action taken.", { actionTaken: false });
        try {
          const { accountDestination } = await import("@/lib/services/mcp-page-shortcuts");
          const destination = await accountDestination(mcp, scope, actor.userId, baseUrl, accountStep, permissions);
          return out(destination.note, destination);
        } catch {
          return out("Check the account in TSP. No action taken.", { page: null, actionTaken: false });
        }
      }
      const identity = await mcp.readIdentity(actor.userId).catch(() => null);
      const vercelEnv = process.env.VERCEL_ENV ?? "development";
      const isProd = vercelEnv === "production";
      // User-friendly environment label (obs: Batch 4) rather than the raw VERCEL_ENV token.
      const environmentLabel = isProd ? "Production" : vercelEnv === "preview" ? "Staging" : "Local";
      // Non-production is ALWAYS delivery-intercept (forced; mcp-controls §13). On production the mode is a
      // platform setting; we report it as governed rather than reading the privileged setting from here.
      const delivery = isProd ? "governed by the platform setting (may be live or intercepted)" : "intercepted (held, never sent) — this is a non-production environment";
      // Agency/business DISPLAY NAME + the caller's ROLE (obs: Batch 4) so the model need not infer the
      // agency from the email domain. Read through the restricted role (own in-scope row); null-safe.
      let orgName: string | null = null;
      try {
        orgName = await mcp.withScope(scope, async (tx) => {
          if (scope.kind === "agency") { const r = await tx.$queryRaw<Array<{ name: string }>>`SELECT name FROM "Agency" WHERE id = ${scope.agencyIds[0]}`; return r[0]?.name ?? null; }
          if (scope.kind === "business") { const r = await tx.$queryRaw<Array<{ name: string }>>`SELECT name FROM "ProgressionBusiness" WHERE id = ${scope.businessId}`; return r[0]?.name ?? null; }
          return null;
        });
      } catch { orgName = null; }
      const role = identity?.progressionBusinessRole ?? identity?.role ?? null;
      const orgDesc = scope.kind === "agency" ? (orgName ? `${orgName} (estate agency)` : "your agency") : scope.kind === "business" ? (orgName ? `${orgName} (external progression business)` : "your progression business") : scope.kind === "assigned" ? "assigned files only" : scope.kind === "all" ? "all TSP-internal files" : scope.kind === "platform" ? "platform (founder)" : scope.kind;
      return out(
        `Connected as ${identity?.name ?? "(name not resolved)"}${role ? `, ${role}` : ""}${identity?.email ? ` (${identity.email})` : ""} at ${orgDesc}. Environment: ${environmentLabel}. MCP email delivery: ${delivery}.`,
        { permissions, identity: { name: identity?.name ?? null, email: identity?.email ?? null, role }, organisation: { name: orgName, kind: scope.kind }, scope: scope.kind, environment: environmentLabel, emailDelivery: isProd ? "governed" : "intercepted" },
      );
    },
  );

  // ── send_email: send ONLY after the user independently confirmed this exact email ──
  server.registerTool(
    "send_email",
    {
      title: "Send an approved email",
      description: "For a chain agent repeat the exact chainChase request, message if present, saleRef and approvalRef. A draft only returns suggested text. A send contacts the agent directly when live. Check the delivery result. Held messages do not count as chases. For the surveyor, repeat only saleRef and surveyAccess with its own approvalRef. Other messages need subject and body. A linked move reminder needs its own approvalRef and the same recipientContactId, subject, body and nudge. It is recorded as sent only after dispatch. For a composed or scheduled email repeat the entire compose object and the exact subject and body with this approvalRef. Composed mail enters the sender’s scheduled queue. It is recorded on the timeline only when sent. Send the previewed email using its approvalRef. Succeeds only if the USER independently confirmed this exact recipient address, sender, reply-to, subject, body, sign-off AND chase binding in TSP — you cannot approve it yourself, and the send is refused if any changed since preview. On success it is RECORDED on the file as correspondence (canonical) and handed to the outbound queue; on staging, delivery is INTERCEPTED (held, not sent). Durable + idempotent: a retry cannot send a second email, duplicate the correspondence, or double-advance a chase. Acceptance/record is NOT delivery.",
      inputSchema: { ...saleRef, chainChase: agentMail.optional(), recipientContactId: z.string().min(1).optional(), nudge: nudgeOptions.optional(), compose: composeOptions.optional(), surveyAccess: surveyAccessOptions.optional(), subject: z.string().min(1).optional(), body: z.string().min(1).optional(), milestoneCode: z.string().optional(), chaseTaskId: z.string().optional().describe("Must match the chaseTaskId bound at preview (genuine chase); omit for a bespoke email"), approvalRef: z.string().min(1).describe("From preview_email (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      if (a.chainChase) {
        const { approvalRef, ...request } = a;
        return reviewAgentMail(composeContext, request, approvalRef);
      }
      if (a.surveyAccess) {
        const { approvalRef, ...request } = a;
        return reviewedCompose(composeContext, request, approvalRef);
      }
      if (!a.subject || !a.body) return out("Repeat the exact subject and message from the preview.");
      if (a.nudge) {
        const { approvalRef, ...request } = a;
        return reviewNudge(composeContext, request, approvalRef);
      }
      if (a.compose) {
        const { approvalRef, ...request } = a;
        return reviewedCompose(composeContext, request, approvalRef);
      }
      if (!a.recipientContactId) return out("Choose the same recipient as the preview.");
      const r = await resolveRecipient(mcp, scope, saleId, String(a.recipientContactId));
      if (!r.ok || !r.email) return out(r.ok ? `${firstName(r.name)} has no email on record — cannot send.` : `No recipient found: ${r.reason}.`);
      if (r.suppressed) return out(`${firstName(r.name)}: ${r.reason}. Not sent.`);

      const chaseTaskId = a.chaseTaskId ? String(a.chaseTaskId) : null;
      const milestoneCode = a.milestoneCode ? String(a.milestoneCode) : null;
      const approvalRef = String(a.approvalRef);
      const emailType = commEmailType(milestoneCode ?? undefined);
      // IDENTITY = the approved action (approval ref), NOT content or milestone. So a progressor can
      // send identical wording about the same milestone on different occasions (each its own
      // approval → its own row), while a retry of the SAME approval can never duplicate. The
      // milestone travels in the payload for coverage, decoupled from this identity.
      const sourceId = userCommSourceId(saleId, approvalRef);
      // Revalidate the authorised sender + sign-off NOW (restricted role) and bind the
      // approval check to the SAME resolved recipient ADDRESS, sender, reply-to, subject,
      // body, sign-off AND chase binding as preview: any change → the recomputed hash won't
      // match the approval's and consumeAndExecute rejects it (no stale/substituted send).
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
        chaseTaskId, milestoneCode,
      });
      const correlationId = `send_email:${saleId}:${approvalRef}`;
      // Persistent integration audit (its own tx; survives even if the apply rolls back).
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: "send_email", action: chaseTaskId ? "send_chase" : "send_email", saleId, outcome: "attempted" }).catch(() => {});
      try {
        const services = await loadQueueServices();
        const res = (await consumeAndExecute(
          mcp, scope, actor.userId,
          {
            ref: approvalRef,
            expected: { action: "send_email", agencyId, saleId, payloadHash, stateVersion: EMAIL_STATE_VERSION },
            // Idempotency keyed on the approved action (stable per approval). A new approval (even
            // identical wording) has a new ref → a new key → genuinely sent; a retry is refused.
            idempotencyKey: `email:act:${approvalRef}`,
            executingGrantId: actor.grantId,
          },
          async (tx) => {
            // Durable delivery intent + the mcp* payload the privileged recorder needs — written
            // atomically with the approval consume under the restricted role.
            const enq = await enqueueInTx(tx, scope, services, { emailType, sourceId, recipientEmail: r.email!, recipientContactId: String(a.recipientContactId), subject: String(a.subject), body: String(a.body), saleId, actorUserId: actor.userId, chaseTaskId, milestoneCode });
            return { result: { queueId: enq.queueId, sender: enq.sender }, summary: `queued ${enq.queueId}` };
          },
        )) as { queueId: string | null; sender: string | null };

        // Record the canonical correspondence via the privileged recorder, keyed to the queue row.
        // It CLAIMS the row atomically, so the chase advance (applyChaseToTask, inside
        // createCommunicationRecord) happens EXACTLY ONCE even under the inline + drain-recovery
        // double-run or concurrency; the return reports the ACTUAL persisted outcome.
        let rec: { outboundMessageId: string; created: boolean; chaseAdvanced: boolean } | null = null;
        if (res.queueId) {
          const { ensureMcpCorrespondence } = await import("@/lib/services/mcp-comm-record");
          rec = await ensureMcpCorrespondence(res.queueId).catch(() => null);
        }
        const correspondenceId = rec?.outboundMessageId ?? null;
        // chaseAdvanced reflects what ACTUALLY persisted, never the mere presence of a chaseTaskId.
        const chaseAdvanced = rec?.chaseAdvanced ?? false;
        // Distinguish completed vs pending-recovery: if the row was recorded (now or already), it is
        // completed; if the recorder couldn't persist yet (e.g. a crash between queue insert and
        // record), the hourly drain recovery will finish it — report pending, not success.
        const recorded = correspondenceId !== null;
        // Honest delivery representation: on staging / intercept the email is HELD, never sent.
        const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
        const held = (await getMcpDeliveryMode().catch(() => "intercept")) !== "live";

        await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: "send_email", action: chaseTaskId ? "send_chase" : "send_email", saleId, outcome: recorded ? "completed" : "pending", resultSummary: `recorded ${correspondenceId ?? "(pending-recovery)"} queued ${res.queueId}${chaseAdvanced ? " chase+1" : ""}${held ? " HELD" : ""}` }).catch(() => {});

        const chasePart = chaseAdvanced ? " and advanced the chase" : "";
        const recordedPart = recorded
          ? `Recorded on the file as correspondence${chasePart}`
          : "Queued, but the file record is not yet written — it will be completed automatically on the next recovery pass";
        return out(
          held
            ? `${recordedPart}. Delivery is INTERCEPTED on this environment — the email is HELD and has NOT been sent or delivered to ${firstName(r.name)}.`
            : `${recordedPart}. This is acceptance, NOT confirmed delivery — delivery/bounce arrive via the existing webhook.`,
          {
            queueId: res.queueId, correspondenceId, sender: res.sender, milestoneCode,
            outcome: recorded ? "completed" : "pending_recovery",
            // ACTUAL persisted outcome — never the intended effect:
            correspondenceRecorded: recorded,
            chaseAdvanced,
            delivery: held ? "intercepted_held" : (recorded ? "queued" : "queued_pending_record"),
            delivered: false, sentExternally: false,
            note: held
              ? "Intercepted: recorded + queued but HELD on this environment; not sent or delivered. Never report it as sent/delivered."
              : "Delivery is only ever the queue/webhook truth; never inferred from acceptance.",
          },
        );
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: "send_email", action: chaseTaskId ? "send_chase" : "send_email", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not sent: ${(err as Error).message}`, { sent: false });
      }
    },
  );
}

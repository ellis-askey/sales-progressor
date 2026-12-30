// lib/mcp/comms/canonical-send.ts
//
// I-6: canonical outbound send for the MCP layer. Reuses the REAL email architecture
// — resolveAgencySenderForTransaction (sender / mailbox / signature / branding) and
// the OutboundEmailQueue (the durable outbox the app already drains via SendGrid,
// reconciled by the existing /api/webhooks/sendgrid-bounce) — NOT a parallel system.
// The outbound intent (the queue row) is persisted on the RESTRICTED connection,
// transactionally with the persistent idempotency key, so an interrupted/retried/
// concurrent request cannot lose or duplicate it. The queue's own unique index does
// NOT dedup contact recipients (recipientUserId is NULL for clients), so dedup is the
// McpIdempotencyKey keyed per recipient + source. Acceptance (queued) is NEVER
// reported as delivery — delivery/bounce arrive later via the webhook (coverage.ts).
// The @/lib/email transport is dynamic-imported so the MCP server boots without it.

import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { McpActor } from "@/lib/mcp/audit";
import { executeIdempotentWrite, recordPersistentAudit } from "@/lib/mcp/actions/persistence";

function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

// Parse the readable name out of an RFC "Display Name <addr>" From header (for the
// returned `sender` label only; the actual From sent is the full header).
function parseSenderDisplay(header: string | null): string | null {
  if (!header) return null;
  const m = header.match(/^\s*(.*?)\s*<[^>]+>\s*$/);
  return m ? ((m[1] || "").replace(/^"|"$/g, "").trim() || null) : null;
}

export interface ResolvedRecipient {
  ok: boolean;
  name: string;
  roleType: string;
  email: string | null;
  suppressed: boolean; // unsubscribed OR a dead (bounced) address
  reason?: string;
}

/**
 * Resolve a recipient contact SERVER-SIDE (never AI-supplied), through the restricted
 * role: it must be a vendor/purchaser contact on the in-scope sale. Returns the real
 * address + whether the client opted out / the address is dead. Contact RLS already
 * refuses a contact outside the caller's scope.
 */
export async function resolveRecipient(mcp: McpPrisma, scope: AccessScope, saleId: string, recipientContactId: string): Promise<ResolvedRecipient> {
  return mcp.withScope(scope, async (tx) => {
    const sale = await tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, saleId), select: { activeBuyerRoundId: true } });
    const c = sale && await tx.contact.findFirst({
      where: { id: recipientContactId, propertyTransactionId: saleId, ...liveContacts(sale.activeBuyerRoundId) },
      select: { name: true, roleType: true, email: true, unsubscribedAt: true, emailBouncedAt: true },
    });
    if (!c) return { ok: false, name: "", roleType: "", email: null, suppressed: false, reason: "no such recipient on this sale (or out of scope)" };
    const suppressed = !!c.unsubscribedAt || !!c.emailBouncedAt;
    return { ok: true, name: c.name, roleType: c.roleType, email: c.email, suppressed, reason: suppressed ? (c.unsubscribedAt ? "recipient opted out" : "address previously bounced") : undefined };
  });
}

// Resolve the mail dependency graph before opening a restricted transaction.
// Loading it on a cold worker can otherwise consume the whole transaction window.
// Sender and recipient checks still run inside the same commit as the queue insert.
export async function loadQueueServices() {
  const [{ enqueueEmail }, { resolveAgencySenderForTransaction }] = await Promise.all([
    import("@/lib/email/outboundQueue"), import("@/lib/email/agency-sender"),
  ]);
  return { enqueueEmail, resolveAgencySenderForTransaction };
}

/**
 * Enqueue ONE bespoke/notification row to the real OutboundEmailQueue INSIDE a given
 * restricted transaction (resolving the authorised sender first). Shared by the
 * milestone-triggered send (executeIdempotentWrite) and the approval-bound send_email
 * tool (consumeAndExecute) so both use exactly one enqueue path. The idempotency /
 * approval boundary belongs to the CALLER's transaction wrapper, not here.
 */
export async function enqueueInTx(
  tx: Prisma.TransactionClient,
  scope: AccessScope,
  { enqueueEmail, resolveAgencySenderForTransaction }: Awaited<ReturnType<typeof loadQueueServices>>,
  args: { emailType: string; sourceId: string; recipientEmail: string; recipientContactId: string; subject: string; body: string; saleId: string; actorUserId: string; chaseTaskId?: string | null; milestoneCode?: string | null },
): Promise<{ queueId: string | null; sender: string | null; fromEmail: string | null }> {
  // Serialize this final recipient check and enqueue with a replacement.
  // If the new round commits first the contact is no longer eligible. If
  // the mail commits first the replacement sees an unresolved message.
  await tx.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${args.saleId} FOR KEY SHARE`;
  const current = await tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, args.saleId), select: { activeBuyerRoundId: true },
  });
  if (!current || !await tx.contact.findFirst({
    where: { id: args.recipientContactId, propertyTransactionId: args.saleId, email: args.recipientEmail,
      unsubscribedAt: null, emailBouncedAt: null, ...liveContacts(current.activeBuyerRoundId) },
    select: { id: true },
  })) throw new Error("This recipient has changed or is unavailable. Check the current sale before sending.");

  const sender: import("@/lib/email/agency-sender").ResolvedSender = await resolveAgencySenderForTransaction(args.saleId, undefined, tx);
  // The REAL From header + reply-to the agency sends with. The generic drain
  // (lib/email/outboundQueue.ts) reads `payload.from` / `payload.replyTo` to set the
  // sender — NOT `fromEmail`/`senderDisplay`, which it ignores. Writing those legacy keys
  // meant MCP emails silently went out from the Sales Progressor default; we now write the
  // keys the drain actually uses so the resolved agency sender is applied (and matches the
  // From/reply-to bound into the approval). An unverified From is caught by the drain's
  // own sender-identity retry (falls back to the shared address), unchanged.
  const fromHeader = sender.from ?? null;
  const replyTo = sender.replyTo ?? null;
  const senderDisplay = parseSenderDisplay(fromHeader);
  // CHECK-FIRST (tx-safety): if an identical row already exists for this
  // (emailType, sourceId, recipientContactId), return it idempotently rather than letting a
  // unique-violation on create abort THIS restricted transaction. enqueueEmail swallows a
  // P2002 — but a swallowed constraint error inside a Postgres transaction leaves the whole
  // tx aborted, so the very next statement here (the id read-back) would fail 25P02. With the
  // per-content bespoke sourceId, distinct emails never reach this as a duplicate; this path
  // only triggers for a re-approved IDENTICAL send, which should dedup to the existing row.
  const existing = await tx.outboundEmailQueue.findFirst({ where: { emailType: args.emailType, sourceId: args.sourceId, recipientContactId: args.recipientContactId }, orderBy: { createdAt: "desc" }, select: { id: true } });
  if (existing) return { queueId: existing.id, sender: senderDisplay ?? fromHeader, fromEmail: fromHeader };
  await enqueueEmail({
    emailType: args.emailType,
    sourceId: args.sourceId,
    recipientEmail: args.recipientEmail,
    recipientContactId: args.recipientContactId,
    // The generic drain renders `payload.text`/`payload.html`, so MCP rows MUST carry
    // `text` or they send empty-bodied (defect #8). We write `text` (the body is plain
    // text) and keep `body` for the display/audit payload. `from`/`replyTo` are the
    // drain's sender keys. MCP-specific: no other emailType's payload shape is touched.
    // The mcp* fields let the privileged recorder (lib/services/mcp-comm-record.ts) turn this
    // row into a canonical correspondence record at execution (inheriting chase advance when a
    // chaseTaskId is bound) — decoupled from the held delivery. `milestoneCode` is the COVERAGE
    // tag (separate from the row's dedup IDENTITY, which is the approval-keyed sourceId): coverage
    // lookups match it in the payload so a user-initiated milestone-tagged email still counts as
    // coverage even though its sourceId is unique per approved action.
    payload: { subject: args.subject, text: args.body, body: args.body, from: fromHeader, replyTo, mcp: true, mcpSaleId: args.saleId, mcpActorUserId: args.actorUserId, mcpChaseTaskId: args.chaseTaskId ?? null, milestoneCode: args.milestoneCode ?? null },
    scheduledFor: new Date(), // send on the next drain; the app's drain + webhook reconcile it
    db: tx,
  });
  const row = await tx.outboundEmailQueue.findFirst({ where: { emailType: args.emailType, sourceId: args.sourceId, recipientContactId: args.recipientContactId }, orderBy: { createdAt: "desc" }, select: { id: true } });
  return { queueId: row?.id ?? null, sender: senderDisplay ?? fromHeader, fromEmail: fromHeader };
}

// emailType prefixes so MCP comms are distinguishable in the queue + for coverage.
const MILESTONE_COMM = "MCP_MILESTONE_COMM";
const BESPOKE_COMM = "MCP_BESPOKE_COMM";

export interface CanonicalSendArgs {
  saleId: string;
  recipientContactId: string;
  recipientEmail: string;
  subject: string;
  body: string;
  milestoneCode?: string;
}

export interface CanonicalSendResult {
  ok: boolean;
  queued?: boolean;
  duplicate?: boolean;
  queueId?: string | null;
  delivered: false; // acceptance is never delivery
  sender?: string | null;
  error?: string;
}

/**
 * sourceId for the AUTOMATIC milestone-notification path + the COVERAGE legacy key: one row per
 * (sale, milestone, recipient). This deterministic form IS the historical coverage key and the
 * dedup identity for automatic notifications — preserve it. User-initiated sends do NOT use this
 * as their identity (see userCommSourceId); they only reuse the `${saleId}:${code}` string as the
 * legacy branch of the coverage lookup.
 */
export function commSourceId(saleId: string, milestoneCode?: string): string {
  return milestoneCode ? `${saleId}:${milestoneCode}` : `${saleId}:bespoke`;
}

/**
 * IDENTITY of a USER-INITIATED communication = the approved action itself (the approval ref), NOT
 * its content and NOT the milestone. This is the fix for "a progressor must be able to repeatedly
 * chase the same outstanding milestone, even with identical wording":
 *   • same approval retried  → same sourceId → the one-time approval gate blocks it (and check-first
 *                              would dedup it anyway) — never a second email/record/chase.
 *   • a NEW approval         → a new ref → a new sourceId → a new communication, even if the wording
 *                              and milestone are identical to a previous one.
 * The milestone (if any) rides in the payload for coverage, kept separate from this identity.
 */
export function userCommSourceId(saleId: string, approvalRef: string): string {
  return `${saleId}:act:${approvalRef}`;
}
export function commEmailType(milestoneCode?: string): string {
  return milestoneCode ? MILESTONE_COMM : BESPOKE_COMM;
}

export async function canonicalSendEmail(mcp: McpPrisma, scope: AccessScope, actor: McpActor, args: CanonicalSendArgs): Promise<CanonicalSendResult> {
  const agencyId = agencyOf(scope);
  const emailType = commEmailType(args.milestoneCode);
  const sourceId = commSourceId(args.saleId, args.milestoneCode);
  const idempotencyKey = `email:${emailType}:${sourceId}:${args.recipientContactId}`;

  await recordPersistentAudit(mcp, { correlationId: idempotencyKey, actorUserId: actor.userId, agencyId, tool: "send_email", action: "send_email", saleId: args.saleId, outcome: "attempted" });
  try {
    const services = await loadQueueServices();
    const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) =>
      // A milestone-triggered notification is not a chase (no chaseTaskId); the recorder still
      // records it as correspondence via the mcp* payload.
      enqueueInTx(tx, scope, services, { emailType, sourceId, recipientEmail: args.recipientEmail, recipientContactId: args.recipientContactId, subject: args.subject, body: args.body, saleId: args.saleId, actorUserId: actor.userId, chaseTaskId: null }),
    );

    await recordPersistentAudit(mcp, { correlationId: idempotencyKey, actorUserId: actor.userId, agencyId, tool: "send_email", action: "send_email", saleId: args.saleId, outcome: "completed", resultSummary: duplicate ? "idempotent - not re-queued" : `queued ${result?.queueId}` });
    return { ok: true, queued: !duplicate, duplicate, queueId: result?.queueId ?? null, sender: result?.sender ?? null, delivered: false };
  } catch (err) {
    await recordPersistentAudit(mcp, { correlationId: idempotencyKey, actorUserId: actor.userId, agencyId, tool: "send_email", action: "send_email", saleId: args.saleId, outcome: "failed", resultSummary: (err as Error).message });
    return { ok: false, delivered: false, error: (err as Error).message };
  }
}

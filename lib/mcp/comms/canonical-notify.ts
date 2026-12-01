// lib/mcp/comms/canonical-notify.ts
//
// I-6: the milestone-notification MATRIX applied to CANONICAL coverage. Decides,
// PER RECIPIENT and INDEPENDENTLY for vendor and purchaser, which notification a
// confirmed milestone produces — reusing the real OutboundEmailQueue + the existing
// SendGrid-webhook reconciliation (coverage.ts), never a parallel email system:
//
//   • no bespoke coverage (incl. every normal non-MCP confirmation) -> FULL
//     (the normal configured notification — the caller fires the shipped
//     sendMilestoneConfirmationNotifications unchanged).
//   • bespoke CONFIRMED delivered to this recipient -> SHORT transactional
//     notification (a genuinely briefer email — NOT a re-render of the rich
//     template, so no parallel rendering path).
//   • bespoke ACCEPTED but not yet confirmed -> HELD (deferred): a durable queue
//     row scheduled at the bounded-fallback window. Resolved to SHORT if the
//     bespoke confirms first, or delegated to FULL on failure / window-expiry.
//     A notification is therefore never lost (window always fires) nor shortened
//     prematurely (only a webhook-confirmed delivery shortens).
//   • recipient opted out / suppressed -> no email.
//
// failed / unknown / merely-ACCEPTED bespoke communications are never treated as
// confirmed delivery (coverage.ts enforces that; this consumes it). Every decision
// is one idempotent intent keyed (sale, milestone, recipient), so retries and
// concurrency cannot duplicate a notification. Nothing here reports "delivered".

import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { McpActor } from "@/lib/mcp/audit";
import { executeIdempotentWrite, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { canonicalCoverageState, type CanonicalCoverageState } from "@/lib/mcp/comms/canonical-coverage";

// The bounded-fallback window: an ACCEPTED-but-unconfirmed bespoke holds the
// milestone notification this long before the full notification is delegated.
// Mirrors the Sent-Items / provider-reconciliation cadence. Passed in explicitly
// (Date.now() is unavailable in some runners) but defaulted for live callers.
export const NOTIFY_DEFER_MS = 15 * 60 * 1000;

// emailType for the canonical short / held milestone notification rows. Distinct
// from the bespoke MCP_* comm types so coverage never confuses a notification with
// the communication it is about.
export const NOTIFY_EMAIL_TYPE = "MCP_MILESTONE_NOTIFY";

export type NotifyDecision = "short" | "full" | "deferred" | "suppressed";

export interface NotifyRecipient {
  contactId: string;
  side: "vendor" | "purchaser";
  email: string;
  firstName?: string | null;
  propertyShort?: string | null; // first line of the address, for the short copy
  portalUrl?: string | null;
  suppressed?: boolean; // recipient-level opt-out, resolved by the caller
}

export interface NotifyResult {
  contactId: string;
  side: "vendor" | "purchaser";
  decision: NotifyDecision;
  duplicate: boolean; // the idempotency key already existed — no second intent
  /** True only for decision 'full' on a fresh (non-duplicate) intent: the caller
   *  should fire the normal configured (shipped) notification for this recipient. */
  delegateFull: boolean;
}

// Shared, ORDERED reason a milestone client-notification is suppressed for a recipient — used by BOTH the
// MCP preview (buildConsequences) and the executor (resolveClientNotificationPlan), so the human-facing
// reason wording is identical at preview and at send (obs: Batch 3/4 reconciliation). null = not suppressed.
export function suppressionReasonFor(c: { email: string | null; unsubscribedAt: Date | null; emailBouncedAt: Date | null; stepConfirmPausedAt: Date | null }, fileSuppressed: boolean): string | null {
  if (!c.email) return "no email on record";
  if (c.unsubscribedAt) return "opted out";
  if (c.emailBouncedAt) return "a previous email bounced";
  if (c.stepConfirmPausedAt) return "step updates paused";
  if (fileSuppressed) return "confirmation emails paused on this sale";
  return null;
}

/** The pure decision, given a recipient's bespoke coverage + opt-out state. */
export function decideFromCoverage(cov: CanonicalCoverageState, suppressed: boolean): NotifyDecision {
  if (suppressed) return "suppressed";
  if (cov === "confirmed") return "short"; // webhook-confirmed delivery — the ONLY shorten trigger
  if (cov === "accepted") return "deferred"; // pending — hold, bounded fallback
  return "full"; // none | failed -> full (a failed bespoke must NOT shorten)
}

const notifyKey = (saleId: string, code: string, contactId: string) => `notify:${saleId}:${code}:${contactId}`;
const notifySourceId = (saleId: string, code: string) => `${saleId}:${code}`;

function shortSubject(side: "vendor" | "purchaser", propertyShort?: string | null): string {
  const place = propertyShort ? ` for ${propertyShort}` : "";
  return `Your ${side === "vendor" ? "sale" : "purchase"} has an update${place}`;
}
function shortBody(r: NotifyRecipient): string {
  const hi = r.firstName ? `Hi ${r.firstName},` : "Hi,";
  const link = r.portalUrl ? `\n\nView the latest: ${r.portalUrl}` : "";
  // Deliberately brief — the detail already reached them in the bespoke message.
  return `${hi}\n\nThere's a new update on your property timeline.${link}`;
}

/**
 * Decide + durably record the per-recipient milestone notifications for a CONFIRMED
 * milestone. SHORT and HELD intents are written to the real OutboundEmailQueue on the
 * RESTRICTED connection, idempotently (one McpIdempotencyKey per sale+milestone+
 * recipient). FULL intents are NOT queued here — they are the normal configured
 * notification, which the caller fires via the shipped path (delegateFull=true on a
 * fresh intent). SUPPRESSED intents send nothing. Buyer and seller evaluated
 * independently. Safe under retry/concurrency: a duplicate key yields duplicate:true
 * and no second intent.
 */
export async function enqueueCanonicalMilestoneNotifications(
  mcp: McpPrisma,
  scope: AccessScope,
  actor: McpActor,
  input: { saleId: string; milestoneCode: string; nowMs: number; recipients: NotifyRecipient[] },
): Promise<NotifyResult[]> {
  const { saleId, milestoneCode: code, nowMs, recipients } = input;
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;
  const results: NotifyResult[] = [];

  for (const r of recipients) {
    const cov = r.suppressed ? ("none" as CanonicalCoverageState) : await canonicalCoverageState(mcp, scope, saleId, r.contactId, code);
    const decision = decideFromCoverage(cov, !!r.suppressed);
    const key = notifyKey(saleId, code, r.contactId);

    if (decision === "suppressed") {
      // Record a consumed key so a retry doesn't re-decide and an audit row exists,
      // but enqueue nothing.
      const { duplicate } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: key, agencyId }, async () => true);
      await recordPersistentAudit(mcp, { correlationId: key, actorUserId: actor.userId, agencyId, tool: "notify_milestone", action: "notify", saleId, outcome: duplicate ? "ok" : "completed", resultSummary: `suppressed ${r.side}` });
      results.push({ contactId: r.contactId, side: r.side, decision, duplicate, delegateFull: false });
      continue;
    }

    if (decision === "full") {
      // Reserve the idempotency key so a retry won't re-delegate the shipped full
      // notification, but queue nothing — the shipped path owns the full email.
      const { duplicate } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: key, agencyId }, async () => true);
      await recordPersistentAudit(mcp, { correlationId: key, actorUserId: actor.userId, agencyId, tool: "notify_milestone", action: "notify", saleId, outcome: duplicate ? "ok" : "completed", resultSummary: `${duplicate ? "duplicate " : ""}full ${r.side}` });
      results.push({ contactId: r.contactId, side: r.side, decision, duplicate, delegateFull: !duplicate });
      continue;
    }

    // SHORT or HELD (deferred): enqueue a real queue row inside the idempotent write.
    const heldUntil = nowMs + NOTIFY_DEFER_MS;
    const { duplicate } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: key, agencyId }, async (tx) => {
      const held = decision === "deferred";
      const payload: Prisma.InputJsonValue = held
        ? { mcp: true, notify: true, held: true, heldUntil, side: r.side, milestoneCode: code, saleId, contactId: r.contactId }
        : { mcp: true, notify: true, held: false, side: r.side, milestoneCode: code, saleId, subject: shortSubject(r.side, r.propertyShort), text: shortBody(r), variant: "short" };
      // A held row is parked at the window end so the EXISTING hourly drain is its
      // bounded-fallback timer; a short row sends on the next drain tick.
      await tx.outboundEmailQueue.create({
        data: {
          emailType: NOTIFY_EMAIL_TYPE,
          sourceId: notifySourceId(saleId, code),
          recipientEmail: r.email,
          recipientContactId: r.contactId,
          payload,
          scheduledFor: held ? new Date(heldUntil) : new Date(nowMs),
        },
      });
      return true;
    });
    await recordPersistentAudit(mcp, { correlationId: key, actorUserId: actor.userId, agencyId, tool: "notify_milestone", action: "notify", saleId, outcome: duplicate ? "ok" : "completed", resultSummary: `${duplicate ? "duplicate " : ""}${decision} ${r.side}` });
    results.push({ contactId: r.contactId, side: r.side, decision, duplicate, delegateFull: false });
  }
  return results;
}

export interface HeldResolution {
  contactId: string;
  side: "vendor" | "purchaser";
  milestoneCode: string;
  outcome: "shortened" | "full-delegated" | "still-held";
}

/**
 * Resolve HELD milestone notifications against current (webhook-reconciled) bespoke
 * coverage — the bounded fallback. Designed to be driven by the EXISTING outbound
 * drain tick + the EXISTING SendGrid webhook (which stamps the bespoke row's
 * deliveredAt/bouncedAt that coverage reads), introducing NO new polling/cron:
 *   • bespoke now CONFIRMED  -> finalize the held row to a SHORT send (next drain).
 *   • bespoke FAILED, or the window has passed -> consume the held row (audit trail)
 *     and delegate the FULL notification via onDelegateFull (the shipped path).
 *   • otherwise               -> leave held.
 * onDelegateFull is injected so this stays decoupled from the server-only shipped
 * notification path (same DI discipline as the write services).
 */
export async function resolveHeldCanonicalNotifications(
  mcp: McpPrisma,
  scope: AccessScope,
  nowMs: number,
  onDelegateFull: (r: { saleId: string; milestoneCode: string; contactId: string; side: "vendor" | "purchaser" }) => Promise<void>,
): Promise<HeldResolution[]> {
  const out: HeldResolution[] = [];
  const held = await mcp.withScope(scope, async (tx) => {
    return tx.outboundEmailQueue.findMany({
      where: { emailType: NOTIFY_EMAIL_TYPE, sentAt: null, errorAt: null },
      orderBy: { createdAt: "asc" },
      select: { id: true, payload: true, recipientContactId: true, sourceId: true },
    });
  });

  for (const row of held) {
    const p = (row.payload ?? {}) as Record<string, unknown>;
    if (p.held !== true) continue; // already a finalized short row — the drain owns it
    const saleId = String(p.saleId ?? row.sourceId.split(":")[0]);
    const milestoneCode = String(p.milestoneCode ?? row.sourceId.split(":")[1] ?? "");
    const side = (p.side === "vendor" ? "vendor" : "purchaser") as "vendor" | "purchaser";
    const contactId = row.recipientContactId ?? String(p.contactId ?? "");
    if (!contactId) continue;

    const cov = await canonicalCoverageState(mcp, scope, saleId, contactId, milestoneCode);
    const heldUntil = typeof p.heldUntil === "number" ? p.heldUntil : 0;

    if (cov === "confirmed") {
      // Shorten: rewrite the held row into a finalized short send. Updating the
      // existing row (not inserting) keeps the single idempotent intent intact.
      await mcp.withScope(scope, async (tx) => {
        await tx.outboundEmailQueue.update({
          where: { id: row.id },
          data: {
            payload: { ...p, held: false, variant: "short", subject: shortSubject(side, null), text: shortBodyFromPayload(p) } as Prisma.InputJsonValue,
            scheduledFor: new Date(nowMs),
          },
        });
      });
      out.push({ contactId, side, milestoneCode, outcome: "shortened" });
    } else if (cov === "failed" || nowMs >= heldUntil) {
      // Bounded fallback: consume the held row with an audit reason and delegate the
      // normal full notification. errorAt (not sentAt) so the drain won't send the
      // held placeholder — the shipped path sends the real full email.
      await mcp.withScope(scope, async (tx) => {
        await tx.outboundEmailQueue.update({
          where: { id: row.id },
          data: { errorAt: new Date(nowMs), errorMessage: cov === "failed" ? "notify:bespoke-failed->full-delegated" : "notify:window-expired->full-delegated" },
        });
      });
      await onDelegateFull({ saleId, milestoneCode, contactId, side });
      out.push({ contactId, side, milestoneCode, outcome: "full-delegated" });
    } else {
      out.push({ contactId, side, milestoneCode, outcome: "still-held" });
    }
  }
  return out;
}

function shortBodyFromPayload(p: Record<string, unknown>): string {
  const link = typeof p.portalUrl === "string" && p.portalUrl ? `\n\nView the latest: ${p.portalUrl}` : "";
  return `Hi,\n\nThere's a new update on your property timeline.${link}`;
}

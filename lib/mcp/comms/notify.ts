// lib/mcp/comms/notify.ts
//
// The milestone-notification decision — the agreed matrix (docs 04/08/15), applied
// PER RECIPIENT and INDEPENDENTLY for buyer and seller:
//   • no bespoke coverage (incl. every normal non-MCP user) -> FULL template.
//   • bespoke coverage CONFIRMED sent to this recipient      -> SHORT notification.
//   • bespoke ACCEPTED but not yet confirmed (e.g. Graph awaiting Sent-Items
//     ingestion) -> HELD (deferred): do NOT send full yet, do NOT shorten yet.
//     A bounded fallback resolves it to SHORT (if it confirms) or FULL (if the
//     window passes / it fails) — so a notification is never lost or duplicated.
//   • a recipient whose notifications are suppressed          -> no email.
//
// Every notification is one idempotent intent keyed (sale, milestone, recipient),
// so retries / concurrency cannot duplicate it. Nothing here reports "delivered";
// delivery is only ever the queue/webhook truth (outbox.ts).

import { enqueue, drain, getIntent, allIntents, type Provider, type SendIntent } from "@/lib/mcp/comms/outbox";
import { coverageState } from "@/lib/mcp/comms/coverage";

// The bounded fallback window — represents the Sent-Items ingestion cadence; after
// it, an unconfirmed bespoke no longer blocks the full milestone email.
export const NOTIFY_DEFER_MS = 15 * 60 * 1000;

const NOTIF_PROVIDER: Provider = "sendgrid"; // milestone notifications via the platform sender
const NOTIF_FROM = "updates@thesalesprogressor.co.uk";

export type NotifyDecision = "short" | "full" | "deferred" | "suppressed";
export interface NotifyRecipient {
  recipientRef: string;
  side: "vendor" | "purchaser";
  to: string;
  suppressed?: boolean;
}
export interface NotifyResult {
  recipientRef: string;
  side: "vendor" | "purchaser";
  decision: NotifyDecision;
}

const mkey = (saleId: string, code: string, recipientRef: string) => `milestone:${saleId}:${code}:${recipientRef}`;

function enqueueFinal(key: string, saleId: string, code: string, r: NotifyRecipient, variant: "short" | "full"): void {
  enqueue({
    key, emailType: "milestone", saleId, recipientRef: r.recipientRef, milestoneCode: code,
    provider: NOTIF_PROVIDER, from: NOTIF_FROM, to: r.to,
    subject: variant === "short" ? "Your property timeline has been updated" : `[Full milestone template] ${code}`,
    body: variant, variant, finalized: true,
  });
}
function enqueueDeferred(key: string, saleId: string, code: string, r: NotifyRecipient, deferredUntil: number): void {
  enqueue({
    key, emailType: "milestone", saleId, recipientRef: r.recipientRef, milestoneCode: code,
    provider: NOTIF_PROVIDER, from: NOTIF_FROM, to: r.to,
    subject: "(held pending reconciliation)", body: "", variant: "full", deferredUntil, finalized: false,
  });
}
function describe(i: SendIntent): NotifyDecision {
  if (i.status === "suppressed") return "suppressed";
  if (!i.finalized && i.deferredUntil) return "deferred";
  return i.variant === "short" ? "short" : "full";
}

/** Decide + enqueue the per-recipient milestone notifications when a milestone is confirmed. */
export function enqueueMilestoneNotifications(saleId: string, milestoneCode: string, recipients: NotifyRecipient[], now: number): NotifyResult[] {
  const results: NotifyResult[] = [];
  for (const r of recipients) {
    const key = mkey(saleId, milestoneCode, r.recipientRef);
    const existing = getIntent(key);
    if (existing) {
      results.push({ recipientRef: r.recipientRef, side: r.side, decision: describe(existing) }); // idempotent — never a second notification
      continue;
    }
    if (r.suppressed) {
      const { intent } = enqueue({ key, emailType: "milestone", saleId, recipientRef: r.recipientRef, milestoneCode, provider: NOTIF_PROVIDER, from: NOTIF_FROM, to: r.to, subject: "(suppressed)", body: "", variant: "full", finalized: true });
      intent.status = "suppressed";
      results.push({ recipientRef: r.recipientRef, side: r.side, decision: "suppressed" });
      continue;
    }
    const cov = coverageState(saleId, r.recipientRef, milestoneCode);
    let decision: NotifyDecision;
    if (cov === "confirmed") {
      enqueueFinal(key, saleId, milestoneCode, r, "short");
      decision = "short";
    } else if (cov === "accepted") {
      enqueueDeferred(key, saleId, milestoneCode, r, now + NOTIFY_DEFER_MS);
      decision = "deferred";
    } else {
      enqueueFinal(key, saleId, milestoneCode, r, "full"); // none / failed -> full
      decision = "full";
    }
    results.push({ recipientRef: r.recipientRef, side: r.side, decision });
  }
  drain();
  return results;
}

/** Resolve held (deferred) notifications: confirm -> SHORT; failed / window passed -> FULL. */
export function processDeferredNotifications(now: number): void {
  for (const i of allIntents()) {
    if (i.emailType !== "milestone" || i.finalized || !i.deferredUntil || !i.milestoneCode) continue;
    const cov = coverageState(i.saleId, i.recipientRef, i.milestoneCode);
    if (cov === "confirmed") {
      i.variant = "short";
      i.subject = "Your property timeline has been updated";
      i.body = "short";
      i.deferredUntil = undefined;
      i.finalized = true;
    } else if (cov === "failed" || now >= i.deferredUntil) {
      i.variant = "full";
      i.subject = `[Full milestone template] ${i.milestoneCode}`;
      i.body = "full";
      i.deferredUntil = undefined;
      i.finalized = true;
    }
  }
  drain();
}

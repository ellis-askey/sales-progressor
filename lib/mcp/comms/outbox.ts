// lib/mcp/comms/outbox.ts
//
// Durable send-intent outbox (synthetic model of OutboundEmailQueue) + a CAPTURED,
// provider-independent test transport. No real email is ever sent; sends are
// captured. The intent is the durable unit: it is enqueued with a UNIQUE KEY
// (emailType:sourceId:recipient) so retries / concurrent / interrupted requests
// cannot create duplicates, and the drain can always (re)send a pending intent so
// a required notification is never silently lost.
//
// Outcome states (the five the founder requires, distinct):
//   pending   — enqueued, not yet handed to a provider
//   accepted  — provider returned 2xx (e.g. Graph 202 / SendGrid 202) — NOT delivery
//   sent      — confirmed sending (Graph/SMTP: observed in Sent-Items; SendGrid: processed)
//   delivered — provider confirmed delivery (SendGrid delivered / DSN)
//   failed    — bounced / blocked / errored
//   unknown   — accepted but never confirmed within bound (terminal unknown)
//
// Reconciliation reuses EXISTING signals (no new sync/polling): Sent-Items
// ingestion for Graph/SMTP, the SendGrid webhook for SendGrid.

import { markAccepted, markSentConfirmed, markDelivered, markFailed } from "@/lib/mcp/comms/coverage";

export type Provider = "graph" | "smtp" | "sendgrid";
export type SendStatus = "pending" | "accepted" | "sent" | "delivered" | "failed" | "unknown" | "suppressed";
export type EmailType = "bespoke" | "milestone";

export interface SendIntent {
  key: string;
  emailType: EmailType;
  saleId: string;
  recipientRef: string;
  milestoneCode?: string;
  provider: Provider;
  from: string;
  to: string;
  subject: string;
  body: string;
  status: SendStatus;
  variant?: "full" | "short"; // for milestone notifications
  providerMessageId?: string;
  createdAt: string;
  sentAt?: string;
  confirmedAt?: string;
  deliveredAt?: string;
  failedAt?: string;
  // milestone notifications may be held while a bespoke send reconciles:
  deferredUntil?: number;
  finalized?: boolean;
}

export interface CapturedEmail {
  key: string;
  provider: Provider;
  from: string;
  to: string;
  subject: string;
  body: string;
  variant?: "full" | "short";
  at: string;
}

const intents = new Map<string, SendIntent>();
const captured: CapturedEmail[] = [];
const nowISO = () => new Date().toISOString();

// ── Captured transport (never real) ──────────────────────────────────────────
function captureSend(i: SendIntent): { providerMessageId: string } {
  captured.push({ key: i.key, provider: i.provider, from: i.from, to: i.to, subject: i.subject, body: i.body, variant: i.variant, at: nowISO() });
  return { providerMessageId: `pm-${captured.length}` };
}
export function capturedEmails(): readonly CapturedEmail[] {
  return captured;
}

// ── Enqueue (idempotent) ─────────────────────────────────────────────────────
export function enqueue(intent: Omit<SendIntent, "status" | "createdAt">): { created: boolean; intent: SendIntent } {
  const existing = intents.get(intent.key);
  if (existing) return { created: false, intent: existing }; // duplicate key → no new intent
  const full: SendIntent = { ...intent, status: "pending", createdAt: nowISO() };
  intents.set(intent.key, full);
  return { created: true, intent: full };
}
export function getIntent(key: string): SendIntent | undefined {
  return intents.get(key);
}
export function allIntents(): SendIntent[] {
  return [...intents.values()];
}

// ── Drain: hand every ready pending intent to the (captured) provider ─────────
export function drain(): void {
  for (const i of intents.values()) {
    if (i.status !== "pending") continue;
    if (i.deferredUntil && !i.finalized) continue; // held milestone notification
    const { providerMessageId } = captureSend(i);
    i.status = "accepted";
    i.providerMessageId = providerMessageId;
    i.sentAt = nowISO();
    if (i.emailType === "bespoke" && i.milestoneCode) markAccepted(i.saleId, i.recipientRef, i.milestoneCode);
  }
}

// ── Reconciliation (existing signals only; no new sync) ───────────────────────
/** Reuses the existing Outlook Sent-Items ingestion: Graph/SMTP accepted → sent. */
export function ingestSentItems(): void {
  for (const i of intents.values()) {
    if ((i.provider === "graph" || i.provider === "smtp") && i.status === "accepted") {
      i.status = "sent";
      i.confirmedAt = nowISO();
      if (i.emailType === "bespoke" && i.milestoneCode) markSentConfirmed(i.saleId, i.recipientRef, i.milestoneCode);
    }
  }
}
/** Reuses the existing SendGrid webhook: delivered / bounce. */
export function sendgridWebhook(key: string, event: "delivered" | "bounce" | "dropped"): void {
  const i = intents.get(key);
  if (!i || i.provider !== "sendgrid") return;
  if (event === "delivered") {
    i.status = "delivered";
    i.deliveredAt = nowISO();
    if (i.emailType === "bespoke" && i.milestoneCode) markDelivered(i.saleId, i.recipientRef, i.milestoneCode);
  } else {
    i.status = "failed";
    i.failedAt = nowISO();
    if (i.emailType === "bespoke" && i.milestoneCode) markFailed(i.saleId, i.recipientRef, i.milestoneCode);
  }
}
/** A Graph/SMTP send accepted but never confirmed within bound → terminal unknown. */
export function markUnknownIfStale(key: string): void {
  const i = intents.get(key);
  if (i && i.status === "accepted" && (i.provider === "graph" || i.provider === "smtp")) i.status = "unknown";
}

export function _resetOutbox(): void {
  intents.clear();
  captured.length = 0;
}

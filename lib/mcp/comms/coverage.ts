// lib/mcp/comms/coverage.ts
//
// Per-recipient, per-milestone communication-coverage ledger (doc 08/15). Records
// whether a bespoke MCP communication to a specific recipient about a specific
// milestone was merely ACCEPTED, CONFIRMED sent, delivered, or failed. This is
// what drives the short-vs-full milestone-notification rule — and it is evaluated
// INDEPENDENTLY per recipient (buyer and seller never share coverage).
//
// Provider-independent: the states are populated the same way whether the bespoke
// send went via Graph, SMTP or SendGrid (the outbox records the confirmation).

export type CoverageState = "none" | "accepted" | "confirmed" | "failed";

interface Cov {
  acceptedAt?: string; // provider returned 2xx — NOT proof of sending/delivery
  sentConfirmedAt?: string; // Sent-Items ingestion (Graph/SMTP) or SendGrid processed/delivered
  deliveredAt?: string;
  failedAt?: string;
}

const ledger = new Map<string, Cov>();
const key = (saleId: string, recipientRef: string, milestoneCode: string) => `${saleId}|${recipientRef}|${milestoneCode}`;
const nowISO = () => new Date().toISOString();

export function markAccepted(saleId: string, recipientRef: string, milestoneCode: string): void {
  const k = key(saleId, recipientRef, milestoneCode);
  const c = ledger.get(k) ?? {};
  c.acceptedAt ??= nowISO();
  ledger.set(k, c);
}
export function markSentConfirmed(saleId: string, recipientRef: string, milestoneCode: string): void {
  const k = key(saleId, recipientRef, milestoneCode);
  const c = ledger.get(k) ?? {};
  c.sentConfirmedAt ??= nowISO();
  c.failedAt = undefined;
  ledger.set(k, c);
}
export function markDelivered(saleId: string, recipientRef: string, milestoneCode: string): void {
  const k = key(saleId, recipientRef, milestoneCode);
  const c = ledger.get(k) ?? {};
  c.deliveredAt ??= nowISO();
  c.sentConfirmedAt ??= nowISO();
  c.failedAt = undefined;
  ledger.set(k, c);
}
export function markFailed(saleId: string, recipientRef: string, milestoneCode: string): void {
  const k = key(saleId, recipientRef, milestoneCode);
  const c = ledger.get(k) ?? {};
  c.failedAt = nowISO();
  c.sentConfirmedAt = undefined; // a failed/bounced send is NOT confirmed coverage
  c.deliveredAt = undefined;
  ledger.set(k, c);
}

/**
 * The coverage decision for the short-vs-full rule:
 *   confirmed → a bespoke comm reached this recipient (eligible for SHORT)
 *   accepted  → a bespoke comm was accepted but NOT yet confirmed (e.g. Graph
 *               awaiting Sent-Items ingestion) — must NOT shorten yet, nor send
 *               full yet (hold for reconciliation, bounded fallback in notify.ts)
 *   failed    → a bespoke send failed → NOT eligible for short → FULL
 *   none      → no bespoke comm → FULL (the default; normal behaviour)
 */
export function coverageState(saleId: string, recipientRef: string, milestoneCode: string): CoverageState {
  const c = ledger.get(key(saleId, recipientRef, milestoneCode));
  if (!c) return "none";
  if (c.sentConfirmedAt || c.deliveredAt) return "confirmed";
  if (c.failedAt) return "failed";
  if (c.acceptedAt) return "accepted";
  return "none";
}

export function coverageSnapshot(saleId: string, recipientRef: string, milestoneCode: string): Cov | undefined {
  return ledger.get(key(saleId, recipientRef, milestoneCode));
}

export function _resetCoverage(): void {
  ledger.clear();
}

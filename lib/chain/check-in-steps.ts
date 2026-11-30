// The closed set of "Confirm progress" steps on a chain check-in row
// (critique #235): the basic conveyancing beats an agent hears have happened on
// a neighbour's sale. Completable in any order; the two finale steps (contracts
// signed and returned on each side) are the exchange-readiness signal — when
// every step is marked, the node is flagged ready to exchange
// (ChainLink.exchangeReadyConfirmedAt, the same field the push-to-exchange
// surface reads). Keys are stored in ChainNodeStepMark.stepKey — never rename
// a key without migrating stored rows.

export type CheckInStep = {
  key: string;
  label: string;
  // Compact label for the milestone-line node (two short lines max). Falls
  // back to `label` when absent. `label` stays canonical for log entries.
  shortLabel?: string;
  // The grand-finale pair: the exchange-readiness signal, visually distinct.
  finale: boolean;
  // Impact weight for the chain-card progress bar: near-equal, nudged toward the
  // later steps that actually move a sale. Sums to 100 across the nine steps.
  weight: number;
};

export const CHECK_IN_STEPS: readonly CheckInStep[] = [
  { key: "dcp_issued", label: "DCP issued", finale: false, weight: 9 },
  { key: "searches_ordered", label: "Searches ordered", finale: false, weight: 9 },
  // Buyer's finance in place (mortgage offer / proof of funds) — slots between
  // searches ordered and received (critique #283). New key, so existing marks are
  // untouched; it simply reads unmarked until confirmed.
  { key: "finances_arranged", label: "Finances arranged", finale: false, weight: 10 },
  { key: "searches_received", label: "Searches received", finale: false, weight: 10 },
  { key: "enquiries_raised", label: "Enquiries raised", finale: false, weight: 11 },
  { key: "enquiries_satisfied", label: "Enquiries satisfied", finale: false, weight: 13 },
  { key: "contracts_issued", label: "Contracts issued", finale: false, weight: 12 },
  { key: "seller_signed_returned", label: "Seller signed & returned", shortLabel: "Seller signed", finale: true, weight: 13 },
  { key: "buyer_signed_returned", label: "Buyer signed & returned", shortLabel: "Buyer signed", finale: true, weight: 13 },
] as const;

export const CHECK_IN_STEP_KEYS = new Set(CHECK_IN_STEPS.map((s) => s.key));

// Weighted 0–100 progress for a set of confirmed step keys — the chain card's
// "what you've confirmed" bar. Matches the weights above (sum = 100).
export function chainStepsPercent(confirmedKeys: readonly string[]): number {
  const set = new Set(confirmedKeys);
  const total = CHECK_IN_STEPS.reduce((sum, s) => sum + (set.has(s.key) ? s.weight : 0), 0);
  return Math.round(total);
}

export function checkInStepLabel(key: string): string | null {
  return CHECK_IN_STEPS.find((s) => s.key === key)?.label ?? null;
}

// The "last update" sentence for a confirmed check-in step (critique #286):
// "{who} received confirmation from {agency} that {clause}." Wording signed off
// 2026-10-28 (aligned with the onward/related bridge clauses in
// lib/chain/onward-checkin-bridge.ts). The manual-toggle line keeps the "from
// {agency}" shape because there the firm is the estate agent who told us — the
// bridge instead makes the solicitor the actor ("…that {firm} have …").
const CONFIRMATION_CLAUSE: Record<string, string> = {
  dcp_issued: "the draft contract pack has been issued",
  searches_ordered: "searches have been ordered",
  finances_arranged: "finances are in place",
  searches_received: "the search results are back",
  enquiries_raised: "enquiries have been raised",
  enquiries_satisfied: "all enquiries are satisfied",
  contracts_issued: "contracts have been issued",
  seller_signed_returned: "the seller has signed and returned their contract",
  buyer_signed_returned: "the buyer has signed and returned their contract",
};

// `source` is the information SOURCE when one is genuinely known: the solicitor/sender on an
// evidence-backed confirmation, or a chain neighbour's agency when that agency told us. When NO source
// was supplied (an ordinary manual confirm), the line reads "{who} confirmed that {clause}" — the
// recording actor is NOT the information source, and the estate agency is NEVER substituted as the
// source merely because no correspondence was supplied (EC-05/06).
export function checkInConfirmationLine(
  stepKey: string,
  confirmerName: string,
  source: string | null,
): string {
  const clause = CONFIRMATION_CLAUSE[stepKey] ?? checkInStepLabel(stepKey)?.toLowerCase() ?? stepKey;
  return source
    ? `${confirmerName} received confirmation from ${source} that ${clause}.`
    : `${confirmerName} confirmed that ${clause}.`;
}

// The line for an EVIDENCE-backed correction that un-confirms a step: names the correcting source
// (the solicitor/sender), distinct from a bare manual un-tick (EC-07). e.g. "Emily Chen recorded a
// correction from Teston Law: searches ordered is no longer confirmed."
export function checkInCorrectionLine(stepKey: string, confirmerName: string, source: string): string {
  const clause = UNCONFIRMATION_CLAUSE[stepKey] ?? checkInStepLabel(stepKey)?.toLowerCase() ?? stepKey;
  return `${confirmerName} recorded a correction from ${source}: ${clause} is no longer confirmed.`;
}

// The line for resolving a held contradiction by KEEPING the current position (obs #4): names the
// contradicting source whose email was reviewed and dismissed, and states the position was retained.
// e.g. "Emily Chen reviewed a contradicting email from Teston Law and kept the current position:
// searches ordered remains confirmed."
export function checkInRetentionLine(stepKey: string, confirmerName: string, source: string, currentlyConfirmed: boolean): string {
  const label = checkInStepLabel(stepKey)?.toLowerCase() ?? stepKey.replace(/_/g, " ");
  return `${confirmerName} reviewed a contradicting email from ${source} and kept the current position: ${label} remains ${currentlyConfirmed ? "confirmed" : "not confirmed"}.`;
}

// The single line a bulk "Confirm ready" logs (critique #297). Same shape as the
// per-step line, with a whole-node clause instead of one step's: "{who} received
// confirmation from {agency} that their sale is ready to exchange."
export function checkInReadyConfirmationLine(
  confirmerName: string,
  source: string | null,
): string {
  return source
    ? `${confirmerName} received confirmation from ${source} that their sale is ready to exchange.`
    : `${confirmerName} confirmed that their sale is ready to exchange.`;
}

// Per-step noun phrase for the UN-tick line (one per step, mirrors
// CONFIRMATION_CLAUSE): "{who} marked {clause} as no longer confirmed." Kept as a
// dedicated map so each of the nine reads cleanly rather than deriving terse
// labels (2026-11-05).
const UNCONFIRMATION_CLAUSE: Record<string, string> = {
  dcp_issued: "DCP issued",
  searches_ordered: "searches ordered",
  finances_arranged: "finances arranged",
  searches_received: "searches received",
  enquiries_raised: "enquiries raised",
  enquiries_satisfied: "all enquiries satisfied",
  contracts_issued: "contracts issued",
  seller_signed_returned: "the seller's signed contract",
  buyer_signed_returned: "the buyer's signed contract",
};

// The dated line logged when a confirmed step is UN-ticked (undo of a single
// step, 2026-11-05): "{who} marked {clause} as no longer confirmed."
export function checkInUnconfirmationLine(stepKey: string, confirmerName: string): string {
  const clause = UNCONFIRMATION_CLAUSE[stepKey] ?? checkInStepLabel(stepKey)?.toLowerCase() ?? stepKey;
  return `${confirmerName} marked ${clause} as no longer confirmed.`;
}

// The dated line logged when a bulk "Confirm ready" is undone (2026-11-05).
// Logged (not deleted) so the undo leaves a trail: "{who} marked this sale as no
// longer ready to exchange."
export function checkInRevertReadyLine(confirmerName: string): string {
  return `${confirmerName} marked this sale as no longer ready to exchange.`;
}

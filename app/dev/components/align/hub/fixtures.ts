// fixtures.ts — isolated fixture data + simulated callbacks for the Hub operational
// workspace dev page. NOTHING here touches real data or performs any real operation
// (no emails, no chases, no confirmations) — every callback is a timer that returns a
// simulated success or failure, exercising the SAME UI paths production will.

import type {
  AttentionRow, SurveyRow, EnquiryRow, DiaryEvent, WorkspaceCallbacks, ActionResult,
} from "./types";

const tx = (n: number) => `tx-${n}`;

export const REMINDERS: AttentionRow[] = [
  { kind: "reminder", id: "r1", transactionId: tx(1), address: "14 Maple Court, Pinner HA5 3QP", milestone: "Draft contract pack", urgency: "escalated", escalationTip: "Escalated by Priya Shah on 3 Dec — no response after repeated chases", href: "/agent/transactions/tx-1/reminders" },
  { kind: "reminder", id: "r2", transactionId: tx(2), photoUrl: "/dev/workspace-lab/house-d.jpg", address: "8 Harbour View, Maldon CM9 5HA", milestone: "Replies to enquiries", urgency: "overdue", href: "/agent/transactions/tx-2/reminders" },
  { kind: "reminder", id: "r3", transactionId: tx(3), address: "Rose Cottage, Dedham CO7 6AD", milestone: "Mortgage offer", urgency: "due_today", href: "/agent/transactions/tx-3/reminders" },
  { kind: "reminder", id: "r4", transactionId: tx(4), address: "Flat 2, Elm House, Colchester CO1 1AA", milestone: "Searches ordered", urgency: "due_today", needsContact: true, clientSide: "purchaser", href: "/agent/transactions/tx-4/reminders" },
];
export const ATTENTION_EXTRA: AttentionRow[] = [
  { kind: "hold", id: "h1", transactionId: tx(5), address: "5 Weavers Lane, Braintree CM7 1AA", dueBack: "Was due back 3 days ago", reason: "Buyer on holiday", tip: "Hold started 20 Nov · Placed by Alex Morgan", href: "/agent/transactions/tx-5" },
  { kind: "unassigned", id: "u1", transactionId: tx(6), address: "27 Kingfisher Road, Witham CM8 2AA", waitText: "2d 4h", level: "red", agencyName: "Hamilton & Co", href: "/agent/transactions/tx-6" },
  { kind: "relist", id: "rl1", roundId: "round-2", transactionId: tx(7), address: "The Old Granary, Coggeshall CO6 1AA", detail: "James Hill is the new buyer (sale 2). Relisted 1 Dec.", href: "/agent/transactions/tx-7" },
  { kind: "chain", id: "c1", transactionId: tx(8), address: "12 Prospect Hill, Colchester CO2 7AA", detail: "New buyer's related sale is unconfirmed. Flagged 2 days ago.", href: "/agent/transactions/tx-8" },
];
export const SURVEYS: SurveyRow[] = [
  { kind: "survey", id: "s1", transactionId: tx(9), milestoneDefinitionId: "PM9", address: "14 Maple Court, Pinner HA5 3QP", bookedBy: "Sarah", dateLabel: "Thursday, 12 December", eventDateISO: "2026-12-12", isPast: false, href: "/agent/transactions/tx-9" },
  { kind: "valuation", id: "s2", transactionId: tx(10), milestoneDefinitionId: "PM6", address: "8 Harbour View, Maldon CM9 5HA", bookedBy: "A client", dateLabel: "Monday, 9 December", eventDateISO: "2026-12-09", isPast: false, href: "/agent/transactions/tx-10" },
  { kind: "survey", id: "s3", transactionId: tx(11), milestoneDefinitionId: "PM9", address: "Rose Cottage, Dedham CO7 6AD", bookedBy: "Tom", dateLabel: "a date to confirm", eventDateISO: null, isPast: false, href: "/agent/transactions/tx-11" },
];
export const ENQUIRIES: EnquiryRow[] = [
  { kind: "stalled", id: "e1", transactionId: tx(12), address: "8 Harbour View, Maldon CM9 5HA", withText: "With Dawson Hart for 11 days", href: "/agent/transactions/tx-12" },
  { kind: "chase_again", id: "e2", transactionId: tx(13), address: "27 Kingfisher Road, Witham CM8 2AA", withText: "With the buyer's solicitor for 6 days", href: "/agent/transactions/tx-13" },
];
export const DIARY: DiaryEvent[] = [
  { type: "completion", transactionId: tx(14), address: "The Old Granary, Coggeshall CO6 1AA", photoUrl: "/dev/workspace-lab/house-a.jpg", status: "ready", href: "/agent/transactions/tx-14" },
  { type: "exchange", transactionId: tx(15), address: "14 Maple Court, Pinner HA5 3QP", status: "ready", readyToExchange: true, href: "/agent/transactions/tx-15" },
  { type: "exchange", transactionId: tx(16), address: "Rose Cottage, Dedham CO7 6AD", status: "not_ready", href: "/agent/transactions/tx-16" },
];

export const ASSIGNABLE_USERS = [
  { id: "u-a", name: "Priya Shah", jobTitle: "Senior sales progressor", image: "/agent-avatar-fallback.png" },
  { id: "u-b", name: "Alex Morgan", role: "sales_progressor" },
  { id: "u-c", name: "Dan Okafor", role: "admin" },
];

export type SimMode = "succeed" | "fail" | "slow";
export type SimRef = { mode: SimMode };

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A simulated result honoring the inspector's mode (succeed / fail / slow). */
async function sim(ref: SimRef, error = "Couldn't do that. Try again."): Promise<ActionResult> {
  await wait(ref.mode === "slow" ? 1600 : 420);
  return ref.mode === "fail" ? { ok: false, error } : { ok: true };
}

/** Build the full callback adapter, all simulated. No real operation ever runs. */
export function makeSimCallbacks(ref: SimRef): WorkspaceCallbacks {
  return {
    onAddClient: () => sim(ref, "Couldn’t save this contact. Try again."),
    onChase: () => sim(ref, "Couldn't open the chase. Try again."),
    onMarkChased: () => sim(ref),
    onConfirmStep: () => sim(ref),
    onSnoozeReminder: () => sim(ref),
    onTakeOffHold: () => sim(ref, "Couldn't reactivate. Try again."),
    onExtendHold: () => sim(ref, "Couldn't extend. Try again."),
    onAssign: () => sim(ref, "Couldn't assign that file. Try again."),
    onAcknowledgeRelist: () => sim(ref),
    onDismissChain: () => sim(ref),
    onConfirmBooking: () => sim(ref),
    onBookingOutcome: () => sim(ref),
    onChaseEnquiry: () => sim(ref, "Couldn't send. Try again."),
    onConfirmDiary: async () => { await wait(ref.mode === "slow" ? 1600 : 420); return ref.mode === "fail" ? { ok: false, error: "Not ready yet. Confirm the outstanding steps first.", missing: ["Vendor contract signed"] } : { ok: true }; },
    onReviseDate: () => sim(ref),
    onRecalcDate: () => sim(ref),
    onSetCompletionDate: () => sim(ref),
    onSnoozeDiary: async () => { await wait(200); },
    assignableUsers: ASSIGNABLE_USERS,
    can: { assign: true },
  };
}

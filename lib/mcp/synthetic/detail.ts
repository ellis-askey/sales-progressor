// lib/mcp/synthetic/detail.ts
//
// Synthetic per-sale detail for the P-E read tools: recorded milestone statuses,
// tasks/reminders/chase, communication history (with delivery state), contacts,
// and chain positions/blockers. Keyed by sale id; the tools only read it AFTER
// the sale passes the real scope check (lib/mcp/scope.ts), so agency isolation
// is preserved exactly.
//
// Deliberate shapes to exercise the founder's distinctions:
//   • "available"/"locked" = INCOMPLETE (recorded state) vs a field we simply
//     don't hold = MISSING (e.g. VM4 completed with completedAt: null).
//   • a completed milestone is NOT evidence an email was sent: the comms history
//     carries its own delivery state (sent / delivered / failed / unknown /
//     not_sent) independent of milestone completion.
//   • contacts carry hasEmail/hasPhone booleans, not raw PII (data minimisation).

import type { RecordedMilestone } from "@/lib/mcp/synthetic/milestone-catalog";

export type DeliveryState = "delivered" | "sent" | "failed" | "unknown" | "not_sent";

export interface SyntheticTask {
  id: string;
  kind: "task" | "reminder" | "chase";
  title: string;
  dueDate: string;
  status: "open" | "overdue" | "done";
  owner: string;
  chaseCount?: number;
  lastChasedAt?: string;
}

export interface SyntheticActivityItem {
  id: string;
  at: string;
  type: "email_out" | "email_in" | "note" | "call" | "portal";
  summary: string;
  subject?: string;
  milestoneCode?: string;
  recipientRef?: string;
  // Only present for outbound comms. Milestone completion never sets this —
  // delivery is tracked here, separately, and "sent"/"unknown" is NOT "delivered".
  delivery?: { state: DeliveryState; channel?: "graph" | "smtp" | "sendgrid"; note?: string };
}

export interface SyntheticContactDetail {
  ref: string;
  kind: "vendor" | "purchaser" | "seller_solicitor" | "buyer_solicitor" | "estate_agent" | "broker";
  preferredName: string;
  hasEmail: boolean;
  hasPhone: boolean;
  note?: string;
}

export interface SyntheticChainNode {
  position: number;
  addressLabel: string;
  connected: boolean;
  thisSale: boolean;
  status: string;
  blocker?: string;
}

// ── Recorded milestone statuses (what TSP holds). Codes absent here are computed
//    available/locked by the builder; transaction-type NR is applied automatically.
export const RECORDED_MILESTONES: Record<string, Record<string, RecordedMilestone>> = {
  "sale-a1": {
    VM1: { complete: true, completedAt: "2026-10-30" },
    VM4: { complete: true, completedAt: null }, // ← completed, date NOT recorded (missing, not incomplete)
    VM7: { complete: true, completedAt: "2026-11-10" },
    VM10: { complete: true, completedAt: "2026-11-21" },
    PM1: { complete: true, completedAt: "2026-10-30" },
    PM4: { complete: true, completedAt: "2026-11-02" },
    PM5: { complete: true, completedAt: "2026-11-06" },
    PM7: { complete: true, completedAt: "2026-11-11" },
    PM8: { complete: true, completedAt: "2026-11-12" },
    PM13: { complete: true, completedAt: "2026-11-24" },
    PM14: { complete: true, completedAt: "2026-11-26" },
  },
  "sale-a2": {
    VM1: { complete: true, completedAt: "2026-11-18" },
    VM4: { complete: true, completedAt: "2026-11-20" },
    VM7: { complete: true, completedAt: "2026-11-25" },
    PM1: { complete: true, completedAt: "2026-11-18" },
    PM7: { complete: true, completedAt: "2026-11-25" },
  },
  "sale-b1": {
    VM1: { complete: true, completedAt: "2026-11-05" },
    VM4: { complete: true, completedAt: "2026-11-07" },
    VM7: { complete: true, completedAt: "2026-11-15" },
    PM1: { complete: true, completedAt: "2026-11-05" },
    PM4: { complete: true, completedAt: "2026-11-08" },
    PM5: { complete: true, completedAt: "2026-11-12" },
    PM7: { complete: true, completedAt: "2026-11-16" },
    PM8: { complete: true, completedAt: "2026-11-25" },
  },
};

export const TASKS: Record<string, SyntheticTask[]> = {
  "sale-a1": [
    { id: "t-a1-1", kind: "chase", title: "Chase seller's solicitor for enquiry replies", dueDate: "2026-11-24", status: "overdue", owner: "Pat Progressor", chaseCount: 2, lastChasedAt: "2026-11-27" },
    { id: "t-a1-2", kind: "reminder", title: "Confirm mortgage offer still valid (expires in ~5 months)", dueDate: "2026-12-02", status: "open", owner: "Pat Progressor" },
    { id: "t-a1-3", kind: "task", title: "Confirm buyer's survey booking with the agent", dueDate: "2026-12-01", status: "open", owner: "Niamh Negotiator" },
  ],
  "sale-a2": [
    { id: "t-a2-1", kind: "reminder", title: "Expect buyer's solicitor to raise enquiries", dueDate: "2026-12-03", status: "open", owner: "Dana Alderney" },
  ],
  "sale-b1": [
    { id: "t-b1-1", kind: "reminder", title: "Searches typically back in 2–4 weeks — monitor", dueDate: "2026-12-10", status: "open", owner: "Bruno Brightwater" },
    { id: "t-b1-2", kind: "task", title: "Confirm buyer's survey arrangements", dueDate: "2026-12-04", status: "open", owner: "Bruno Brightwater" },
  ],
};

export const ACTIVITY: Record<string, SyntheticActivityItem[]> = {
  "sale-a1": [
    { id: "a-a1-6", at: "2026-11-27T09:05:00Z", type: "note", summary: "Phone call with seller — reassured, still chasing their solicitor for replies." },
    { id: "a-a1-5", at: "2026-11-26T15:40:00Z", type: "email_out", subject: "Your solicitor has raised enquiries: 12 Oak Avenue", summary: "Milestone update to the buyer (PM14).", milestoneCode: "PM14", recipientRef: "PURCHASER_A1", delivery: { state: "delivered", channel: "sendgrid" } },
    { id: "a-a1-4", at: "2026-11-24T11:20:00Z", type: "email_out", subject: "Search results back: 12 Oak Avenue", summary: "Milestone update to the buyer (PM13).", milestoneCode: "PM13", recipientRef: "PURCHASER_A1", delivery: { state: "unknown", channel: "graph", note: "Accepted by Graph (202); no delivery confirmation available — NOT proof of delivery." } },
    { id: "a-a1-3", at: "2026-11-22T16:10:00Z", type: "email_in", subject: "Re: enquiries — 12 Oak Avenue", summary: "Buyer's solicitor acknowledged the enquiries; replies to follow.", recipientRef: "BUYER_SOLICITOR_A1" },
    { id: "a-a1-2", at: "2026-11-11T10:00:00Z", type: "email_out", subject: "Contract pack received: 12 Oak Avenue", summary: "Milestone update to the buyer (PM7).", milestoneCode: "PM7", recipientRef: "PURCHASER_A1", delivery: { state: "failed", channel: "sendgrid", note: "Hard bounce — recipient mailbox rejected; a resend is outstanding." } },
    // NOTE: VM7 (draft contract pack issued) is COMPLETE but has NO email here —
    // a completed milestone is not evidence a client was emailed.
  ],
  "sale-a2": [
    { id: "a-a2-2", at: "2026-11-25T14:00:00Z", type: "email_out", subject: "Draft contract pack sent: 5 Maple Close", summary: "Milestone update to the seller (VM7).", milestoneCode: "VM7", recipientRef: "VENDOR_A2", delivery: { state: "sent", channel: "graph", note: "Sent from the connected mailbox; awaiting Sent-Items confirmation." } },
    { id: "a-a2-1", at: "2026-11-20T09:30:00Z", type: "note", summary: "Seller returned property information forms; pack being prepared." },
  ],
  "sale-b1": [
    { id: "a-b1-2", at: "2026-11-25T13:15:00Z", type: "email_out", subject: "Searches ordered: 88 Riverside Walk", summary: "Milestone update to the buyer (PM8).", milestoneCode: "PM8", recipientRef: "PURCHASER_B1", delivery: { state: "delivered", channel: "sendgrid" } },
    { id: "a-b1-1", at: "2026-11-16T11:00:00Z", type: "note", summary: "Contract pack received by buyer's solicitor; reviewing." },
  ],
};

export const CONTACTS: Record<string, SyntheticContactDetail[]> = {
  "sale-a1": [
    { ref: "VENDOR_A1", kind: "vendor", preferredName: "Mr Okafor", hasEmail: true, hasPhone: true },
    { ref: "PURCHASER_A1", kind: "purchaser", preferredName: "Sophie", hasEmail: true, hasPhone: true },
    { ref: "SELLER_SOLICITOR_A1", kind: "seller_solicitor", preferredName: "Harwell & Price", hasEmail: true, hasPhone: true },
    { ref: "BUYER_SOLICITOR_A1", kind: "buyer_solicitor", preferredName: "Castle Conveyancing", hasEmail: true, hasPhone: true },
    { ref: "BROKER_A1", kind: "broker", preferredName: "Sophie's mortgage broker", hasEmail: false, hasPhone: true, note: "No email on record." },
  ],
  "sale-a2": [
    { ref: "VENDOR_A2", kind: "vendor", preferredName: "The Hendersons", hasEmail: true, hasPhone: true },
    { ref: "PURCHASER_A2", kind: "purchaser", preferredName: "Mr Costa", hasEmail: true, hasPhone: false, note: "No phone on record." },
    { ref: "SELLER_SOLICITOR_A2", kind: "seller_solicitor", preferredName: "Moorgate Legal", hasEmail: true, hasPhone: true },
  ],
  "sale-b1": [
    { ref: "VENDOR_B1", kind: "vendor", preferredName: "Ms Lindqvist", hasEmail: true, hasPhone: true },
    { ref: "PURCHASER_B1", kind: "purchaser", preferredName: "The Patels", hasEmail: true, hasPhone: true },
    { ref: "BUYER_SOLICITOR_B1", kind: "buyer_solicitor", preferredName: "Riverside Law", hasEmail: true, hasPhone: true },
  ],
};

export const CHAIN: Record<string, SyntheticChainNode[]> = {
  "sale-a1": [
    { position: 1, addressLabel: "12 Oak Avenue", connected: true, thisSale: true, status: "Enquiries stage" },
    { position: 2, addressLabel: "88 Riverside Walk", connected: true, thisSale: false, status: "Searches ordered", blocker: "Onward purchase is awaiting search results — the likely critical path to exchange." },
  ],
  "sale-a2": [{ position: 1, addressLabel: "5 Maple Close", connected: true, thisSale: true, status: "Contract pack issued" }],
  "sale-b1": [
    { position: 1, addressLabel: "12 Oak Avenue", connected: true, thisSale: false, status: "Enquiries stage" },
    { position: 2, addressLabel: "88 Riverside Walk", connected: true, thisSale: true, status: "Searches ordered" },
  ],
};

export function getRecordedMilestones(saleId: string): Record<string, RecordedMilestone> {
  return RECORDED_MILESTONES[saleId] ?? {};
}
export function getTasks(saleId: string): SyntheticTask[] {
  return TASKS[saleId] ?? [];
}
export function getActivity(saleId: string, limit?: number): SyntheticActivityItem[] {
  const all = (ACTIVITY[saleId] ?? []).slice().sort((a, b) => (a.at < b.at ? 1 : -1)); // newest first
  return typeof limit === "number" ? all.slice(0, limit) : all;
}
export function getContacts(saleId: string): SyntheticContactDetail[] {
  return CONTACTS[saleId] ?? [];
}
export function getChain(saleId: string): SyntheticChainNode[] {
  return CHAIN[saleId] ?? [];
}

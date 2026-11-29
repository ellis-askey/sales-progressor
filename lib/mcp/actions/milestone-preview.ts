// lib/mcp/actions/milestone-preview.ts
//
// Read-only "what will happen if I confirm this milestone" projection. Accounts
// for all relevant consequences the founder listed: the counterpart (VM↔PM)
// milestone, per-recipient notifications, tasks/reminders closed or created,
// chain updates, and billing. Everything is RECORDED/derived synthetic data — no
// state changes, and NO external notifications are sent in this build.
//
// Mirrors the real confirm side-effect set (docs 05/08); the pilot swaps this for
// the canonical engine behind the access-scope guard.

import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { buildMilestoneChecklist } from "@/lib/mcp/synthetic/milestone-catalog";
import { getContacts, getChain, getTasks } from "@/lib/mcp/synthetic/detail";
import { effectiveRecorded, stateVersionFor } from "@/lib/mcp/actions/store";

// Bidirectional VM↔PM reflections (representative; from exchange/completion rules).
const COUNTERPART: Record<string, string> = {
  VM19: "PM26", PM26: "VM19", // exchange
  VM20: "PM27", PM27: "VM20", // completion
  VM10: "PM14", PM14: "VM10", // enquiries raised/received
  VM7: "PM7", PM7: "VM7", // contract pack
};
const EXCHANGE_CODES = new Set(["VM19", "PM26"]);
const COMPLETION_CODES = new Set(["VM20", "PM27"]);
const BOOKING_CODES = new Set(["PM6", "PM9"]);

export interface MilestonePreview {
  action: "confirm_milestone";
  saleRef: string;
  milestoneCode: string;
  title: string;
  side: "vendor" | "purchaser";
  eventDate: string | null;
  currentStatus: string;
  confirmable: boolean;
  blockedReason?: string;
  consequences: {
    counterpartMilestone: { code: string; title: string; side: string } | null;
    notifications: Array<{ recipientRole: string; recipientRef: string; wouldEmail: boolean; delivery: string }>;
    tasksClosed: string[];
    remindersCreated: string[];
    chainUpdates: Array<{ property: string; update: string }>;
    billing: { stampsFee: boolean; note: string } | null;
  };
  note: string;
  stateVersion: string;
}

function recipientForSide(side: "vendor" | "purchaser", contacts: ReturnType<typeof getContacts>) {
  const kind = side === "vendor" ? "vendor" : "purchaser";
  return contacts.find((c) => c.kind === kind);
}

export function computeMilestonePreview(
  sale: SyntheticSale,
  code: string,
  eventDate?: string,
): MilestonePreview | { error: string } {
  const saleId = sale.id;
  const checklist = buildMilestoneChecklist(sale, effectiveRecorded(saleId));
  const all = [...checklist.vendor, ...checklist.purchaser];
  const target = all.find((m) => m.code === code);
  if (!target) return { error: `Unknown milestone code "${code}" for this sale.` };

  const confirmable = target.status === "available";
  const blockedReason =
    target.status === "complete"
      ? "already complete"
      : target.status === "locked"
        ? "prerequisites not met"
        : target.status === "not_required"
          ? "not required for this transaction type"
          : undefined;

  const contacts = getContacts(saleId);
  const counterpartCode = COUNTERPART[code];
  const counterpart = counterpartCode ? all.find((m) => m.code === counterpartCode) : undefined;

  // Notifications: the confirming side's client, plus the counterpart side's
  // client, would be emailed. (Synthetic — nothing is sent here.)
  const sides: Array<"vendor" | "purchaser"> = counterpart ? [target.side, counterpart.side as "vendor" | "purchaser"] : [target.side];
  const notifications = [...new Set(sides)]
    .map((side) => {
      const c = recipientForSide(side, contacts);
      return c ? { recipientRole: side, recipientRef: c.ref, wouldEmail: c.hasEmail, delivery: c.hasEmail ? "would send (NOT sent — synthetic/deferred)" : "no email on record — cannot notify" } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const tasksClosed = getTasks(saleId)
    .filter((t) => t.kind === "chase")
    .map((t) => t.title);
  const remindersCreated = BOOKING_CODES.has(code) ? [`Booking-diary reminder (${code})`] : [];

  const isExchange = EXCHANGE_CODES.has(code);
  const isCompletion = COMPLETION_CODES.has(code);
  const chainUpdates =
    isExchange || isCompletion
      ? getChain(saleId)
          .filter((n) => !n.thisSale)
          .map((n) => ({ property: n.addressLabel, update: isExchange ? "Notify connected neighbours: exchanged" : "Notify connected neighbours: completed" }))
      : [];
  const billing = isExchange ? { stampsFee: true, note: "Agency fee stamped at exchange (synthetic — not billed)." } : null;

  return {
    action: "confirm_milestone",
    saleRef: sale.saleRef,
    milestoneCode: code,
    title: target.title,
    side: target.side,
    eventDate: eventDate ?? null,
    currentStatus: target.status,
    confirmable,
    blockedReason,
    consequences: {
      counterpartMilestone: counterpart ? { code: counterpart.code, title: counterpart.title, side: counterpart.side } : null,
      notifications,
      tasksClosed,
      remindersCreated,
      chainUpdates,
      billing,
    },
    note: "Preview only — no state change, and NO external notifications are sent in this synthetic build. To confirm, call confirm_milestone with the approvalToken returned alongside this preview (one-time, expiring, bound to this exact action and the sale's current state).",
    stateVersion: stateVersionFor(sale, saleId, code),
  };
}

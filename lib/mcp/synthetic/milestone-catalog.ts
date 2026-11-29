// lib/mcp/synthetic/milestone-catalog.ts
//
// A synthetic, faithful model of the vendor (VM) + purchaser (PM) milestone
// checklist, so Claude can understand the WHOLE transaction — both sides — from
// TSP rather than reconstructing the conveyancing process from general knowledge.
//
// Reuses the REAL canonical not-required rule (`computeAutoNrCodes`,
// lib/milestone-auto-nr.ts) so transaction-type exclusions (freehold → no
// management pack; cash → no mortgage) match production exactly. The catalogue
// titles + prerequisite wiring are synthetic (the pilot swaps this for the real
// getMilestonesForTransaction); the isolation + NR logic are the real thing.
//
// Status vocabulary (so "missing" is never confused with "incomplete"):
//   complete      — recorded as done (completedAt may or may not be recorded)
//   available     — not done yet, but its prerequisites are met (in progress)
//   locked        — not done yet, prerequisites not met (not reachable)
//   not_required  — excluded for this transaction type (with a reason)
// An "available"/"locked" milestone is INCOMPLETE, not missing. "Missing" means a
// datum we simply do not hold (e.g. a completed milestone with no recorded date).

import { computeAutoNrCodes, FREEHOLD_NR_CODES } from "@/lib/milestone-auto-nr";

export type MilestoneSide = "vendor" | "purchaser";
export type MilestoneStatus = "complete" | "available" | "locked" | "not_required";

export interface CatalogEntry {
  code: string;
  side: MilestoneSide;
  title: string;
  blocksExchange: boolean;
  prerequisites: string[];
}

export interface SyntheticMilestone {
  code: string;
  side: MilestoneSide;
  title: string;
  status: MilestoneStatus;
  blocksExchange: boolean;
  prerequisites: string[];
  completedAt: string | null; // null = not recorded
  completedAtRecorded: boolean; // false + complete ⇒ "completed, date not recorded" (missing info)
  notRequiredReason?: string;
}

// Representative applicable checklist, both sides, instruct → exchange → complete.
export const SYNTHETIC_MILESTONE_CATALOG: CatalogEntry[] = [
  // ── Vendor (seller) ──
  { code: "VM1", side: "vendor", title: "Instruct your solicitor", blocksExchange: true, prerequisites: [] },
  { code: "VM4", side: "vendor", title: "Complete ID & AML checks", blocksExchange: true, prerequisites: ["VM1"] },
  { code: "VM7", side: "vendor", title: "Draft contract pack issued", blocksExchange: true, prerequisites: ["VM4"] },
  { code: "VM8", side: "vendor", title: "Management pack requested", blocksExchange: true, prerequisites: ["VM1"] },
  { code: "VM10", side: "vendor", title: "Initial enquiries received", blocksExchange: true, prerequisites: ["VM7"] },
  { code: "VM12", side: "vendor", title: "Replies sent to buyer's solicitor", blocksExchange: true, prerequisites: ["VM10"] },
  { code: "VM16", side: "vendor", title: "Contract documents issued to you", blocksExchange: true, prerequisites: ["VM12"] },
  { code: "VM18", side: "vendor", title: "Solicitor confirms ready to exchange", blocksExchange: true, prerequisites: ["VM16"] },
  { code: "VM19", side: "vendor", title: "Contracts exchanged", blocksExchange: false, prerequisites: ["VM18"] },
  { code: "VM20", side: "vendor", title: "Sale completed", blocksExchange: false, prerequisites: ["VM19"] },
  // ── Purchaser (buyer) ──
  { code: "PM1", side: "purchaser", title: "Instruct your solicitor", blocksExchange: true, prerequisites: [] },
  { code: "PM4", side: "purchaser", title: "Pay money on account to solicitor", blocksExchange: true, prerequisites: ["PM1"] },
  { code: "PM5", side: "purchaser", title: "Submit mortgage application", blocksExchange: true, prerequisites: ["PM1"] },
  { code: "PM7", side: "purchaser", title: "Draft contract pack received", blocksExchange: true, prerequisites: ["PM1"] },
  { code: "PM8", side: "purchaser", title: "Searches ordered", blocksExchange: true, prerequisites: ["PM4"] },
  { code: "PM13", side: "purchaser", title: "Search results received", blocksExchange: true, prerequisites: ["PM8"] },
  { code: "PM14", side: "purchaser", title: "Initial enquiries raised", blocksExchange: true, prerequisites: ["PM7"] },
  { code: "PM20", side: "purchaser", title: "All enquiries satisfied", blocksExchange: true, prerequisites: ["PM14"] },
  { code: "PM24", side: "purchaser", title: "Transfer the deposit", blocksExchange: true, prerequisites: ["PM20"] },
  { code: "PM25", side: "purchaser", title: "Solicitor confirms ready to exchange", blocksExchange: true, prerequisites: ["PM20"] },
  { code: "PM26", side: "purchaser", title: "Contracts exchanged", blocksExchange: false, prerequisites: ["PM25"] },
  { code: "PM27", side: "purchaser", title: "Purchase completed", blocksExchange: false, prerequisites: ["PM26"] },
];

export interface RecordedMilestone {
  complete?: boolean;
  completedAt?: string | null; // undefined/null on a complete milestone ⇒ date not recorded
}

export interface MilestoneChecklist {
  transactionType: { tenure: string; purchaseMethod: string };
  vendor: SyntheticMilestone[];
  purchaser: SyntheticMilestone[];
  summary: { complete: number; available: number; locked: number; notRequired: number; total: number };
}

/**
 * Build the applicable both-sides checklist for a sale from its RECORDED statuses.
 * Codes not in `recorded` are computed (available vs locked) from prerequisites;
 * transaction-type exclusions come from the real `computeAutoNrCodes`.
 */
export function buildMilestoneChecklist(
  sale: { tenure: "freehold" | "leasehold"; purchaseMethod: "mortgage" | "cash" },
  recorded: Record<string, RecordedMilestone>,
): MilestoneChecklist {
  const purchaseType = sale.purchaseMethod === "cash" ? "cash_buyer" : "mortgage";
  const nr = computeAutoNrCodes(purchaseType, sale.tenure);
  const completeSet = new Set(
    Object.entries(recorded)
      .filter(([, v]) => v.complete)
      .map(([c]) => c),
  );

  const built = SYNTHETIC_MILESTONE_CATALOG.map((e): SyntheticMilestone => {
    if (nr.has(e.code)) {
      return {
        code: e.code,
        side: e.side,
        title: e.title,
        status: "not_required",
        blocksExchange: e.blocksExchange,
        prerequisites: e.prerequisites,
        completedAt: null,
        completedAtRecorded: false,
        notRequiredReason: FREEHOLD_NR_CODES.has(e.code)
          ? "Not applicable — freehold (no management pack)"
          : "Not applicable — cash purchase (no mortgage/deposit step)",
      };
    }
    const rec = recorded[e.code];
    if (rec?.complete) {
      const at = rec.completedAt ?? null;
      return {
        code: e.code,
        side: e.side,
        title: e.title,
        status: "complete",
        blocksExchange: e.blocksExchange,
        prerequisites: e.prerequisites,
        completedAt: at,
        completedAtRecorded: at != null,
      };
    }
    const prereqsMet = e.prerequisites.every((p) => completeSet.has(p) || nr.has(p));
    return {
      code: e.code,
      side: e.side,
      title: e.title,
      status: prereqsMet ? "available" : "locked",
      blocksExchange: e.blocksExchange,
      prerequisites: e.prerequisites,
      completedAt: null,
      completedAtRecorded: false,
    };
  });

  const summary = built.reduce(
    (acc, m) => {
      if (m.status === "complete") acc.complete++;
      else if (m.status === "available") acc.available++;
      else if (m.status === "locked") acc.locked++;
      else acc.notRequired++;
      acc.total++;
      return acc;
    },
    { complete: 0, available: 0, locked: 0, notRequired: 0, total: 0 },
  );

  return {
    transactionType: { tenure: sale.tenure, purchaseMethod: sale.purchaseMethod },
    vendor: built.filter((m) => m.side === "vendor"),
    purchaser: built.filter((m) => m.side === "purchaser"),
    summary,
  };
}

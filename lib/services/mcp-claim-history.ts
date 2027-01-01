import "server-only";
import type { Prisma } from "@prisma/client";
import { RETIRED_ENQUIRY_CODES, DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import type { ClientImport, ImportType } from "@/lib/mcp/actions/sale-import";
import { applyMilestoneTransition } from "./milestone-transition";
import { unlockDirectDependents } from "./milestones";

type Tx = Prisma.TransactionClient;
export class HistoryRefusal extends Error {}

// The historical claim picker differs from agency migration and from a
// current milestone confirmation. An explicitly unknown date stays unknown.
const hidden = new Set(["VM19", "PM26", "VM20", "PM27"]);
const pairs: Record<string, string> = {
  VM7: "PM7", PM7: "VM7", VM9: "PM12", PM12: "VM9", VM10: "PM14", PM14: "VM10",
};

export async function claimSteps(db: Tx, input: ImportType) {
  const nr = computeAutoNrCodes(input.purchaseType, input.tenure);
  const defs = await db.milestoneDefinition.findMany({
    select: { id: true, code: true, side: true, name: true, orderIndex: true, blocksExchange: true },
    orderBy: [{ side: "asc" }, { orderIndex: "asc" }, { id: "asc" }],
  });
  return defs.filter(d => !nr.has(d.code) && !hidden.has(d.code) &&
    !RETIRED_ENQUIRY_CODES.has(d.code) && d.code !== "VM21").map(d => ({
    ...d, paired: pairs[d.code] ?? null,
    prerequisites: d.code === "VM18" || d.code === "PM25"
      ? defs.filter(p => p.side === d.side && p.blocksExchange && p.code !== d.code && !hidden.has(p.code)
        && !nr.has(p.code)).map(p => p.code)
      : (DIRECT_PREREQUISITES[d.code] ?? []).filter(p => !nr.has(p)),
  }));
}

type Steps = Awaited<ReturnType<typeof claimSteps>>;
export const publicSteps = (steps: Steps) =>
  steps.map(({ code, name, side, paired, prerequisites }) => ({ code, name, side, paired, prerequisites }));

export function planHistory(steps: Steps, history: ClientImport["history"]) {
  const choices = new Map(steps.map(d => [d.code, d]));
  const today = new Date().toISOString().slice(0, 10);
  const explicit = new Set(history.map(h => h.code));
  if (explicit.size !== history.length) throw new HistoryRefusal("Choose each historical step only once.");
  const chosen = new Map<string, string | null>();
  const unlocked = (code: string) => choices.get(code)?.prerequisites.every(c => chosen.has(c));
  // Use the order selected, as in ReconcileMilestonePicker. The opposite
  // side can have its own confirmed date. Never infer a locked counterpart.
  for (const { code, date } of history) {
    const def = choices.get(code);
    if (!def || (date && date > today)) throw new HistoryRefusal("Choose an available past step and check its date.");
    if (!unlocked(code)) throw new HistoryRefusal("Confirm earlier steps before " + code + ".");
    chosen.set(code, date);
    if (def.paired && !explicit.has(def.paired) && !chosen.has(def.paired) && unlocked(def.paired))
      chosen.set(def.paired, date);
  }
  return [...chosen].map(([code, date]) => ({ ...choices.get(code)!, date, inferred: !explicit.has(code) }));
}

export type PastSteps = ReturnType<typeof planHistory>;

export function historyRows(events: PastSteps) {
  return events.map(e => ({
    label: e.code + " · " + e.name,
    value: (e.date ?? "Date unknown") + (e.inferred ? " · paired with " + e.paired : ""),
  }));
}

// Same historical decision, ordering, round and downstream unlock as
// reconcileClaimMilestonesAction. No email or live confirmation cascades.
// Every step co-commits with its approval. Never overwrite an earlier decision.
export async function recordHistory(db: Tx, input: {
  transactionId: string; agencyId: string; buyerRoundId: string; actorUserId: string; approvalRef: string;
}, events: PastSteps) {
  if (!events.length) return;
  const { transactionId, agencyId, buyerRoundId, actorUserId, approvalRef } = input;
  const decisionsEnabled = await decisionsActive(db);
  const now = Date.now();
  for (const [i, event] of events.entries()) {
    const eventDate = event.date ? new Date(event.date) : null;
    const summaryText = eventDate ? "Recorded on claim — happened on " +
      eventDate.toLocaleDateString("en-GB", { timeZone:"UTC", day:"numeric", month:"long", year:"numeric" })
      : "Recorded on claim — actual date unknown";
    const data = { state: "complete" as const, eventDate, completedById: actorUserId, completedAt: new Date(now + i),
      reconciledAtClaim: true, summaryText };
    const target = { transactionId, milestoneDefinitionId: event.id,
      buyerRoundId: event.side === "purchaser" ? buyerRoundId : null };
    const row = await db.milestoneCompletion.findFirst({ where: target, select: { id: true, state: true } });
    if (row && row.state !== "locked" && row.state !== "available") throw new HistoryRefusal("Recheck the existing steps in TSP.");
    const saved = await applyMilestoneTransition(db, row
      ? { update: { id: row.id, data, guard: { state: row.state } } }
      : { create: { data: { ...target, ...data } } }, "complete",
      { agencyId, transactionId, code: event.code, side: event.side, mechanism: "manual", actorUserId, approvalRef,
        reason: "recorded on claim" }, { decisionsEnabled });
    if (!saved.changed) throw new Error();
    await unlockDirectDependents(transactionId, event.code, db, "prereq_satisfied", buyerRoundId);
  }
  const updated = await db.propertyTransaction.updateMany({
    where: { id: transactionId, activeBuyerRoundId: buyerRoundId, status: "active", exchangedAt: null, isDemo: false },
    data: { claimedInProgress: true },
  });
  if (updated.count !== 1) throw new Error();
}

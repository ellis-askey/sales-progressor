import "server-only";
import type { Prisma } from "@prisma/client";
import { cancelQueuedEmailsForReversedMilestones } from "@/lib/email/outboundQueue";
import { recordEvent } from "./record-event";
import { unflipReferralEarnedForMilestone } from "./referrals";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { forRound, milestoneScopeWhere } from "./milestone-scope";
import { applyMilestoneTransition, milestoneConfirmStateVersion, type MilestoneAuthorityState } from "./milestone-transition";
import { recordAvailabilityTransition } from "./milestone-availability-history";
import { maybeLockExchangeGate, maybeUnlockExchangeGate, unlockDirectDependents } from "./milestones";
import { resolveTemplateTokens } from "./summary";
import { touchLastActivity } from "./activity";

const codes = ["PM5", "PM6", "PM11"] as const;
type Code = typeof codes[number];
const labels: Record<Code, string> = { PM5: "Application", PM6: "Valuation", PM11: "Mortgage offer" };
type Db = Prisma.TransactionClient;
type Choice = { definitionId: string } | { code: Code };
type Actor = { id: string; name: string | null; role: string };
const unavailable = () => new Error("Check the cash buyer, mortgage steps and exchange status before trying again.");

// A purchase-method change is one decision. Opening just the clicked row
// would leave the remaining mortgage checks excluded from exchange readiness.
export async function mortgagePlan(db: Db, scope: AccessScope, saleId: string, chosen: Choice, offerReceived: boolean) {
  const sale = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, saleId),
    select: { id: true, propertyAddress: true, agencyId: true, activeBuyerRoundId: true,
      status: true, exchangedAt: true, purchaseType: true, isDemo: true },
  });
  if (!sale || !["active", "on_hold"].includes(sale.status) || sale.exchangedAt ||
      (sale.purchaseType !== "cash_buyer" && sale.purchaseType !== "cash_from_proceeds")) throw unavailable();
  const rows = await db.milestoneCompletion.findMany({
    where: { transactionId: sale.id, AND: [milestoneScopeWhere(forRound(sale.activeBuyerRoundId, sale.id)),
      { milestoneDefinition: { code: { in: [...codes, "PM24", "PM25", "PM26", "PM27", "VM19", "VM20"] } } }] },
    select: { id: true, state: true, buyerRoundId: true, updatedAt: true, completedAt: true, milestoneDefinitionId: true,
      milestoneDefinition: { select: { code: true, side: true, summaryTemplate: true } } },
    orderBy: { id: "asc" },
  });
  if (rows.some(r => ["PM26", "PM27", "VM19", "VM20"].includes(r.milestoneDefinition.code) && r.state === "complete")) throw unavailable();
  const steps = codes.map(code => {
    const matching = rows.filter(r => r.milestoneDefinition.code === code);
    const row = matching[0];
    if (matching.length !== 1 || row.milestoneDefinition.side !== "purchaser" ||
        row.buyerRoundId !== sale.activeBuyerRoundId) throw unavailable();
    return { code, label: labels[code], row };
  });
  const selected = steps.find(s => s.row.state === "not_required" &&
      ("code" in chosen ? s.code === chosen.code : s.row.milestoneDefinitionId === chosen.definitionId));
  if (!selected) throw unavailable();
  if (!offerReceived && steps.some(s => s.code === "PM11" && s.row.state === "complete")) throw unavailable();
  const complete = new Set<string>(steps.filter(s => s.row.state === "complete").map(s => s.code));
  const plan = steps.map(step => {
    const next: MilestoneAuthorityState = offerReceived || complete.has(step.code) ? "complete" :
      (DIRECT_PREREQUISITES[step.code] ?? []).every(code => complete.has(code)) ? "available" : "locked";
    return { ...step, next };
  });
  const deposit = rows.find(r => r.milestoneDefinition.code === "PM24" && r.buyerRoundId === sale.activeBuyerRoundId);
  const lockDeposit = !offerReceived && deposit?.state === "available" && DIRECT_PREREQUISITES.PM24.includes("PM11");
  const approvalState = await Promise.all(plan.map(s => milestoneConfirmStateVersion(db, {
    agencyId: sale.agencyId, side: "purchaser", transactionId: sale.id, code: s.code, status: s.row.state,
  })));
  return { sale, rows, plan, selectedCode: selected.code, offerReceived, approvalState, lockDeposit, deposit };
}

export async function applyMortgagePlan(db: Db, data: Awaited<ReturnType<typeof mortgagePlan>>, actor: Actor, approvalRef?: string) {
  const { sale, plan, offerReceived, lockDeposit, deposit } = data;
  const transactionId = sale.id;
  const enabled = await decisionsActive(db);
  if (approvalRef && !enabled) throw unavailable();
  const changed = await db.propertyTransaction.updateMany({
    where: { id: transactionId, activeBuyerRoundId: sale.activeBuyerRoundId, purchaseType: sale.purchaseType,
      status: sale.status, exchangedAt: null },
    data: { purchaseType: "mortgage" },
  });
  if (changed.count !== 1) throw unavailable();
  const tokens = offerReceived && plan.some(s => s.row.milestoneDefinition.summaryTemplate) ?
    await resolveTemplateTokens(transactionId, actor.name ?? "", db) : {};
  const start = Date.now();
  for (const [i, step] of plan.entries()) {
    const { row, code, next } = step;
    // Never restamp evidence that was already recorded on the file.
    if (row.state === next) continue;
    let summary = row.milestoneDefinition.summaryTemplate;
    if (summary) {
      for (const [key, value] of Object.entries(tokens)) summary = summary.replaceAll("{" + key + "}", value);
      summary = summary.charAt(0).toUpperCase() + summary.slice(1);
    }
    const result = await applyMilestoneTransition(db, { update: {
      id: row.id, guard: { transactionId, buyerRoundId: sale.activeBuyerRoundId, state: row.state, updatedAt: row.updatedAt },
      data: {
        state: next, completedAt: offerReceived ? new Date(start + i) : null, completedById: offerReceived ? actor.id : null,
        summaryText: offerReceived ? summary : null, backfilledCompletion: offerReceived,
        notRequiredAt: null, notRequiredById: null, notRequiredReason: null,
        reconciledAtExchange: false, reconciledAtClaim: false, outOfOrderCompletion: false,
        awaitingBookingConfirmation: false, keyCollectionRequired: null,
      },
    } }, next, { transactionId, code, side: "purchaser", agencyId: sale.agencyId, mechanism: "manual",
      actorUserId: actor.id, approvalRef: approvalRef ?? null,
      reason: offerReceived ? "Mortgage offer already received" : "Buyer changed from cash to mortgage" },
      { decisionsEnabled: enabled, priorState: row.state });
    if (!result.changed) throw unavailable();
    if (next !== "complete") await recordAvailabilityTransition(db, {
      transactionId, milestoneCode: code, milestoneDefinitionId: row.milestoneDefinitionId, buyerRoundId: sale.activeBuyerRoundId,
      transition: next === "available" ? "became_available" : "became_locked", cause: "reversal",
    });
  }
  // A previously available deposit requires a mortgage offer again. A
  // recorded deposit or separate not-required decision is never undone here.
  if (lockDeposit && deposit) {
    await applyMilestoneTransition(db, { update: { id: deposit.id, data: { state: "locked" } } }, "locked",
      { transactionId, code: "PM24", side: "purchaser", agencyId: sale.agencyId, mechanism: "automated",
        automatedTrigger: "mortgage-offer-required", actorUserId: null, approvalRef: approvalRef ?? null },
      { decisionsEnabled: enabled, priorState: "available" });
    await recordAvailabilityTransition(db, { transactionId, milestoneCode: "PM24", milestoneDefinitionId: deposit.milestoneDefinitionId,
      buyerRoundId: sale.activeBuyerRoundId, transition: "became_locked", cause: "reversal" });
  }
  // Preserve the reversal's queue and referral safeguards for the clicked
  // step. A genuine completed application is never part of this reversal.
  await unflipReferralEarnedForMilestone(db, transactionId, data.selectedCode);
  const changedCodes: string[] = plan.filter(s => s.row.state !== s.next).map(s => s.code);
  if (lockDeposit) changedCodes.push("PM24");
  await cancelQueuedEmailsForReversedMilestones(transactionId, changedCodes, db);
  // Leave earlier rounds and unchanged steps (including snoozes) alone.
  // With an existing offer, only close reminders for the completed steps.
  const logs = await db.reminderLog.findMany({
    where: { transactionId, status: "active", buyerRoundId: sale.activeBuyerRoundId,
      OR: [{ reminderRule: { targetMilestoneCode: { in: changedCodes } } },
        ...offerReceived ? [] : [{ reminderRule: { anchorMilestone: { code: { in: changedCodes } } } }]] },
    select: { id: true, reminderRule: { select: { targetMilestoneCode: true } } },
  });
  if (logs.length) {
    const ids = logs.map(l => l.id);
    await db.chaseTask.updateMany({ where: { reminderLogId: { in: ids }, status: "pending" }, data: { status: "cancelled" } });
    const reason = offerReceived ? "Milestone completed" : "Milestone reversed";
    await db.reminderLog.updateMany({ where: { id: { in: ids } }, data: {
      status: offerReceived ? "completed" : "cancelled", statusReason: reason,
    } });
    const targets = logs.map(l => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c);
    await db.clientChaseState.updateMany({
      where: { transactionId, buyerRoundId: sale.activeBuyerRoundId, milestoneCode: { in: targets },
        status: { in: ["active", "escalated"] } },
      data: { status: "cancelled", statusReason: reason },
    });
  }
  if (offerReceived) {
    for (const code of codes) await unlockDirectDependents(transactionId, code, db, "prereq_satisfied", sale.activeBuyerRoundId);
    await maybeUnlockExchangeGate(transactionId, "purchaser", actor.id, db, sale.activeBuyerRoundId);
  } else {
    await maybeLockExchangeGate(transactionId, "purchaser", db);
  }
  await db.outboundMessage.create({ data: {
    transactionId, type: "internal_note", contactIds: [], createdById: actor.id, createdByRole: actor.role, isAuditNote: true,
    content: offerReceived ?
      "Purchase changed to mortgage-funded. Mortgage application, valuation and offer marked complete, as the offer was already in place." :
      "Purchase changed to mortgage-funded. Mortgage application, valuation and offer are now required in order. Existing confirmations have been kept.",
  } });
}

export async function refreshMortgageFile(transactionId: string, isDemo: boolean, userId: string, code: Code) {
  await recordEvent({ type: "milestone_reversed", userId, entityType: "PropertyTransaction",
    entityId: transactionId, metadata: { code, side: "purchaser", viaCascade: true } });
  const { evaluateTransactionReminders } = await import("./reminders");
  const { refreshExpectedExchangeDate } = await import("./exchange-prediction");
  const results = await Promise.allSettled([
    isDemo ? Promise.resolve() : evaluateTransactionReminders(transactionId),
    refreshExpectedExchangeDate(transactionId), touchLastActivity(transactionId),
  ]);
  return results.every(r => r.status === "fulfilled");
}

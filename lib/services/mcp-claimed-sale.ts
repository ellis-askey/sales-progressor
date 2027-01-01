import "server-only";
import { revalidatePath } from "next/cache";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { claimSteps, HistoryRefusal, historyRows, planHistory, publicSteps, recordHistory } from "./mcp-claim-history";
import { getInheritedProgressForTransaction } from "./onward";
import { currentSale, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

type Sale = Awaited<ReturnType<typeof currentSale>>["sale"];

// Claiming a link remains a signed-in human action. This is the optional
// "Where's this sale up to?" prompt afterwards. Never use it for a relist,
// a completed step (even in an old round), or an ordinary unclaimed chain.
async function claimPlan(db: SaleDb, ctx: SaleClient, sale: Sale) {
  const round = sale.activeBuyerRound;
  if (!sale.agencyId || sale.status !== "active" || !sale.activeBuyerRoundId || !round ||
      round.transactionId !== sale.id || round.roundNumber !== 1) return null;
  const file = await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(ctx.scope, sale.id), { status: "active", exchangedAt: null,
      activeBuyerRoundId: sale.activeBuyerRoundId, activeBuyerRound: { archivedAt: null, status: "active" },
      isDemo: false, isMigrated: false, claimedInProgress: false, chainLinkId: { not: null } }] },
    select: { chainLinkId: true, tenure: true, purchaseType: true, updatedAt: true },
  });
  if (!file?.chainLinkId || !file.tenure || !file.purchaseType) return null;
  const link = await db.chainLink.findFirst({ where: { id: file.chainLinkId, transactionId: sale.id,
    inviteStatus: "CLAIMED", claimedAt: { not: null }, claimedByUserId: { not: null }, withdrawalStatus: null },
    select: { id: true, chainId: true, position: true, branchKey: true, claimedAt: true } });
  if (!link) return null;
  const existing = await db.milestoneCompletion.findMany({
    where: { transactionId: sale.id }, orderBy: { id: "asc" },
    select: { id: true, state: true, updatedAt: true, buyerRoundId: true, milestoneDefinitionId: true,
      completedAt: true, eventDate: true, expectedDate: true },
  });
  if (existing.some(m => m.state === "complete" || m.completedAt || m.eventDate)) return null;
  const steps = await claimSteps(db, { tenure: file.tenure, purchaseType: file.purchaseType });
  if (!steps.length) return null;

  // The existing prefill is positional. Only use it for an unambiguous spine.
  // No branch guesses, tracker metadata, agents, contact routes or other files.
  const ambiguous = link.branchKey || await db.chainLink.count({ where: { chainId: link.chainId,
    OR: [{ branchKey: { not: "" } }, { withdrawalStatus: { not: null } }] } });
  const inherited = ambiguous ? null : await getInheritedProgressForTransaction(sale.id, db);
  const suggestions = inherited ? steps.flatMap(d => {
    const codes = d.side === "purchaser" ? inherited.purchaserCodes : inherited.vendorCodes;
    return codes.includes(d.code) ? [{ code: d.code, date: inherited.dates[d.code] ?? null }] : [];
  }) : [];
  const version = hashPayload({ sale, file, link, existing, steps, suggestions });
  return { steps, existing, suggestions, version, tenure: file.tenure, purchaseType: file.purchaseType };
}

export async function claimedSetup(db: SaleDb, ctx: SaleClient, sale: Sale) {
  const plan = await claimPlan(db, ctx, sale);
  if (!plan) return null;
  return { version: plan.version, steps: publicSteps(plan.steps), reported: plan.suggestions,
    instructions: "Reported steps are suggestions only. Confirm each past step and its date with the user. A confirmed step may have an unknown date." };
}

export async function reviewClaimHistory(db: SaleDb, ctx: SaleClient, request: ActivityChange): Promise<SaleReview> {
  const change = request.change;
  const closed = () => new FileRefusal("Check File setup. Record history on a newly claimed sale before its first completed step.");
  if (change.type !== "claimHistory" || !change.history.length) throw closed();
  const { sale, who } = await currentSale(db, ctx, request.saleRef);
  const { agencyId, activeBuyerRoundId: buyerRoundId, id: transactionId } = sale;
  const plan = await claimPlan(db, ctx, sale);
  if (!plan || !agencyId || !buyerRoundId || change.version !== plan.version ||
      !safeActivityInput(sale.propertyAddress) || /[<>\r\n]/.test(sale.propertyAddress)) throw closed();
  const events = (() => {
    try { return planHistory(plan.steps, change.history); }
    catch (error) { if (error instanceof HistoryRefusal) throw new FileRefusal(error.message); throw error; }
  })();
  for (const e of events) {
    const rows = plan.existing.filter(row => row.milestoneDefinitionId === e.id);
    if (rows.length > 1 || rows.some(row => row.expectedDate || row.state === "not_required" ||
        row.buyerRoundId !== (e.side === "purchaser" ? buyerRoundId : null))) throw closed();
  }
  return {
    heading: "Record progress before the claim", activityChange: request,
    rows: [
      { label: "Property", value: sale.propertyAddress },
      { label: "Sale", value: plan.tenure + " · " + plan.purchaseType.replaceAll("_", " ") },
      ...historyRows(events),
    ],
    body: "Confirm only what already happened. This closes the history prompt, unlocks later steps and checks reminders. TSP excludes this sale from timing averages. No client email is sent by this action.",
    state: { version: plan.version, actor: who.id, role: who.role },
    save: async approvalRef => {
      await recordHistory(db, { transactionId, agencyId, buyerRoundId, actorUserId: who.id, approvalRef }, events);
      return {
        result: { saleRef: transactionId, applied: events.length, recorded: events.map(e => ({ code: e.code, date: e.date })) },
        note: "Recorded the confirmed history. Check Steps for the next actions.",
        afterCommit: async () => {
          try { revalidatePath("/agent/transactions/" + transactionId, "layout"); } catch { /* Standalone runner. */ }
          const { evaluateTransactionReminders } = await import("./reminders");
          await evaluateTransactionReminders(transactionId);
          return { remindersChecked: true };
        },
      };
    },
  };
}

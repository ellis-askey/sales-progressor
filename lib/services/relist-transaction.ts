import "server-only";
import { checkSaleSelections } from "@/lib/services/professional-selection";
import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { recordEvent } from "@/lib/command/events/write";
import { applyRelistReferralRules } from "@/lib/services/referrals";
import { sendChainInvite } from "@/lib/chain/invite";
import { evaluateTransactionReminders } from "@/lib/services/reminders";
import { completeMilestone } from "@/lib/services/milestones";
import { cascadeChainBuyerFound } from "@/lib/chain/withdrawal";
import { splitChainAtBoundary } from "@/lib/chain/split";
import { fireChainCascadeNotifications } from "@/lib/email/chainNotifications";
import { DIRECT_PREREQUISITES, RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { normaliseAddressString } from "@/lib/utils/address";
import type { PurchaseType } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import type { OnwardSaleInput } from "@/app/actions/transactions";

// Shared by TSP and the independently approved assistant operation. This
// service must never be exported from a "use server" module. Its caller
// supplies the authenticated identity, never a client-supplied session.
export const EXCHANGE_GATE_CODES_SET = new Set(["VM18", "PM25"]);
// Reset-VM list — single source of truth, mirrors the BuyerRound schema
// comment on vendorMilestoneSnapshot.
const RELIST_RESET_VM_CODES = [
  "VM2", "VM7",
  // Enquiries rework: the granular enquiry sub-steps VM11–15 are retired and no
  // longer created on new files. Leaving them out of the reset means a relist
  // stops re-creating phantom "available" rows for steps nothing uses.
  "VM10", "VM16", "VM17",
  "VM18", "VM19", "VM20",
  // VM21 ("all enquiries satisfied") is numerically outside the VM10–VM20 range
  // above, so it must be listed explicitly or it survives a relist as complete —
  // which would let the new buyer's seller exchange gate open before their
  // enquiries are even raised. resetStateFor derives it back to locked from VM10.
  "VM21",
];

// EXCHANGE_GATE codes are special-cased in initializeMilestoneCompletions
// (always locked at init, "available" computed via gate logic at read time).
// Mirror that here so a reset doesn't put VM18 into a state inconsistent
// with how a fresh file would render it.
const RELIST_EXCHANGE_GATE_CODES = new Set(["VM18"]);

type RelistSessionLike = {
  userId: string;
  userName: string;
  agencyId: string | null;
  scope: ReturnType<typeof getAccessScope>;
};
export async function relistTransactionImpl(
  input: {
    intake?: import("@/lib/sale-intake/transfers").TransferRef;
    transactionId: string;
    newBuyer: { name: string; email?: string | null; phone?: string | null };
    newPurchasePrice?: number | null;
    newPurchaseType?: PurchaseType | null;
    newPurchaserSolicitorFirmId?: string | null;
    newPurchaserSolicitorContactId?: string | null;
    newBrokerFirmId?: string | null;
    newBrokerContactId?: string | null;
    onwardSale?: OnwardSaleInput | null;
  },
  session: RelistSessionLike,
  review?: {
    authorize: (db: Prisma.TransactionClient) => Promise<void | {
      transfer: Awaited<ReturnType<typeof import("@/lib/sale-intake/transfers").prepareTransfer>>;
      approvalRef: string;
    }>;
    holdNotifications: boolean;
  },
): Promise<{ newRoundId: string; newContactId: string; newRoundNumber: number; receiptFailed?: boolean }> {
  const scope = session.scope;
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: {
      id: true,
      propertyAddress: true, isDemo: true,
      status: true,
      exchangedAt: true,
      activeBuyerRoundId: true,
      fallThroughReason: true,
      purchasePrice: true,
      tenure: true,
      purchaseType: true,
      hasManagementPack: true,
      serviceType: true,
      agencyId: true,
      agentUserId: true,
      assignedUserId: true,
      chainLinkId: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");

  // Relist applies to a sale that fell through (withdrawn) OR one paused when the
  // buyer dropped out (on_hold) — both can take a new buyer. Any open hold period
  // is closed inside this transaction below (the holdsClosed updateMany), so an
  // on-hold file comes out active with no stale hold row.
  if (tx.status !== "withdrawn" && tx.status !== "on_hold") {
    throw new Error(`Relist requires status=withdrawn or on_hold (current: ${tx.status})`);
  }
  // An on_hold-origin relist never ran the withdraw-time chain cascade, so the
  // old buyer's related chain below us is still attached. We detach it below
  // (just before STEP-12b) so the new buyer's related sale stitches in correctly,
  // matching the fallen-through path (chain parity fix 2026).
  const wasOnHold = tx.status === "on_hold";
  if (tx.exchangedAt !== null) {
    throw new Error("Cannot relist after exchange has happened");
  }
  if (tx.activeBuyerRoundId === null) {
    throw new Error("Cannot relist a file with no active buyer round");
  }
  if (!tx.tenure || !tx.purchaseType) {
    throw new Error("Cannot relist a file missing tenure or purchaseType");
  }

  // Outgoing round — needed for its roundNumber so the new round increments.
  const outgoingRound = await prisma.buyerRound.findUnique({
    where: { id: tx.activeBuyerRoundId },
    select: { id: true, roundNumber: true },
  });
  if (!outgoingRound) throw new Error("Outgoing round not found");
  const nextRoundNumber = outgoingRound.roundNumber + 1;

  // Definition lookups (read-only). We need:
  //   - Vendor reset def ids + codes for the snapshot + the reset writes
  //   - Vendor "preserved" def ids (untouched VMs) for prereq recompute
  //   - All purchaser-side def ids for the round-N+1 PM createMany
  const allDefs = await prisma.milestoneDefinition.findMany({
    select: { id: true, code: true, side: true },
  });
  const codeById = new Map(allDefs.map((d) => [d.id, d.code]));
  const idByCode = new Map(allDefs.map((d) => [d.code, d.id]));

  const resetVmDefIds = RELIST_RESET_VM_CODES
    .map((c) => idByCode.get(c))
    .filter((id): id is string => !!id);
  const purchaserDefIds = allDefs.filter((d) => d.side === "purchaser").map((d) => d.id);

  // Snapshot all vendor completions for the reset codes BEFORE the
  // transaction opens, so the snapshot reflects the state at the user's
  // moment of relist (and the JSON serialization happens outside the lock).
  // Vendor VMs are file-level (buyerRoundId IS NULL) — read accordingly.
  const vmRowsToSnapshot = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId: tx.id,
      milestoneDefinitionId: { in: resetVmDefIds },
      buyerRoundId: null,
    },
    select: {
      id: true,
      milestoneDefinitionId: true,
      state: true,
      completedAt: true,
      completedById: true,
      eventDate: true,
      summaryText: true,
      reconciledAtExchange: true,
    },
  });
  const vendorMilestoneSnapshot = vmRowsToSnapshot.map((r) => ({
    code: codeById.get(r.milestoneDefinitionId) ?? "?",
    state: r.state,
    completedAt: r.completedAt?.toISOString() ?? null,
    completedById: r.completedById,
    eventDate: r.eventDate?.toISOString() ?? null,
    summaryText: r.summaryText,
    reconciledAtExchange: r.reconciledAtExchange,
  }));

  // Preserved vendor codes (untouched on relist) — used to recompute
  // post-reset state for the reset codes. We need their current state to
  // know whether each reset code becomes "available" or "locked".
  const preservedVmRows = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId: tx.id,
      milestoneDefinitionId: { in: allDefs.filter((d) => d.side === "vendor" && !RELIST_RESET_VM_CODES.includes(d.code)).map((d) => d.id) },
      buyerRoundId: null,
    },
    select: { milestoneDefinitionId: true, state: true },
  });
  const preservedStateByCode = new Map(
    preservedVmRows.map((r) => [codeById.get(r.milestoneDefinitionId) ?? "", r.state as string]),
  );

  // Recompute the reset codes' new state. Rule: prereqs all complete or
  // not_required → "available"; exchange gate → "locked" (gate logic adds
  // availability at render time); otherwise → "locked".
  function resetStateFor(code: string): "available" | "locked" {
    if (RELIST_EXCHANGE_GATE_CODES.has(code)) return "locked";
    const prereqs = DIRECT_PREREQUISITES[code] ?? [];
    if (prereqs.length === 0) return "available";
    // A reset code's prereq might be ANOTHER reset code (e.g. VM10's prereq
    // is VM7, both reset). After reset, the prereq goes to its OWN reset
    // state (available or locked). Recurse, with a guard for cycles
    // (the prerequisite graph is acyclic — this is just defensive).
    const allSatisfied = prereqs.every((p) => {
      if (RELIST_RESET_VM_CODES.includes(p)) {
        // Reset prereq: it's not yet "complete", so the dependent stays locked.
        return false;
      }
      const s = preservedStateByCode.get(p);
      return s === "complete" || s === "not_required";
    });
    return allSatisfied ? "available" : "locked";
  }
  const resetStateByCode = new Map<string, "available" | "locked">();
  for (const c of RELIST_RESET_VM_CODES) resetStateByCode.set(c, resetStateFor(c));

  // Old purchaser contacts whose tokens we'll rotate. Read outside the
  // transaction so the write inside is a simple updateMany.
  const oldPurchaserContacts = await prisma.contact.findMany({
    where: {
      propertyTransactionId: tx.id,
      roleType: "purchaser",
      buyerRoundId: outgoingRound.id,
    },
    select: { id: true },
  });

  const transfer = input.intake ? await (async () => {
    const actor = await requireSession();
    if (actor.user.id !== session.userId || !tx.agencyId ||
        !(await prisma.propertyTransaction.findFirst({where:scopeOwnershipWhere(getAccessScope(actor),tx.id),select:{id:true}})))
      throw new Error("Reopen the sale to continue.");
    const {prepareTransfer} = await import("@/lib/sale-intake/transfers");
    return prepareTransfer(input.intake!, {...tx,agencyId:tx.agencyId},session.userId,input.newBuyer);
  })() : null;

  const { archivePurchaserNotes } = await import("@/lib/intro-call/notes");
  // ───── Single $transaction — locked step order ─────────────────────────
  const result = await prisma.$transaction(async (ptx) => {
    if (!tx.isDemo) await checkSaleSelections(ptx, {
      purchaserSolicitorFirmId: input.newPurchaserSolicitorFirmId,
      purchaserSolicitorContactId: input.newPurchaserSolicitorContactId,
      brokerFirmId: input.newBrokerFirmId,
      brokerContactId: input.newBrokerContactId,
    });
    const approved = await review?.authorize(ptx);
    if (approved && transfer) throw new Error("Choose one draft.");
    // Lock before taking the final private snapshot. A later failure rolls
    // back both the archive and the live reset with the rest of the relist.
    await archivePurchaserNotes(ptx, scope, tx.id, outgoingRound.id);
    // STEP 1: snapshot onto outgoing round.
    // STEP 2: carry fallThroughReason (BEFORE step in (9) nulls tx.fallThroughReason).
    // STEP 3: archive outgoing round.
    // STEPS 1+2+3 happen in a single update to keep the row write atomic
    // and to make the step ordering visible in the diff.
    await ptx.buyerRound.update({
      where: { id: outgoingRound.id },
      data: {
        vendorMilestoneSnapshot: vendorMilestoneSnapshot as object[],
        // STEP 2 — fallThroughReason carry, BEFORE the tx update nulls it.
        fallThroughReason: tx.fallThroughReason ?? null,
        status: "withdrawn",
        archivedAt: new Date(),
      },
    });

    // STEP 4 — old purchaser tokens are LEFT INTACT.
    //
    // Commit 5's round-mismatch guard already dead-routes the token at
    // every read site and the documents-upload write site, with the
    // DeadRoundNotice component rendered inside the portal shell so the
    // old buyer gets a friendly "this link is no longer active" page.
    // Nulling the token here would defeat that — the layout would render
    // notFound() instead of DeadRoundNotice, which is the inferior UX.
    //
    // Audit-preserved: the old contact + its (now-dead) round attribution
    // stays addressable, which keeps the round-1 history reachable by
    // contact id from internal tooling.
    void oldPurchaserContacts;

    // STEP 5 — create the new BuyerRound.
    const newRound = await ptx.buyerRound.create({
      data: {
        transactionId: tx.id,
        roundNumber: nextRoundNumber,
        status: "active",
        purchasePrice: input.newPurchasePrice ?? tx.purchasePrice,
        purchaserSolicitorFirmId: input.newPurchaserSolicitorFirmId ?? null,
        purchaserSolicitorContactId: input.newPurchaserSolicitorContactId ?? null,
        brokerFirmId: input.newBrokerFirmId ?? null,
        brokerContactId: input.newBrokerContactId ?? null,
      },
    });

    // STEP 6 — reset VM2 / VM7 / VM10–VM20 in place. Each reset row goes to
    // available or locked per the recompute above; completedAt/By/eventDate/
    // summaryText/reconciledAtExchange all clear. We update by row id, found
    // via the file-level scope (vendor rows are buyerRoundId IS NULL).
    const resetRows = await ptx.milestoneCompletion.findMany({
      where: {
        transactionId: tx.id,
        milestoneDefinitionId: { in: resetVmDefIds },
        buyerRoundId: null,
      },
      select: { id: true, milestoneDefinitionId: true },
    });
    for (const row of resetRows) {
      const code = codeById.get(row.milestoneDefinitionId) ?? "";
      const newState = resetStateByCode.get(code) ?? "locked";
      await ptx.milestoneCompletion.update({
        where: { id: row.id },
        data: {
          state: newState,
          completedAt: null,
          completedById: null,
          eventDate: null,
          expectedDate: null,
          summaryText: null,
          reconciledAtExchange: false,
          confirmedByPortal: false,
          outOfOrderCompletion: false,
          notRequiredReason: null,
        },
      });
    }

    // STEP 7 — create the new purchaser Contact, stamped to the new round.
    const draftTransfer = approved?.transfer ?? transfer;
    const newContact = await ptx.contact.create({
      data: {
        propertyTransactionId: tx.id,
        name: input.newBuyer.name,
        ...(draftTransfer?.companyName ? {isBusiness:true,companyName:draftTransfer.companyName}:{}),
        email: input.newBuyer.email ?? null,
        phone: input.newBuyer.phone ?? null,
        roleType: "purchaser",
        portalToken: randomUUID(),
        buyerRoundId: newRound.id,
      },
    });

    if (draftTransfer) await draftTransfer.commit(ptx, newRound.id);

    // STEP 8 — initialize the new round's PMs. Inline createMany scoped to
    // the new round (initializeMilestoneCompletions can't be used here: its
    // unscoped find-then-skip would short-circuit on round-1 PMs and create
    // nothing). Auto-NR codes + initial availability mirror the create flow.
    // Closed-loop chain arc (2026-06-05): the new buyer's purchaseType MAY
    // differ from the previous buyer's (cash buyer replaced a mortgaged
    // buyer, etc.). When supplied via the modal we use the NEW value so the
    // auto-NR set on this round's PMs matches the actual buyer; fallback to
    // tx.purchaseType for backwards-compat with older callers.
    const effectivePurchaseType = input.newPurchaseType ?? tx.purchaseType;
    const autoNrCodes = computeAutoNrCodes(effectivePurchaseType, tx.tenure, tx.hasManagementPack);
    const initialAvailable = new Set<string>();
    for (const def of allDefs.filter((d) => d.side === "purchaser")) {
      if (autoNrCodes.has(def.code)) continue;
      // PM25 ("ready to exchange") has no prerequisites, so the empty-array
      // prereqs.every() below would mark it available immediately. It's an
      // exchange gate: it must stay locked on relist and open only via
      // maybeUnlockExchangeGate once every blocksExchange PM is done. Mirrors
      // the EXCHANGE_GATE_CODES guard in initializeMilestoneCompletions
      // (lib/services/milestones.ts) and the VM18 guard in resetStateFor above.
      // Without this, a relisted file chases the buyer's solicitor to confirm
      // readiness to exchange while the sale is still at searches/enquiries.
      if (EXCHANGE_GATE_CODES_SET.has(def.code)) continue;
      const prereqs = DIRECT_PREREQUISITES[def.code] ?? [];
      // PM12's only prereq is VM9 (cross-side). The post-reset state of VM9
      // is preserved (VM9 is NOT in the reset list), so we read it from the
      // preserved map. Other PM prereqs are purchaser-side, all newly-created
      // → none "complete" yet, so dependent codes stay locked.
      const allSatisfied = prereqs.every((p) => {
        if (autoNrCodes.has(p)) return true;
        if (p.startsWith("VM")) {
          const s = preservedStateByCode.get(p);
          return s === "complete" || s === "not_required";
        }
        return false;
      });
      if (allSatisfied) initialAvailable.add(def.code);
    }
    const now = new Date();
    await ptx.milestoneCompletion.createMany({
      data: allDefs
        // Exclude the retired intermediate enquiry milestones (PM15-19 / VM11-15) on relist, exactly
        // as the canonical initializeMilestoneCompletions does — the enquiries tracker owns everything
        // between raised/received and satisfied, so a relisted file must NOT re-create these inert
        // codes (they are superseded; recreating them is the "retired milestone recreated on init"
        // defect). Vendor-side retired rows are preserved untouched (not in this purchaser createMany).
        .filter((d) => d.side === "purchaser" && !RETIRED_ENQUIRY_CODES.has(d.code))
        .map((def) => {
          const isNr = autoNrCodes.has(def.code);
          const isAvail = initialAvailable.has(def.code);
          const state = isNr ? "not_required" : isAvail ? "available" : "locked";
          return {
            transactionId: tx.id,
            milestoneDefinitionId: def.id,
            state: state as "not_required" | "available" | "locked",
            notRequiredReason: isNr ? "Auto-set at file creation" : null,
            buyerRoundId: newRound.id,
            createdAt: now,
          };
        }),
    });

    // STEP 9 — mirror buyer-side fields onto PropertyTransaction + flip
    // status active + null tx.fallThroughReason / expectedExchangeDate /
    // completionDate. activeBuyerRoundId points at the new round.
    //
    // lastActivityAt bumped to now (Gap 1, 2026-06-04): every other
    // status-changing path bumps it (e.g. the /api/transactions/status
    // route) and downstream hub widgets sort by it. Without the bump,
    // the file's "last activity" stayed at the withdraw timestamp even
    // though we just relisted, mis-ranking it on the SP's queue.
    const updatedPrice = input.newPurchasePrice ?? tx.purchasePrice;
    // Pass 3 B8: default exchange forecast = relist + 12 weeks (the pacing
    // assumption baked into the progress formula). Replaces the previous null
    // write that left the forecast page blank until a milestone update.
    // Pass 3 B6: clear clientEmailsPaused — the toggle reflects a stance on
    // the previous buyer; it should not survive into the new sale. pausedAt /
    // pausedById are kept as historical audit; the boolean is the live flag.
    const forecastExpected = new Date(newRound.createdAt.getTime() + 84 * 86400000);

    // Referral ledger keep/void (referral-ledger arc Phase 4). Runs against the
    // OUTGOING round: keeps an earned buyer-broker fee (real revenue, stays on the
    // archived round), voids an unearned one and the buyer's solicitor referral.
    // Seller + onward referrals are file-level and untouched. Returns which buyer-
    // side fee columns to clear for the incoming buyer (the earned fee, if any, is
    // safe on the kept ledger row). Supersedes Phase 0's "leave broker untouched".
    const referralReset = await applyRelistReferralRules(ptx, outgoingRound.id, tx.id);

    await ptx.propertyTransaction.update({
      where: { id: tx.id },
      data: {
        status: "active",
        activeBuyerRoundId: newRound.id,
        fallThroughReason: null,
        expectedExchangeDate: forecastExpected,
        // Reset the 12-week TARGET too (was previously left at the original
        // submission + 84d, so it went stale against the new buyer). A relist
        // restarts the sale clock, so the SLA target restarts from relist too,
        // matching the expectedExchangeDate reset above. (Resilience audit II.1.)
        twelveWeekTarget: forecastExpected,
        completionDate: null,
        // Clear the manual exchange-date override (audit P2/B2). overridePredictedDate
        // belonged to the PREVIOUS buyer; the portal reads it in preference to
        // expectedExchangeDate, so leaving it set would show the new buyer the old
        // buyer's manual target instead of the fresh relist+12wk forecast. Cleared
        // alongside the other forecast resets. (Relist resets forecasts directly and
        // is not prediction-history-captured — consistent with expectedExchangeDate
        // above, which is also reset here without a history row.)
        overridePredictedDate: null,
        purchasePrice: updatedPrice,
        // Closed-loop chain arc (2026-06-05): the new buyer's purchaseType
        // is the same value used to compute auto-NR codes above. Writing it
        // back ensures the file metadata matches the round's milestone tree.
        purchaseType: effectivePurchaseType,
        purchaserSolicitorFirmId: input.newPurchaserSolicitorFirmId ?? null,
        purchaserSolicitorContactId: input.newPurchaserSolicitorContactId ?? null,
        brokerFirmId: input.newBrokerFirmId ?? null,
        brokerContactId: input.newBrokerContactId ?? null,
        lastActivityAt: new Date(),
        clientEmailsPaused: false,
        // The new buyer must never inherit the previous buyer's communication
        // restrictions or key-date visibility. Preserve seller preferences.
        purchaserEmailsPaused: false,
        purchaserSolicitorEmailsPaused: false,
        purchaserSolicitorEmailsPausedUntil: null,
        buyerBrokerEmailsPaused: false,
        buyerBrokerEmailsPausedUntil: null,
        portalKeyDatesOverridePurchaser: null,
        // Reply-capture address reset (audit MAIL-001). The per-file reply token
        // backs reply+<token>@<domain>, which maps an inbound reply straight onto
        // this file. Kept across a relist, the OLD buyer's solicitor could send a
        // straggling reply (carrying the old Reply-To in its thread) that would
        // file into the NEW buyer's timeline. Clearing it retires the old address;
        // the next send to the new buyer lazily mints a fresh token. Trade-off: a
        // reply to a pre-relist email (incl. the unchanged seller's) is no longer
        // auto-captured - acceptable against cross-buyer contamination.
        replyToken: null,
        // ── Previous-buyer field clears (2026-09-28) ──────────────────────────
        // These file-level columns describe the OUTGOING buyer and were being
        // carried silently into the new sale. Cleared so the new buyer starts
        // from a clean slate.
        //
        // Buyer-entered money/circumstances (portal "Your costs" + SDLT card +
        // funds-sent flag) — a different person's financial data would otherwise
        // pre-fill the new buyer's portal and the internal completion estimate.
        clientDepositGBP: null,
        clientMortgageGBP: null,
        clientFirstTimeBuyer: null,
        clientAdditionalProperty: null,
        clientCompletionFundsSent: null,
        clientOtherFundsSentGBP: null,
        // Surveyor/valuer firm names (shown on PM9/PM6 + portal via a tx-level
        // fallback) belonged to the old buyer's booking.
        bookedSurveyorName: null,
        bookedValuerName: null,
        // The survey level + the surveyor's contact (email/phone) also belonged
        // to the old buyer's booking and surface on the new buyer's PM9 (agent +
        // portal) if left — clear them too (audit 2026, critique #296 bleed).
        surveyLevel: null,
        bookedSurveyorEmail: null,
        bookedSurveyorPhone: null,
        // Buyer intro-call "done" — only the PURCHASER side (the seller's intro
        // carries over, so introCallVendorCompletedAt is left intact). Without
        // this the new buyer's "start intro call" prompt is suppressed even as
        // a fresh intro email goes out to them. The legacy either-side aggregate
        // self-corrects on the next intro action.
        introCallPurchaserCompletedAt: null,
        introCallPurchaserCompletedById: null,
        introCallPurchaserNotes: null,
        introCallPurchaserNotesAt: null,
        // The old buyer's WhatsApp group link is cleared so the incoming buyer
        // isn't invited into the previous buyer's group. The SELLER's group
        // link is left intact. The seller is unchanged across a relist. (The
        // legacy single-link column is cleared too.)
        whatsappGroupInviteUrl: null,
        whatsappBuyerGroupUrl: null,
        // Enquiries auto-chase pause reflected a stance on the old buyer's file.
        enquiryChasePaused: false,
        // Buyer-broker fee columns reset for the incoming buyer (referral-ledger
        // arc Phase 4, superseding Phase 0's preserve). This is now SAFE because
        // an earned fee has already been kept on the outgoing round's ledger row
        // by applyRelistReferralRules above — the money isn't lost, it's just no
        // longer on the live file's current-buyer columns. The broker FIRM columns
        // are already set to the incoming buyer's choice higher up. Onward broker
        // (the seller's) is file-level and left alone.
        brokerReferralFee: null,
        brokerReferralFeeReceived: false,
        purchaserBrokerReferral: false,
        // Buyer's SOLICITOR referral columns reset only when the file's referral
        // was the buyer's solicitor (a seller-side referral carries across).
        ...(referralReset.resetSolicitorColumns
          ? { referredFirmId: null, referralFee: null, referralFeeReceived: false }
          : {}),
        // Send the file back for assignment on relist (Ellis, 2026-09-27):
        // clear the SP assignment so an outsourced file re-enters the hub
        // "needs assigning" card and someone must action it. A fresh buyer
        // shouldn't silently ride on the old assignment and risk getting lost.
        // (Self-managed files carry no SP assignment, so this is a no-op there.)
        assignedUserId: null,
        assignedAt: null,
      },
    });

    // STEP 10 — PriceHistory row stamped to the new round if the price
    // changed. Mirrors savePriceAction.
    if (input.newPurchasePrice != null && input.newPurchasePrice !== tx.purchasePrice) {
      await ptx.priceHistory.create({
        data: {
          transactionId: tx.id,
          oldPrice: tx.purchasePrice,
          newPrice: input.newPurchasePrice,
          changedById: session.userId,
          buyerRoundId: newRound.id,
        },
      });
    }

    // STEP 11 — cancellation sweeps. THREE keys, run in series, all
    // updateMany updates with status="pending" filters so the writes are
    // idempotent and re-runs are safe.
    //
    // KEY 1 — round-keyed (the bread-and-butter): every pending ChaseTask
    // attributed to the outgoing round, regardless of target code. Catches
    // every buyer-side chase whose write site stamped buyerRoundId correctly.
    const cancelledKey1 = await ptx.chaseTask.updateMany({
      where: {
        transactionId: tx.id,
        buyerRoundId: outgoingRound.id,
        status: "pending",
      },
      data: { status: "cancelled" },
    });
    // KEY 2 — VM-code-keyed (vendor reset codes): VM rows are file-level
    // (buyerRoundId IS NULL by design). Cancel any reset-VM-anchored chase
    // so the engine recomputes against post-reset state.
    const cancelledKey2 = await ptx.chaseTask.updateMany({
      where: {
        transactionId: tx.id,
        buyerRoundId: null,
        status: "pending",
        reminderLog: {
          reminderRule: { targetMilestoneCode: { in: RELIST_RESET_VM_CODES } },
        },
      },
      data: { status: "cancelled" },
    });
    // KEY 3 — DEFENCE-IN-DEPTH: PM-code-keyed, regardless of buyerRoundId
    // stamp. Inside this $transaction the new round's PMs do not exist
    // yet (STEP 8 runs after STEP 11), and chase rebuild is fire-and-forget
    // AFTER commit — so every pending PM-targeted ChaseTask on the file
    // RIGHT NOW belongs to a previous buyer by definition. This sweep
    // catches engine-created rows that were written with buyerRoundId=NULL
    // by older code (pre-4c-followup) — without it, those rows survive
    // every relist sweep keyed on the stamp and can fire about a dead
    // buyer on a subsequent round.
    //
    // Also catches unstamped rows from any future write-site regression:
    // the cancellation is correct for ANY pending PM-targeted task at
    // this moment in the $transaction, no matter how it was written.
    const cancelledKey3 = await ptx.chaseTask.updateMany({
      where: {
        transactionId: tx.id,
        status: "pending",
        reminderLog: {
          reminderRule: { targetMilestoneCode: { startsWith: "PM" } },
        },
      },
      data: { status: "cancelled" },
    });
    // Parallel sweep on ReminderLog rows themselves: any "active" PM-targeted
    // log belongs to the outgoing buyer. Cancel so the engine's re-evaluation
    // (post-commit) can create fresh round-N+1 logs without colliding with
    // stale ones via the findFirst({status:"active"}) check.
    //
    // SEMANTIC ALIGNMENT (Phase-2 PR 1, Ellis-locked 2026-06-05): pre-2026-06-05
    // this used status="inactive", statusReason="Buyer round archived on relist".
    // Aligned to the plan's locked semantics: status="cancelled",
    // statusReason="sale fell through". Ships pre-launch — after prod has data
    // this rename would require a migration.
    const cancelledLogsResult = await ptx.reminderLog.updateMany({
      where: {
        transactionId: tx.id,
        status: "active",
        reminderRule: { targetMilestoneCode: { startsWith: "PM" } },
      },
      data: { status: "cancelled", statusReason: "sale fell through" },
    });

    // Same for the reset SELLER-side (VM) steps: they re-anchor to the relist,
    // so their old active logs (dated on the original sale) must be cancelled and
    // recreated fresh by the post-commit re-evaluation. Without this a reset VM
    // step (e.g. VM7 draft contract pack) surfaced on the reminders list "~100
    // days overdue" from the first sale. Carried-over VMs (VM1/3-6/8-9) aren't in
    // the reset set, so their logs are left alone.
    await ptx.reminderLog.updateMany({
      where: {
        transactionId: tx.id,
        status: "active",
        reminderRule: { targetMilestoneCode: { in: [...RELIST_RESET_VM_CODES] } },
      },
      data: { status: "cancelled", statusReason: "sale fell through" },
    });

    // Solicitor-chase state reset (2026-09-28). SolicitorChaseState is keyed by
    // (transactionId, side, milestoneCode) with NO round attribution, so the
    // old buyer's rows survive relist untouched. That silently breaks the new
    // buyer's solicitor chasing: a resolved/capped row means their solicitor is
    // never chased for that step, and a mid-cadence row chases immediately from
    // the old sale's clock (or falsely escalates "solicitor not responding").
    // DELETE rather than cancel: an absent row is exactly the engine's "fresh,
    // never chased" path, whereas status="cancelled" would be skipped forever.
    // Purchaser rows (new buyer entirely) + vendor rows for the reset-VM codes
    // (which re-anchor per buyer, e.g. VM7); carried-over vendor steps stay.
    await ptx.solicitorChaseState.deleteMany({
      where: {
        transactionId: tx.id,
        OR: [
          { side: "purchaser" },
          { side: "vendor", milestoneCode: { in: [...RELIST_RESET_VM_CODES] } },
        ],
      },
    });

    // Client-chase state reset (2026-09-30 relist audit). ClientChaseState was
    // NEVER cleared on relist — the previous buyer's rows (active, and in
    // particular ESCALATED, which the withdraw-time cancel skipped) survived and
    // leaked into the new round: the escalation pass re-handed them to the agent,
    // and the hub/work-queue/chase-timeline surfaced the old buyer's chase
    // history. Mirror the SolicitorChaseState reset above. DELETE rather than
    // cancel: an absent row is the engine's "fresh, never chased" path, whereas
    // a "cancelled" row on a carried-over vendor contact would be skipped
    // forever (the same contactId is reused across rounds for vendor steps).
    // ClientChaseState has no `side` column, so scope by code: all purchaser
    // (PM*) rows belong to previous buyers at this point in the transaction (the
    // new round's chases are rebuilt post-commit), plus the reset vendor codes.
    await ptx.clientChaseState.deleteMany({
      where: {
        transactionId: tx.id,
        OR: [
          { milestoneCode: { startsWith: "PM" } },
          { milestoneCode: { in: [...RELIST_RESET_VM_CODES] } },
        ],
      },
    });

    // The OLD buyer's "move info" (mortgage-offer expiry, funds, notice dates,
    // their own broker, removal company) is file-level with NO round stamp, so
    // without this it surfaces on the NEW buyer's portal "Your move" card + the
    // agent Overview + the mortgage-offer-expiry reminder (audit 2026, live PII
    // leak). The vendor-side row is the unchanged seller, so it carries over.
    await ptx.clientMoveInfo.deleteMany({ where: { transactionId: tx.id, side: "purchaser" } });
    // Advisor-chase state + broker notifications for the buyer side are the same
    // no-round-stamp pattern as the solicitor/client chase states cleared above.
    // The engines behind them aren't live yet, but reset now so a future buyer
    // never inherits the old buyer's advisor cadence / notification bell.
    await ptx.advisorChaseState.deleteMany({ where: { transactionId: tx.id, side: "purchaser" } });
    await ptx.brokerNotification.deleteMany({ where: { transactionId: tx.id, side: "purchaser" } });

    // Solicitor-targeted chase edits (ChaseEmailOverride) reset (2026-09-28).
    // Client overrides are contact-keyed so a new buyer's new contact starts
    // fresh, but solicitor-side overrides are keyed sol:<side> and survive. A
    // skip/body edit left on a purchaser-side (or reset-VM) solicitor chase
    // would leak into the new buyer's chases. Clear those keys.
    await ptx.chaseEmailOverride.deleteMany({
      where: {
        transactionId: tx.id,
        OR: [
          { targetKey: "sol:purchaser" },
          {
            targetKey: "sol:vendor",
            milestoneCode: { in: [...RELIST_RESET_VM_CODES] },
          },
        ],
      },
    });

    // Old buyer's still-open surveyor/broker quote requests → expired
    // (2026-09-28). Raised for the previous buyer's sale; leaving them open
    // keeps a dead request on the Command Centre quote board. Only "pending"
    // is touched — "booked"/"won" represent a referral that actually happened
    // (real fee state), so those are left intact regardless of the fall-through.
    await ptx.quoteRequest.updateMany({
      where: {
        transactionId: tx.id,
        status: "pending",
      },
      data: { status: "expired", statusReason: "sale fell through" },
    });

    // Enquiry loops belong to the OUTGOING buyer. The withdraw path closes them
    // on status change (changeStatusAction, the "withdrawn || completed" branch);
    // an on_hold-origin relist never closes them, which would leak buyer A's
    // enquiry clock into buyer B's sale (premature escalation to the owner + a
    // nudge to the new buyer on the old timeline). Close them here for BOTH
    // origins — a relist starts a brand-new buyer whose enquiry loop hasn't begun.
    await ptx.enquiryTracker.updateMany({
      where: { transactionId: tx.id, closedAt: null },
      data: { closedAt: new Date() },
    });
    await ptx.enquiryRaiseChase.updateMany({
      where: { transactionId: tx.id, closedAt: null },
      data: { closedAt: new Date() },
    });

    // GAP-1 closure (Phase-2 PR 1, Ellis-locked: "if unsure: close"). Close
    // any open TransactionHoldPeriod rows at relist time, belt-and-braces
    // beyond the withdraw-side closure that changeStatusAction now does.
    // Idempotent via where endedAt IS NULL — a no-op if the withdraw step
    // already closed them.
    const holdsClosedResult = await ptx.transactionHoldPeriod.updateMany({
      where: { transactionId: tx.id, endedAt: null },
      data: { endedAt: new Date(), endedById: session.userId },
    });

    // STEP 12a — clear chainLink.withdrawalStatus if set. Closed-loop arc
    // (2026-06-05): the BUYER_FOUND cascade fires post-commit; the orphan
    // detachment from withdraw stays as-is (their split chain has its own
    // life now). We're only reactivating OUR link.
    if (tx.chainLinkId) {
      await ptx.chainLink.update({
        where: { id: tx.chainLinkId },
        data: { withdrawalStatus: null, withdrawalRespondedAt: null },
      });
    }

    // on_hold-origin relist: the old buyer's related sale (everything BELOW us)
    // was never cut loose when the file was paused — only the withdraw path does
    // that at withdraw time. Detach it now (DOWNWARD = below = the old buyer's
    // chain) so the slot directly below is free for the NEW buyer's related sale
    // in STEP 12b, and the old downstream chain lives on as its own. Withdrawn
    // files already did this at withdraw time, so they're skipped. Atomic via ptx
    // (the CHAIN_DETACHED email to the old downstream drains post-commit). The
    // seller's onward purchase ABOVE us is never touched. (Chain parity fix 2026.)
    let onHoldDetachNotified = false;
    if (wasOnHold && tx.chainLinkId) {
      const split = await splitChainAtBoundary(
        {
          ...(review?.holdNotifications ? { holdNotifications: true } : {}),
          withdrawingLinkId: tx.chainLinkId,
          orphanDirection: "DOWNWARD",
          agencyId: tx.agencyId,
          withdrawingTransactionId: tx.id,
        },
        ptx,
      );
      onHoldDetachNotified = split.kind === "split" && split.notifiedRecipientLinkId != null;
    }

    // STEP 12b — closed-loop chain arc (2026-06-05): handle the new buyer's
    // onward sale per the modal's required radio step. Four paths:
    //   none     — first-time / cash buyer; chain ends below us; flag false
    //   internal — another SP agent's email; stub link at pos K+1 (below) + invite
    //   external — external agency stub; stub link at pos K+1 (below) + invite
    //   unknown  — chainSetupPending=true; hub prompt surfaces until cleared
    //   (skipped) — modal didn't render the section (file not in a chain);
    //               nothing to do.
    let onwardStubLinkId: string | null = null;
    let onwardInviteTargetEmail: string | null = null;
    if (tx.chainLinkId && input.onwardSale) {
      const onward = input.onwardSale;
      const ourLink = await ptx.chainLink.findUnique({
        where: { id: tx.chainLinkId },
        select: { chainId: true, position: true },
      });
      if (ourLink) {
        if (onward.kind === "unknown") {
          await ptx.propertyTransaction.update({
            where: { id: tx.id },
            data: { chainSetupPending: true },
          });
        } else if (onward.kind === "related") {
          // The new buyer's RELATED SALE sits BELOW us = position + 1 (above, at
          // position - 1, is the seller's onward purchase, which we never touch).
          // The slot below is free because the old buyer's related chain was just
          // detached (at withdraw time for a fallen-through file, or directly
          // above for an on_hold one). Belt-and-braces: check for any pre-existing
          // link there before inserting (defensive against a rare concurrent-
          // relist race — last write loses the slot, but the chain stays
          // consistent). (Chain parity fix 2026: this was wrongly position - 1,
          // which attached the related sale on the SELLER side and, for a
          // mid-chain sale, collided with the real onward and silently skipped.)
          const collision = await ptx.chainLink.findFirst({
            where: { chainId: ourLink.chainId, position: ourLink.position + 1 },
            select: { id: true },
          });
          if (!collision) {
            // onward-address fix 2026-12-04: the related sale now carries a real
            // address, so the node is never blank. The invite only goes out when an
            // agent email is supplied; without one it's a known-address stub the
            // agent can be invited to later (same as any chain node).
            const agentEmail = onward.stubAgentEmail?.trim().toLowerCase() || null;
            const stub = await ptx.chainLink.create({
              data: {
                chainId: ourLink.chainId,
                position: ourLink.position + 1,
                createdByUserId: session.userId,
                stubPropertyAddress: normaliseAddressString(onward.stubPropertyAddress.trim()),
                stubAgencyName: onward.stubAgencyName.trim() || null,
                stubAgentName: onward.stubAgentName?.trim() || null,
                stubAgentEmail: agentEmail,
                stubAgentPhone: onward.stubAgentPhone?.trim() || null,
                inviteStatus: "NOT_SENT",
              },
              select: { id: true },
            });
            onwardStubLinkId = stub.id;
            onwardInviteTargetEmail = agentEmail; // null → no invite; the stub still lands with its address
          }
        }
        // onward.kind === "none" → no-op (chain ends here; the existing
        // walker behaviour treats no-link-below as the same as a stub
        // with no claim).
      }
    }

    // STEP 13 — internal note.
    await ptx.outboundMessage.create({
      data: {
        transactionId: tx.id,
        type: "internal_note",
        contactIds: [newContact.id],
        content: `Sale restarted with a new buyer, ${input.newBuyer.name} (round ${nextRoundNumber}).${tx.fallThroughReason ? ` Previous buyer withdrew: ${tx.fallThroughReason}.` : ""}`,
        createdById: session.userId,
        buyerRoundId: newRound.id,
      },
    });

    // The browser has its own post-commit receipt flow. A reviewed transfer
    // records the selected steps in this transaction, before a later buyer
    // can take over. Any failed receipt rolls back the approval and draft too.
    if (approved) {
      for (const code of approved.transfer.receiptCodes) {
        const def = await ptx.milestoneDefinition.findUnique({ where: { code }, select: { id: true } });
        if (!def) throw new Error("Missing receipt step");
        await completeMilestone({
          transactionId: tx.id, milestoneDefinitionId: def.id,
          confirmer: { kind: "user", id: session.userId, name: session.userName || "" },
          skipSystemSideEffects: true, decisionApprovalRef: approved.approvalRef,
        }, ptx);
      }
    }
    return {
      newRoundId: newRound.id,
      newContactId: newContact.id,
      // Phase-2 PR 1: carry the cancellation counts out so the post-commit
      // event metadata can include them. Used only for the audit row at
      // the recordEvent call below — no behavioural consumer.
      cancellation: {
        cancelledChaseRoundKeyed: cancelledKey1.count,
        cancelledChaseVmKeyed: cancelledKey2.count,
        cancelledChasePmDefence: cancelledKey3.count,
        cancelledLogs: cancelledLogsResult.count,
        holdsClosed: holdsClosedResult.count,
      },
      // Closed-loop chain arc (2026-06-05): carry the new onward stub
      // link (if created) out so the post-commit BUYER_FOUND + invite
      // send paths can reference it without re-querying.
      onwardStubLinkId,
      onwardInviteTargetEmail,
      // on_hold detach created a CHAIN_DETACHED row for the old downstream; fire
      // its email post-commit (parity with the withdraw-time detach email).
      onHoldDetachNotified,
    };
  }, {
    // Relist does a lot in one atomic step (reset every milestone, recreate the
    // new buyer's steps, chain ops, notes, cancellations). Prisma's default 5s
    // interactive-transaction limit is too tight — it trips on a big file, and
    // reliably trips in local dev where every query pays cross-network latency
    // to the remote DB. Give it real headroom; prod finishes in well under this.
    timeout: 20_000,
    maxWait: 10_000,
  });

  // ───── Post-commit reminder re-evaluation ──────────────────────────────
  // Rebuilds round-N+1 buyer-side schedule AND any vendor reminders whose
  // anchor was a reset VM code.
  //
  // 2026-07-13 fix (Chunk 1b): was fire-and-forget. Between commit and
  // this call finishing there was a window where the file's PM logs were
  // cancelled but round-N+1's fresh logs didn't yet exist - if the
  // reminder engine cron happened to scan during that window the file
  // could receive a rogue chase against the old buyer OR miss the
  // switchover entirely. Now awaited so the action doesn't return until
  // the switchover is complete. Failure here is logged but doesn't fail
  // the relist itself (the transaction has already committed and the
  // next scheduled cron run will self-heal).
  try {
    await evaluateTransactionReminders(tx.id);
  } catch (err) {
    console.error("[relist] reminder re-evaluation failed", err);
  }

  // One-off seller-facing update explaining the relist (Fix 4, 2026-09-12).
  // When a sale is relisted the seller's progress is reset back to the draft
  // contract pack stage (their own completed onboarding steps are preserved).
  // Without a note, the seller would just see their progress ring drop with no
  // explanation. Post a single visibleToClient update to the seller's portal
  // feed, attributed to the agency (no email — portal only). Two variants: one
  // when the draft contract pack had actually been issued before (progress
  // genuinely moved back), and a gentler one when it hadn't (little visible
  // change). Best-effort — a failure here must not fail the relist.
  try {
    const draftPackWasIssued =
      vendorMilestoneSnapshot.find((r) => r.code === "VM7")?.state === "complete";
    const addr = tx.propertyAddress;
    const relistSellerUpdate = draftPackWasIssued
      ? `A new buyer has been agreed for ${addr}. As the previous sale didn't go ahead, your progress has moved back to the draft contract pack stage while your solicitor prepares this for the new buyer.\n\n` +
        `Everything you've already completed still stands, including instructing your solicitor, completing your ID checks and returning your property information forms, so you won't need to do any of those again.\n\n` +
        `We'll keep you updated as the sale with your new buyer moves forward.`
      : `A new buyer has been agreed for ${addr}. We've updated the sale with the new buyer's details, and everything you've completed so far still stands.\n\n` +
        `There's nothing you need to redo. Your sale will continue from its current stage, and we'll keep you updated as things move forward with the new buyer.`;

    const vendorContacts = await prisma.contact.findMany({
      where: { propertyTransactionId: tx.id, roleType: "vendor", portalEligible: true },
      select: { id: true },
    });
    if (vendorContacts.length > 0) {
      await prisma.outboundMessage.create({
        data: {
          agencyId: tx.agencyId,
          transactionId: tx.id,
          channel: "in_app",
          purpose: "notification",
          status: "sent",
          type: "outbound",
          contactIds: vendorContacts.map((c) => c.id),
          visibleToClient: true,
          isAutomated: true,
          createdById: session.userId,
          content: relistSellerUpdate,
        },
      });
    }
  } catch (err) {
    console.error("[relist] seller relist-update post failed", err);
  }

  // STEP 12c — closed-loop chain arc (2026-06-05): BUYER_FOUND cascade
  // upward + chain-invite if the relist modal collected an onward agent.
  //
  // BUYER_FOUND walks the same upward path as the original LOST_BUYER,
  // sending per-response variant copy. Silent for WITHDRAW + BREAK_CHAIN
  // responders (per Ellis-lock 2026-06-05); fires for everyone else.
  //
  // Chain invite uses the existing sendChainInvite helper that powers
  // the chain-build flow, so external agents land in the same accept-
  // or-decline pipeline they would from a manual chain build. Internal
  // SP agents receive the same invite email — they accept via the
  // existing token flow and one of their files links to position K-1.
  if (!review?.holdNotifications && tx.chainLinkId) {
    void cascadeChainBuyerFound(tx.chainLinkId).catch((err) => {
      console.error("[relist] BUYER_FOUND cascade failed", err);
    });
  }
  // on_hold origin: the DOWNWARD detach above created a CHAIN_DETACHED row inside
  // the transaction (ptx suppresses its own email fire), so drain it now - parity
  // with the withdraw-time detach, which fires the same email.
  if (!review?.holdNotifications && result.onHoldDetachNotified) {
    void fireChainCascadeNotifications().catch((err) => {
      console.error("[relist] on_hold chain-detach notification drain failed", err);
    });
  }
  if (!review?.holdNotifications && result.onwardStubLinkId && result.onwardInviteTargetEmail) {
    const inviteLinkId = result.onwardStubLinkId;
    void (async () => {
      try {
        const stubLink = await prisma.chainLink.findUnique({
          where: { id: inviteLinkId },
          select: {
            id: true,
            stubAgentEmail: true,
            stubAgentName: true,
            stubPropertyAddress: true,
            stubAgencyName: true,
            inviteStatus: true,
            inviteResendCount: true,
            chain: {
              select: {
                createdByUserId: true,
                links: {
                  select: {
                    position: true,
                    transactionId: true,
                    transaction: { select: { propertyAddress: true } },
                    stubPropertyAddress: true,
                  },
                  orderBy: { position: "asc" },
                },
              },
            },
          },
        });
        if (stubLink && stubLink.stubAgentEmail) {
          await sendChainInvite({
            link: stubLink,
            sentByUserId: session.userId,
            sentByName: session.userName,
          });
        }
      } catch (err) {
        console.error("[relist] onward chain invite failed", err);
      }
    })();
  }

  // Intro email to the new buyer — outsourced only. The orchestrator's
  // per-contact outsourceIntroSentAt dedup means the vendor (already
  // stamped at round 1) gets skipped; only the new buyer receives.
  if (!review?.holdNotifications && tx.serviceType === "outsourced") {
    const { sendOutsourceIntroForTransaction } = await import("@/lib/emails/send-outsource-intro");
    void sendOutsourceIntroForTransaction(tx.id, session.userId).catch((err) => {
      console.error("[relist] outsource intro send failed", err);
    });
  }

  // Bell + push to the existing file owner (continuity policy — see
  // banner comment at the top of the action). The intro email above
  // promises the new buyer a call within two working days; this bell
  // is what makes the email's promise keepable. LOCKED COPY — the
  // helpers carry the verbatim string from Ellis's voice pass.
  //
  // Recipient resolution:
  //   - outsourced files: assignedUserId (the SP). NULL = withdrawn
  //     before SP claim; skip gracefully (the file is in the unassigned
  //     queue already).
  //   - self-managed:     agentUserId. Should always be set; if not,
  //     skip silently rather than crash the post-commit chain.
  const recipientUserId = tx.serviceType === "outsourced"
    ? tx.assignedUserId
    : tx.agentUserId;
  if (recipientUserId) {
    void (async () => {
      try {
        const { notifyTransactionRelisted } = await import("@/lib/services/notifications");
        await notifyTransactionRelisted({
          userId: recipientUserId,
          transactionId: tx.id,
          propertyAddress: tx.propertyAddress,
          newBuyerName: input.newBuyer.name,
          newRoundNumber: nextRoundNumber,
        });
      } catch (err) {
        console.error("[relist] bell notification failed", err);
      }
    })();
    if (!review?.holdNotifications) void (async () => {
      try {
        const { pushTransactionRelisted } = await import("@/lib/agent/push-events");
        await pushTransactionRelisted({
          recipientUserId,
          transactionId: tx.id,
          propertyAddress: tx.propertyAddress,
          newBuyerName: input.newBuyer.name,
          newRoundNumber: nextRoundNumber,
        });
      } catch (err) {
        console.error("[relist] web push failed", err);
      }
    })();
  }

  // Command Centre event log. Re-uses transaction_status_changed (withdrawn
  // → active) with a relisted=true marker rather than introducing a new
  // EventType enum value — keeps commit 6 schema-free. A dedicated
  // transaction_relisted event can be added later if Command Centre views
  // want to distinguish relist from a manual withdrawn→active flip.
  await recordEvent({
    type: "transaction_status_changed",
    agencyId: session.agencyId || undefined,
    userId: session.userId,
    entityType: "PropertyTransaction",
    entityId: tx.id,
    metadata: {
      from: "withdrawn",
      to: "active",
      relisted: true,
      previousRoundId: outgoingRound.id,
      newRoundId: result.newRoundId,
      newRoundNumber: nextRoundNumber,
      newBuyerName: input.newBuyer.name,
      priceChanged: input.newPurchasePrice != null && input.newPurchasePrice !== tx.purchasePrice,
      // Phase-2 PR 1: cancellation summary, mirrored shape to the withdraw
      // event metadata above so audit consumers can read both paths
      // uniformly. hookPoint discriminator lets the field tell whether the
      // cancellation actually caught anything at this hook (the withdraw
      // step usually catches first; this relist step is idempotent
      // belt-and-braces and typically reports counts of 0).
      cancellation: {
        hookPoint: "relist" as const,
        reason: "sale fell through",
        buyerRoundId: outgoingRound.id,
        cancelledChaseRoundKeyed: result.cancellation.cancelledChaseRoundKeyed,
        cancelledChaseVmKeyed: result.cancellation.cancelledChaseVmKeyed,
        cancelledChasePmDefence: result.cancellation.cancelledChasePmDefence,
        cancelledLogs: result.cancellation.cancelledLogs,
        holdsClosed: result.cancellation.holdsClosed,
      },
    },
  });

  // revalidatePath is only valid inside a request render context. Guard
  // for invocation from non-request callers (the staging rehearsal harness)
  // where the static generation store is absent.
  try {
    revalidatePath(`/agent/transactions/${tx.id}`);
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("static generation store")) throw err;
  }
  if (transfer) {
    const {clearUndo} = await import("@/lib/sale-intake/transfers");
    await clearUndo(transfer.row);
    if (transfer.receiptCodes.length) {
      try {
        const defs = await prisma.milestoneDefinition.findMany({where:{code:{in:transfer.receiptCodes}},select:{id:true}});
        for (const def of defs) await completeMilestone({transactionId:tx.id,milestoneDefinitionId:def.id,confirmer:{kind:"user",id:session.userId,name:session.userName||""}});
        if (defs.length !== transfer.receiptCodes.length) throw new Error("Missing receipt step");
      } catch {
        return {newRoundId:result.newRoundId,newContactId:result.newContactId,newRoundNumber:nextRoundNumber,receiptFailed:true};
      }
    }
  }
  return { newRoundId: result.newRoundId, newContactId: result.newContactId, newRoundNumber: nextRoundNumber };
}

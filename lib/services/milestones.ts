// lib/services/milestones.ts

import { prisma } from "@/lib/prisma";
import { hasOpenBlockingCheckpoints } from "@/lib/checkpoints/blocking";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { enqueueChainMilestoneNotifications, maybeEnqueueCelebration } from "@/lib/email/chainNotifications";
import { cancelQueuedEmailsForReversedMilestones } from "@/lib/email/outboundQueue";
import { generateSummaryText, resolveTemplateTokens } from "@/lib/services/summary";
import { solicitorConfirmationSentence, advisorConfirmationSentence, confirmationSentence } from "@/lib/updates-copy";
import { autoCompleteRemindersForMilestone, evaluateTransactionReminders } from "@/lib/services/reminders";
import { touchLastActivity } from "@/lib/services/activity";
import { cascadeOnwardExchange } from "@/lib/services/onward";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { maybeStampExchange } from "@/lib/services/billing-trigger";
import { EXCHANGE_CODES } from "@/lib/services/billing-trigger";
import { reverseExchangeOperational, raiseExchangeReversalAdjustment, describeExchangeReversalBilling, type ExchangeReversalDisclosure } from "@/lib/services/billing-adjustment";

// D-8.5: completion must be reversed before exchange can be reversed on a completed file. Enforced in
// the canonical reversal services so UI and MCP behave identically. Throws REVERSE_COMPLETION_FIRST.
const COMPLETION_CODES_D85 = new Set(["VM20", "PM27"]);
// D-8: a user-initiated EXCHANGE reversal must carry a meaningful reason (recorded on the billing
// adjustment request + audit). Enforced server-side in the canonical reversal entry points so UI, MCP
// and the action all obey it — NEVER substitute a default reason for a user-initiated exchange reversal.
export function assertExchangeReversalReason(reversingCodes: string[], reason: string | undefined | null): void {
  if (reversingCodes.some((c) => EXCHANGE_CODES.has(c)) && !(reason && reason.trim())) {
    throw Object.assign(new Error("EXCHANGE_REVERSAL_REASON_REQUIRED"), { userMessage: "A meaningful reason is required to reverse exchange. It is recorded on the billing adjustment request sent to TSP." });
  }
}

// Exported so the MCP reversal PREVIEWS enforce the SAME D-8.5 safeguard before minting an approval
// (not only at execution) — pass the directly-reversed codes (target + bilateral partner), matching the
// execution call sites exactly. Throws REVERSE_COMPLETION_FIRST (with userMessage) when an exchange code
// is being reversed while a completion milestone (VM20/PM27) is still complete.
export async function assertCompletionReversedBeforeExchange(
  db: typeof prisma | Prisma.TransactionClient,
  transactionId: string,
  reversingCodes: string[],
): Promise<void> {
  if (!reversingCodes.some((c) => EXCHANGE_CODES.has(c))) return;
  const done = await db.milestoneCompletion.findFirst({
    where: {
      transactionId,
      state: "complete",
      milestoneDefinition: { code: { in: ["VM20", "PM27"] } },
    },
    select: { milestoneDefinition: { select: { code: true } } },
  });
  if (done) {
    throw Object.assign(
      new Error("REVERSE_COMPLETION_FIRST"),
      { userMessage: "Completion is recorded on this sale. Reverse completion first, then reverse exchange." },
    );
  }
  void COMPLETION_CODES_D85;
}
import { recordEvent } from "@/lib/command/events/write";
import { recordAvailabilityTransition, type AvailabilityCause } from "@/lib/services/milestone-availability-history";
import { computeReconcileUnlocks } from "@/lib/milestones/reconcile";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { applyMilestoneTransition, type MilestoneMechanism, type MilestoneDecisionContext, type MilestoneAuthorityState } from "@/lib/services/milestone-transition";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { flipReferralEarnedForMilestone, unflipReferralEarnedForMilestone } from "@/lib/services/referrals";
import type { MilestoneScope } from "@/lib/services/milestone-scope";
import type { Prisma, MilestoneSide, MilestoneDefinition, MilestoneCompletion, Tenure, PurchaseType, PrismaClient } from "@prisma/client";

// Internal helper: fetch the transaction's active round id and build a
// forRound(activeBuyerRoundId, transactionId) scope. Used by every read
// site in this file so the round-scoping pattern is identical
// everywhere. Caller passes the same db handle (prisma or a
// TransactionClient) it's about to read MilestoneCompletion with — so
// the activeBuyerRoundId fetch sees the same tx-snapshot as the
// MilestoneCompletion read that follows.
async function getActiveRoundScope(
  db: Prisma.TransactionClient | typeof prisma,
  transactionId: string,
): Promise<MilestoneScope> {
  const row = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true },
  });
  return forRound(row?.activeBuyerRoundId ?? null, transactionId);
}

/**
 * Flip a transaction to "completed" once BOTH completion milestones (VM20 +
 * PM27) are confirmed on the active round.
 *
 * THE single source of truth for completion auto-flip. Historically this
 * logic lived inline in confirmMilestoneAction only, so completions confirmed
 * through any other path (the /api/milestones route, exchange reconciliation,
 * chase-task "Done", reconcile-claim, portal self-confirm) wrote VM20/PM27 as
 * complete but left the file stuck on status="active". Every completion entry
 * point now calls this, and the nightly completion-safety-net cron calls it
 * across all live files, so a finished sale can never silently sit in the
 * active list regardless of how it was confirmed.
 *
 * Idempotent + defensive by design:
 *   - only flips from "active" (withdrawn is terminal; on_hold is a deliberate
 *     pause the agent must lift first; already-completed is a no-op)
 *   - requires BOTH sides complete on the active round (same gate the manual
 *     StatusControl uses)
 *   - never throws — a flip failure must never break the caller that triggered
 *     it (the milestone confirm itself has already succeeded)
 *
 * @param opts.actorUserId  the confirming user, when there is one. Drives the
 *   on-file activity note (skipped for the unattended cron) and the event
 *   trigger label ("milestone_auto_completion" vs "completion_safety_net").
 * @returns true if it flipped the status this call, false otherwise.
 */
export async function maybeAutoCompleteTransaction(
  transactionId: string,
  opts?: { actorUserId?: string | null },
): Promise<boolean> {
  try {
    const tx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { id: true, status: true, activeBuyerRoundId: true, agencyId: true },
    });
    if (!tx || tx.status !== "active") return false;

    const scope = forRound(tx.activeBuyerRoundId ?? null, transactionId);
    const completionDefs = await prisma.milestoneDefinition.findMany({
      where: { code: { in: ["VM20", "PM27"] } },
      select: { id: true, code: true },
    });
    const completed = await prisma.milestoneCompletion.findMany({
      where: {
        transactionId,
        milestoneDefinitionId: { in: completionDefs.map((d) => d.id) },
        state: "complete",
        ...milestoneScopeWhere(scope),
      },
      select: { milestoneDefinitionId: true },
    });
    const done = new Set(completed.map((c) => c.milestoneDefinitionId));
    const vm20 = completionDefs.find((d) => d.code === "VM20");
    const pm27 = completionDefs.find((d) => d.code === "PM27");
    const bothComplete = !!(vm20 && pm27 && done.has(vm20.id) && done.has(pm27.id));
    if (!bothComplete) return false;

    await prisma.propertyTransaction.update({
      where: { id: transactionId },
      data: { status: "completed" },
    });

    // Activity-feed line, voice-passed against docs/reference/VOICE.md. Only
    // when a real user triggered it — the cron has no author.
    if (opts?.actorUserId) {
      await prisma.outboundMessage.create({
        data: {
          transactionId,
          type: "internal_note",
          contactIds: [],
          content: "Sale completed. Completion confirmed on both sides.",
          createdById: opts.actorUserId,
        },
      });
    }

    // Command Centre event log — trigger metadata distinguishes the confirm
    // paths from the safety-net sweep.
    await recordEvent({
      type: "transaction_status_changed",
      agencyId: tx.agencyId || undefined,
      userId: opts?.actorUserId || undefined,
      entityType: "PropertyTransaction",
      entityId: transactionId,
      metadata: {
        from: "active",
        to: "completed",
        trigger: opts?.actorUserId ? "milestone_auto_completion" : "completion_safety_net",
      },
    });

    return true;
  } catch (err) {
    console.error("[maybeAutoCompleteTransaction] flip failed:", transactionId, err);
    return false;
  }
}

/**
 * Inverse of maybeAutoCompleteTransaction (audit P1-2).
 *
 * When a completion-defining milestone (VM20 / PM27) is reversed, the file must
 * not be left status="completed" while its milestone (and billing) state says
 * otherwise. If the transaction is currently "completed" but VM20+PM27 are no
 * longer both complete, flip it back to "active" — the state it was in before
 * auto-completion.
 *
 * Safe to call after ANY reversal: it no-ops unless the file is completed AND the
 * completion milestones are now unsatisfied, so calling it on an ordinary
 * mid-file undo does nothing. Never throws (mirrors maybeAutoCompleteTransaction).
 *
 * @returns true if it reopened the transaction this call, false otherwise.
 */
export async function maybeReopenCompletedTransaction(
  transactionId: string,
  opts?: { actorUserId?: string | null },
): Promise<boolean> {
  try {
    const tx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { id: true, status: true, activeBuyerRoundId: true, agencyId: true },
    });
    if (!tx || tx.status !== "completed") return false;

    const scope = forRound(tx.activeBuyerRoundId ?? null, transactionId);
    const completionDefs = await prisma.milestoneDefinition.findMany({
      where: { code: { in: ["VM20", "PM27"] } },
      select: { id: true, code: true },
    });
    const completed = await prisma.milestoneCompletion.findMany({
      where: {
        transactionId,
        milestoneDefinitionId: { in: completionDefs.map((d) => d.id) },
        state: "complete",
        ...milestoneScopeWhere(scope),
      },
      select: { milestoneDefinitionId: true },
    });
    const done = new Set(completed.map((c) => c.milestoneDefinitionId));
    const vm20 = completionDefs.find((d) => d.code === "VM20");
    const pm27 = completionDefs.find((d) => d.code === "PM27");
    const stillBothComplete = !!(vm20 && pm27 && done.has(vm20.id) && done.has(pm27.id));
    if (stillBothComplete) return false; // completion still satisfied — nothing to do

    await prisma.propertyTransaction.update({
      where: { id: transactionId },
      data: { status: "active" },
    });

    // Activity-feed line, voice-passed. Only when a real user triggered it.
    if (opts?.actorUserId) {
      await prisma.outboundMessage.create({
        data: {
          transactionId,
          type: "internal_note",
          contactIds: [],
          content: "Sale reopened following the reversal of a completion milestone.",
          createdById: opts.actorUserId,
        },
      });
    }

    await recordEvent({
      type: "transaction_status_changed",
      agencyId: tx.agencyId || undefined,
      userId: opts?.actorUserId || undefined,
      entityType: "PropertyTransaction",
      entityId: transactionId,
      metadata: { from: "completed", to: "active", trigger: "milestone_reversal" },
    });

    return true;
  } catch (err) {
    console.error("[maybeReopenCompletedTransaction] reopen failed:", transactionId, err);
    return false;
  }
}

export type DefinitionWithCompletion = Omit<MilestoneDefinition, "weight"> & {
  weight: number;
  completion: MilestoneCompletion | null;
  isComplete: boolean;
  isNotRequired: boolean;
  isAvailable: boolean;
  // Firm name when a step was confirmed by a solicitor (solicitor-confirm
  // feature), so the timeline can render "Confirmed by {firm}". Null otherwise.
  confirmedBySolicitorFirmName?: string | null;
  // The surveyor the buyer booked (survey-booking loop). Only set on PM9.
  bookedSurveyorName?: string | null;
  // The valuer / lender's surveyor firm captured inline on the lender valuation
  // step. Only set on PM6.
  bookedValuerName?: string | null;
  // Survey level + surveyor point-of-contact email + phone (critiques
  // #211/#212 + 2026-10-13). Only set on PM9.
  surveyLevel?: "level_2" | "level_3" | null;
  bookedSurveyorEmail?: string | null;
  bookedSurveyorPhone?: string | null;
  // Name of the agent/progressor who confirmed the step (completedById -> User),
  // so the completed-row disclosure can render "Confirmed by {name}". Null for
  // client/solicitor confirms (those carry their own attribution) or historical
  // rows with no recorded actor.
  completedByName?: string | null;
  // The side's client name(s) when the client confirmed via the portal. The
  // specific contact isn't stored, so this names the milestone's side.
  confirmedByClientName?: string | null;
  // Avatar photos for the completed-step panel (null → role-coloured fallback
  // art). Agent photo from the confirming User; client photo from the confirming
  // Contact. Solicitor confirms have no photo (they render the id-card art).
  completedByImage?: string | null;
  confirmedByClientImage?: string | null;
};

export type MilestonesByTransaction = {
  vendor: DefinitionWithCompletion[];
  purchaser: DefinitionWithCompletion[];
  exchangeReady: boolean;
  vendorGateReady: boolean;
  purchaserGateReady: boolean;
  // Agreed completion date (set at exchange). Drives the late-stage steps footer.
  completionDate: Date | null;
};

// ── Prerequisite maps ──────────────────────────────────────────────────────────

import { DIRECT_PREREQUISITES, RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
export { DIRECT_PREREQUISITES };

// Only PM9 can be manually marked Not Required; PM10 cascades from it.
// Source of truth lives in lib/milestone-nr-cascade.ts (pure data, safely
// importable by client components for optimistic-cascade hiding).
export { NR_CASCADE } from "@/lib/milestone-nr-cascade";
import { NR_CASCADE } from "@/lib/milestone-nr-cascade";

// Exchange gate codes — start LOCKED; availability is computed in Deploy B.
const EXCHANGE_GATE_CODES = new Set(["VM18", "PM25"]);

// ── Inverse: code → codes that directly depend on it ─────────────────────────

const DIRECT_DEPENDENTS: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const [code, prereqs] of Object.entries(DIRECT_PREREQUISITES)) {
    for (const prereq of prereqs) {
      (map[prereq] ??= []).push(code);
    }
  }
  return map;
})();

// Bilateral milestone pairs — reverse (or confirm) together
export const BILATERAL_UNDO_PAIRS: Record<string, string> = {
  VM19: "PM26", PM26: "VM19",
  VM20: "PM27", PM27: "VM20",
  // Enquiries "satisfied" pair: PM20 (buyer) and VM21 (seller) complete
  // together via the completeMilestone reflection (now bidirectional, Ellis
  // 2026-09-29), so they undo together too — whichever side is reversed.
  PM20: "VM21", VM21: "PM20",
  // Contract-pack pair: issued (VM7) and received (PM7) complete together via
  // the completeMilestone reflection, so they must undo together too — a pack
  // that was never issued cannot have been received, and vice versa.
  VM7: "PM7", PM7: "VM7",
  // Enquiries pair (critique #20): raised (PM14) and received (VM10) complete
  // together via the completeMilestone reflection, so they undo together too.
  VM10: "PM14", PM14: "VM10",
};

// ── Enquiries tracker lifecycle (enquiries rework) ────────────────────────────
// The tracker is the home for the enquiries loop: whose-court state, the
// movement log, and the chase. It opens the moment enquiries are raised or
// received, and closes when the buyer's side confirms all enquiries satisfied.
// See docs/active/enquiries-stage-rework-SPEC.md.
const ENQUIRY_OPEN_CODES = new Set(["PM14", "VM10"]);  // raised / received
const ENQUIRY_CLOSE_CODES = new Set(["PM20", "VM21"]); // satisfied (+ seller reflection)
// The buyer's solicitor receiving the pack (PM12) is what unblocks a "waiting on
// the pack" hold — they can finally raise further or confirm satisfied. VM9 (the
// seller's side receiving it) is a precursor, too early to wake the loop.
const PACK_RECEIVED_CODES = new Set(["PM12"]);

export async function syncEnquiryTracker(
  transactionId: string,
  completedCode: string,
  db?: Prisma.TransactionClient | PrismaClient,
): Promise<void> {
  const client = db ?? prisma;
  if (ENQUIRY_OPEN_CODES.has(completedCode)) {
    // Open the loop (the ball starts with the seller's solicitor, who owes the
    // replies). One tracker per transaction. On a relist, a new buyer's
    // enquiries REOPEN a previously-closed loop with the clocks reset, so the
    // reply-loop chase runs for the second buyer too.
    const existing = await client.enquiryTracker.findUnique({
      where: { transactionId },
      select: { id: true, closedAt: true },
    });
    if (!existing) {
      await client.enquiryTracker.create({
        data: { transactionId, currentlyWith: "seller_solicitor" },
      });
    } else if (existing.closedAt) {
      await client.enquiryTracker.update({
        where: { id: existing.id },
        data: {
          closedAt: null,
          currentlyWith: "seller_solicitor",
          openedAt: new Date(),
          lastMovementAt: null,
          lastChasedAt: null,
          chaseCount: 0,
          escalatedAt: null,
          snoozedUntil: null,
          outstandingNote: null,
        },
      });
    }
  } else if (ENQUIRY_CLOSE_CODES.has(completedCode)) {
    // Satisfied is terminal — close the loop (idempotent; stops the chase).
    await client.enquiryTracker.updateMany({
      where: { transactionId, closedAt: null },
      data: { closedAt: new Date() },
    });
  } else if (PACK_RECEIVED_CODES.has(completedCode)) {
    // Auto-wake (Stage 3): the pack is in, so lift any "waiting on the management
    // pack" hold — the loop resumes and the ball flips back to a live decision
    // (raise further, or confirm satisfied). The pack arriving is a real event,
    // so we reset the silence clock too: a loop held for weeks wakes fresh rather
    // than instantly red-overdue. The awaitingPackAt guard means this only touches
    // a genuinely-held loop — a no-op otherwise.
    await client.enquiryTracker.updateMany({
      where: { transactionId, closedAt: null, awaitingPackAt: { not: null } },
      data: { awaitingPackAt: null, lastMovementAt: new Date(), lastChasedAt: null, escalatedAt: null },
    });
  }
}

// ── "Get enquiries raised" chase lifecycle (enquiries rework) ─────────────────
// The pre-loop chase that gets the buyer's solicitor to raise enquiries in the
// first place. Opens when searches are ordered, closes the moment enquiries are
// raised (then the tracker above takes over). See enquiries-raise-chase-SPEC.md.
const RAISE_OPEN_CODE = "PM8"; // searches ordered
const RAISE_CLOSE_CODE = "PM14"; // enquiries raised

export async function syncRaiseChase(
  transactionId: string,
  completedCode: string,
  db?: Prisma.TransactionClient | PrismaClient,
): Promise<void> {
  const client = db ?? prisma;
  if (completedCode === RAISE_OPEN_CODE) {
    // Searches ordered -> open (or reopen fresh, e.g. after a relist) the raise
    // chase, with the clock reset to now. If enquiries were somehow already
    // raised, the cron closes it on its next pass, so no PM14 guard is needed.
    await client.enquiryRaiseChase.upsert({
      where: { transactionId },
      create: { transactionId },
      update: { closedAt: null, openedAt: new Date(), lastNudgedAt: null, lastTarget: null, nudgeCount: 0, escalatedAt: null },
    });
  } else if (completedCode === RAISE_CLOSE_CODE) {
    // Enquiries raised -> the raise chase is done.
    await client.enquiryRaiseChase.updateMany({
      where: { transactionId, closedAt: null },
      data: { closedAt: new Date() },
    });
  }
}

// Replay the enquiry-tracker + raise-chase sync for a transaction's set of
// ALREADY-complete milestone codes, open-before-close so the result is
// independent of the order the codes were applied. The silent Migrate-Sale path
// writes MilestoneCompletion rows directly and bypasses completeMilestone, so
// syncEnquiryTracker / syncRaiseChase never fired for a migrated file — its
// Enquiries page stays empty and no enquiry chase runs even when enquiries are
// genuinely outstanding. Called by the migration writer and the one-off backfill
// for already-migrated files. Idempotent (the sync fns guard on existing state).
export async function replayEnquirySyncForCodes(
  transactionId: string,
  completeCodes: Set<string>,
  db?: Prisma.TransactionClient | PrismaClient,
): Promise<void> {
  for (const code of ENQUIRY_OPEN_CODES) if (completeCodes.has(code)) await syncEnquiryTracker(transactionId, code, db);
  for (const code of ENQUIRY_CLOSE_CODES) if (completeCodes.has(code)) await syncEnquiryTracker(transactionId, code, db);
  if (completeCodes.has(RAISE_OPEN_CODE)) await syncRaiseChase(transactionId, RAISE_OPEN_CODE, db);
  if (completeCodes.has(RAISE_CLOSE_CODE)) await syncRaiseChase(transactionId, RAISE_CLOSE_CODE, db);
}

function collectAllDependentCodes(startCode: string): string[] {
  const visited = new Set<string>();
  const queue = [startCode];
  while (queue.length > 0) {
    const code = queue.shift()!;
    for (const dep of DIRECT_DEPENDENTS[code] ?? []) {
      if (!visited.has(dep)) {
        visited.add(dep);
        queue.push(dep);
      }
    }
  }
  return Array.from(visited);
}

function collectAllPrereqCodes(startCode: string): string[] {
  const visited = new Set<string>();
  const queue = [startCode];
  while (queue.length > 0) {
    const code = queue.shift()!;
    for (const prereq of DIRECT_PREREQUISITES[code] ?? []) {
      if (!visited.has(prereq)) {
        visited.add(prereq);
        queue.push(prereq);
      }
    }
  }
  return Array.from(visited);
}

// ── File creation: initialize all milestone completions ───────────────────────

export async function initializeMilestoneCompletions(
  transactionId: string,
  tenure: Tenure,
  purchaseType: PurchaseType,
  createdById?: string,
  // Phase 1 commit 3: when supplied, purchaser-side completion rows get
  // stamped with this round id at creation. Vendor-side rows stay
  // file-level (NULL) by Phase 0 attribution rules. Backwards-compatible:
  // omit to skip the stamping for callers that haven't migrated yet
  // (currently no such callers — createTransactionAction is the only
  // entry point and now passes the round).
  buyerRoundId?: string | null,
  // 2026-07-07: optional client override. When omitted uses the default
  // singleton (@/lib/prisma). Supplied by scripts/seed-demo.ts so it can
  // run against a cross-env Prisma client (STAGING_DATABASE_URL) without
  // milestone writes leaking back to the DATABASE_URL Prisma pool - the
  // FK on transactionId would then fail because the parent row lives
  // in a different DB.
  db?: Prisma.TransactionClient | PrismaClient
) {
  const client = db ?? prisma;
  // Retired enquiry sub-steps are never created on new files (enquiries rework).
  const defs = (await client.milestoneDefinition.findMany({
    orderBy: [{ side: "asc" }, { orderIndex: "asc" }],
  })).filter((d) => !RETIRED_ENQUIRY_CODES.has(d.code));

  // Single source of truth: lib/milestone-auto-nr.ts. Shared with the
  // edit-sale-details cascade (confirmSaleDetailsAction) and the
  // ReconcileMilestonePicker client mirror — adding a new rule there
  // propagates here automatically.
  const flags = await client.propertyTransaction.findUnique({where:{id:transactionId},select:{hasManagementPack:true,isSharedOwnership:true}});
  const autoNrCodes = computeAutoNrCodes(purchaseType, tenure,flags?.hasManagementPack,flags?.isSharedOwnership);

  // Available = no prerequisites (or all prereqs are auto-NR), AND not an exchange gate
  const availableCodes = new Set<string>();
  for (const def of defs) {
    if (autoNrCodes.has(def.code)) continue;
    if (EXCHANGE_GATE_CODES.has(def.code)) continue;
    const prereqs = DIRECT_PREREQUISITES[def.code] ?? [];
    if (prereqs.length === 0 || prereqs.every((p) => autoNrCodes.has(p))) {
      availableCodes.add(def.code);
    }
  }

  const now = new Date();

  // Find-then-create-if-missing for each definition. The compound
  // upsert key (transactionId_milestoneDefinitionId) was dropped in
  // 20260604000000_buyer_round_milestone_uniqueness; uniqueness is
  // enforced by partial indexes (vendor file-level, purchaser per-round)
  // so the row is matched by (tx, def) here. Existing row → no-op
  // (parity with the old upsert's empty `update`). Missing row → create.
  //
  // Phase 1 commit 3: purchaser-side rows get stamped with the supplied
  // buyerRoundId so subsequent round-scoped reads (commit 4) find them.
  // Vendor-side rows stay file-level (buyerRoundId NULL).
  // 2026-07-13 fix (Chunk 1e): each per-def create wraps its own try/catch
  // that swallows P2002 (unique constraint violation). Between the
  // findFirst check and the create, a concurrent process (parallel init,
  // a cron-triggered re-eval that spins up rows) can insert the same
  // (transactionId, milestoneDefinitionId) row - the partial unique
  // index then throws on our create. Ignoring the duplicate here is
  // safe: the row exists in the desired state; we didn't win but the
  // outcome is the same. Prevents "file creation failed" toasts when
  // the file itself was actually created successfully.
  await Promise.all(
    defs.map(async (def) => {
      const existing = await client.milestoneCompletion.findFirst({
        where: { transactionId, milestoneDefinitionId: def.id },
        select: { id: true },
      });
      if (existing) return;
      const isNr = autoNrCodes.has(def.code);
      const isAvail = availableCodes.has(def.code);
      const state = isNr ? "not_required" : isAvail ? "available" : "locked";
      const stampRoundId = def.side === "purchaser" ? (buyerRoundId ?? null) : null;
      try {
        await client.milestoneCompletion.create({
          data: {
            transactionId,
            milestoneDefinitionId: def.id,
            state,
            notRequiredReason: isNr ? "Auto-set at file creation" : null,
            completedById: createdById ?? null,
            buyerRoundId: stampRoundId,
            createdAt: now,
          },
        });
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code !== "P2002") throw err;
        // Concurrent init already created this row - no-op.
      }
    })
  );

  return autoNrCodes;
}

// ── Re-evaluate availability of direct dependents after a state change ─────────

export async function unlockDirectDependents(
  transactionId: string,
  completedCode: string,
  tx?: Prisma.TransactionClient,
  // Availability-history cause. Defaults to a completed prerequisite; markNotRequired
  // passes "not_required_satisfied" since an NR'd prereq also satisfies dependents.
  cause: AvailabilityCause = "prereq_satisfied",
  // Optional hint: the caller's already-resolved active buyer round. When given
  // we build the scope from it instead of issuing another identical
  // activeBuyerRoundId read — the confirm hot path already holds this value,
  // read in the same tx snapshot. Omitted (undefined) → read it ourselves, so
  // every existing caller behaves exactly as before.
  activeBuyerRoundId?: string | null,
) {
  const db = tx ?? prisma;
  const dependentCodes = DIRECT_DEPENDENTS[completedCode] ?? [];
  if (dependentCodes.length === 0) return;

  const dependentDefs = await db.milestoneDefinition.findMany({
    where: { code: { in: dependentCodes } },
    select: { id: true, code: true },
  });

  const allDefs = await db.milestoneDefinition.findMany({ select: { id: true, code: true } });
  const allCodeToId = new Map(allDefs.map((d) => [d.code, d.id]));

  // Round-scoped: VM file-level + active round's PMs together. PM12-VM9
  // and similar cross-side prereqs are handled by the OR in forRound().
  const scope = activeBuyerRoundId === undefined
    ? await getActiveRoundScope(db, transactionId)
    : forRound(activeBuyerRoundId, transactionId);
  const allCompletions = await db.milestoneCompletion.findMany({
    where: { transactionId, ...milestoneScopeWhere(scope) },
    select: { milestoneDefinitionId: true, state: true },
  });
  const completionMap = new Map(allCompletions.map((c) => [c.milestoneDefinitionId, c.state]));

  for (const dep of dependentDefs) {
    const prereqs = DIRECT_PREREQUISITES[dep.code] ?? [];
    const allSatisfied = prereqs.every((p) => {
      const pid = allCodeToId.get(p);
      if (!pid) return true;
      const s = completionMap.get(pid);
      return s === "complete" || s === "not_required";
    });

    if (allSatisfied) {
      const currentState = completionMap.get(dep.id);
      if (currentState === "locked") {
        const row = await db.milestoneCompletion.findFirst({
          where: { transactionId, milestoneDefinitionId: dep.id, ...milestoneScopeWhere(scope) },
          select: { id: true, buyerRoundId: true },
        });
        if (row) {
          await db.milestoneCompletion.update({
            where: { id: row.id },
            data: { state: "available" },
          });
          // Availability history (capture-only): this milestone just became
          // actionable. Same db handle → atomic with the state change above.
          await recordAvailabilityTransition(db, {
            transactionId,
            milestoneDefinitionId: dep.id,
            milestoneCode: dep.code,
            buyerRoundId: row.buyerRoundId,
            transition: "became_available",
            cause,
          });
        }
      }
    }
  }
}

// ── Self-heal: reconcile stale locked states ─────────────────────────────────
// Belt-and-braces for a missed unlockDirectDependents cascade (a swallowed
// failure, a concurrent-write skip, or a completion written outside the normal
// path — seed / back-fill / repair). Flips any locked in-scope step whose direct
// prerequisites are all complete/not_required to "available" and records the
// transition. Idempotent: only ever moves locked → available, guarded on the row
// still being locked at write time; never touches complete/not_required rows or
// the excluded gate/bilateral codes. Returns the codes it unlocked.
// See docs/active/milestone-unlock-selfheal.
export async function reconcileMilestoneStates(
  transactionId: string,
  tx?: Prisma.TransactionClient,
): Promise<string[]> {
  const db = tx ?? prisma;
  const allDefs = await db.milestoneDefinition.findMany({ select: { id: true, code: true } });
  const idToCode = new Map(allDefs.map((d) => [d.id, d.code]));

  const scope = await getActiveRoundScope(db, transactionId);
  const allCompletions = await db.milestoneCompletion.findMany({
    where: { transactionId, ...milestoneScopeWhere(scope) },
    select: { id: true, milestoneDefinitionId: true, state: true, buyerRoundId: true },
  });

  // Code → its best in-scope state (a prerequisite counts as satisfied if ANY
  // in-scope row for it is complete/not_required — handles a relisted file's
  // file-level + round rows). Feeds the pure decision.
  const rank = (s: string) => (s === "complete" || s === "not_required" ? 2 : s === "available" ? 1 : 0);
  const stateByCode = new Map<string, string>();
  for (const c of allCompletions) {
    const code = idToCode.get(c.milestoneDefinitionId);
    if (!code) continue;
    const prev = stateByCode.get(code);
    if (prev === undefined || rank(c.state) > rank(prev)) stateByCode.set(code, c.state);
  }
  const toUnlock = new Set(computeReconcileUnlocks(stateByCode));
  if (toUnlock.size === 0) return [];

  const unlocked: string[] = [];
  for (const c of allCompletions) {
    if (c.state !== "locked") continue;
    const code = idToCode.get(c.milestoneDefinitionId);
    if (!code || !toUnlock.has(code)) continue;
    const res = await db.milestoneCompletion.updateMany({
      where: { id: c.id, state: "locked" },
      data: { state: "available" },
    });
    if (res.count === 1) {
      await recordAvailabilityTransition(db, {
        transactionId,
        milestoneDefinitionId: c.milestoneDefinitionId,
        milestoneCode: code,
        buyerRoundId: c.buyerRoundId,
        transition: "became_available",
        cause: "reconcile",
      });
      unlocked.push(code);
    }
  }
  return unlocked;
}

// Nightly cron entry: reconcile every active file. Each file is independent and
// idempotent; a failure on one is logged and never stops the rest.
export async function reconcileAllActiveMilestoneStates(): Promise<{
  scanned: number;
  filesHealed: number;
  unlocked: number;
}> {
  const active = await prisma.propertyTransaction.findMany({
    where: { status: "active" },
    select: { id: true },
  });
  let filesHealed = 0;
  let unlocked = 0;
  for (const t of active) {
    try {
      const codes = await reconcileMilestoneStates(t.id);
      if (codes.length > 0) {
        filesHealed++;
        unlocked += codes.length;
        console.log(`[reconcile-milestone-states] ${t.id}: unlocked ${codes.join(", ")}`);
      }
    } catch (err) {
      console.error(`[reconcile-milestone-states] failed for ${t.id}:`, err);
    }
  }
  return { scanned: active.length, filesHealed, unlocked };
}

// ── Exchange gate unlock ──────────────────────────────────────────────────────
// Called after completeMilestone / markNotRequired / bulkCompleteMilestones.
// Flips VM18 (vendor) or PM25 (purchaser) from locked → available when every
// same-side blocksExchange milestone is complete or not_required.

// Returns TRUE only when THIS call actually flipped the gate from locked -> available (every
// blocker — blocking milestones AND open blocking checkpoints — now clear). Returns FALSE on every
// early exit (gate already open/not present, a blocker milestone or an open blocking checkpoint
// remains). Callers that only want the side effect can ignore the result (most do); confirmCheckpoint
// uses it so it never reports "gate opened" when a blocker (e.g. another checkpoint) still holds it
// shut (Phase 2 defect 4).
export async function maybeUnlockExchangeGate(
  transactionId: string,
  side: MilestoneSide,
  createdById: string | null,
  tx?: Prisma.TransactionClient,
  // Optional hint — see unlockDirectDependents. Omitted → read it ourselves.
  activeBuyerRoundId?: string | null,
): Promise<boolean> {
  const db = tx ?? prisma;
  const gateCode = side === "vendor" ? "VM18" : "PM25";

  const gateDef = await db.milestoneDefinition.findFirst({
    where: { code: gateCode },
    select: { id: true },
  });
  if (!gateDef) return false;

  // Round-scoped: gate code is side-specific so the OR picks vendor
  // file-level or active round's purchaser correctly.
  const scope = activeBuyerRoundId === undefined
    ? await getActiveRoundScope(db, transactionId)
    : forRound(activeBuyerRoundId, transactionId);

  const gateCompletion = await db.milestoneCompletion.findFirst({
    where: { transactionId, milestoneDefinitionId: gateDef.id, ...milestoneScopeWhere(scope) },
    select: { state: true },
  });
  if (!gateCompletion || gateCompletion.state !== "locked") return false;

  const blockers = await db.milestoneDefinition.findMany({
    where: { side, blocksExchange: true },
    select: { id: true },
  });
  if (blockers.length === 0) return false;

  const blockerCompletions = await db.milestoneCompletion.findMany({
    where: {
      transactionId,
      milestoneDefinitionId: { in: blockers.map((b) => b.id) },
      ...milestoneScopeWhere(scope),
    },
    select: { milestoneDefinitionId: true, state: true },
  });
  const blockerMap = new Map(blockerCompletions.map((c) => [c.milestoneDefinitionId, c.state]));

  const allClear = blockers.every((b) => {
    const s = blockerMap.get(b.id);
    return s === "complete" || s === "not_required";
  });
  if (!allClear) return false;

  // A checkpoint marked "must be done before exchange" that isn't fully
  // confirmed also holds the gate shut (both sides — exchange is joint).
  if (await hasOpenBlockingCheckpoints(transactionId, db)) return false;

  const gateRow = await db.milestoneCompletion.findFirst({
    where: { transactionId, milestoneDefinitionId: gateDef.id, ...milestoneScopeWhere(scope) },
    select: { id: true, buyerRoundId: true },
  });
  if (!gateRow) return false;
  await db.milestoneCompletion.update({
    where: { id: gateRow.id },
    data: { state: "available" },
  });
  // Availability history (capture-only): the exchange gate just opened.
  await recordAvailabilityTransition(db, {
    transactionId,
    milestoneDefinitionId: gateDef.id,
    milestoneCode: gateCode,
    buyerRoundId: gateRow.buyerRoundId,
    transition: "became_available",
    cause: "exchange_gate_unlocked",
  });

  const sideLabel = side === "vendor" ? "Seller" : "Buyer";
  await db.outboundMessage.create({
    data: {
      transactionId,
      type: "internal_note",
      contactIds: [],
      content: `${sideLabel} side ready to exchange. All required milestones complete.`,
      createdById,
    },
  });

  // Command Centre event log. The state→"available" update above is the real
  // mutation. Fires once per side that flips from locked→available.
  await recordEvent({
    type: "exchange_gate_unlocked",
    userId: createdById ?? undefined,
    entityType: "PropertyTransaction",
    entityId: transactionId,
    metadata: { side },
  });
  return true; // the gate flipped locked -> available on this call
}

// ── maybeLockExchangeGate ────────────────────────────────────────────────────
// Called after a milestone reversal. Re-locks VM18 or PM25 if a blocker is no
// longer complete, and the gate was previously available (not yet confirmed).

export async function maybeLockExchangeGate(
  transactionId: string,
  side: MilestoneSide,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const db = tx ?? prisma;
  const gateCode = side === "vendor" ? "VM18" : "PM25";

  const gateDef = await db.milestoneDefinition.findFirst({
    where: { code: gateCode },
    select: { id: true },
  });
  if (!gateDef) return;

  const scope = await getActiveRoundScope(db, transactionId);

  const gateCompletion = await db.milestoneCompletion.findFirst({
    where: { transactionId, milestoneDefinitionId: gateDef.id, ...milestoneScopeWhere(scope) },
    select: { state: true },
  });
  if (!gateCompletion || gateCompletion.state !== "available") return;

  const blockers = await db.milestoneDefinition.findMany({
    where: { side, blocksExchange: true, code: { not: gateCode } },
    select: { id: true },
  });
  if (blockers.length === 0) return;

  const blockerCompletions = await db.milestoneCompletion.findMany({
    where: {
      transactionId,
      milestoneDefinitionId: { in: blockers.map((b) => b.id) },
      ...milestoneScopeWhere(scope),
    },
    select: { milestoneDefinitionId: true, state: true },
  });
  const blockerMap = new Map(blockerCompletions.map((c) => [c.milestoneDefinitionId, c.state]));

  const allClear = blockers.every((b) => {
    const s = blockerMap.get(b.id);
    return s === "complete" || s === "not_required";
  });

  // An open "must be done before exchange" checkpoint re-locks the gate too.
  const checkpointsBlock = await hasOpenBlockingCheckpoints(transactionId, db);

  if (!allClear || checkpointsBlock) {
    const gateRow = await db.milestoneCompletion.findFirst({
      where: { transactionId, milestoneDefinitionId: gateDef.id, ...milestoneScopeWhere(scope) },
      select: { id: true, buyerRoundId: true },
    });
    if (gateRow) {
      await db.milestoneCompletion.update({
        where: { id: gateRow.id },
        data: { state: "locked" },
      });
      // Availability history (capture-only): the exchange gate was re-locked
      // because a blocker is no longer satisfied.
      await recordAvailabilityTransition(db, {
        transactionId,
        milestoneDefinitionId: gateDef.id,
        milestoneCode: gateCode,
        buyerRoundId: gateRow.buyerRoundId,
        transition: "became_locked",
        cause: "gate_relock",
      });
    }
  }
}

// ── getMilestonesForTransaction ───────────────────────────────────────────────

// The milestone definition catalog is global, static config (changes only via a
// migration/admin edit), yet it was re-queried on every milestone read — ~500ms
// per file open in prod. Memoise it per lambda (5-min TTL). In-memory, so the
// Prisma Decimal weights survive intact (unlike unstable_cache's JSON path); the
// per-transaction completion reads are NOT cached, per the file-page constraint.
let _defsCache: { at: number; defs: MilestoneDefinition[] } | null = null;
const DEFS_TTL_MS = 5 * 60 * 1000;
async function getMilestoneDefinitionsCached(): Promise<MilestoneDefinition[]> {
  if (_defsCache && Date.now() - _defsCache.at < DEFS_TTL_MS) return _defsCache.defs;
  const defs = await prisma.milestoneDefinition.findMany({
    orderBy: [{ side: "asc" }, { orderIndex: "asc" }],
  });
  _defsCache = { at: Date.now(), defs };
  return defs;
}

export async function getMilestonesForTransaction(
  transactionId: string,
  agencyId: string | null
): Promise<MilestonesByTransaction> {
  // Wave 1 — everything that doesn't depend on the transaction runs alongside
  // it: the definition catalog (memoised) and the booked-surveyor lookup. These
  // used to be serial awaits later in the function.
  const [transaction, allDefinitions, bookedSurveyorRow] = await Promise.all([
    prisma.propertyTransaction.findFirst({
      where: agencyId ? { id: transactionId, agencyId } : { id: transactionId },
      select: {
        id: true,
        activeBuyerRoundId: true,
        // The current round's start — used to ignore a surveyor quote booked by a
        // previous buyer (before this round) so it can't re-feed the new buyer's
        // PM9 after a relist (QuoteRequest has no round stamp). Audit 2026, #296.
        activeBuyerRound: { select: { createdAt: true } },
        bookedSurveyorName: true,
        bookedValuerName: true,
        surveyLevel: true,
        bookedSurveyorEmail: true,
        bookedSurveyorPhone: true,
        completionDate: true,
        contacts: { select: { id: true, name: true, roleType: true, isPrincipal: true, image: true, buyerRoundId: true } },
      },
    }),
    getMilestoneDefinitionsCached(),
    prisma.quoteRequest.findFirst({
      where: { transactionId, status: { in: ["booked", "won"] } },
      orderBy: { bookedAt: "desc" },
      select: { bookedAt: true, provider: { select: { name: true } } },
    }),
  ]);
  if (!transaction) throw new Error("Transaction not found");

  // For "Confirmed by {name}" on portal confirms: prefer the exact Contact who
  // confirmed (confirmedByContactId — they each have their own link), and fall
  // back to the milestone side's client name(s) for older rows that didn't
  // record the specific contact.
  const contactById = new Map(transaction.contacts.map((c) => [c.id, c]));
  const joinContactNames = (names: string[]): string =>
    names.length <= 1 ? (names[0] ?? "") : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  // Principal names only — helpers never appear in the "Confirmed by" fallback.
  const vendorClientName = joinContactNames(transaction.contacts.filter((c) => c.roleType === "vendor" && c.isPrincipal).map((c) => c.name)) || null;
  const purchaserClientName = joinContactNames(transaction.contacts.filter((c) => c.roleType === "purchaser" && c.isPrincipal && isActiveRoundContact(c, transaction.activeBuyerRoundId)).map((c) => c.name)) || null;

  // Retired enquiry sub-steps are hidden from every milestone list (enquiries
  // rework) — they no longer gate or carry weight, and are removed for good in
  // a later stage.
  const definitions = allDefinitions.filter((d) => !RETIRED_ENQUIRY_CODES.has(d.code));

  // Wave 2 — completions need the transaction's active round, so they follow it.
  const completions = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId,
      ...milestoneScopeWhere(forRound(transaction.activeBuyerRoundId, transactionId)),
    },
  });

  const completionMap = new Map<string, MilestoneCompletion>();
  completions.forEach((c) => completionMap.set(c.milestoneDefinitionId, c));

  // Wave 3 — firm + confirming-agent names for completed steps ("Confirmed by
  // {firm}" / "{name}"). Both derive from completions, so they run in parallel
  // with each other. Empty id lists skip the query entirely.
  const firmIds = [
    ...new Set(
      completions
        .map((c) => c.confirmedBySolicitorFirmId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const userIds = [
    ...new Set(
      completions
        .map((c) => c.completedById)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const [firms, users] = await Promise.all([
    firmIds.length > 0
      ? prisma.solicitorFirm.findMany({ where: { id: { in: firmIds } }, select: { id: true, name: true } })
      : Promise.resolve([] as { id: string; name: string }[]),
    userIds.length > 0
      ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, image: true } })
      : Promise.resolve([] as { id: string; name: string | null; image: string | null }[]),
  ]);
  const firmNameById = new Map<string, string>();
  firms.forEach((f) => firmNameById.set(f.id, f.name));
  const userNameById = new Map<string, string>();
  users.forEach((u) => { if (u.name) userNameById.set(u.id, u.name); });
  // Avatar photos for the completed-step panel — the confirming agent's User
  // photo and the confirming client's Contact photo (null → the role-coloured
  // fallback art renders instead). Solicitor firms have no photo.
  const userImageById = new Map<string, string | null>();
  users.forEach((u) => userImageById.set(u.id, u.image ?? null));

  // The surveyor the buyer booked (survey-booking loop) — fetched in Wave 1.
  // Only honour a quote booked during the CURRENT round: a surveyor booked by a
  // previous buyer (before this round started) must not re-surface on the new
  // buyer's PM9 after a relist (QuoteRequest carries no round stamp, so scope by
  // time). Audit 2026, critique #296 bleed.
  // Fail CLOSED: only honour the quote when we can prove it was booked at/after
  // this round started. A missing round-start or a missing bookedAt (e.g. a quote
  // marked "won" without passing through "booked") must NOT re-feed a previous
  // buyer's surveyor onto the new PM9 (audit 2026). Current-round bookings always
  // stamp bookedAt via the survey-booked step, so this is safe.
  const roundStart = transaction.activeBuyerRound?.createdAt ?? null;
  const surveyorFromRound =
    bookedSurveyorRow && roundStart && bookedSurveyorRow.bookedAt && bookedSurveyorRow.bookedAt >= roundStart
      ? bookedSurveyorRow
      : null;
  const bookedSurveyorName = surveyorFromRound?.provider.name ?? transaction.bookedSurveyorName ?? null;

  const vendorDefs = definitions.filter((d) => d.side === "vendor");
  const purchaserDefs = definitions.filter((d) => d.side === "purchaser");

  const enrich = (defs: MilestoneDefinition[]): DefinitionWithCompletion[] => {
    return defs.map((def) => {
      const completion = completionMap.get(def.id) ?? null;
      const state = completion?.state ?? "locked";
      return {
        ...def,
        weight: Number(def.weight),
        completion,
        isComplete: state === "complete",
        isNotRequired: state === "not_required",
        isAvailable: state === "available" || state === "complete" || state === "not_required",
        confirmedBySolicitorFirmName: completion?.confirmedBySolicitorFirmId
          ? firmNameById.get(completion.confirmedBySolicitorFirmId) ?? null
          : null,
        completedByName: completion?.completedById
          ? userNameById.get(completion.completedById) ?? null
          : null,
        completedByImage: completion?.completedById
          ? userImageById.get(completion.completedById) ?? null
          : null,
        confirmedByClientName: completion?.confirmedByPortal
          ? (() => {
              const fallback = def.side === "vendor" ? vendorClientName : purchaserClientName;
              const c = completion.confirmedByContactId ? contactById.get(completion.confirmedByContactId) : null;
              // Helper confirmed → "Lucy on behalf of Mrs Ayres".
              if (c && !c.isPrincipal) return fallback ? `${c.name} on behalf of ${fallback}` : c.name;
              return c?.name ?? fallback;
            })()
          : null,
        confirmedByClientImage: completion?.confirmedByPortal && completion.confirmedByContactId
          ? contactById.get(completion.confirmedByContactId)?.image ?? null
          : null,
        bookedSurveyorName: def.code === "PM9" ? bookedSurveyorName : null,
        bookedValuerName: def.code === "PM6" ? transaction.bookedValuerName ?? null : null,
        surveyLevel: def.code === "PM9" ? transaction.surveyLevel ?? null : null,
        bookedSurveyorEmail: def.code === "PM9" ? transaction.bookedSurveyorEmail ?? null : null,
        bookedSurveyorPhone: def.code === "PM9" ? transaction.bookedSurveyorPhone ?? null : null,
      };
    });
  };

  const vendor = enrich(vendorDefs);
  const purchaser = enrich(purchaserDefs);

  const checkpointsBlock = await hasOpenBlockingCheckpoints(transactionId);
  const vendorGateReady = !checkpointsBlock && vendor.filter((d) => d.blocksExchange).every((d) => d.isComplete || d.isNotRequired);
  const purchaserGateReady = !checkpointsBlock && purchaser.filter((d) => d.blocksExchange).every((d) => d.isComplete || d.isNotRequired);
  const exchangeReady = vendorGateReady && purchaserGateReady;

  return { vendor, purchaser, exchangeReady, vendorGateReady, purchaserGateReady, completionDate: transaction.completionDate };
}

// ── getDownstreamCompleted ───────────────────────────────────────────────────

export async function getDownstreamCompleted(
  milestoneDefinitionId: string,
  transactionId: string
): Promise<MilestoneDefinition[]> {
  const target = await prisma.milestoneDefinition.findUnique({
    where: { id: milestoneDefinitionId },
  });
  if (!target) return [];

  const downstreamCodes = collectAllDependentCodes(target.code);
  if (downstreamCodes.length === 0) return [];

  const downstreamDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: downstreamCodes } },
    orderBy: { orderIndex: "asc" },
  });
  if (downstreamDefs.length === 0) return [];

  const scope = await getActiveRoundScope(prisma, transactionId);
  const completions = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId,
      state: "complete",
      milestoneDefinitionId: { in: downstreamDefs.map((d) => d.id) },
      ...milestoneScopeWhere(scope),
    },
    select: { milestoneDefinitionId: true },
  });

  const completedIds = new Set(completions.map((c) => c.milestoneDefinitionId));
  return downstreamDefs.filter((d) => completedIds.has(d.id));
}

// ── getImpliedPredecessors ───────────────────────────────────────────────────

export async function getImpliedPredecessors(
  milestoneDefinitionId: string,
  transactionId: string
): Promise<MilestoneDefinition[]> {
  const target = await prisma.milestoneDefinition.findUnique({
    where: { id: milestoneDefinitionId },
  });
  if (!target) return [];

  const allPrereqCodes = collectAllPrereqCodes(target.code);
  if (allPrereqCodes.length === 0) return [];

  const prereqDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: allPrereqCodes } },
    orderBy: { orderIndex: "asc" },
  });
  if (prereqDefs.length === 0) return [];

  // forRound handles the PM12-⊃-VM9 cross-side prereq via its OR clause:
  // a single query returns both vendor file-level rows (VM9) and active
  // round purchaser rows (PM12) without ad-hoc assembly.
  const scope = await getActiveRoundScope(prisma, transactionId);
  const completions = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId,
      state: { in: ["complete", "not_required"] },
      milestoneDefinitionId: { in: prereqDefs.map((p) => p.id) },
      ...milestoneScopeWhere(scope),
    },
    select: { milestoneDefinitionId: true },
  });

  const doneIds = new Set(completions.map((c) => c.milestoneDefinitionId));
  return prereqDefs.filter((p) => !doneIds.has(p.id));
}

// ── completeMilestone ────────────────────────────────────────────────────────

// Confirmer identity for a milestone completion. Either an authenticated
// User (agent / progressor / director / negotiator) or a Contact (vendor /
// purchaser / solicitor / broker confirming via the portal). The discriminator
// drives:
//   - completedById foreign key: set to User.id only when kind === "user";
//     null for contact confirms (the FK targets the User table).
//   - confirmedByPortal flag: true when kind === "contact"; false otherwise.
//   - summary template substitution: confirmer.name fills the {agent} token.
export type Confirmer =
  | { kind: "user"; id: string; name: string }
  | { kind: "contact"; id: string; name: string }
  // Solicitor confirming via their /s/<token> link. Recorded on the
  // completion as confirmedBySolicitorFirmId/ContactId so the timeline reads
  // "confirmed by {firmName}". firmId/contactId may be null if the file has a
  // firm but no named contact. See docs/active/solicitor-confirm/scope.md.
  | { kind: "solicitor"; firmId: string | null; contactId: string | null; firmName: string }
  // Mortgage advisor confirming via their /a/<token> link. Recorded on the
  // completion as confirmedByBrokerFirmId/ContactId. displayName is the advisor's
  // own name (the buyer's broker) for the stored summary sentence.
  | { kind: "advisor"; firmId: string | null; contactId: string | null; displayName: string }
  // No named person acted: the mirrored half of a paired step (the contract-
  // pack pair, the enquiries pair). Carries NO provenance — every renderer
  // then shows a plain fact ("The seller's solicitor has issued the draft
  // contract pack") and the twin-bucket subtext; the half someone actually
  // confirmed keeps its named entry alongside. Internal use only (the
  // reflections below); never from a UI path.
  | { kind: "auto" };

export type CompleteMilestoneInput = {
  transactionId: string;
  milestoneDefinitionId: string;
  confirmer: Confirmer;
  eventDate?: Date | null;
  // Access arrangement for a booked survey (PM9) / lender valuation (PM6):
  // true = keys collected from the branch, false = straight to property.
  // Omit (undefined) for every other milestone and for confirms that don't
  // set it — Prisma then leaves the column untouched. See the booking
  // reminders plan (docs/active/booking-reminders/00-plan.md).
  keyCollectionRequired?: boolean | null;
  // Contract signed in person with the solicitor (VM16/PM22 confirm with the tick,
  // critique #3). Persisted on the step and carried to the auto-completed "returned"
  // step; drives the in-person client emails. Omit/null for the normal flow.
  signedInPerson?: boolean | null;
  // Set true only when a BUYER logs a PM6/PM9 booking on their portal: the
  // step shows complete to them, but the booking is provisional and every
  // outbound email is held until our side confirms it (releaseProvisionalBooking
  // in lib/services/portal.ts flips it back to false). Never set on a direct
  // agent/progressor confirm.
  awaitingBookingConfirmation?: boolean;
  completedAt?: Date;
  // Internal use only: skip the direct-prerequisite guard. Set solely by the
  // cross-side reflections below — PM20→VM21 (enquiries satisfied) and the
  // VM7↔PM7 contract-pack pair — where the mirrored side must complete even if
  // its own upstream chain was never ticked. Never set from a UI path.
  bypassPrereqs?: boolean;
  // I-5b: skip the POST-commit SYSTEM side effects that use the module `prisma`
  // (chain notifications, onward-chain cascade, completion celebration, Command
  // Centre event log). Default false, so every existing caller behaves EXACTLY as
  // before. Set true ONLY by the MCP path, which must use its restricted DB
  // connection with no privileged fallback: these effects are cross-scope /
  // external and are handled separately (notifications in I-6; cross-file cascade +
  // event log as system jobs). The in-transaction effects (reminders, chase,
  // billing stamp, reflections, trackers) still run — they are the user's own writes.
  skipSystemSideEffects?: boolean;
  // Internal use only: marks this completion as the auto-completed mirror half of
  // a dual-linked pair, so the agent activity feed collapses a bilateral confirm
  // to one entry. Set by the cross-side reflections. Never from a UI path. (#279)
  reflected?: boolean;
  // A VALIDATED inbound-correspondence key grounding this confirmation (the MCP
  // evidence path passes it after loading/validating the source). When present, the
  // canonical decision records basisKind='evidence' citing it; when absent the
  // decision's basis comes from the confirmer (manual/portal/solicitor/advisor/auto).
  // Evidence basis is NEVER inferred from the actor — only from this validated key.
  decisionEvidenceKey?: string | null;
  // The MCP approval that authorised this confirmation, recorded on the decision for read-back
  // attribution. Present ⇒ the decision was taken through an MCP-approved action; its ABSENCE does NOT
  // imply the normal interface (a UI confirm simply records no approvalRef). Never used to infer basis.
  decisionApprovalRef?: string | null;
};

// Phase 4 perceived-performance (2026-09-18, PERF-07/-12): optional
// caller-prefetched rows so the hot confirm path stops re-reading data the
// caller already holds. Both hints are strictly optional — omitted, the
// function reads exactly what it always read.
//   - `def` is the milestone definition row (immutable seed reference data,
//     so a caller-supplied row is always equivalent to the re-read it
//     replaces). Must belong to input.milestoneDefinitionId.
//   - `activeBuyerRoundId` must have been read within the SAME database
//     context (the caller's ptx, for transactional callers) so the value is
//     the one this call would have read itself. The bilateral confirm paths
//     used to read this row up to four times inside one $transaction.
export type CompleteMilestoneHints = {
  def?: { code: string; name: string; summaryTemplate: string | null; side: MilestoneSide };
  activeBuyerRoundId?: string | null;
};

// I-5b extraction: the shared "complete a milestone with its bilateral exchange/
// completion counterpart + the exchange-date lock" operation — i.e. the body the
// agent confirm route (app/api/milestones/route.ts) ran inside its prisma.$transaction.
// Extracted VERBATIM (no behaviour change) so BOTH the existing route and the MCP
// path run the identical logic on a caller-supplied client (the app's pooled prisma
// in a $transaction, or MCP's restricted connection inside consumeAndExecute). The
// caller keeps the before (bulkCompleteMilestones) and after (maybeAutoCompleteTransaction,
// refreshExpectedExchangeDate) steps, which are intentionally outside this transaction.
const CONFIRM_BILATERAL_PAIRS: Record<string, string> = { VM19: "PM26", PM26: "VM19", VM20: "PM27", PM27: "VM20" };

export async function confirmMilestoneCore(
  input: { transactionId: string; milestoneDefinitionId: string; confirmer: CompleteMilestoneInput["confirmer"]; eventDate?: Date | null; keyCollectionRequired?: boolean; completedAt?: Date; skipSystemSideEffects?: boolean; decisionEvidenceKey?: string | null; decisionApprovalRef?: string | null },
  tx: Prisma.TransactionClient,
): Promise<{ completion: Awaited<ReturnType<typeof completeMilestone>>; code: string | undefined; counterpartCompleted: boolean }> {
  const skip = input.skipSystemSideEffects;
  const def = await tx.milestoneDefinition.findUnique({ where: { id: input.milestoneDefinitionId }, select: { code: true } });
  const counterCode = def?.code ? CONFIRM_BILATERAL_PAIRS[def.code] : undefined;
  let counterDefId: string | undefined;
  if (counterCode) {
    const counterDef = await tx.milestoneDefinition.findFirst({ where: { code: counterCode }, select: { id: true } });
    counterDefId = counterDef?.id;
  }

  const completion = await completeMilestone(
    { transactionId: input.transactionId, milestoneDefinitionId: input.milestoneDefinitionId, confirmer: input.confirmer, eventDate: input.eventDate ?? null, keyCollectionRequired: input.keyCollectionRequired, completedAt: input.completedAt, skipSystemSideEffects: skip, decisionEvidenceKey: input.decisionEvidenceKey ?? null, decisionApprovalRef: input.decisionApprovalRef ?? null },
    tx,
  );

  let counterpartCompleted = false;
  if (counterDefId) {
    const txRow = await tx.propertyTransaction.findUnique({ where: { id: input.transactionId }, select: { activeBuyerRoundId: true } });
    const scope = forRound(txRow?.activeBuyerRoundId ?? null, input.transactionId);
    const alreadyDone = await tx.milestoneCompletion.findFirst({
      where: { transactionId: input.transactionId, milestoneDefinitionId: counterDefId, state: "complete", ...milestoneScopeWhere(scope) },
    });
    if (!alreadyDone) {
      // The counterpart is grounded in the SAME validated evidence + human approval as the primary.
      await completeMilestone({ transactionId: input.transactionId, milestoneDefinitionId: counterDefId, confirmer: input.confirmer, eventDate: input.eventDate ?? null, skipSystemSideEffects: skip, decisionEvidenceKey: input.decisionEvidenceKey ?? null, decisionApprovalRef: input.decisionApprovalRef ?? null }, tx);
      counterpartCompleted = true;
    }
  }

  // Exchange Forecast sync: lock in the confirmed exchange date.
  if ((def?.code === "VM19" || def?.code === "PM26") && input.eventDate) {
    await tx.propertyTransaction.update({ where: { id: input.transactionId }, data: { expectedExchangeDate: input.eventDate } });
  }

  return { completion, code: def?.code, counterpartCompleted };
}

export async function completeMilestone(
  input: CompleteMilestoneInput,
  // 2026-07-07: widened from Prisma.TransactionClient to also accept a
  // standalone PrismaClient. scripts/seed-demo.ts passes its cross-env
  // client (STAGING_DATABASE_URL) here so milestone writes land in the
  // same DB as the parent PropertyTransaction row.
  tx?: Prisma.TransactionClient | PrismaClient,
  hints?: CompleteMilestoneHints,
) {
  const db = tx ?? prisma;

  const def =
    hints?.def ??
    (await db.milestoneDefinition.findUnique({
      where: { id: input.milestoneDefinitionId },
      // name feeds the solicitor-confirm summary fallback below.
      select: { code: true, name: true, summaryTemplate: true, side: true },
    }));
  if (!def) throw new Error("Milestone definition not found");

  // Round-scoped: PM12-⊃-VM9 cross-side prereq handled by the OR in
  // forRound. The same scope is reused below for the row find + the
  // out-of-order rows read + the allCurrentCompletions read.
  // Round id retained explicitly so the create-branch can stamp
  // buyerRoundId on purchaser-side new rows.
  let activeBuyerRoundId: string | null;
  let agencyIdForDecision: string | null = null;
  if (hints && "activeBuyerRoundId" in hints && hints.activeBuyerRoundId !== undefined) {
    activeBuyerRoundId = hints.activeBuyerRoundId;
    // agencyId is needed for the decision scope key; hints only carry the round.
    agencyIdForDecision = (await db.propertyTransaction.findUnique({ where: { id: input.transactionId }, select: { agencyId: true } }))?.agencyId ?? null;
  } else {
    const txRowForScope = await db.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { activeBuyerRoundId: true, agencyId: true },
    });
    activeBuyerRoundId = txRowForScope?.activeBuyerRoundId ?? null;
    agencyIdForDecision = txRowForScope?.agencyId ?? null;
  }
  const scope = forRound(activeBuyerRoundId, input.transactionId);

  // Prerequisite guard. When prereqs aren't met we throw a structured
  // error so the UI (the ReminderCard Done button) can surface a toast
  // naming the specific missing milestone instead of silently failing
  // and looping (the original bug behind the 46 Ramilles Close
  // "kept clicking Done" report).
  const prereqCodes = DIRECT_PREREQUISITES[def.code] ?? [];
  if (prereqCodes.length > 0 && !input.bypassPrereqs) {
    const prereqDefs = await db.milestoneDefinition.findMany({
      where: { code: { in: prereqCodes } },
      select: { id: true, code: true, name: true },
    });
    const satisfiedRows = await db.milestoneCompletion.findMany({
      where: {
        transactionId: input.transactionId,
        milestoneDefinitionId: { in: prereqDefs.map((d) => d.id) },
        state: { in: ["complete", "not_required"] },
        ...milestoneScopeWhere(scope),
      },
      select: { milestoneDefinitionId: true },
    });
    const satisfiedIds = new Set(satisfiedRows.map((r) => r.milestoneDefinitionId));
    const missing = prereqDefs
      .filter((d) => !satisfiedIds.has(d.id))
      .map((d) => ({ code: d.code, name: d.name }));
    if (missing.length > 0) {
      throw Object.assign(new Error("PREREQUISITES_NOT_COMPLETE"), {
        targetCode: def.code,
        missing,
      });
    }
  }

  // Exchange-gate enforcement (audit P1-7). VM18/PM25 have NO DIRECT_PREREQUISITES
  // entry, so the generic prereq guard above never covers them — the gate's only
  // protection is the locked→available state that maybeUnlockExchangeGate maintains
  // (it opens the gate only once every same-side blocksExchange milestone is
  // complete or not-required). The agent action + API route never checked that
  // state, so a crafted request could complete a LOCKED gate and skip required
  // legal steps. Enforce it here at the single chokepoint, for EVERY caller.
  // bypassPrereqs does not reach here for a gate code (it is only used for the
  // internal cross-side reflections: PM20→VM21 and the VM7↔PM7 contract-pack
  // pair), so the gate can't be bypassed that way either.
  if (EXCHANGE_GATE_CODES.has(def.code)) {
    const gateRow = await db.milestoneCompletion.findFirst({
      where: {
        transactionId: input.transactionId,
        milestoneDefinitionId: input.milestoneDefinitionId,
        ...milestoneScopeWhere(scope),
      },
      select: { state: true },
    });
    if (!gateRow || gateRow.state === "locked") {
      throw Object.assign(new Error("EXCHANGE_GATE_LOCKED"), { targetCode: def.code });
    }
  }

  // Solicitor confirms get their own summary voice. The seeded
  // summaryTemplates are written from the AGENT-confirm perspective
  // ("{agent} received confirmation from {solicitor} that…", "{agent}
  // confirmed that {purchasers}'s solicitor has…"), which reads as
  // nonsense when the confirmer IS that solicitor — the firm appears to
  // report its own action second-hand (founder report, 2026-08-19).
  // The firm name + the solicitor-facing step label states it plainly.
  const summaryText =
    input.confirmer.kind === "auto"
      ? confirmationSentence({
          code: def.code,
          side: def.side as "vendor" | "purchaser",
          confirmer: null,
          sideContacts: [],
          milestoneName: def.name,
        })
      : input.confirmer.kind === "solicitor"
        ? solicitorConfirmationSentence(input.confirmer.firmName, def.code, def.name)
        : input.confirmer.kind === "advisor"
          ? advisorConfirmationSentence(input.confirmer.displayName, def.code, def.name)
          : def.summaryTemplate
            ? await generateSummaryText(input.transactionId, def.summaryTemplate, input.confirmer.name, db)
            : null;

  // Derive provenance from the confirmer.
  // - completedById: User.id when an agent confirms; null when a contact
  //   confirms via portal (the FK targets the User table, not Contact).
  // - confirmedByPortal: true for contact (client portal) confirms; false otherwise.
  // - confirmedBySolicitor*: set when a solicitor confirms via /s/<token>; null otherwise.
  const completedById = input.confirmer.kind === "user" ? input.confirmer.id : null;
  const confirmedByPortal = input.confirmer.kind === "contact";
  const confirmedBySolicitorFirmId =
    input.confirmer.kind === "solicitor" ? input.confirmer.firmId : null;
  const confirmedBySolicitorContactId =
    input.confirmer.kind === "solicitor" ? input.confirmer.contactId : null;
  const confirmedByBrokerFirmId =
    input.confirmer.kind === "advisor" ? input.confirmer.firmId : null;
  const confirmedByBrokerContactId =
    input.confirmer.kind === "advisor" ? input.confirmer.contactId : null;
  // Which client Contact confirmed via their own portal link (each client has
  // their own token), so we can name them rather than a generic "Client".
  const confirmedByContactId = input.confirmer.kind === "contact" ? input.confirmer.id : null;

  // Decision context for the canonical transition mechanism. Mechanism from the confirmer; the real
  // agency USER id is the actor for an agent confirm, else null → a mechanism sentinel (portal/solicitor/
  // advisor/automated). completeMilestone is never the MCP evidence path (that supplies its own evidence
  // context separately), so basisKind is always 'manual' here.
  // basisKind='evidence' ONLY with a validated correspondence key (never inferred from the actor);
  // otherwise the mechanism comes from the confirmer kind.
  const decisionMechanism: MilestoneMechanism =
    input.decisionEvidenceKey ? "evidence"
      : input.confirmer.kind === "contact" ? "portal"
        : input.confirmer.kind === "solicitor" ? "solicitor"
          : input.confirmer.kind === "advisor" ? "advisor"
            : input.confirmer.kind === "auto" ? "automated"
              : "manual";
  const decisionCtx: MilestoneDecisionContext = {
    agencyId: agencyIdForDecision,
    side: def.side as "vendor" | "purchaser",
    code: def.code,
    transactionId: input.transactionId,
    mechanism: decisionMechanism,
    actorUserId: completedById,
    evidenceCorrespondenceKey: input.decisionEvidenceKey ?? null,
    approvalRef: input.decisionApprovalRef ?? null,
  };
  const decisionsEnabled = await decisionsActive(db as Prisma.TransactionClient);

  // Find-then-update-or-create: see comment above initializeMilestoneCompletions
  // for why the compound upsert key no longer exists.
  //
  // 2026-07-13 fix (Chunk 1c): first-writer-wins on concurrent confirms.
  // When two agents click Done on the same milestone within a fraction
  // of a second, both findFirst calls used to see the same
  // pre-completion row, then both would update it - the LATER writer's
  // completedById + completedAt would silently overwrite the earlier
  // one, leading to wrong attribution in the activity feed and downstream
  // side effects firing twice.
  //
  // Now: the update path uses updateMany with a state filter so only
  // one call actually writes. The other call's updateMany returns
  // count=0 and we return early with the row as it stands (side effects
  // already ran for the winner). The create path catches P2002
  // (unique-constraint violation) and treats it as "someone else won".
  const existingForComplete = await db.milestoneCompletion.findFirst({
    where: {
      transactionId: input.transactionId,
      milestoneDefinitionId: input.milestoneDefinitionId,
      ...milestoneScopeWhere(scope),
    },
    select: { id: true },
  });

  let completion: Awaited<ReturnType<typeof db.milestoneCompletion.update>>;
  let wonRace = true;

  if (existingForComplete) {
    // Update path: conditional write via the canonical mechanism's updateMany guard. Only lands the
    // write if the row is NOT already in "complete" state - so the second concurrent confirmer's
    // updateMany matches 0 rows (changed=false). The decision is recorded iff this call transitioned it.
    const r = await applyMilestoneTransition(
      db,
      {
        update: {
          id: existingForComplete.id,
          guard: { state: { not: "complete" } },
          data: {
            state: "complete",
            completedAt: input.completedAt ?? new Date(),
            eventDate: input.eventDate ?? null,
            // undefined = leave untouched (non-booking steps never pass it).
            keyCollectionRequired: input.keyCollectionRequired ?? undefined,
            signedInPerson: input.signedInPerson ?? undefined,
            // Default to false (not "leave untouched") on re-complete: an agent
            // confirming a booking step IS the confirmation, so a stale "awaiting"
            // flag left over from an earlier client booking must not survive and
            // wrongly re-show the hub's "client booked this" card (critique #297).
            // The portal client-booking path passes true explicitly, so it wins.
            awaitingBookingConfirmation: input.awaitingBookingConfirmation ?? false,
            completedById,
            confirmedByPortal,
            confirmedBySolicitorFirmId,
            confirmedBySolicitorContactId,
            confirmedByBrokerFirmId,
            confirmedByBrokerContactId,
            confirmedByContactId,
            reflected: input.reflected ?? false,
            summaryText,
            notRequiredReason: null,
            // 2026-07-13 (Chunk 6a): if the row was previously NR'd, flipping
            // to "complete" should drop the NR attribution so the timeline
            // doesn't render both "marked not required by X" and "completed
            // by Y" on the same milestone.
            notRequiredById: null,
            notRequiredAt: null,
          },
        },
      },
      "complete",
      decisionCtx,
      { decisionsEnabled },
    );
    wonRace = r.changed;
    completion = r.completion;
  } else {
    // Create path: try to create; if the partial unique index catches
    // a concurrent create (P2002) we lost the race and re-fetch the
    // existing row.
    try {
      const r = await applyMilestoneTransition(
        db,
        {
          create: {
            data: {
              transactionId: input.transactionId,
              milestoneDefinitionId: input.milestoneDefinitionId,
              state: "complete",
              completedAt: input.completedAt ?? new Date(),
              eventDate: input.eventDate ?? null,
              keyCollectionRequired: input.keyCollectionRequired ?? undefined,
              signedInPerson: input.signedInPerson ?? undefined,
              awaitingBookingConfirmation: input.awaitingBookingConfirmation ?? undefined,
              completedById,
              confirmedByPortal,
              confirmedBySolicitorFirmId,
              confirmedBySolicitorContactId,
              confirmedByBrokerFirmId,
              confirmedByBrokerContactId,
              confirmedByContactId,
              reflected: input.reflected ?? false,
              summaryText,
              // Stamp the active round on purchaser-side rows; vendor rows
              // stay file-level (NULL). Same attribution rule as
              // initializeMilestoneCompletions + Phase 0 backfill.
              buyerRoundId: def.side === "purchaser" ? activeBuyerRoundId : null,
            },
          },
        },
        "complete",
        decisionCtx,
        { decisionsEnabled },
      );
      completion = r.completion;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== "P2002") throw err;
      // Concurrent create won the race. Re-fetch and return early.
      completion = await db.milestoneCompletion.findFirstOrThrow({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: input.milestoneDefinitionId,
          ...milestoneScopeWhere(scope),
        },
      });
      wonRace = false;
    }
  }

  if (!wonRace) {
    // Another concurrent completeMilestone call already wrote this row.
    // Side effects (unlockDirectDependents, autoCompleteRemindersForMilestone,
    // maybeStampExchange etc.) have already run for the winner - skip
    // them here so they don't fire twice.
    return completion;
  }

  // Post-state-write side effects (lines 641-738).
  //
  // CRITICAL: the MilestoneCompletion row was written above at 598-639. Every
  // call below runs inside the same ptx transaction context — if ANY of them
  // throws, the transaction rolls back and the milestone save is lost.
  //
  // Each call is therefore wrapped in its own narrow try/catch with
  // console.error so:
  //   - The milestone state row stays committed.
  //   - completeMilestone returns the row to the caller.
  //   - confirmMilestoneAction / confirmExchangeReconciliationAction return
  //     their success payload and the client fires the confetti.
  //   - The actual stack lives in Vercel runtime logs for root-cause work.
  //
  // The cost when a side effect fails: a chase reminder that doesn't auto-clear,
  // an exchange that doesn't get exchangedAt stamped, or a missing Command
  // Centre event log. All are recoverable and visible in logs; none break the
  // user-facing flow.
  //
  // Added 2026-06-07 after the staging deploy 500'd on VM19 confirmations
  // (drawer-fills-then-fails sequence). Throw was inside this side-effect
  // chain; the surgical wraps isolate side effects from the row save.

  // Cast tx to Prisma.TransactionClient when passing to helpers that
  // haven't been widened to accept a full PrismaClient. A standalone
  // PrismaClient structurally satisfies the TransactionClient surface
  // for CRUD ops, so this cast is safe at runtime.
  const txForHelpers = tx as Prisma.TransactionClient | undefined;

  // MCP restricted-transaction safety (Phase 2 defect 1): the best-effort wraps below
  // deliberately swallow a failing in-transaction side effect so the ordinary app path
  // never 500s on a recoverable side effect (added 2026-06-07). But the MCP path runs
  // completeMilestone inside ONE restricted Postgres transaction; a failing write there
  // (e.g. a permission-denied on an un-granted table) ABORTS the whole transaction, after
  // which every later statement — and the commit — fails with a masking 25P02 ("current
  // transaction is aborted") that hides the genuine cause. We capture the FIRST swallowed
  // error here and, at the end of the side-effect chain, surface it on the MCP path if the
  // transaction has actually aborted (probed), so the real error is never obscured.
  let firstHelperError: unknown = null;

  try {
    // Pass the round we already resolved so the helper skips a redundant
    // activeBuyerRoundId read (3a). "prereq_satisfied" is the default cause,
    // stated explicitly only so we can reach the hint param.
    await unlockDirectDependents(input.transactionId, def.code, txForHelpers, "prereq_satisfied", activeBuyerRoundId);
  } catch (err) {
    console.error("[completeMilestone] unlockDirectDependents failed:", err);
    firstHelperError ??= err;
  }

  try {
    await autoCompleteRemindersForMilestone(input.transactionId, def.code, "Milestone completed", txForHelpers);
  } catch (err) {
    console.error("[completeMilestone] autoCompleteRemindersForMilestone failed:", err);
    firstHelperError ??= err;
  }

  // Cancel any active ClientChaseState rows for this milestone. Without this,
  // the "chase X of 2" record survives after the milestone completes and the
  // /agent/transactions/[id] "Upcoming (predicted)" list keeps showing ghost
  // chases for a milestone that's already done. Third stale-CCS case after
  // withdrawn-file + old-buyer-round (see scripts/sweep-stale-ccs.ts).
  try {
    // 2026-07-13 (Chunk 6f/7): record why the chase state moved to
    // cancelled - plain English so the chase-history panel reads WYSIWYG.
    await db.clientChaseState.updateMany({
      where: { transactionId: input.transactionId, milestoneCode: def.code, status: "active" },
      data: { status: "cancelled", statusReason: "Milestone confirmed" },
    });
  } catch (err) {
    console.error("[completeMilestone] cancel ClientChaseState failed:", err);
    firstHelperError ??= err;
  }

  try {
    // Reuse the already-resolved round (3a) — skips a redundant read.
    await maybeUnlockExchangeGate(input.transactionId, def.side, completedById, txForHelpers, activeBuyerRoundId);
  } catch (err) {
    console.error("[completeMilestone] maybeUnlockExchangeGate failed:", err);
    firstHelperError ??= err;
  }

  // Command Centre → Proposed updates: any pending "confirm" proposal for this
  // step is now moot (the step just completed — here, or anywhere else). Mark it
  // superseded so it doesn't sit stale in the review inbox or get re-approved.
  try {
    await db.milestoneProposal.updateMany({
      where: {
        transactionId: input.transactionId,
        milestoneCode: def.code,
        status: "pending",
        actionType: "confirm",
      },
      data: { status: "superseded", decidedAt: new Date() },
    });
  } catch (err) {
    console.error("[completeMilestone] supersede pending proposals failed:", err);
    firstHelperError ??= err;
  }

  // Enquiries rework: open the enquiries tracker when enquiries are raised /
  // received, close it when satisfied.
  try {
    await syncEnquiryTracker(input.transactionId, def.code, txForHelpers);
  } catch (err) {
    console.error("[completeMilestone] syncEnquiryTracker failed:", err);
    firstHelperError ??= err;
  }

  // Enquiries rework: the pre-loop "get enquiries raised" chase — opens when
  // searches are ordered, closes when enquiries are raised.
  try {
    await syncRaiseChase(input.transactionId, def.code, txForHelpers);
  } catch (err) {
    console.error("[completeMilestone] syncRaiseChase failed:", err);
    firstHelperError ??= err;
  }

  // Enquiries "satisfied" pair: the buyer's "all enquiries satisfied" (PM20)
  // and the seller's mirror (VM21) are ONE real-world event — the enquiry
  // stage closing — seen from two desks. Confirming EITHER side now completes
  // both (founder decision, 2026-09-29). This used to be one-directional
  // PM20→VM21, which let an agent tick the seller side (VM21) and silently
  // leave the buyer's PM20 open with no client email — a mis-click trap, since
  // both steps sit on the Steps tab at once. "Satisfied" is staff/solicitor-
  // only (both codes are in PORTAL_AGENT_ONLY_CODES), so a client never lands
  // here. Living at this single chokepoint guarantees the two sides never
  // desync across every confirm path (agent app, solicitor /s/ link, API
  // route, chase, reconciliation). The recursive call bypasses the prereq
  // guard because the mirror must not be blocked by the other side's chain;
  // recursion terminates on the counterpart's already-complete row (first-
  // writer-wins early return above), so a double-fire is a safe no-op. The
  // matching client emails are sent together by fireAutoCounterpartEmails via
  // AUTO_COUNTERPART_OF (PM20↔VM21): whichever side is clicked, PM20's copy
  // (which carries both the buyer and seller blocks) is the one that renders.
  const satCounterpart = def.code === "PM20" ? "VM21" : def.code === "VM21" ? "PM20" : null;
  if (satCounterpart) {
    try {
      const mirror = await db.milestoneDefinition.findFirst({
        where: { code: satCounterpart },
        select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
      });
      if (mirror) {
        // Attribution aligned with the enquiries "raised" pair (Ellis,
        // 2026-09-29): an internal user confirming carries that user onto the
        // mirror; a CLIENT or SOLICITOR confirming attributes the mirror to the
        // file's overseer (assigned SP if outsourced, else the managing agent)
        // — never the confirming party, so neither side sees the other as
        // having completed their step.
        let mirrorConfirmer: Confirmer = input.confirmer;
        if (input.confirmer.kind !== "user") {
          const owner = await db.propertyTransaction.findUnique({
            where: { id: input.transactionId },
            select: {
              serviceType: true,
              assignedUser: { select: { id: true, name: true } },
              agentUser: { select: { id: true, name: true } },
            },
          });
          const overseer = owner?.serviceType === "outsourced" ? owner.assignedUser : owner?.agentUser;
          mirrorConfirmer = overseer
            ? { kind: "user", id: overseer.id, name: overseer.name ?? "" }
            : { kind: "auto" };
        }
        await completeMilestone(
          {
            transactionId: input.transactionId,
            milestoneDefinitionId: mirror.id,
            confirmer: mirrorConfirmer,
            reflected: true,
            bypassPrereqs: true,
          },
          tx,
          { def: mirror, activeBuyerRoundId },
        );
      }
    } catch (err) {
      console.error("[completeMilestone] PM20<->VM21 reflection failed:", err);
      firstHelperError ??= err;
    }
  }

  // Contract-pack pair: the seller's "draft contract pack issued" (VM7) and
  // the buyer's "draft contract pack received" (PM7) are ONE real-world
  // handover seen from two desks — you can't receive a pack that was never
  // issued, and an issued pack has landed with the buyer's solicitor.
  // Confirming EITHER side completes both (founder decision, 2026-09-17; the
  // money-on-account gate that used to sit on PM7 moved to PM8 in
  // lib/milestone-prerequisites.ts). Same chokepoint reasoning as PM20→VM21
  // above: every confirm path runs through here, so the sides can't desync.
  // The mirrored call carries the same event date so expected-days data stays
  // truthful. Recursion terminates on the counterpart's already-complete row
  // (first-writer-wins early return above); bypassPrereqs covers the
  // buyer-confirms-first case, where the seller-side chain (forms returned
  // etc.) may legitimately be un-ticked — those show as out-of-order.
  const dcpCounterpart = def.code === "VM7" ? "PM7" : def.code === "PM7" ? "VM7" : null;
  if (dcpCounterpart) {
    try {
      const other = await db.milestoneDefinition.findFirst({
        where: { code: dcpCounterpart },
        // Full hint shape (Phase 4): same single query, and the recursive
        // call below no longer re-reads the definition or the round id.
        select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
      });
      if (other) {
        // Attribution aligned with the enquiries pairs (#278): an internal user
        // confirming carries that user onto the mirror; a CLIENT or SOLICITOR
        // confirming attributes the mirror to the file's overseer (assigned SP
        // if outsourced, else the managing agent) — never the confirming party,
        // so neither side reads as having completed the other's step. (Was a
        // provenance-less "auto" twin close; the contract pack is now the only
        // pair that wasn't on this rule.)
        let mirrorConfirmer: Confirmer = input.confirmer;
        if (input.confirmer.kind !== "user") {
          const owner = await db.propertyTransaction.findUnique({
            where: { id: input.transactionId },
            select: {
              serviceType: true,
              assignedUser: { select: { id: true, name: true } },
              agentUser: { select: { id: true, name: true } },
            },
          });
          const overseer = owner?.serviceType === "outsourced" ? owner.assignedUser : owner?.agentUser;
          mirrorConfirmer = overseer
            ? { kind: "user", id: overseer.id, name: overseer.name ?? "" }
            : { kind: "auto" };
        }
        await completeMilestone(
          {
            transactionId: input.transactionId,
            milestoneDefinitionId: other.id,
            confirmer: mirrorConfirmer,
            reflected: true,
            eventDate: input.eventDate,
            completedAt: input.completedAt,
            bypassPrereqs: true,
          },
          tx,
          { def: other, activeBuyerRoundId },
        );
      }
    } catch (err) {
      console.error(`[completeMilestone] ${def.code}→${dcpCounterpart} contract-pack reflection failed:`, err);
      firstHelperError ??= err;
    }
  }

  // Signed-in-person (critique #3): confirming the "contract issued" step (VM16/PM22)
  // with the signed-with-solicitor tick auto-completes the SAME side's "returned" step
  // (VM17/PM23), carrying the flag so its client emails use the in-person variant. The
  // mirrored step is email-silent at this layer (emails are driven by the action's
  // after() block); its prereq (the step being confirmed now) is satisfied, so
  // bypassPrereqs is defence-in-depth.
  const sipNext = input.signedInPerson ? (def.code === "VM16" ? "VM17" : def.code === "PM22" ? "PM23" : null) : null;
  if (sipNext) {
    try {
      const next = await db.milestoneDefinition.findFirst({
        where: { code: sipNext },
        select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
      });
      if (next) {
        await completeMilestone(
          {
            transactionId: input.transactionId,
            milestoneDefinitionId: next.id,
            confirmer: { kind: "auto" },
            eventDate: input.eventDate,
            completedAt: input.completedAt,
            signedInPerson: true,
            bypassPrereqs: true,
          },
          tx,
          { def: next, activeBuyerRoundId },
        );
      }
    } catch (err) {
      console.error(`[completeMilestone] ${def.code}→${sipNext} signed-in-person reflection failed:`, err);
      firstHelperError ??= err;
    }
  }

  // PM11 (mortgage offer received): auto-pencil a 6-month expiry on the buyer's
  // move info, anchored on the day the offer is confirmed. Gives the hub card,
  // the portal and the reminders a date to work from. Flagged approx (shown to
  // the buyer as "approx" until a real date is entered); never overwrites an
  // existing expiry. Buyer side only for now (seller onward deferred, docs/TODO).
  // Best-effort — must not block the confirmation. (critique 2026-09-30)
  if (def.code === "PM11") {
    try {
      const existing = await db.clientMoveInfo.findUnique({
        where: { transactionId_side: { transactionId: input.transactionId, side: "purchaser" } },
        select: { mortgageOfferExpiry: true },
      });
      if (!existing?.mortgageOfferExpiry) {
        const expiry = new Date(input.eventDate ?? new Date());
        expiry.setMonth(expiry.getMonth() + 6);
        await db.clientMoveInfo.upsert({
          where: { transactionId_side: { transactionId: input.transactionId, side: "purchaser" } },
          create: { transactionId: input.transactionId, side: "purchaser", mortgageOfferExpiry: expiry, mortgageOfferExpiryApprox: true },
          update: { mortgageOfferExpiry: expiry, mortgageOfferExpiryApprox: true },
        });
      }
    } catch (err) {
      console.error("[completeMilestone] PM11 mortgage-offer-expiry auto-set failed:", err);
      firstHelperError ??= err;
    }
  }

  // Enquiries pair (critique #20): the buyer's "initial enquiries raised" (PM14)
  // and the seller's "initial enquiries received" (VM10) are ONE event — the
  // buyer's solicitor raising enquiries IS the seller's solicitor receiving
  // them. Confirming EITHER side completes both in the same instant, so a
  // delayed second confirm can't fire a stale "new enquiries" email at the other
  // client (the bug on 26 The Copse). Same chokepoint + first-writer-wins
  // recursion termination as the contract-pack pair above. The counterpart's
  // CLIENT email is fired separately by fireAutoCounterpartEmails
  // (AUTO_COUNTERPART_OF) in the confirm action.
  //
  // Attribution (Ellis, Option A + refinement): if an internal user confirmed,
  // both sides carry that user. If a CLIENT or SOLICITOR confirmed their own side
  // from the portal, the mirrored side is attributed to whoever OVERSEES the file
  // — the assigned Sales Progressor when outsourced, else the managing agent —
  // never the confirming client, so a buyer/seller never shows as having
  // completed the OTHER side's step.
  const enqCounterpart = def.code === "PM14" ? "VM10" : def.code === "VM10" ? "PM14" : null;
  if (enqCounterpart) {
    try {
      const other = await db.milestoneDefinition.findFirst({
        where: { code: enqCounterpart },
        select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
      });
      if (other) {
        let mirrorConfirmer: Confirmer = input.confirmer;
        if (input.confirmer.kind !== "user") {
          const owner = await db.propertyTransaction.findUnique({
            where: { id: input.transactionId },
            select: {
              serviceType: true,
              assignedUser: { select: { id: true, name: true } },
              agentUser: { select: { id: true, name: true } },
            },
          });
          const overseer = owner?.serviceType === "outsourced" ? owner.assignedUser : owner?.agentUser;
          mirrorConfirmer = overseer
            ? { kind: "user", id: overseer.id, name: overseer.name ?? "" }
            : { kind: "auto" };
        }
        await completeMilestone(
          {
            transactionId: input.transactionId,
            milestoneDefinitionId: other.id,
            confirmer: mirrorConfirmer,
            reflected: true,
            eventDate: input.eventDate,
            completedAt: input.completedAt,
            bypassPrereqs: true,
          },
          tx,
          { def: other, activeBuyerRoundId },
        );
      }
    } catch (err) {
      console.error(`[completeMilestone] ${def.code}→${enqCounterpart} enquiries reflection failed:`, err);
      firstHelperError ??= err;
    }
  }

  // Self-resolve outOfOrderCompletion flags: clear them when their full prereq
  // chain is now satisfied (the agent re-confirmed the missing upstream milestone).
  // Round-scoped: the active round's PMs + vendor file-level. Archived
  // rounds' out-of-order flags stay frozen.
  try {
    const outOfOrderRows = await db.milestoneCompletion.findMany({
      where: {
        transactionId: input.transactionId,
        outOfOrderCompletion: true,
        ...milestoneScopeWhere(scope),
      },
      select: { milestoneDefinitionId: true },
    });
    if (outOfOrderRows.length > 0) {
      const allCurrentCompletions = await db.milestoneCompletion.findMany({
        where: { transactionId: input.transactionId, ...milestoneScopeWhere(scope) },
        select: { milestoneDefinitionId: true, state: true },
      });
      const resolveStateMap = new Map(allCurrentCompletions.map((c) => [c.milestoneDefinitionId, c.state as string]));
      resolveStateMap.set(input.milestoneDefinitionId, "complete");
      const allDefCodes = await db.milestoneDefinition.findMany({ select: { id: true, code: true } });
      const resolveCodeToId = new Map(allDefCodes.map((d) => [d.code, d.id]));
      const resolveIdToCode = new Map(allDefCodes.map((d) => [d.id, d.code]));
      const toResolve: string[] = [];
      for (const { milestoneDefinitionId } of outOfOrderRows) {
        const code = resolveIdToCode.get(milestoneDefinitionId);
        if (!code) continue;
        const allPrereqs = collectAllPrereqCodes(code);
        const allSatisfied = allPrereqs.every((prereqCode) => {
          const pid = resolveCodeToId.get(prereqCode);
          if (!pid) return true;
          const s = resolveStateMap.get(pid);
          return s === "complete" || s === "not_required";
        });
        if (allSatisfied) toResolve.push(milestoneDefinitionId);
      }
      if (toResolve.length > 0) {
        await db.milestoneCompletion.updateMany({
          where: {
            transactionId: input.transactionId,
            milestoneDefinitionId: { in: toResolve },
            outOfOrderCompletion: true,
            ...milestoneScopeWhere(scope),
          },
          data: { outOfOrderCompletion: false },
        });
      }
    }
  } catch (err) {
    console.error("[completeMilestone] out-of-order resolution failed:", err);
    firstHelperError ??= err;
  }

  // An MCP receipt may be the final statement of a reviewed transaction.
  // Finish the timestamp write before that transaction closes.
  if (input.skipSystemSideEffects && txForHelpers) await touchLastActivity(input.transactionId, txForHelpers);
  else touchLastActivity(input.transactionId, txForHelpers).catch(() => {});

  // Payments: stamp exchangedAt + (for non-trial files) billedAtExchange + priceAtExchange.
  // Runs inside the same tx as the completion write so the stamp is atomic with the
  // milestone state change. Bilateral-safe: confirmMilestoneAction fires completeMilestone
  // twice for VM19/PM26 (primary + counterpart) on the SAME PropertyTransaction; the
  // helper's NULL-guarded updateMany ensures only the first call writes billedAtExchange.
  // See lib/services/billing-trigger.ts for the full reasoning.
  try {
    await maybeStampExchange(input.transactionId, def.code, txForHelpers);
  } catch (err) {
    console.error("[completeMilestone] maybeStampExchange failed:", err);
    firstHelperError ??= err;
  }

  // POST-commit SYSTEM side effects below use the module `prisma` and/or touch
  // cross-scope data (other files) or external systems (email, Command Centre). The
  // MCP path skips them (skipSystemSideEffects) so it never falls back to a
  // privileged connection; they are handled separately (notifications in I-6,
  // cross-file cascade + event log as system jobs). Every app caller runs them.
  if (!input.skipSystemSideEffects) {
  // Chain milestone notifications (fire-and-forget; deduped via OutboundEmailQueue)
  if (def.code === "VM19" || def.code === "PM26") {
    enqueueChainMilestoneNotifications(input.transactionId, "EXCHANGE").catch(console.error);
    // Onward-visibility (3a): our exchange means the whole chain exchanged on the
    // same day. Cascade to the matching reported shadow tracker if one exists:
    //   - our sale exchanging (VM19) -> the seller's onward purchase exchanged (PM26)
    //   - our purchase exchanging (PM26) -> the buyer's related sale exchanged (VM19)
    if (def.code === "VM19") {
      cascadeOnwardExchange(input.transactionId, "onward_purchase").catch(console.error);
    } else {
      cascadeOnwardExchange(input.transactionId, "related_sale").catch(console.error);
    }
  } else if (def.code === "VM20" || def.code === "PM27") {
    enqueueChainMilestoneNotifications(input.transactionId, "COMPLETION").catch(console.error);
    maybeEnqueueCelebration(input.transactionId).catch(console.error);
  }

  // Command Centre event log. Fires for EVERY completion (including bilateral
  // counterpart auto-confirms — each side IS a milestone confirmation per DECISION 4).
  // contracts_exchanged / sale_completed are gated to the vendor-side code only to
  // ensure each real-world occurrence emits exactly once across the bilateral pair.
  try {
    await recordEvent({
      type: "milestone_confirmed",
      userId: completedById ?? undefined,
      entityType: "PropertyTransaction",
      entityId: input.transactionId,
      metadata: { code: def.code, side: def.side, confirmedByPortal },
    });
  } catch (err) {
    console.error("[completeMilestone] recordEvent(milestone_confirmed) failed:", err);
  }
  if (def.code === "VM19") {
    try {
      await recordEvent({
        type: "contracts_exchanged",
        userId: completedById ?? undefined,
        entityType: "PropertyTransaction",
        entityId: input.transactionId,
        metadata: { eventDate: input.eventDate?.toISOString() ?? null },
      });
    } catch (err) {
      console.error("[completeMilestone] recordEvent(contracts_exchanged) failed:", err);
    }
  } else if (def.code === "VM20") {
    try {
      await recordEvent({
        type: "sale_completed",
        userId: completedById ?? undefined,
        entityType: "PropertyTransaction",
        entityId: input.transactionId,
        metadata: { eventDate: input.eventDate?.toISOString() ?? null },
      });
    } catch (err) {
      console.error("[completeMilestone] recordEvent(sale_completed) failed:", err);
    }
  }
  } // end: skipSystemSideEffects guard (MCP path handles these as system jobs / I-6)

  // Referral ledger: flip a referral to "earned" when its trigger milestone lands
  // (buyer broker on PM5 = mortgage submitted; solicitor referrals on completion).
  // Best-effort — a ledger hiccup must never fail a milestone confirmation.
  // (referral-ledger arc, docs/active/referral-ledger/00-spec.md)
  try {
    await flipReferralEarnedForMilestone(db, input.transactionId, def.code, activeBuyerRoundId);
  } catch (err) {
    console.error("[completeMilestone] flipReferralEarnedForMilestone failed:", err);
    firstHelperError ??= err;
  }

  // MCP restricted-transaction safety (Phase 2 defect 1): if a best-effort side effect above
  // failed on the MCP path (skipSystemSideEffects is set ONLY by the MCP confirm path), and
  // that failure ABORTED the restricted Postgres transaction, surface the genuine first error
  // now — before completeMilestone returns and the caller's next statement (or the commit)
  // throws a masking 25P02 ("current transaction is aborted"). The abort is probed with a
  // trivial query rather than inferred from the error shape: on an aborted transaction it
  // throws 25P02; on a healthy one it succeeds and we preserve the original swallow (so a
  // non-poisoning failure, e.g. a not-found, still never fails the confirmation). The ordinary
  // app path (skipSystemSideEffects falsy) is completely unaffected — this block never runs.
  if (input.skipSystemSideEffects && firstHelperError && txForHelpers) {
    const aborted = await txForHelpers.$queryRaw`SELECT 1`.then(() => false).catch(() => true);
    if (aborted) throw firstHelperError;
  }

  return completion;
}

// ── bulkCompleteMilestones ──────────────────────────────────────────────────

export async function bulkCompleteMilestones(
  milestoneDefinitionIds: string[],
  transactionId: string,
  completedById: string,
  completedByName: string,
  // When true, each row is stamped backfilledCompletion:true — a retrospective
  // bulk completion with no real elapsed timeline (e.g. cash→mortgage "offer
  // already received"). The timeframes analytics excludes these.
  backfilled = false
) {
  if (milestoneDefinitionIds.length === 0) return [];

  const baseTime = new Date();

  const defs = await prisma.milestoneDefinition.findMany({
    where: { id: { in: milestoneDefinitionIds } },
    select: { id: true, code: true, summaryTemplate: true, side: true },
  });
  const defMap = new Map(defs.map((d) => [d.id, d]));

  // Round-scoped throughout: fetched once, reused for prereq guard, the
  // find-by-(tx, def) inside the upsert, and the create-branch stamp.
  const txRowForScope = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true, agencyId: true },
  });
  const activeBuyerRoundId = txRowForScope?.activeBuyerRoundId ?? null;
  const bulkAgencyId = txRowForScope?.agencyId ?? null;
  const scope = forRound(activeBuyerRoundId, transactionId);
  // Feature gate evaluated ONCE for the whole bulk (no per-milestone feature query).
  const bulkDecisionsEnabled = await decisionsActive(prisma);

  // Prerequisite guard: each milestone's direct prereqs must be complete/NR in the
  // DB or also present in this batch (batch items satisfy each other).
  const batchCodes = new Set(defs.map((d) => d.code));
  for (const def of defs) {
    const prereqCodes = (DIRECT_PREREQUISITES[def.code] ?? []).filter((c) => !batchCodes.has(c));
    if (prereqCodes.length === 0) continue;
    const prereqDefs = await prisma.milestoneDefinition.findMany({
      where: { code: { in: prereqCodes } },
      select: { id: true },
    });
    const satisfied = await prisma.milestoneCompletion.count({
      where: {
        transactionId,
        milestoneDefinitionId: { in: prereqDefs.map((d) => d.id) },
        state: { in: ["complete", "not_required"] },
        ...milestoneScopeWhere(scope),
      },
    });
    if (satisfied < prereqDefs.length) {
      throw new Error(`Prerequisites not complete for milestone ${def.code} — confirm earlier milestones first`);
    }
  }

  const needsSummary = defs.some((d) => d.summaryTemplate);
  const tokens = needsSummary ? await resolveTemplateTokens(transactionId, completedByName) : null;

  const summaryTexts = milestoneDefinitionIds.map((defId) => {
    const def = defMap.get(defId);
    if (!def?.summaryTemplate || !tokens) return null;
    let text = def.summaryTemplate;
    for (const [key, value] of Object.entries(tokens)) {
      text = text.replaceAll(`{${key}}`, value);
    }
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  // Wrapped in $transaction so the find-then-(update|create) sequence
  // for each row is atomic; the partial unique index (purchaser:
  // (buyerRoundId, milestoneDefinitionId); vendor: (transactionId,
  // milestoneDefinitionId) WHERE buyerRoundId IS NULL) catches any
  // concurrent-create race with a P2002 error rather than letting two
  // rows land for the same (tx, def) pair.
  const results = await prisma.$transaction(async (ptx) =>
    Promise.all(
      milestoneDefinitionIds.map(async (defId, i) => {
        const existing = await ptx.milestoneCompletion.findFirst({
          where: { transactionId, milestoneDefinitionId: defId, ...milestoneScopeWhere(scope) },
          select: { id: true, state: true },
        });
        const def = defMap.get(defId);
        // Agent-initiated bulk confirm → mechanism 'manual', actor = the confirming user.
        const ctx: MilestoneDecisionContext = { agencyId: bulkAgencyId, side: (def?.side ?? "vendor") as "vendor" | "purchaser", code: def?.code ?? "", transactionId, mechanism: "manual", actorUserId: completedById };
        if (existing) {
          // Unconditional re-stamp preserved (no race guard); priorState suppresses a no-op decision.
          const r = await applyMilestoneTransition(
            ptx,
            {
              update: {
                id: existing.id,
                data: {
                  state: "complete",
                  completedAt: new Date(baseTime.getTime() + i),
                  completedById,
                  summaryText: summaryTexts[i],
                  notRequiredReason: null,
                  // 2026-07-13 (Chunk 6a): clear NR attribution when bulk-
                  // completing a previously-NR'd row too.
                  notRequiredById: null,
                  notRequiredAt: null,
                  backfilledCompletion: backfilled,
                },
              },
            },
            "complete",
            ctx,
            { decisionsEnabled: bulkDecisionsEnabled, priorState: existing.state as MilestoneAuthorityState | "locked" },
          );
          return r.completion;
        }
        const r = await applyMilestoneTransition(
          ptx,
          {
            create: {
              data: {
                transactionId,
                milestoneDefinitionId: defId,
                state: "complete",
                completedAt: new Date(baseTime.getTime() + i),
                completedById,
                summaryText: summaryTexts[i],
                buyerRoundId: def?.side === "purchaser" ? activeBuyerRoundId : null,
                backfilledCompletion: backfilled,
              },
            },
          },
          "complete",
          ctx,
          { decisionsEnabled: bulkDecisionsEnabled },
        );
        return r.completion;
      })
    )
  );

  // Unlock dependents and auto-complete reminders for each completed milestone
  await Promise.all(
    milestoneDefinitionIds.map(async (defId) => {
      const def = defMap.get(defId);
      if (!def?.code) return;
      await unlockDirectDependents(transactionId, def.code);
      return autoCompleteRemindersForMilestone(transactionId, def.code);
    })
  );

  // Check exchange gate for each affected side
  const uniqueSides = [...new Set(defs.map((d) => d.side))];
  await Promise.all(uniqueSides.map((side) => maybeUnlockExchangeGate(transactionId, side, completedById)));

  touchLastActivity(transactionId).catch(() => {});
  return results;
}

// ── reverseMilestone ────────────────────────────────────────────────────────

export async function reverseMilestone(
  transactionId: string,
  milestoneDefinitionId: string,
  completedById: string,
  completedByName: string,
  reason?: string,
  tx?: Prisma.TransactionClient,
  // Phase 4 (Batch 4A): when an MCP reversal drives this, the bound approval ref is
  // threaded onto the appended EvidencePositionDecision row so the append-only history
  // records WHICH approval authorised the reversal. Null on the ordinary UI path (unchanged).
  decisionApprovalRef?: string | null,
) {
  const db = tx ?? prisma;

  const def = await db.milestoneDefinition.findUnique({
    where: { id: milestoneDefinitionId },
    select: { name: true, code: true, side: true },
  });
  const revAgencyId = (await db.propertyTransaction.findUnique({ where: { id: transactionId }, select: { agencyId: true } }))?.agencyId ?? null;

  const scope = await getActiveRoundScope(db, transactionId);
  const row = await db.milestoneCompletion.findFirst({
    where: { transactionId, milestoneDefinitionId, ...milestoneScopeWhere(scope) },
    select: { id: true, state: true },
  });
  if (!row) {
    throw new Error(`MilestoneCompletion not found for tx=${transactionId} def=${milestoneDefinitionId}`);
  }
  // 2026-07-13 fix (Chunk 2c): also clear reconciledAtExchange and
  // reconciledAtClaim + outOfOrderCompletion. Without this, undoing a
  // milestone that was previously reconciled at exchange or claim left
  // those flags TRUE with state=available. Downstream logic that reads
  // the flag (progress %, phase detection, risk scoring) then behaves
  // as if the milestone was still past-exchange even after the undo.
  // Routed through the canonical mechanism: records a 'reversed' decision iff the row was actually
  // completed/NR before (priorState suppresses a no-op); mechanism 'manual', actor = the reversing user.
  await applyMilestoneTransition(
    db,
    {
      update: {
        id: row.id,
        data: {
          state: "available",
          completedAt: null,
          completedById: null,
          summaryText: null,
          reconciledAtExchange: false,
          reconciledAtClaim: false,
          outOfOrderCompletion: false,
          // 2026-07-13 (Chunk 6a): clear NR attribution too. Reversing an NR'd
          // milestone shouldn't leave a "marked not required by X on Y" trace
          // that the timeline could still surface — the completion row now
          // represents a fresh, unactioned milestone.
          notRequiredById: null,
          notRequiredAt: null,
          notRequiredReason: null,
          // A reversed booking is a fresh, unactioned step again — drop the
          // provisional-hold flag and the access answer so a later re-book
          // starts clean (used by the "send back to buyer" path).
          awaitingBookingConfirmation: false,
          keyCollectionRequired: null,
        },
      },
    },
    "available",
    { agencyId: revAgencyId, side: (def?.side ?? "vendor") as "vendor" | "purchaser", code: def?.code ?? "", transactionId, mechanism: "manual", actorUserId: completedById, reason: reason ?? null, approvalRef: decisionApprovalRef ?? null },
    { priorState: row.state as MilestoneAuthorityState | "locked" },
  );

  await db.outboundMessage.create({
    data: {
      transactionId,
      type: "internal_note",
      contactIds: [],
      content: `"${def?.name ?? "milestone"}" marked as incomplete.${reason ? ` Reason: ${reason}` : ""}`,
      createdById: completedById,
    },
  });
}

// ── bulkReverseMilestones ────────────────────────────────────────────────────

export async function bulkReverseMilestones(
  milestoneDefinitionIds: string[],
  transactionId: string,
  completedById: string,
  completedByName: string,
  tx?: Prisma.TransactionClient,
  // Phase 4 (Batch 4A): the originating human approval, threaded onto every CASCADED decision so all
  // consequential decisions trace to the approved action. Null on the ordinary UI path (unchanged).
  decisionApprovalRef?: string | null,
) {
  if (milestoneDefinitionIds.length === 0) return;

  const db = tx ?? prisma;

  const defs = await db.milestoneDefinition.findMany({
    where: { id: { in: milestoneDefinitionIds } },
    select: { id: true, name: true, code: true, side: true },
  });
  const nameMap = new Map(defs.map((d) => [d.id, d.name]));
  const defMap = new Map(defs.map((d) => [d.id, d]));
  const revAgencyId = (await db.propertyTransaction.findUnique({ where: { id: transactionId }, select: { agencyId: true } }))?.agencyId ?? null;
  const revDecisionsEnabled = await decisionsActive(db);

  // Bulk reverse: find each (tx, def) row and update by id. Behaviour
  // preserved — caller's expectation is that every supplied defId has a
  // corresponding completion row already; an updateMany filtered by
  // milestoneDefinitionId IN (...) AND transactionId would do the same
  // write in a single round-trip, but the parallel find→update style
  // preserves the existing per-row error semantics (throws if a row
  // is missing, which has never been hit because callers compute the
  // list from existing rows). Used by both the undo flow and (in
  // Phase 1 commit 6) the relist action's vendor reset.
  //
  // Round-scoped: forRound's OR picks vendor file-level OR active-round
  // purchaser per def. For relist's vendor reset (commit 6) the
  // milestoneDefinitionIds are VM codes; the OR still works because
  // forRound returns vendor file-level rows alongside the active round.
  const scope = await getActiveRoundScope(db, transactionId);
  await Promise.all(
    milestoneDefinitionIds.map(async (defId) => {
      const row = await db.milestoneCompletion.findFirst({
        where: { transactionId, milestoneDefinitionId: defId, ...milestoneScopeWhere(scope) },
        select: { id: true, state: true },
      });
      if (!row) {
        throw new Error(`MilestoneCompletion not found for tx=${transactionId} def=${defId}`);
      }
      const d = defMap.get(defId);
      // 2026-07-13 fix (Chunk 2c): clear reconciled flags on cascade
      // reversals too - matches the primary reverse path in
      // reverseMilestone. Same reasoning: state=locked with
      // reconciledAtExchange=true would mislead every downstream
      // reader that keys off the flag.
      // Routed through the mechanism (toState 'locked' → decidedState 'reversed'); priorState suppresses
      // a no-op on an already-unconfirmed row. A dependent cascade reversal is AUTOMATED; the user who
      // triggered the top-level undo/relist is preserved in `reason`, never presented as a per-row request.
      await applyMilestoneTransition(
        db,
        {
          update: {
            id: row.id,
            data: {
              state: "locked",
              completedAt: null,
              completedById: null,
              summaryText: null,
              reconciledAtExchange: false,
              reconciledAtClaim: false,
              outOfOrderCompletion: false,
              // 2026-07-13 (Chunk 6a): mirror reverseMilestone — clear NR
              // attribution on cascade reversals too.
              notRequiredById: null,
              notRequiredAt: null,
              notRequiredReason: null,
            },
          },
        },
        "locked",
        { agencyId: revAgencyId, side: (d?.side ?? "vendor") as "vendor" | "purchaser", code: d?.code ?? "", transactionId, mechanism: "automated", automatedTrigger: "cascade-reversal", actorUserId: null, reason: `cascade reversal (triggered by user ${completedById})`, approvalRef: decisionApprovalRef ?? null },
        { decisionsEnabled: revDecisionsEnabled, priorState: row.state as MilestoneAuthorityState | "locked" },
      );
    })
  );

  await Promise.all(
    milestoneDefinitionIds.map((defId) =>
      db.outboundMessage.create({
        data: {
          transactionId,
          type: "internal_note",
          contactIds: [],
          content: `"${nameMap.get(defId) ?? "milestone"}" marked as incomplete because an earlier milestone was reversed.`,
          createdById: completedById,
        },
      })
    )
  );
}

// ── markNotRequired ──────────────────────────────────────────────────────────

export async function markNotRequired(
  transactionId: string,
  milestoneDefinitionId: string,
  completedById: string,
  completedByName: string,
  reason: string,
  // Phase 4 (Batch 4A): MCP path options. `tx` runs the AUTHORITY write on the caller's transaction
  // (so the NR row + decision co-commit with the approval consume); `deferSideEffects` skips the
  // post-write side-effect block — the caller runs runNotRequiredSideEffects after commit (every item
  // in it is derived/self-healing: the nightly reconcile re-unlocks dependents, the reminders engine
  // deactivates NR-targeted logs on its next pass). `decisionApprovalRef` is threaded onto the
  // appended decision. Absent (UI path), behaviour is byte-identical to before.
  opts?: { tx?: Prisma.TransactionClient; deferSideEffects?: boolean; decisionApprovalRef?: string | null },
) {
  const readDb = opts?.tx ?? prisma;
  const def = await readDb.milestoneDefinition.findUnique({
    where: { id: milestoneDefinitionId },
    select: { name: true, code: true, side: true },
  });

  // $transaction wraps the find→(update|create) so the read and the
  // write are atomic; partial unique index catches concurrent-create
  // races. Replaces the prior `prisma.milestoneCompletion.upsert` whose
  // compound key (transactionId_milestoneDefinitionId) no longer exists.
  const runAuthorityWrite = async (ptx: Prisma.TransactionClient) => {
    const txRowForScope = await ptx.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { activeBuyerRoundId: true, agencyId: true },
    });
    const activeBuyerRoundId = txRowForScope?.activeBuyerRoundId ?? null;
    const scope = forRound(activeBuyerRoundId, transactionId);
    const nrDecisionsEnabled = await decisionsActive(ptx);
    const existing = await ptx.milestoneCompletion.findFirst({
      where: { transactionId, milestoneDefinitionId, ...milestoneScopeWhere(scope) },
      select: { id: true, state: true },
    });
    const nrCtx: MilestoneDecisionContext = { agencyId: txRowForScope?.agencyId ?? null, side: (def?.side ?? "vendor") as "vendor" | "purchaser", code: def?.code ?? "", transactionId, mechanism: "manual", actorUserId: completedById, reason, approvalRef: opts?.decisionApprovalRef ?? null };
    // 2026-07-13 (Chunk 6a): stamp NR attribution on the dedicated fields.
    // Keep completedById set (existing timeline reads still key off it) but
    // add notRequiredById + notRequiredAt so the UI can render "Marked not
    // required by X on Y" distinct from a real completion. Both cleared on
    // undo (reverseMilestone / bulkReverseMilestones / executeUndoMilestone).
    const nowTs = new Date();
    if (existing) {
      return (await applyMilestoneTransition(
        ptx,
        {
          update: {
            id: existing.id,
            data: {
              state: "not_required",
              completedAt: null,
              summaryText: null,
              completedById,
              notRequiredReason: reason,
              notRequiredById: completedById,
              notRequiredAt: nowTs,
            },
          },
        },
        "not_required",
        nrCtx,
        { decisionsEnabled: nrDecisionsEnabled, priorState: existing.state as MilestoneAuthorityState | "locked" },
      )).completion;
    }
    // Round-stamp purchaser-side new rows; vendor stays file-level.
    const newDef = await ptx.milestoneDefinition.findUnique({
      where: { id: milestoneDefinitionId },
      select: { side: true },
    });
    return (await applyMilestoneTransition(
      ptx,
      {
        create: {
          data: {
            transactionId,
            milestoneDefinitionId,
            state: "not_required",
            completedById,
            notRequiredReason: reason,
            notRequiredById: completedById,
            notRequiredAt: nowTs,
            buyerRoundId: newDef?.side === "purchaser" ? activeBuyerRoundId : null,
          },
        },
      },
      "not_required",
      nrCtx,
      { decisionsEnabled: nrDecisionsEnabled },
    )).completion;
  };
  const completion = opts?.tx ? await runAuthorityWrite(opts.tx) : await prisma.$transaction(runAuthorityWrite);

  // Post-write side-effects (dependents unlock, gate, note, chase cancel, reminder re-eval, CC event).
  // UI path: inline, same order as always. MCP path (deferSideEffects): the bridge runs the identical
  // helper after the atomic commit — each item is derived/self-healing, never an authority mutation.
  if (!opts?.deferSideEffects) {
    await runNotRequiredSideEffects({ transactionId, defCode: def?.code ?? null, defSide: (def?.side ?? null) as MilestoneSide | null, defName: def?.name ?? null, completedById, reason });
  }

  return completion;
}

// Extracted VERBATIM from markNotRequired's post-write block (Phase 4 Batch 4A) so the UI path runs
// it inline (unchanged order/behaviour) and the MCP bridge runs the SAME code post-commit. Not new
// business logic — a behaviour-preserving extraction.
export async function runNotRequiredSideEffects(input: {
  transactionId: string;
  defCode: string | null;
  defSide: MilestoneSide | null;
  defName: string | null;
  completedById: string;
  reason: string;
}): Promise<void> {
  const { transactionId, defCode, defSide, defName, completedById, reason } = input;
  // NR also unlocks dependents (NR counts as satisfied for prereq purposes)
  if (defCode) {
    await unlockDirectDependents(transactionId, defCode, undefined, "not_required_satisfied");
  }
  if (defSide) {
    await maybeUnlockExchangeGate(transactionId, defSide, completedById);
  }

  await prisma.outboundMessage.create({
    data: {
      transactionId,
      type: "internal_note",
      contactIds: [],
      content: `"${defName ?? "milestone"}" marked as not required. Reason: ${reason}`,
      createdById: completedById,
    },
  });

  // Cancel any active ClientChaseState for this milestone (audit P2/B1). Mirrors
  // completeMilestone: marking a step Not Required resolves it, so the client
  // chase must stop too. Without this the client-escalation pass
  // (findEscalationCandidates) later escalates the still-active chase and hands
  // the agent a spurious "client silent for 14 days" task for a step that is
  // already resolved.
  if (defCode) {
    try {
      await prisma.clientChaseState.updateMany({
        where: { transactionId, milestoneCode: defCode, status: "active" },
        data: { status: "cancelled", statusReason: "Milestone marked not required" },
      });
    } catch (err) {
      console.error("[markNotRequired] cancel ClientChaseState failed:", err);
    }
  }

  // Re-evaluate reminders synchronously so any active reminder log whose
  // target milestone is this one gets deactivated immediately (its target
  // is now "not_required" — the engine's target-state check at
  // reminders.ts:267-272 handles deactivation). Previously this waited for
  // the next cron pass, which meant N/R'd milestones could leave active
  // reminders visible on the property file for hours.
  await evaluateTransactionReminders(transactionId).catch((err) => {
    console.error(`[markNotRequired] evaluateTransactionReminders failed for ${transactionId}:`, err);
  });

  // Command Centre event log — fires for the primary NR mark only.
  // bulkMarkNotRequired (cascade) intentionally does NOT emit: one user action
  // = one event. Cascade NRs are deterministic consequences of the primary mark.
  await recordEvent({
    type: "milestone_marked_not_required",
    userId: completedById,
    entityType: "PropertyTransaction",
    entityId: transactionId,
    metadata: { code: defCode ?? undefined, side: defSide ?? undefined, reason },
  });
}

// ── bulkMarkNotRequired ──────────────────────────────────────────────────────

export async function bulkMarkNotRequired(
  milestoneDefinitionIds: string[],
  transactionId: string,
  completedById: string,
  reason: string,
  // Phase 4 (Batch 4A): optional caller-supplied transaction so the MCP cascade path can run the
  // cascade NRs atomically with the primary NR + approval consume. Absent (UI path) the body runs
  // in its own transaction exactly as before. decisionApprovalRef threads the originating human
  // approval onto every cascaded decision (null on the UI path).
  tx?: Prisma.TransactionClient,
  decisionApprovalRef?: string | null,
) {
  if (milestoneDefinitionIds.length === 0) return;

  const run = async (ptx: Prisma.TransactionClient) => {
    const txRowForScope = await ptx.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { activeBuyerRoundId: true, agencyId: true },
    });
    const activeBuyerRoundId = txRowForScope?.activeBuyerRoundId ?? null;
    const bulkNrAgencyId = txRowForScope?.agencyId ?? null;
    const bulkNrDecisionsEnabled = await decisionsActive(ptx);
    const scope = forRound(activeBuyerRoundId, transactionId);
    const defs = await ptx.milestoneDefinition.findMany({
      where: { id: { in: milestoneDefinitionIds } },
      select: { id: true, side: true, code: true },
    });
    const sideMap = new Map(defs.map((d) => [d.id, d.side]));
    const codeMap = new Map(defs.map((d) => [d.id, d.code]));
    // 2026-07-13 fix (Chunk 2d): serialise the writes inside the
    // transaction. Prisma over PgBouncer transaction pooling can
    // interleave parallel operations from Promise.all across backend
    // connections, weakening the isolation the outer $transaction is
    // supposed to give us. A milestone completion created BY ANOTHER
    // PROCESS between the parallel find phase and the parallel update
    // phase gets missed. Sequential guarantees each find→(update|create)
    // observes the state produced by the previous iteration.
    // 2026-07-13 (Chunk 6a): stamp NR attribution on the dedicated fields
    // for every cascaded sibling too. The cascade share the primary actor
    // and timestamp — one user action, one moment in time.
    const nowTs = new Date();
    for (const defId of milestoneDefinitionIds) {
      const existing = await ptx.milestoneCompletion.findFirst({
        where: { transactionId, milestoneDefinitionId: defId, ...milestoneScopeWhere(scope) },
        select: { id: true, state: true },
      });
      // A cascaded sibling NR is an AUTOMATED consequence of the primary mark; the primary actor is
      // preserved in `reason`, never presented as a per-row progressor request (obs #12).
      const ctx: MilestoneDecisionContext = { agencyId: bulkNrAgencyId, side: (sideMap.get(defId) ?? "vendor") as "vendor" | "purchaser", code: codeMap.get(defId) ?? "", transactionId, mechanism: "automated", automatedTrigger: "cascade-not-required", actorUserId: null, reason: `cascade not-required (triggered by user ${completedById}): ${reason}`, approvalRef: decisionApprovalRef ?? null };
      if (existing) {
        await applyMilestoneTransition(
          ptx,
          {
            update: {
              id: existing.id,
              data: {
                state: "not_required",
                completedAt: null,
                summaryText: null,
                notRequiredReason: reason,
                notRequiredById: completedById,
                notRequiredAt: nowTs,
              },
            },
          },
          "not_required",
          ctx,
          { decisionsEnabled: bulkNrDecisionsEnabled, priorState: existing.state as MilestoneAuthorityState | "locked" },
        );
      } else {
        await applyMilestoneTransition(
          ptx,
          {
            create: {
              data: {
                transactionId,
                milestoneDefinitionId: defId,
                state: "not_required",
                completedById,
                notRequiredReason: reason,
                notRequiredById: completedById,
                notRequiredAt: nowTs,
                buyerRoundId: sideMap.get(defId) === "purchaser" ? activeBuyerRoundId : null,
              },
            },
          },
          "not_required",
          ctx,
          { decisionsEnabled: bulkNrDecisionsEnabled },
        );
      }
    }
  };
  if (tx) await run(tx);
  else await prisma.$transaction(run);
}

// ── changeBookingDateCore (survey PM9 / lender valuation PM6 reschedule) ──────
// The canonical reschedule of an already-confirmed booking's date, extracted from
// changeBookingDateAction (app/actions/milestones.ts) so the ordinary UI action AND the
// Phase-4 Batch-4C MCP bridge drive the SAME logic (Law 7 — no parallel booking logic).
// Preconditions mirror the action exactly: the completion must exist on this sale, be a
// PM6/PM9 step, and be `complete` (you cannot reschedule an unconfirmed booking). A same-day
// request is a no-op. Only `eventDate` moves; `keyCollectionRequired` is untouched; NO
// EvidencePositionDecision is appended (a date move is not an authority transition). The
// booking-diary email (rescheduled) is the CALLER's responsibility (it is an external
// side-effect fired post-commit) — the core returns the data needed to send it.
//
// MCP path: when `opts.approvalHook` is supplied, the `eventDate` update co-commits with the
// bound-approval consume in ONE transaction (single-use / connection-bound / ABA-checked);
// an already-executed approval returns { ok:true, changed:false, replay:true } and mutates
// nothing. The ordinary action passes no opts and is behaviour-identical to before.
export async function changeBookingDateCore(
  input: { transactionId: string; completionId: string; newDate: string; actorUserId: string | null },
  opts?: { approvalHook?: (tx: Prisma.TransactionClient) => Promise<{ replay: boolean }> },
): Promise<
  | { ok: true; code: "PM6" | "PM9"; changed: boolean; oldDate: Date | null; newEventDate: Date; keyCollectionRequired: boolean | null; replay?: boolean }
  | { ok: false; error: string }
> {
  const completion = await prisma.milestoneCompletion.findFirst({
    where: { id: input.completionId, transactionId: input.transactionId },
    select: { id: true, state: true, eventDate: true, keyCollectionRequired: true, milestoneDefinition: { select: { code: true } } },
  });
  if (!completion) return { ok: false, error: "Booking not found." };

  const rawCode = completion.milestoneDefinition.code;
  if (rawCode !== "PM6" && rawCode !== "PM9") {
    return { ok: false, error: "Only a survey or valuation booking can be rescheduled." };
  }
  const code: "PM6" | "PM9" = rawCode;
  if (completion.state !== "complete") {
    return { ok: false, error: "This booking isn't confirmed yet." };
  }

  const newEventDate = new Date(`${input.newDate}T00:00:00.000Z`);
  if (Number.isNaN(newEventDate.getTime())) return { ok: false, error: "Pick a valid date." };

  const oldDate = completion.eventDate;
  if (oldDate && oldDate.toISOString().slice(0, 10) === input.newDate) {
    // Same day — nothing to change. Still consume the approval (if any) so the ref can't be
    // replayed against a future real change, but report changed:false so no diary email fires.
    if (opts?.approvalHook) {
      const r = await prisma.$transaction((tx) => opts.approvalHook!(tx));
      return { ok: true, code, changed: false, oldDate, newEventDate, keyCollectionRequired: completion.keyCollectionRequired, replay: r.replay };
    }
    return { ok: true, code, changed: false, oldDate, newEventDate, keyCollectionRequired: completion.keyCollectionRequired };
  }

  let replay = false;
  if (opts?.approvalHook) {
    const r = await prisma.$transaction(async (tx) => {
      const hook = await opts.approvalHook!(tx); // co-commits the bound-approval consume with the date move
      if (hook.replay) return { replay: true as const };
      await tx.milestoneCompletion.update({ where: { id: completion.id }, data: { eventDate: newEventDate } });
      return { replay: false as const };
    });
    if (r.replay) return { ok: true, code, changed: false, oldDate, newEventDate, keyCollectionRequired: completion.keyCollectionRequired, replay: true };
  } else {
    await prisma.milestoneCompletion.update({ where: { id: completion.id }, data: { eventDate: newEventDate } });
  }

  const noun = code === "PM6" ? "lender valuation" : "survey";
  const fmt = (d: Date | null) =>
    d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }).format(d) : "an unset date";
  await prisma.outboundMessage.create({
    data: {
      transactionId: input.transactionId,
      type: "internal_note",
      contactIds: [],
      content: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} date changed from ${fmt(oldDate)} to ${fmt(newEventDate)}.`,
      createdById: input.actorUserId,
      isAuditNote: true,
    },
  }).catch(() => {});

  return { ok: true, code, changed: true, oldDate, newEventDate, keyCollectionRequired: completion.keyCollectionRequired, replay };
}

// ── markNotRequiredWithCascade ───────────────────────────────────────────────

export async function markNotRequiredWithCascade(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  completedById: string;
  completedByName: string;
  reason: string;
  purchaseType?: PurchaseType;
  // Phase 4 (Batch 4A) MCP bridge path. The UI path today is a SEQUENCE of separate transactions
  // (cascade bulk NR → purchaseType update → primary NR), each atomic alone but not together; it is
  // unchanged. The MCP path must never consume an approval while the consequential writes can
  // partially execute, so with `mcp` set the AUTHORITY core (approval consume + cascade NRs +
  // purchaseType + primary NR row/decision) runs in ONE transaction on the injected client; the
  // derived/self-healing side-effects (dependents unlock, gate re-check, note, chase cancel, reminder
  // re-eval, CC event) run post-commit via runNotRequiredSideEffects — the same code the UI runs
  // inline, mirroring the accepted confirmMilestoneCore skipSystemSideEffects pattern.
  mcp?: {
    db: typeof prisma;
    approvalHook: (tx: Prisma.TransactionClient) => Promise<{ replay: boolean }>;
    decisionApprovalRef: string | null;
  };
}) {
  const dbClient = input.mcp?.db ?? prisma;
  // Mandatory reason (founder decision, 2026-12-13): marking a step not required is a professional
  // judgment the platform cannot verify (PM24 especially — the platform may not know whether a
  // separate deposit transfer is needed), so a MEANINGFUL reason is required SERVER-SIDE here in the
  // shared canonical service, covering the ordinary application, the API route and MCP alike.
  // Missing/empty/whitespace-only reasons are refused before any read or write.
  if (!input.reason || !input.reason.trim()) {
    throw Object.assign(new Error("NOT_REQUIRED_REASON_REQUIRED"), { targetCode: null });
  }
  const def = await dbClient.milestoneDefinition.findUnique({
    where: { id: input.milestoneDefinitionId },
    select: { code: true, name: true, side: true },
  });
  if (!def?.code) throw new Error("Milestone not found");

  // Manual Not-Required enforcement (audit P1-7). Mirror the allow-list the agent
  // UI relies on (components/milestones/MilestoneRow.tsx): PM9 and PM24 may be
  // manually marked Not Required on any file, plus PM8 on a cash file (a cash
  // buyer needs no searches). A crafted request must not NR any other milestone —
  // that would inflate progress and, for an exchange blocker, open the gate. This
  // enforces the UI's product rule (the authoritative "what an agent can do
  // today"); the seed's canBeMarkedNr enum and MILESTONES_SPEC disagree on
  // PM8/PM24, but reconciling those is a separate product decision and is
  // deliberately NOT changed here. Cascade targets (NR_CASCADE) are a permitted
  // consequence of a valid primary NR, so they are not gated.
  const NR_MANUAL_ALLOWED_BASE = new Set(["PM9", "PM24"]);
  const NR_MANUAL_ALLOWED_CASH = new Set(["PM8"]);
  const effectivePurchaseType =
    input.purchaseType ??
    (await dbClient.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { purchaseType: true },
    }))?.purchaseType ??
    null;
  const isCashFile =
    effectivePurchaseType === "cash_buyer" || effectivePurchaseType === "cash_from_proceeds";
  const manualNrAllowed =
    NR_MANUAL_ALLOWED_BASE.has(def.code) || (isCashFile && NR_MANUAL_ALLOWED_CASH.has(def.code));
  if (!manualNrAllowed) {
    throw Object.assign(new Error("NOT_REQUIRED_NOT_ALLOWED"), { targetCode: def.code });
  }

  let cascadeDefIds: string[] = [];
  if (def?.code && NR_CASCADE[def.code]) {
    const cascadeCodes = NR_CASCADE[def.code];
    const cascadeDefs = await dbClient.milestoneDefinition.findMany({
      where: { code: { in: cascadeCodes } },
      select: { id: true },
    });
    cascadeDefIds = cascadeDefs.map((d) => d.id);
  }

  // ── MCP path: ONE atomic transaction — approval consume + every authority write ──
  if (input.mcp) {
    const { mcp } = input;
    let replayed = false;
    const completion = await mcp.db.$transaction(async (tx) => {
      const r = await mcp.approvalHook(tx);
      if (r.replay) {
        replayed = true;
        return null;
      }
      if (cascadeDefIds.length > 0) {
        await bulkMarkNotRequired(cascadeDefIds, input.transactionId, input.completedById, input.reason, tx, mcp.decisionApprovalRef);
      }
      if (input.purchaseType) {
        await tx.propertyTransaction.update({
          where: { id: input.transactionId },
          data: { purchaseType: input.purchaseType },
        });
      }
      return markNotRequired(
        input.transactionId,
        input.milestoneDefinitionId,
        input.completedById,
        input.completedByName,
        input.reason,
        { tx, deferSideEffects: true, decisionApprovalRef: mcp.decisionApprovalRef },
      );
    });
    if (replayed) return null;
    // Derived/self-healing side-effects AFTER the atomic commit — the identical helper the UI runs
    // inline. Best-effort: a hiccup here never un-commits the authority change, and every item is
    // recovered by the engine/cron passes (reconcile, reminders engine, escalation pass).
    await runNotRequiredSideEffects({
      transactionId: input.transactionId,
      defCode: def.code,
      defSide: (def.side ?? null) as MilestoneSide | null,
      defName: def.name ?? null,
      completedById: input.completedById,
      reason: input.reason,
    }).catch((err) => {
      console.error(`[markNotRequiredWithCascade/mcp] post-commit side-effects failed for ${input.transactionId}:`, err);
    });
    return completion;
  }

  // ── UI path (unchanged behaviour): sequence of separate transactions, side-effects inline ──
  if (cascadeDefIds.length > 0) {
    await bulkMarkNotRequired(cascadeDefIds, input.transactionId, input.completedById, input.reason);
  }

  if (input.purchaseType) {
    await prisma.propertyTransaction.update({
      where: { id: input.transactionId },
      data: { purchaseType: input.purchaseType },
    });
  }

  return markNotRequired(
    input.transactionId,
    input.milestoneDefinitionId,
    input.completedById,
    input.completedByName,
    input.reason
  );
}

// ── getUndoImpact ─────────────────────────────────────────────────────────────
// Read-only: returns the cascade list and three projected % values.

export type UndoImpactItem = {
  id: string;
  name: string;
  side: string;
  code: string;
  reconciledAtExchange: boolean;
};

export type UndoImpact = {
  cascade: UndoImpactItem[];
  currentPercent: number;
  targetOnlyPercent: number;
  cascadePercent: number;
  /** True when the TARGET (or its bilateral partner) is an exchange milestone — a reason is required in
   *  BOTH undo modes. */
  reversesExchange: boolean;
  /** True when a DOWNSTREAM cascade step is an exchange milestone — reversing exchange only in CASCADE
   *  mode (target-only leaves it complete). The UI must require a reason when cascade mode is selected. */
  cascadeReversesExchange: boolean;
  /** Permission-aware billing consequence, present when reversing exchange either directly or via cascade. */
  exchangeBilling: ExchangeReversalDisclosure | null;
};

export async function getUndoImpact(
  transactionId: string,
  milestoneDefinitionId: string
): Promise<UndoImpact> {
  const target = await prisma.milestoneDefinition.findUnique({
    where: { id: milestoneDefinitionId },
    select: { id: true, code: true, side: true, name: true },
  });
  if (!target) throw new Error("Milestone not found");

  const partnerCode = BILATERAL_UNDO_PAIRS[target.code];
  let partnerDef: { id: string; code: string; name: string; side: string } | null = null;
  if (partnerCode) {
    partnerDef = await prisma.milestoneDefinition.findFirst({
      where: { code: partnerCode },
      select: { id: true, code: true, name: true, side: true },
    }) ?? null;
  }

  const targetDownstream = await getDownstreamCompleted(milestoneDefinitionId, transactionId);
  const partnerDownstream = partnerDef
    ? await getDownstreamCompleted(partnerDef.id, transactionId)
    : [];

  const allDownstreamIds = [...new Set([
    ...targetDownstream.map((m) => m.id),
    ...partnerDownstream.map((m) => m.id),
  ])];

  const getUndoImpactScope = await getActiveRoundScope(prisma, transactionId);
  const reconciledCompletions = allDownstreamIds.length > 0
    ? await prisma.milestoneCompletion.findMany({
        where: {
          transactionId,
          milestoneDefinitionId: { in: allDownstreamIds },
          reconciledAtExchange: true,
          ...milestoneScopeWhere(getUndoImpactScope),
        },
        select: { milestoneDefinitionId: true },
      })
    : [];
  const reconciledSet = new Set(reconciledCompletions.map((c) => c.milestoneDefinitionId));

  const cascadeMap = new Map<string, UndoImpactItem>();
  for (const m of [...targetDownstream, ...partnerDownstream]) {
    if (!cascadeMap.has(m.id)) {
      cascadeMap.set(m.id, {
        id: m.id,
        name: m.name,
        side: m.side,
        code: m.code,
        reconciledAtExchange: reconciledSet.has(m.id),
      });
    }
  }
  const cascade = Array.from(cascadeMap.values());

  const [allDefs, allCompletions] = await Promise.all([
    prisma.milestoneDefinition.findMany({ select: { id: true, side: true, weight: true } }),
    prisma.milestoneCompletion.findMany({
      where: { transactionId, ...milestoneScopeWhere(getUndoImpactScope) },
      select: { milestoneDefinitionId: true, state: true },
    }),
  ]);
  const completionMap = new Map(allCompletions.map((c) => [c.milestoneDefinitionId, c]));

  const targetAndPartnerIds = new Set<string>([milestoneDefinitionId]);
  if (partnerDef) targetAndPartnerIds.add(partnerDef.id);
  const allRemovedIds = new Set<string>([...targetAndPartnerIds, ...cascade.map((m) => m.id)]);

  function sidePercent(side: string, removeSet: Set<string>): number {
    const sideDefs = allDefs.filter((d) => d.side === side);
    const applicable = sideDefs.filter((d) => completionMap.get(d.id)?.state !== "not_required");
    const applicableWeight = applicable.reduce((s, d) => s + Number(d.weight), 0);
    if (applicableWeight === 0) return 100;
    const completedWeight = applicable
      .filter((d) => completionMap.get(d.id)?.state === "complete" && !removeSet.has(d.id))
      .reduce((s, d) => s + Number(d.weight), 0);
    return (completedWeight / applicableWeight) * 100;
  }

  const emptySet = new Set<string>();
  const currentPercent = Math.round((sidePercent("vendor", emptySet) + sidePercent("purchaser", emptySet)) / 2);
  const targetOnlyPercent = Math.round(
    (sidePercent("vendor", targetAndPartnerIds) + sidePercent("purchaser", targetAndPartnerIds)) / 2
  );
  const cascadePercent = Math.round(
    (sidePercent("vendor", allRemovedIds) + sidePercent("purchaser", allRemovedIds)) / 2
  );

  // D-8 Slice B: does this undo reverse exchange? (target or its bilateral partner is an exchange code.)
  const reversesExchange = [target.code, partnerCode].filter(Boolean).some((c) => EXCHANGE_CODES.has(c as string));
  const cascadeReversesExchange = cascade.some((c) => EXCHANGE_CODES.has(c.code));
  const exchangeBilling = (reversesExchange || cascadeReversesExchange) ? await describeExchangeReversalBilling(prisma, transactionId) : null;

  return { cascade, currentPercent, targetOnlyPercent, cascadePercent, reversesExchange, cascadeReversesExchange, exchangeBilling };
}

// ── executeUndoMilestone ──────────────────────────────────────────────────────
// Atomic write: reverse target (+ bilateral partner) and optionally all cascade.

export async function executeUndoMilestone(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  mode: "target_only" | "cascade";
  completedById: string;
  completedByName: string;
  // D-8: reason for reversing exchange (required at the UI/MCP layer; recorded on the billing
  // adjustment request). Optional here for backward compatibility with existing callers.
  reason?: string;
  // Phase 4 (Batch 4A) MCP bridge path — same contract as reverseMilestoneWithCascade: the
  // injected client's $transaction FIRST runs approvalHook (bound single-use approval consume +
  // evidence-decision fail-closed), so approval and undo co-commit atomically; replay = no-op.
  // decisionApprovalRef is threaded onto the appended decisions. Absent on the ordinary UI path,
  // which is unchanged (dbClient === prisma, no hook).
  mcp?: {
    db: typeof prisma;
    approvalHook: (tx: Prisma.TransactionClient) => Promise<{ replay: boolean }>;
    decisionApprovalRef: string | null;
  };
}): Promise<{ billingAdjustment: { raised: boolean; requestId: string | null; amountPence: number; amountKnown: boolean; note: string } | null }> {
  const { transactionId, milestoneDefinitionId, mode, completedById } = input;
  const dbClient = input.mcp?.db ?? prisma;

  const targetDef = await dbClient.milestoneDefinition.findUnique({
    where: { id: milestoneDefinitionId },
    select: { id: true, code: true, name: true, side: true },
  });
  if (!targetDef) throw new Error("Milestone definition not found");

  // D-8.5: refuse reversing exchange while completion is recorded (reverse completion first).
  await assertCompletionReversedBeforeExchange(dbClient, transactionId, [targetDef.code, BILATERAL_UNDO_PAIRS[targetDef.code]].filter(Boolean) as string[]);
  assertExchangeReversalReason([targetDef.code, BILATERAL_UNDO_PAIRS[targetDef.code]].filter(Boolean) as string[], input.reason);

  const partnerCode = BILATERAL_UNDO_PAIRS[targetDef.code];
  let partnerDef: { id: string; code: string; name: string; side: string } | null = null;
  if (partnerCode) {
    partnerDef = await dbClient.milestoneDefinition.findFirst({
      where: { code: partnerCode },
      select: { id: true, code: true, name: true, side: true },
    }) ?? null;
  }

  const targetDownstream = await getDownstreamCompleted(milestoneDefinitionId, transactionId);
  const partnerDownstream = partnerDef
    ? await getDownstreamCompleted(partnerDef.id, transactionId)
    : [];

  const cascadeMap = new Map<string, { id: string; code: string; name: string }>();
  for (const m of [...targetDownstream, ...partnerDownstream]) {
    if (!cascadeMap.has(m.id)) cascadeMap.set(m.id, { id: m.id, code: m.code, name: m.name });
  }
  const cascadeItems = Array.from(cascadeMap.values());

  const primaryIds = [milestoneDefinitionId, ...(partnerDef ? [partnerDef.id] : [])];
  const primaryCodes = new Set([targetDef.code, ...(partnerDef ? [partnerDef.code] : [])]);
  const cascadeIds = mode === "cascade" ? cascadeItems.map((m) => m.id) : [];
  const allReverseIds = [...primaryIds, ...cascadeIds];
  const allReverseCodes = new Set([
    ...primaryCodes,
    ...(mode === "cascade" ? cascadeItems.map((m) => m.code) : []),
  ]);

  // D-8 (cascade fix): the mandatory-reason requirement applies to the ACTUAL reversed set — including
  // downstream cascade codes in cascade mode — because raiseExchangeReversalAdjustment keys the billing
  // adjustment on this full set. So an INDIRECT cascade reversal that reverses an exchange step (its
  // target/partner are not exchange, but a downstream exchange step reverses with it) must also carry a
  // reason. Enforced here, before the transaction, across every caller (UI action, MCP execution, direct).
  assertExchangeReversalReason([...allReverseCodes], input.reason);

  const allDefs = await dbClient.milestoneDefinition.findMany({
    select: { id: true, code: true, side: true },
  });
  const codeToId = new Map(allDefs.map((d) => [d.code, d.id]));
  const idToCode = new Map(allDefs.map((d) => [d.id, d.code]));
  const idToSide = new Map(allDefs.map((d) => [d.id, d.side]));

  const undoScope = await getActiveRoundScope(dbClient, transactionId);
  const allCompletions = await dbClient.milestoneCompletion.findMany({
    where: { transactionId, ...milestoneScopeWhere(undoScope) },
    select: { milestoneDefinitionId: true, state: true },
  });
  const stateMap = new Map(allCompletions.map((c) => [c.milestoneDefinitionId, c.state as string]));

  function computeNewState(defId: string): "available" | "locked" {
    const code = idToCode.get(defId);
    if (!code) return "locked";
    const prereqs = DIRECT_PREREQUISITES[code] ?? [];
    const allSatisfied = prereqs.every((p) => {
      if (allReverseCodes.has(p)) return false;
      const pid = codeToId.get(p);
      if (!pid) return true;
      const s = stateMap.get(pid);
      return s === "complete" || s === "not_required";
    });
    return allSatisfied ? "available" : "locked";
  }

  // Available milestones that now have an unsatisfied prereq (need re-locking)
  const availableToRelock: string[] = [];
  for (const def of allDefs) {
    if (allReverseCodes.has(def.code)) continue;
    if (stateMap.get(def.id) !== "available") continue;
    const prereqs = DIRECT_PREREQUISITES[def.code] ?? [];
    if (!prereqs.some((p) => allReverseCodes.has(p))) continue;
    const stillSatisfied = prereqs.every((p) => {
      if (allReverseCodes.has(p)) return false;
      const pid = codeToId.get(p);
      if (!pid) return true;
      const s = stateMap.get(pid);
      return s === "complete" || s === "not_required";
    });
    if (!stillSatisfied) availableToRelock.push(def.id);
  }

  const affectedSides = new Set<MilestoneSide>();
  for (const id of allReverseIds) {
    const side = idToSide.get(id) as MilestoneSide | undefined;
    if (side) affectedSides.add(side);
  }

  const cancelReminderCodes = mode === "target_only"
    ? Array.from(primaryCodes)
    : Array.from(allReverseCodes);

  const undoAgencyId = (await dbClient.propertyTransaction.findUnique({ where: { id: transactionId }, select: { agencyId: true } }))?.agencyId ?? null;
  const undoDecisionsEnabled = await decisionsActive(dbClient);
  // The fields a reversal write clears (shared by the primary + cascade loops; identical to the prior data).
  const undoReverseData = {
    completedAt: null,
    completedById: null,
    summaryText: null,
    notRequiredReason: null,
    // 2026-07-13 (Chunk 6a): clear NR attribution alongside reason.
    notRequiredById: null,
    notRequiredAt: null,
    reconciledAtExchange: false,
    outOfOrderCompletion: false,
    // A reversed booking is a fresh, unactioned step again — drop the
    // provisional-hold flag and the access answer (critique #297), matching
    // reverseMilestone, so an undone-then-re-confirmed survey/valuation step
    // doesn't resurrect the hub's "client booked this" card.
    awaitingBookingConfirmation: false,
    keyCollectionRequired: null,
  };

  // Captured inside the transaction's billing branch; returned so callers (the MCP execute response)
  // can confirm the financial consequence of the undo. null when the undo did not reverse exchange.
  let billingSummary: { raised: boolean; requestId: string | null; amountPence: number; amountKnown: boolean; note: string } | null = null;

  await dbClient.$transaction(async (ptx) => {
    // MCP path: consume the bound approval (fail-closed on missing evidence infra) BEFORE any
    // mutation, inside this same transaction — approval-consume + undo co-commit atomically. A
    // replay (already-executed approval) returns here having changed nothing further.
    if (input.mcp) {
      const r = await input.mcp.approvalHook(ptx);
      if (r.replay) return;
    }
    // Reverse primary milestones (target + bilateral partner). Compound
    // upsert key (transactionId_milestoneDefinitionId) was dropped in
    // commit 1 of Phase 1; find-by-(tx, def) + update-by-id matches the
    // single existing row (vendor: file-level; purchaser: active round).
    // The user EXPLICITLY undid these → mechanism 'manual', actor = the undoing user.
    const primaryRows = await ptx.milestoneCompletion.findMany({
      where: { transactionId, milestoneDefinitionId: { in: primaryIds }, ...milestoneScopeWhere(undoScope) },
      select: { id: true, milestoneDefinitionId: true },
    });
    for (const row of primaryRows) {
      const toState = computeNewState(row.milestoneDefinitionId);
      await applyMilestoneTransition(
        ptx,
        { update: { id: row.id, data: { state: toState, ...undoReverseData } } },
        toState,
        { agencyId: undoAgencyId, side: (idToSide.get(row.milestoneDefinitionId) ?? "vendor") as "vendor" | "purchaser", code: idToCode.get(row.milestoneDefinitionId) ?? "", transactionId, mechanism: "manual", actorUserId: completedById, reason: input.reason?.trim() || "undo", approvalRef: input.mcp?.decisionApprovalRef ?? null },
        { decisionsEnabled: undoDecisionsEnabled, priorState: (stateMap.get(row.milestoneDefinitionId) ?? null) as MilestoneAuthorityState | "locked" | null },
      );
    }

    // Reverse cascade milestones (cascade mode only). These are AUTOMATED consequences of the primary
    // undo; the initiating user is preserved in `reason`, not presented as a per-row request (obs #12).
    const cascadeRows = await ptx.milestoneCompletion.findMany({
      where: { transactionId, milestoneDefinitionId: { in: cascadeIds }, ...milestoneScopeWhere(undoScope) },
      select: { id: true, milestoneDefinitionId: true },
    });
    for (const row of cascadeRows) {
      const toState = computeNewState(row.milestoneDefinitionId);
      await applyMilestoneTransition(
        ptx,
        { update: { id: row.id, data: { state: toState, ...undoReverseData } } },
        toState,
        { agencyId: undoAgencyId, side: (idToSide.get(row.milestoneDefinitionId) ?? "vendor") as "vendor" | "purchaser", code: idToCode.get(row.milestoneDefinitionId) ?? "", transactionId, mechanism: "automated", automatedTrigger: "cascade-undo", actorUserId: null, reason: `cascade undo (triggered by user ${completedById})${input.reason?.trim() ? `: ${input.reason.trim()}` : ""}`, approvalRef: input.mcp?.decisionApprovalRef ?? null },
        { decisionsEnabled: undoDecisionsEnabled, priorState: (stateMap.get(row.milestoneDefinitionId) ?? null) as MilestoneAuthorityState | "locked" | null },
      );
    }

    // Re-lock available milestones whose prereqs are now unsatisfied
    if (availableToRelock.length > 0) {
      await ptx.milestoneCompletion.updateMany({
        where: { transactionId, milestoneDefinitionId: { in: availableToRelock }, ...milestoneScopeWhere(undoScope) },
        data: { state: "locked" },
      });
    }

    // target_only: flag still-complete downstream with outOfOrderCompletion
    if (mode === "target_only" && cascadeItems.length > 0) {
      await ptx.milestoneCompletion.updateMany({
        where: { transactionId, milestoneDefinitionId: { in: cascadeItems.map((m) => m.id) }, ...milestoneScopeWhere(undoScope) },
        data: { outOfOrderCompletion: true },
      });
    }

    // Re-evaluate exchange gate (re-lock if a blocker was undone)
    for (const side of affectedSides) {
      await maybeLockExchangeGate(transactionId, side, ptx);
    }

    // Enquiries rework: undoing "all enquiries satisfied" (PM20/VM21) reopens
    // the enquiries loop — the tracker was closed when it completed, so clear
    // closedAt (and any stale stalled flag) and restart the chase clock from
    // now so the loop and its chase resume without an immediate nudge.
    const reopensEnquiries = Array.from(allReverseCodes).some((c) => ENQUIRY_CLOSE_CODES.has(c));
    if (reopensEnquiries) {
      await ptx.enquiryTracker.updateMany({
        where: { transactionId, closedAt: { not: null } },
        // Fresh restart: clear the stale stalled flag AND any stale promised date /
        // chase leash (critique #4), and re-anchor the silence clock to now so the
        // loop resumes without an immediate nudge.
        data: { closedAt: null, escalatedAt: null, snoozedUntil: null, lastChasedAt: null, lastMovementAt: new Date() },
      });
    }
    // Undoing "enquiries raised" (PM14/VM10) means the loop never opened, so it
    // should drop off the enquiries page. CLOSE the tracker (closedAt) rather than
    // delete it — every logged call/email + sent chase (enquiryMovement rows +
    // isEnquiryChase comms) is preserved, so the full chase history is intact when
    // it comes back. Re-confirming PM14 reopens it via syncEnquiryTracker: ball
    // back with the seller's solicitor, timers reset to a clean start, history kept.
    // Placed AFTER the reopen block so a cascade that reverses both PM14 and PM20
    // nets out closed (correct — enquiries are no longer raised). Critique #13.
    const closesEnquiries = Array.from(allReverseCodes).some((c) => ENQUIRY_OPEN_CODES.has(c));
    if (closesEnquiries) {
      await ptx.enquiryTracker.updateMany({
        where: { transactionId, closedAt: null },
        data: { closedAt: new Date() },
      });
    }
    // Audit ENQ-003: undoing "enquiries raised" (PM14) puts the file back into
    // "searches done, enquiries not yet raised" — exactly the state the pre-loop
    // raise chase exists for. The reply tracker closed above (correct), but the
    // raise chase only ever reopened on PM8 completion, so the file fell into a
    // no-chase gap (reply loop closed, raise chase closed) until PM14 was
    // re-confirmed by hand. Reopen the raise chase here with a clean clock —
    // UNLESS the same cascade also reversed searches (PM8), in which case there's
    // nothing to raise enquiries about yet and it stays closed.
    if (allReverseCodes.has(RAISE_CLOSE_CODE) && !allReverseCodes.has(RAISE_OPEN_CODE)) {
      await ptx.enquiryRaiseChase.upsert({
        where: { transactionId },
        create: { transactionId },
        update: { closedAt: null, openedAt: new Date(), lastNudgedAt: null, lastTarget: null, nudgeCount: 0, escalatedAt: null },
      });
    }

    // Cancel active reminder logs + pending chase tasks where EITHER the
    // rule's target OR its anchor is one of the reversed codes.
    //
    // Target-side: the reminder was chasing the agent to mark this step
    // done; the step is now un-done so the row is moot.
    //
    // Anchor-side: the reminder was created because its anchor step had
    // been completed (anchor.completedAt + graceDays = first chase). The
    // anchor is now un-done, so the schedule origin no longer exists. If
    // we leave the log active, it shows in the work queue as a "due now"
    // row the agent can't legitimately action until the anchor is re-done.
    // The daily 04:00 engine run does deactivate it eventually with reason
    // "Anchor milestone not yet confirmed", but that's a several-hour
    // window of confusing rows. Closing it synchronously here removes the
    // gap.
    //
    // The next engine run will recreate the log fresh if/when the anchor
    // is confirmed again — log creation is idempotent on (transactionId,
    // reminderRuleId).
    const logs = await ptx.reminderLog.findMany({
      where: {
        transactionId,
        status: "active",
        OR: [
          { reminderRule: { targetMilestoneCode: { in: cancelReminderCodes } } },
          { reminderRule: { anchorMilestone: { code: { in: cancelReminderCodes } } } },
        ],
      },
      select: { id: true, reminderRule: { select: { targetMilestoneCode: true } } },
    });
    if (logs.length > 0) {
      const logIds = logs.map((l) => l.id);
      await ptx.chaseTask.updateMany({
        where: { reminderLogId: { in: logIds }, status: "pending" },
        data: { status: "cancelled" },
      });
      await ptx.reminderLog.updateMany({
        where: { id: { in: logIds } },
        data: { status: "cancelled", statusReason: "Milestone reversed" },
      });
      // Stop any client chase for the steps whose reminders we just cancelled —
      // mirrors completeMilestone / markNotRequired. WITHOUT this, a
      // reversed-then-redone milestone leaves an active (or escalated)
      // ClientChaseState behind, and the work-queue's compute-on-read hand-over
      // logic (getAgentReminderLogs) reads that stale chase and resurfaces the
      // step in "Needs you" with the OLD chase date, overriding the fresh
      // reminder's real due date (28 Granville Road PM10 — the survey report
      // showing due 18 Oct while the new reminder sat at 26 Oct, 2026-10-19).
      const chasedCodes = Array.from(
        new Set(logs.map((l) => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c)),
      );
      if (chasedCodes.length > 0) {
        await ptx.clientChaseState.updateMany({
          where: { transactionId, milestoneCode: { in: chasedCodes }, status: { in: ["active", "escalated"] } },
          data: { status: "cancelled", statusReason: "Milestone reversed" },
        });
      }
    }

    // Communication records — primary milestones. Only for steps that were actually complete or
    // not-required before this undo (Phase 4 Batch 4A correction, 2026-12-13): a bilateral partner
    // that was ALREADY incomplete is not "undone" again — it only re-locks via the dependency
    // recalculation, so writing another "confirmation undone" note against it was misleading
    // duplicate history (observed in native acceptance: VM7 during the PM7 cascade undo).
    const modeNote = mode === "target_only"
      ? " Downstream milestones kept as-is."
      : "";
    for (const defId of primaryIds) {
      const prior = stateMap.get(defId);
      if (prior !== "complete" && prior !== "not_required") continue;
      const defName = defId === milestoneDefinitionId
        ? targetDef.name
        : (partnerDef?.name ?? "milestone");
      await ptx.outboundMessage.create({
        data: {
          transactionId,
          type: "internal_note",
          contactIds: [],
          content: `"${defName}" confirmation undone.${modeNote}`,
          createdById: completedById,
        },
      });
    }

    // Communication records — cascade milestones
    if (mode === "cascade") {
      for (const item of cascadeItems) {
        await ptx.outboundMessage.create({
          data: {
            transactionId,
            type: "internal_note",
            contactIds: [],
            content: `"${item.name}" reset following the reversal of "${targetDef.name}".`,
            createdById: completedById,
          },
        });
      }
    }

    // D-8: reversing exchange corrects the OPERATIONAL position only (clear exchangedAt) and no
    // longer auto-reverses billing. Where a real >£0 agency charge exists, raise a TSP billing
    // adjustment request IN THIS transaction (atomic). The external £5-at-add is never touched.
    const allReverseCodesArr = [...allReverseCodes];
    if (allReverseCodesArr.some((c) => EXCHANGE_CODES.has(c))) {
      // Disclose the ACTUAL billing consequence, read BEFORE clearing the operational stamp (the charge
      // + frozen basis are still intact) so the execution response can CONFIRM what happened — whether a
      // request was created, its amount and that it awaits TSP review — not just the milestone undo
      // (F-4B execution-disclosure gap). This runs on the privileged executor client, so the amount is known.
      const disclosure = await describeExchangeReversalBilling(ptx, transactionId);
      await reverseExchangeOperational(ptx, transactionId);
      const reqId = await raiseExchangeReversalAdjustment(ptx, { transactionId, reversedCodes: allReverseCodesArr, requestedByUserId: completedById, reason: (input.reason ?? "").trim() });
      billingSummary = { raised: reqId !== null, requestId: reqId, amountPence: disclosure.amountPence, amountKnown: disclosure.amountKnown, note: disclosure.note };
    }

    // Referral ledger (audit MILE-004): un-earn any commission the reversed
    // steps had marked "earned" (PM5 → buyer broker; VM20/PM27 → solicitor), so
    // revenue figures don't keep counting a fee for an event that's been undone.
    // Mirrors flipReferralEarnedForMilestone; never touches a 'received' fee.
    for (const code of allReverseCodes) {
      await unflipReferralEarnedForMilestone(ptx, transactionId, code);
    }

    // Queued-but-unsent emails announcing the undone steps (portal confirms,
    // completion pack, chain-mate exchange/completion, celebration) must not
    // go out after the undo — tear them up in the same transaction so the
    // cancellation is atomic with the reversal (audit MILE-002).
    await cancelQueuedEmailsForReversedMilestones(transactionId, Array.from(allReverseCodes), ptx);
  });

  touchLastActivity(transactionId).catch(() => {});

  // P1-2: if a completion step (VM20/PM27) was just undone, don't leave the file
  // stranded at status="completed" with a billing reversal against it. Re-open to
  // "active". No-ops for any non-completion undo.
  await maybeReopenCompletedTransaction(transactionId, { actorUserId: completedById });

  // Command Centre event log — one event per user undo action. Bilateral partner
  // + cascade are downstream effects of the single user action; they don't emit.
  await recordEvent({
    type: "milestone_reversed",
    userId: completedById,
    entityType: "PropertyTransaction",
    entityId: transactionId,
    metadata: { code: targetDef.code, side: targetDef.side, mode },
  });

  return { billingAdjustment: billingSummary };
}

// ── reverseMilestoneWithCascade ──────────────────────────────────────────────

export async function reverseMilestoneWithCascade(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  completedById: string;
  completedByName: string;
  reason?: string;
  downstreamIds?: string[];
  newPurchaseType?: PurchaseType;
  // Phase 4 (Batch 4A) MCP bridge path. When present, the reversal runs on the injected
  // app client and its $transaction FIRST invokes approvalHook (which consumes the bound,
  // single-use approval + enforces evidence-decision fail-closed), so the approval and the
  // reversal co-commit atomically. A `replay` result (already-executed approval) is a no-op.
  // decisionApprovalRef is threaded onto the appended EvidencePositionDecision rows. Absent on
  // the ordinary UI path, which is byte-for-byte unchanged (dbClient === prisma, no hook).
  mcp?: {
    db: typeof prisma;
    approvalHook: (tx: Prisma.TransactionClient) => Promise<{ replay: boolean }>;
    decisionApprovalRef: string | null;
  };
}): Promise<{ billingAdjustment: { raised: boolean; requestId: string | null; amountPence: number; amountKnown: boolean; note: string } | null }> {
  const dbClient = input.mcp?.db ?? prisma;
  // ── Reads (before transaction to avoid holding the connection open) ─────────
  const def = await dbClient.milestoneDefinition.findUnique({
    where: { id: input.milestoneDefinitionId },
    select: { code: true, side: true },
  });

  // D-8.5: refuse reversing exchange while completion is recorded.
  if (def?.code) {
    await assertCompletionReversedBeforeExchange(dbClient, input.transactionId, [def.code]);
    assertExchangeReversalReason([def.code], input.reason);
  }

  let nrCascadedIds: string[] = [];
  if (def?.code && NR_CASCADE[def.code]) {
    const cascadeCodes = NR_CASCADE[def.code];
    const cascadeDefs = await dbClient.milestoneDefinition.findMany({
      where: { code: { in: cascadeCodes } },
      select: { id: true },
    });
    const nrCascadedScope = await getActiveRoundScope(dbClient, input.transactionId);
    const nrCascaded = await dbClient.milestoneCompletion.findMany({
      where: {
        transactionId: input.transactionId,
        milestoneDefinitionId: { in: cascadeDefs.map((d) => d.id) },
        state: "not_required",
        ...milestoneScopeWhere(nrCascadedScope),
      },
      select: { milestoneDefinitionId: true },
    });
    nrCascadedIds = nrCascaded.map((c) => c.milestoneDefinitionId);
  }

  // Captured inside the billing branch; returned so the MCP execute response can confirm the
  // financial consequence (parity with executeUndoMilestone). null when no exchange code was reversed.
  let billingSummary: { raised: boolean; requestId: string | null; amountPence: number; amountKnown: boolean; note: string } | null = null;

  // ── All writes in a single atomic transaction ─────────────────────────────
  await dbClient.$transaction(async (tx) => {
    // MCP path: consume the bound approval (fail-closed on missing evidence infra) BEFORE any
    // mutation, inside this same transaction, so approval-consume + reversal are atomic. A replay
    // (already-executed approval) returns here having changed nothing further.
    if (input.mcp) {
      const r = await input.mcp.approvalHook(tx);
      if (r.replay) return;
    }
    if (nrCascadedIds.length > 0) {
      await bulkReverseMilestones(nrCascadedIds, input.transactionId, input.completedById, input.completedByName, tx, input.mcp?.decisionApprovalRef ?? null);
    }

    if (input.newPurchaseType) {
      await tx.propertyTransaction.update({
        where: { id: input.transactionId },
        data: { purchaseType: input.newPurchaseType },
      });
    }

    if (input.downstreamIds && input.downstreamIds.length > 0) {
      await bulkReverseMilestones(input.downstreamIds, input.transactionId, input.completedById, input.completedByName, tx, input.mcp?.decisionApprovalRef ?? null);
    }

    await reverseMilestone(input.transactionId, input.milestoneDefinitionId, input.completedById, input.completedByName, input.reason, tx, input.mcp?.decisionApprovalRef ?? null);

    if (def?.side) {
      await maybeLockExchangeGate(input.transactionId, def.side, tx);
    }

    // Cancel reminders affected by this reverse, same scheme as
    // executeUndoMilestone: any active log whose rule TARGETS or
    // ANCHORS on a reversed milestone gets closed out synchronously
    // so the work queue doesn't show rows waiting on conditions that
    // no longer hold. The daily 04:00 engine run would catch the
    // anchor side eventually, but it leaves a several-hour window of
    // stale rows. Recreation is idempotent on (transactionId,
    // reminderRuleId) so if the milestone is later re-confirmed, the
    // engine spins up a fresh log.
    const reversedIds = [
      input.milestoneDefinitionId,
      ...nrCascadedIds,
      ...(input.downstreamIds ?? []),
    ];
    const reversedDefs = await tx.milestoneDefinition.findMany({
      where: { id: { in: reversedIds } },
      select: { code: true },
    });
    const reversedCodes = reversedDefs.map((d) => d.code);

    // D-8: operational un-stamp + raise a TSP billing adjustment request (no auto billing reversal).
    // No-op for the common NR-reinstate / cash-switch reverses (no exchange code reversed).
    if (reversedCodes.some((c) => EXCHANGE_CODES.has(c))) {
      const disclosure = await describeExchangeReversalBilling(tx, input.transactionId);
      await reverseExchangeOperational(tx, input.transactionId);
      const reqId = await raiseExchangeReversalAdjustment(tx, { transactionId: input.transactionId, reversedCodes, requestedByUserId: input.completedById, reason: (input.reason ?? "").trim() });
      billingSummary = { raised: reqId !== null, requestId: reqId, amountPence: disclosure.amountPence, amountKnown: disclosure.amountKnown, note: disclosure.note };
    }
    // Referral ledger (audit MILE-004) — mirror executeUndoMilestone so this
    // path also un-earns a commission when its trigger step is reversed.
    for (const code of reversedCodes) {
      await unflipReferralEarnedForMilestone(tx, input.transactionId, code);
    }
    await cancelQueuedEmailsForReversedMilestones(input.transactionId, reversedCodes, tx);

    if (reversedCodes.length > 0) {
      const logs = await tx.reminderLog.findMany({
        where: {
          transactionId: input.transactionId,
          status: "active",
          OR: [
            { reminderRule: { targetMilestoneCode: { in: reversedCodes } } },
            { reminderRule: { anchorMilestone: { code: { in: reversedCodes } } } },
          ],
        },
        select: { id: true, reminderRule: { select: { targetMilestoneCode: true } } },
      });
      if (logs.length > 0) {
        const logIds = logs.map((l) => l.id);
        await tx.chaseTask.updateMany({
          where: { reminderLogId: { in: logIds }, status: "pending" },
          data: { status: "cancelled" },
        });
        await tx.reminderLog.updateMany({
          where: { id: { in: logIds } },
          data: { status: "cancelled", statusReason: "Milestone reversed" },
        });
        // Audit MILE-007: unlike executeUndoMilestone, this path previously left
        // active ClientChaseState rows behind for the reversed codes, so the
        // work-queue's compute-on-read hand-over (getAgentReminderLogs) kept
        // resurfacing the step in "Needs you" with the OLD chase date. Mirror
        // the primary path (:2850-2858) and cancel them too.
        const chasedCodes = Array.from(
          new Set(logs.map((l) => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c)),
        );
        if (chasedCodes.length > 0) {
          await tx.clientChaseState.updateMany({
            where: { transactionId: input.transactionId, milestoneCode: { in: chasedCodes }, status: { in: ["active", "escalated"] } },
            data: { status: "cancelled", statusReason: "Milestone reversed" },
          });
        }
      }
    }
  });

  // P1-2: re-open the file if a completion step was undone (see
  // maybeReopenCompletedTransaction). No-ops for any non-completion undo.
  await maybeReopenCompletedTransaction(input.transactionId, { actorUserId: input.completedById });

  // Command Centre event log — one event per user undo action. The cascade and
  // bilateral helpers above are downstream effects of the single user action
  // and intentionally don't emit on their own.
  await recordEvent({
    type: "milestone_reversed",
    userId: input.completedById,
    entityType: "PropertyTransaction",
    entityId: input.transactionId,
    metadata: { code: def?.code, side: def?.side, viaCascade: true },
  });

  return { billingAdjustment: billingSummary };
}

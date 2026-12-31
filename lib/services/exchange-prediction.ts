// Persist the live phase-aware exchange prediction to the stored
// expectedExchangeDate column.
//
// Background: calculatePhaseAwarePrediction() (lib/services/fees.ts) already
// produces a self-adjusting predicted exchange date on every file/portal/chain
// render — it walks the remaining vendor + purchaser critical path and shrinks
// as milestones complete. But the hub, diary and "exchanging soon" surfaces
// read the stored `expectedExchangeDate` column (default createdAt + 84 days),
// NOT that live computation. So the good prediction was invisible on the hub
// and the stored date never moved with the file.
//
// This helper closes that gap: recompute the prediction whenever milestones
// change and write it to expectedExchangeDate, so the hub shows a realistic
// date that self-adjusts. Overrides stay independent — every display surface
// reads `overridePredictedDate ?? expectedExchangeDate`, so a manual agent
// override still wins; we deliberately pass null override here so the stored
// column holds the pure system prediction.
//
// See docs/active/three-notes-distilled-2026-08-26.md (Note 1, Scenarios A/B/C).

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { addWorkingDays } from "@/lib/emails/working-hours";
import {
  calculatePhaseAwarePrediction,
  computeEffectiveStartDate,
  type PhaseAwareInput,
} from "@/lib/services/fees";
import { milestoneScopeWhere, forRound } from "@/lib/services/milestone-scope";
import { recordPredictionChangeIfMoved } from "@/lib/services/exchange-prediction-history";

// Once either side's exchange is confirmed, expectedExchangeDate holds the REAL
// exchange date (stamped by the VM19/PM26 sync in confirmMilestoneAction) and
// must never be overwritten by a forecast.
const EXCHANGED_CODES = new Set(["VM19", "PM26"]);

type Client = Prisma.TransactionClient | typeof prisma;

/**
 * Recompute the phase-aware predicted exchange date for a transaction and
 * persist it to expectedExchangeDate.
 *
 * No-op once the file has exchanged (the confirmed real date stands). Best
 * effort: callers should treat a rejection as non-fatal — a missed refresh
 * only means the stored date is briefly stale, not that the milestone write
 * failed. Returns the date it wrote, or null when it made no change.
 */
export async function refreshExpectedExchangeDate(
  transactionId: string,
  client: Client = prisma,
): Promise<Date | null> {
  const draft = await projectExpectedExchangeDate(transactionId, client);
  if (!draft) return null;
  const { predicted, previousDate, inputsSnapshot } = draft;
  // Capture-only prediction history (PR4), change-only by calendar day. Written
  // BEFORE the stored-column update so a failed insert leaves the stored value
  // unchanged and the change is re-detected on the next recompute (self-healing);
  // no product behaviour depends on it. Same `client` handle as the update below.
  await recordPredictionChangeIfMoved(client, {
    transactionId,
    field: "expectedExchangeDate",
    previousDate,
    predictedDate: predicted,
    source: "system_recompute",
    isOverride: false,
    changedByUserId: null,
    inputsSnapshot,
  });

  await client.propertyTransaction.update({
    where: { id: transactionId },
    data: { expectedExchangeDate: predicted },
  });

  return predicted;
}

// Read exactly the same forecast without saving a prediction or its history.
export async function projectExpectedExchangeDate(transactionId: string, client: Client) {
  const txn = await client.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      createdAt: true,
      expectedExchangeDate: true, // prior value, for change-only history (PR4)
      purchaseType: true,
      tenure: true,
      isShareOfFreehold: true,
      // Anchor the forecast to when the CURRENT buyer took over, not the
      // original file creation. On a relisted file tx.createdAt is the first
      // sale's start — measuring from it would forecast an exchange date far
      // too soon (often already in the past) for the new buyer, which then
      // lights up the hub "exchange overdue" alert (2026-09-28).
      activeBuyerRoundId: true,
      activeBuyerRound: { select: { createdAt: true } },
    },
  });
  if (!txn) return null;

  // Round-scoped completions ONLY (privacy-load-bearing — see milestone-scope.ts).
  // On a relisted file a raw {state:"complete"} read returns the previous buyer's
  // finished steps too, which would shrink the new buyer's forecast as if their
  // purchase were already part-done. forRound keeps vendor (file-level) rows +
  // the active round's purchaser rows only.
  const completions = await client.milestoneCompletion.findMany({
    where: {
      transactionId,
      ...milestoneScopeWhere(forRound(txn.activeBuyerRoundId ?? null, transactionId)),
      state: "complete",
    },
    select: {
      eventDate: true,
      reconciledAtClaim: true,
      milestoneDefinition: { select: { code: true } },
    },
  });

  const completedCodes = completions
    .map((c) => c.milestoneDefinition?.code)
    .filter((c): c is string => !!c);

  // File has exchanged → real date stands, don't overwrite with a forecast.
  if (completedCodes.some((c) => EXCHANGED_CODES.has(c))) return null;

  // The new buyer's clock starts at their round; fall back to file creation for
  // single-round (never-relisted) files, where round start ≈ tx.createdAt.
  const startAnchor = txn.activeBuyerRound?.createdAt ?? txn.createdAt;

  const effectiveStartDate = computeEffectiveStartDate(
    startAnchor,
    completions.map((c) => ({
      eventDate: c.eventDate,
      reconciledAtClaim: c.reconciledAtClaim,
    })),
  );

  const phaseAware: PhaseAwareInput = {
    completedMilestoneCodes: completedCodes,
    purchaseType: txn.purchaseType as PhaseAwareInput["purchaseType"],
    tenure: txn.tenure as PhaseAwareInput["tenure"],
    isShareOfFreehold: txn.isShareOfFreehold,
    effectiveStartDate,
  };

  // null override: the stored column holds the pure system prediction;
  // overridePredictedDate remains the separate agent-set layer that wins on
  // every display surface.
  const predicted = calculatePhaseAwarePrediction(phaseAware, startAnchor, null);
  return {
    predicted, previousDate: txn.expectedExchangeDate,
    inputsSnapshot: {
      completedCodes,
      tenure: txn.tenure,
      purchaseType: txn.purchaseType,
      isShareOfFreehold: txn.isShareOfFreehold,
      effectiveStartDate: effectiveStartDate ? effectiveStartDate.toISOString() : null,
    },
  };
}

// ─── Nightly refresh (audit DATA-003) ─────────────────────────────────────────
//
// The prediction is anchored to "today", so it correctly slides later while a
// file is quiet — but the stored column was only recomputed on milestone
// confirms, so the files list, overview strip, hub filters and client portal
// all froze between confirms while the file-page sidebar (live recompute)
// drifted. Founder decision 2026-10-20: the drift is the intended behaviour;
// every surface must show the same date. This nightly sweep closes the gap.
// Prediction history stays change-only by calendar day, so a quiet file past
// the floor writes at most one history row per day.

export async function refreshAllExpectedExchangeDates(): Promise<{
  considered: number;
  updated: number;
  failed: number;
}> {
  // Live files only: exchanged files hold their real date (the helper also
  // guards this), demo files don't forecast, drafts have no prediction surface.
  const files = await prisma.propertyTransaction.findMany({
    where: { status: "active", isDemo: false, exchangedAt: null },
    select: { id: true },
  });

  let updated = 0;
  let failed = 0;
  for (const f of files) {
    try {
      const wrote = await refreshExpectedExchangeDate(f.id);
      if (wrote) updated++;
    } catch (err) {
      // Per-file isolation: one bad file must not stall the sweep. A missed
      // refresh only means that file stays stale until tomorrow's run.
      failed++;
      console.error(`[exchange-prediction] nightly refresh failed tx=${f.id}:`, err);
    }
  }
  return { considered: files.length, updated, failed };
}

// ─── Scenario D: overdue-and-stuck detection ─────────────────────────────────
// See docs/active/three-notes-distilled-2026-08-26.md (Note 1, Scenario D).

// Grace before an overdue exchange nags. A file exchanging a couple of days
// later than predicted is normal, so we only flag once it's this many working
// days past AND the file has gone quiet. Single tunable constant — retune here
// after watching it behave.
export const OVERDUE_GRACE_WD = 2;

/**
 * Is this file's exchange overdue *and stuck*?
 *
 * Overdue: the effective predicted date (a manual override if set, else the
 * stored prediction) is more than OVERDUE_GRACE_WD working days in the past and
 * the file hasn't exchanged.
 *
 * Stuck: no milestone has been confirmed on or after that date. A file that is
 * still moving self-heals — each confirm calls refreshExpectedExchangeDate,
 * pushing expectedExchangeDate to a future prediction, so it never reaches the
 * overdue window. The silence test still matters for the manual-override case,
 * where a past override is NOT refreshed by ongoing confirmations.
 *
 * Shared by the hub attention list (getHubAttentionItems) and the file-level
 * revise banner so both agree on exactly when to nag.
 */
export function isExchangeOverdueStuck(args: {
  exchangedAt: Date | null;
  expectedExchangeDate: Date | null;
  overridePredictedDate: Date | null;
  lastMilestoneConfirmedAt: Date | null;
  // Agent snoozed the nag from the hub — suppress until it lapses.
  snoozedUntil?: Date | null;
  now?: Date;
}): { stuck: boolean; passedDate: Date | null } {
  const now = args.now ?? new Date();
  if (args.exchangedAt) return { stuck: false, passedDate: null };
  if (args.snoozedUntil && args.snoozedUntil > now) return { stuck: false, passedDate: null };

  const effective = args.overridePredictedDate ?? args.expectedExchangeDate;
  if (!effective) return { stuck: false, passedDate: null };

  // Not yet past the working-day grace → not overdue.
  if (now < addWorkingDays(effective, OVERDUE_GRACE_WD)) {
    return { stuck: false, passedDate: effective };
  }

  // Confirmed activity on/after the date → still moving, not stuck — but ONLY
  // for the auto-predicted date, which self-heals (every confirm calls
  // refreshExpectedExchangeDate and pushes it forward). A manual override is
  // never refreshed, so a passed override still needs a human even while the
  // file keeps moving (see the header note). Without this override guard, a
  // stale pin on a still-progressing file silently drops off the hub.
  if (!args.overridePredictedDate && args.lastMilestoneConfirmedAt && args.lastMilestoneConfirmedAt >= effective) {
    return { stuck: false, passedDate: effective };
  }

  return { stuck: true, passedDate: effective };
}

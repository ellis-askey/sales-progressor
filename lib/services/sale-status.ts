import "server-only";
import { after } from "next/server";
import type { ChainDirection, Prisma, TransactionStatus, WithdrawalReason } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordEvent } from "@/lib/services/record-event";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { sendCompletionSurveys } from "@/lib/services/survey";
import { cascadeChainWithdrawal, retireWithdrawnTrackers } from "@/lib/chain/withdrawal";
import { splitChainAtBoundary } from "@/lib/chain/split";

// Closed-loop chain arc (2026-06-05) — direction-cascade rules locked in by
// the spec. Each WithdrawalReason picks which way the LOST_BUYER /
// LOST_PURCHASE cascade walks AND which side detaches as an orphan chain.
//
//   BUYER_WITHDREW       → upward cascade, downstream detaches
//   SELLER_WITHDREW      → downward cascade, upstream detaches
//   CHAIN_COLLAPSE_ABOVE → no cascade (upstream already cascading), downstream detaches
//   OTHER                → both directions cascade, neither side detaches
export const CHAIN_CASCADE_RULES: Record<WithdrawalReason, {
  cascadeDirections: ChainDirection[];
  orphanDirection: ChainDirection | null;
}> = {
  BUYER_WITHDREW:       { cascadeDirections: ["UPWARD"],             orphanDirection: "DOWNWARD" },
  SELLER_WITHDREW:      { cascadeDirections: ["DOWNWARD"],           orphanDirection: "UPWARD"   },
  CHAIN_COLLAPSE_ABOVE: { cascadeDirections: [],                     orphanDirection: "DOWNWARD" },
  OTHER:                { cascadeDirections: ["UPWARD", "DOWNWARD"], orphanDirection: null       },
};

// Build the per-round chain snapshot persisted to BuyerRound.chainSnapshot
// at the moment of withdraw. Captures the chain shape as it stood when the
// agent clicked Confirm — neighbours, current withdrawal statuses, claim
// state. Open notifications are NOT captured here (the queue is the source
// of truth for those, and the drawer queries it directly at render time).
// The detachedSegment field is added later by the post-commit split path.
async function buildChainSnapshotForWithdrawal(
  chainLinkId: string,
  reason: WithdrawalReason | null,
  db: Prisma.TransactionClient = prisma,
): Promise<Prisma.InputJsonValue> {
  const link = await db.chainLink.findUnique({
    where: { id: chainLinkId },
    select: { id: true, chainId: true, position: true },
  });
  if (!link) return { error: "link_not_found" } as Prisma.InputJsonValue;

  const neighbours = await db.chainLink.findMany({
    where: { chainId: link.chainId },
    select: {
      id: true,
      position: true,
      withdrawalStatus: true,
      claimedByUserId: true,
      claimedBy: { select: { name: true, email: true, agency: { select: { name: true } } } },
      transactionId: true,
      transaction: { select: { propertyAddress: true } },
      stubPropertyAddress: true,
      stubAgencyName: true,
      stubAgentName: true,
    },
    orderBy: { position: "asc" },
  });

  return {
    chainId: link.chainId,
    ourLinkId: link.id,
    ourPosition: link.position,
    withdrawalReason: reason,
    capturedAt: new Date().toISOString(),
    neighbours: neighbours.map((n) => ({
      linkId: n.id,
      position: n.position,
      withdrawalStatus: n.withdrawalStatus,
      claimedByUserId: n.claimedByUserId,
      claimedAgentName: n.claimedBy?.name ?? null,
      claimedAgencyName: n.claimedBy?.agency?.name ?? null,
      claimedTransactionId: n.transactionId,
      claimedAddress: n.transaction?.propertyAddress ?? null,
      stubAddress: n.stubPropertyAddress,
      stubAgencyName: n.stubAgencyName,
      stubAgentName: n.stubAgentName,
    })),
    detachedSegment: null as { chainId: string; splitAt: string } | null,
  } as Prisma.InputJsonValue;
}

const STATUS_LABELS: Record<TransactionStatus, string> = {
  draft: "Draft",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  withdrawn: "Withdrawn",
};

export type StatusChange = {
  transactionId: string;
  status: TransactionStatus;
  fallThroughReason?: string | null;
  withdrawalReason?: WithdrawalReason | null;
  plannedEndAt?: Date | string | null;
  holdReason?: string | null;
};

export async function changeStatusFlow(
  session: { user: { id: string; agencyId?: string | null }; scope: AccessScope },
  input: StatusChange,
  approval?: {
    live: boolean;
    consume: (tx: Prisma.TransactionClient) => Promise<void>;
  } | {
    // The independently approved chain reply owns the serializable transaction.
    // Defer notifications to trackers and the existing event log until it commits.
    live: boolean;
    approvedTx: Prisma.TransactionClient;
    onCommit: (finalize: () => Promise<void>) => void;
  },
) {
  const { transactionId, status, fallThroughReason, plannedEndAt, withdrawalReason = null, holdReason } = input;
  const scope = session.scope;
  const reply = approval && "approvedTx" in approval ? approval : null;
  if (reply && (status !== "withdrawn" || withdrawalReason !== null)) throw new Error("Invalid chain reply.");
  const db = reply?.approvedTx ?? prisma;
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      status: true,
      chainLinkId: true,
      activeBuyerRoundId: true,
      agencyId: true,
      withdrawnAt: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");
  if (tx.status === status) {
    if (approval) throw new Error("The sale has already changed. Request a new preview.");
    return;
  }

  // Gate: completing a transaction requires exchange + legal completion milestones confirmed
  if (status === "completed") {
    const exchangeCodes = ["VM19", "PM26"];
    const completionCodes = ["VM20", "PM27"];
    const gateDefs = await prisma.milestoneDefinition.findMany({
      where: { code: { in: [...exchangeCodes, ...completionCodes] } },
      select: { id: true, code: true },
    });
    const gateDefIds = gateDefs.map((d) => d.id);
    // Round-scoped status-flip gate check — VM19/PM26/VM20/PM27 codes;
    // forRound's OR picks vendor file-level OR active-round purchaser.
    const statusGateTx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { activeBuyerRoundId: true },
    });
    const statusGateScope = forRound(statusGateTx?.activeBuyerRoundId ?? null, transactionId);
    const gateCompletions = await prisma.milestoneCompletion.findMany({
      where: {
        transactionId,
        milestoneDefinitionId: { in: gateDefIds },
        state: "complete",
        ...milestoneScopeWhere(statusGateScope),
      },
      select: { milestoneDefinitionId: true },
    });
    const completedDefIds = new Set(gateCompletions.map((c) => c.milestoneDefinitionId));
    const hasExchanged = gateDefs.some((d) => exchangeCodes.includes(d.code) && completedDefIds.has(d.id));
    const hasLegalCompletion = gateDefs.some((d) => completionCodes.includes(d.code) && completedDefIds.has(d.id));

    if (!hasExchanged || !hasLegalCompletion) {
      throw new Error(
        "Cannot mark as completed before confirming exchange and legal completion milestones. " +
        "Please confirm those milestones on the file first."
      );
    }
  }

  // Hold-period lifecycle:
  //   - When entering on_hold from any status: open a new TransactionHoldPeriod
  //     row with the optional plannedEndAt. The hold-duration helpers, the
  //     hub's expired-holds card, and the median-time calculations all need
  //     this row to exist while status=on_hold.
  //   - When leaving on_hold (to active/completed/withdrawn): close the
  //     currently-open period (endedAt = now). updateMany handles the
  //     defensive case of multiple open periods.
  const enteringHold = status === "on_hold" && tx.status !== "on_hold";
  const leavingHold  = tx.status === "on_hold" && status !== "on_hold";
  // Reactivation: a withdrawn sale comes back to life (the buyer recommitted).
  // Everything the withdrawal cancelled is resurrected and every paused clock is
  // shifted forward by how long it sat withdrawn, so it resumes where it left off
  // rather than reading as wildly overdue.
  const reactivating = tx.status === "withdrawn" && status === "active";
  const plannedEndAtDate: Date | null = plannedEndAt
    ? (plannedEndAt instanceof Date ? plannedEndAt : new Date(plannedEndAt))
    : null;

  // Phase-2 PR 1 (fall-through cancellation): when the status flips to
  // withdrawn, mirror what relistTransactionImpl already does at relist time
  // — cancel open buyer-side PM ReminderLogs + ChaseTasks for the active
  // round, AND close any open TransactionHoldPeriods. Mirrored here so the
  // withdraw-no-relist path is also covered (Ellis can withdraw and never
  // relist — open chases were previously firing at the dead buyer forever).
  // Idempotent via the status / endedAt guards: re-running on already-
  // cancelled / already-closed rows is a no-op.
  //
  // Semantics locked by the Phase-2 plan: status="cancelled",
  // statusReason="sale fell through".
  type CancellationSummary = {
    buyerRoundId: string;
    cancelledLogIds: string[];
    cancelledChaseIds: string[];
    cancelledClientChaseStateCount: number;
    holdsClosed: number;
  };

  // Closed-loop chain arc (2026-06-05): build the chainSnapshot BEFORE the
  // $transaction opens, so we capture the chain shape as it stood at the
  // moment of the withdraw click (before any link state mutates). The
  // snapshot is persisted onto the active BuyerRound inside the
  // transaction. Only built when status === "withdrawn" AND the file has
  // a chainLinkId — there's nothing chain-shaped to snapshot otherwise.
  let chainSnapshotForRound: Prisma.InputJsonValue | null = null;
  if (status === "withdrawn" && tx.chainLinkId) {
    chainSnapshotForRound = await buildChainSnapshotForWithdrawal(
      tx.chainLinkId,
      withdrawalReason,
      db,
    );
  }

  let retireLinks = false;
  const withdrawChain = async (ptx?: Prisma.TransactionClient) => {
    const db = ptx ?? prisma;
    const rule = CHAIN_CASCADE_RULES[withdrawalReason ?? "OTHER"];
    if (rule.cascadeDirections.length > 0) {
      retireLinks = await cascadeChainWithdrawal(tx.chainLinkId!, rule.cascadeDirections,
        ptx ? { tx: ptx, notify: !!approval?.live } : undefined);
    } else {
      // CHAIN_COLLAPSE_ABOVE — just mark our link WITHDRAWN locally;
      // upstream cascade is already in motion and shouldn't be doubled.
      await db.chainLink.update({
        where: { id: tx.chainLinkId! },
        data: { withdrawalStatus: "WITHDRAWN" },
      });
    }
    if (rule.orphanDirection) {
      const splitResult = await splitChainAtBoundary({
        withdrawingLinkId: tx.chainLinkId!,
        orphanDirection: rule.orphanDirection,
        agencyId: tx.agencyId,
        withdrawingTransactionId: transactionId,
        holdNotifications: !!approval && !approval.live,
      }, ptx);
      // Fold the split metadata back into the round's chainSnapshot so
      // the drawer's "Chain at withdrawal" section can render the
      // detached-segment banner without a second query.
      if (splitResult.kind === "split" && tx.activeBuyerRoundId) {
        const round = await db.buyerRound.findUnique({
          where: { id: tx.activeBuyerRoundId },
          select: { chainSnapshot: true },
        });
        const current = (round?.chainSnapshot as Record<string, unknown> | null) ?? {};
        await db.buyerRound.update({
          where: { id: tx.activeBuyerRoundId },
          data: {
            chainSnapshot: {
              ...current,
              detachedSegment: {
                chainId: splitResult.orphanChainId,
                splitAt: new Date().toISOString(),
                notifiedRecipientLinkId: splitResult.notifiedRecipientLinkId,
              },
            } as Prisma.InputJsonValue,
          },
        });
      }
    }
  };

  const apply = async (ptx: Prisma.TransactionClient): Promise<CancellationSummary | null> => {
    if (approval && "consume" in approval) {
      await approval.consume(ptx);
      const current = await ptx.propertyTransaction.findFirstOrThrow({
        where: scopeOwnershipWhere(scope, transactionId),
        select: { status: true, chainLinkId: true, activeBuyerRoundId: true, withdrawnAt: true, agencyId: true },
      });
      if (current.status !== tx.status || current.chainLinkId !== tx.chainLinkId || current.agencyId !== tx.agencyId ||
          current.activeBuyerRoundId !== tx.activeBuyerRoundId || current.withdrawnAt?.getTime() !== tx.withdrawnAt?.getTime()) {
        throw new Error("Sale changed during approval.");
      }
    }
    await ptx.propertyTransaction.update({
      where: { id: transactionId },
      data: {
        status,
        fallThroughReason: status === "withdrawn" ? (fallThroughReason ?? null) : null,
        // Structured withdrawal classification (closed-loop arc 2026-06-05).
        // Nulled on any non-withdrawn status change so a previously-
        // withdrawn-then-relisted-then-paused file doesn't carry a stale
        // reason forward.
        withdrawalReason: status === "withdrawn" ? withdrawalReason : null,
        // Stamp the withdrawal moment so a later reactivation knows the paused
        // duration; clear it on the way back to active. Untouched by other
        // transitions (e.g. active -> on_hold) so the clock stays accurate.
        withdrawnAt: status === "withdrawn" ? new Date() : reactivating ? null : undefined,
      },
    });

    // Enquiries rework: keep the enquiries tracker honest across status changes.
    //   - Terminal (withdrawn / completed): close the loop for good, so its
    //     chase can never fire again and it stops counting as "open" anywhere.
    //   - Returning to active from a hold: restart the chase clock so the weeks
    //     paused don't trigger an instant "stalled" escalation on day one back.
    //   - Entering on_hold: no change needed — the chase cron already skips
    //     non-active files; the loop resumes cleanly when the file reactivates.
    if (status === "withdrawn" || status === "completed") {
      await ptx.enquiryTracker.updateMany({
        where: { transactionId, closedAt: null },
        data: { closedAt: new Date() },
      });
      await ptx.enquiryRaiseChase.updateMany({
        where: { transactionId, closedAt: null },
        data: { closedAt: new Date() },
      });
    } else if (leavingHold && status === "active") {
      await ptx.enquiryTracker.updateMany({
        where: { transactionId, closedAt: null },
        // Reset the movement anchor too, not just lastChasedAt: the escalation
        // clock measures silence from lastMovementAt, so without this the next
        // cron re-stalls the loop instantly on day one back (critique F3).
        data: { lastChasedAt: new Date(), lastMovementAt: new Date(), escalatedAt: null },
      });
      await ptx.enquiryRaiseChase.updateMany({
        where: { transactionId, closedAt: null },
        data: { lastNudgedAt: new Date(), escalatedAt: null },
      });
    }

    // Persist the chain snapshot to the active BuyerRound. The round
    // stays "active" until the file is relisted (at which point the
    // existing STEP 1 archive logic carries the snapshot into the drawer).
    // If the file is withdrawn but never relisted, the snapshot still
    // sits on the round for any future drawer / audit access.
    if (chainSnapshotForRound !== null && tx.activeBuyerRoundId) {
      await ptx.buyerRound.update({
        where: { id: tx.activeBuyerRoundId },
        data: { chainSnapshot: chainSnapshotForRound },
      });
    }
    if (enteringHold) {
      await ptx.transactionHoldPeriod.create({
        data: {
          transactionId,
          startedAt: new Date(),
          startedById: session.user.id,
          plannedEndAt: plannedEndAtDate,
          reason: holdReason?.trim() ? holdReason.trim().slice(0, 500) : null,
        },
      });
    }
    if (leavingHold) {
      await ptx.transactionHoldPeriod.updateMany({
        where: { transactionId, endedAt: null },
        data: { endedAt: new Date(), endedById: session.user.id },
      });
    }
    if (approval && status === "withdrawn" && tx.chainLinkId) await withdrawChain(ptx);
    if (status === "withdrawn" && tx.activeBuyerRoundId) {
      // 1. Cancel PM-targeted active ReminderLogs for the active buyer round.
      const logs = await ptx.reminderLog.findMany({
        where: {
          transactionId,
          buyerRoundId: tx.activeBuyerRoundId,
          status: "active",
          reminderRule: { targetMilestoneCode: { startsWith: "PM" } },
        },
        select: { id: true },
      });
      const cancelledLogIds = logs.map((l) => l.id);
      if (cancelledLogIds.length > 0) {
        await ptx.reminderLog.updateMany({
          where: { id: { in: cancelledLogIds } },
          data: { status: "cancelled", statusReason: "sale fell through" },
        });
      }
      // 2. Cancel pending ChaseTasks under those logs.
      let cancelledChaseIds: string[] = [];
      if (cancelledLogIds.length > 0) {
        const tasks = await ptx.chaseTask.findMany({
          where: { reminderLogId: { in: cancelledLogIds }, status: "pending" },
          select: { id: true },
        });
        cancelledChaseIds = tasks.map((t) => t.id);
        if (cancelledChaseIds.length > 0) {
          await ptx.chaseTask.updateMany({
            where: { id: { in: cancelledChaseIds } },
            data: { status: "cancelled" },
          });
        }
      }
      // 3. Cancel active ClientChaseState rows on this transaction. The
      //    file is dead — no further client chases should fire, whether
      //    or not a relist follows. Without this, stale "active" rows
      //    survive and the agent's Reminders tab keeps surfacing them as
      //    "Upcoming (predicted)" with dates in the past (the prediction
      //    code in lib/services/automated-emails-preview.ts walks active
      //    CCS rows). Covers vendor + purchaser sides — vendor CCS gets
      //    cancelled too since the file as a whole is dead.
      //    Idempotent via status="active" precondition.
      const ccsResult = await ptx.clientChaseState.updateMany({
        // Cancel active AND escalated rows: an escalated row (handed to the
        // agent for no-reply) is just as dead as an active one once the file
        // falls through, and leaving it behind let a relisted file's previous
        // buyer surface in the new round (4 Old Oak, 2026-09-30 audit). The
        // relist path deletes these outright too; this covers the withdraw-
        // without-relist case.
        where: { transactionId, status: { in: ["active", "escalated"] } },
        // 2026-07-13 (Chunk 6f/7): stamp the SAME plain-English string
        // the ReminderLog statusReason on line 617 uses so the two models
        // read consistently in the chase-history panel.
        data: { status: "cancelled", statusReason: "sale fell through" },
      });

      // 4. Close any open TransactionHoldPeriods. Belt-and-braces beyond
      //    the existing leavingHold path — that path only fires when the
      //    PREVIOUS status was on_hold. A file that was active with a stale
      //    open hold row (defensive — shouldn't happen via the normal flow)
      //    still gets closed here. Idempotent via where endedAt IS NULL.
      const holdResult = await ptx.transactionHoldPeriod.updateMany({
        where: { transactionId, endedAt: null },
        data: { endedAt: new Date(), endedById: session.user.id },
      });
      return {
        buyerRoundId: tx.activeBuyerRoundId,
        cancelledLogIds,
        cancelledChaseIds,
        cancelledClientChaseStateCount: ccsResult.count,
        holdsClosed: holdResult.count,
      };
    }

    // Reactivation (withdrawn -> active): resume where it left off.
    if (reactivating) {
      const now = new Date();
      // How long the file sat withdrawn. Legacy files withdrawn before withdrawnAt
      // existed shift by 0 (we simply resurrect without re-timing).
      const gapSeconds = tx.withdrawnAt ? Math.max(0, Math.round((now.getTime() - tx.withdrawnAt.getTime()) / 1000)) : 0;

      // 1. Resurrect the reminders the withdrawal cancelled ("sale fell through").
      const resurrectLogs = await ptx.reminderLog.findMany({
        where: { transactionId, status: "cancelled", statusReason: "sale fell through" },
        select: { id: true },
      });
      const resurrectLogIds = resurrectLogs.map((l) => l.id);
      if (resurrectLogIds.length > 0) {
        await ptx.reminderLog.updateMany({
          where: { id: { in: resurrectLogIds } },
          data: { status: "active", statusReason: null },
        });
        // The chase tasks under those logs were pending when cancelled by withdraw.
        await ptx.chaseTask.updateMany({
          where: { reminderLogId: { in: resurrectLogIds }, status: "cancelled" },
          data: { status: "pending" },
        });
      }
      // Resurrect the client chases cancelled by the withdrawal.
      await ptx.clientChaseState.updateMany({
        where: { transactionId, status: "cancelled", statusReason: "sale fell through" },
        data: { status: "active", statusReason: null },
      });

      // 2. Shift every now-active clock forward by the paused gap so nothing reads
      //    as overdue. Covers the just-resurrected rows AND any that were never
      //    cancelled (e.g. vendor-side reminders that simply didn't fire while the
      //    file was inactive). Column arithmetic -> raw SQL (Prisma can't express it).
      if (gapSeconds > 0) {
        await ptx.$executeRaw`UPDATE "ReminderLog" SET "nextDueDate" = "nextDueDate" + (${gapSeconds})::bigint * interval '1 second', "snoozedUntil" = CASE WHEN "snoozedUntil" IS NOT NULL THEN "snoozedUntil" + (${gapSeconds})::bigint * interval '1 second' ELSE NULL END WHERE "transactionId" = ${transactionId} AND "status" = 'active'`;
        await ptx.$executeRaw`UPDATE "ChaseTask" SET "dueDate" = "ChaseTask"."dueDate" + (${gapSeconds})::bigint * interval '1 second' FROM "ReminderLog" WHERE "ChaseTask"."reminderLogId" = "ReminderLog".id AND "ReminderLog"."transactionId" = ${transactionId} AND "ChaseTask"."status" = 'pending'`;
        // Client-chase next send = addWorkingDays(lastChasedAt, repeat), so pushing
        // lastChasedAt forward moves the next chase forward by the gap (the cron
        // clamps a future value to now, so they're never chased the instant back).
        await ptx.$executeRaw`UPDATE "ClientChaseState" SET "lastChasedAt" = "lastChasedAt" + (${gapSeconds})::bigint * interval '1 second' WHERE "transactionId" = ${transactionId} AND "status" = 'active' AND "lastChasedAt" IS NOT NULL`;
      }

      // 3. Reopen the enquiry trackers THIS withdrawal closed (closedAt at/after the
      //    withdrawal moment, so a genuinely-resolved enquiry isn't reopened), and
      //    reset the movement anchors like the leaving-hold path so the escalation
      //    clock doesn't instantly re-stall on day one back.
      if (tx.withdrawnAt) {
        await ptx.enquiryTracker.updateMany({
          where: { transactionId, closedAt: { gte: tx.withdrawnAt } },
          data: { closedAt: null, lastChasedAt: now, lastMovementAt: now, escalatedAt: null },
        });
        await ptx.enquiryRaiseChase.updateMany({
          where: { transactionId, closedAt: { gte: tx.withdrawnAt } },
          data: { closedAt: null, lastNudgedAt: now, escalatedAt: null },
        });
      }

      // 4. Chain: the withdrawal cascade detached this file and notified the
      //    neighbouring agents, so it can't be safely auto-reconnected. Flag a
      //    one-tap "reconnect the chain" prompt instead (only when it was actually
      //    in a chain at withdrawal).
      await ptx.propertyTransaction.update({
        where: { id: transactionId },
        data: { chainReconnectPending: tx.chainLinkId != null },
      });
    }
    return null;
  };
  const cancellationSummary = reply ? await apply(reply.approvedTx) : await prisma.$transaction(apply);

  const finalize = async () => {
    if (retireLinks && tx.chainLinkId) await retireWithdrawnTrackers(tx.chainLinkId);

    // Command Centre event log. Fires once per status mutation. Note: sale_completed
    // is emitted from the milestone path (VM20/PM27 confirmation) per DECISION 4, NOT
    // here when status → "completed". The status path is canonical for transaction_archived
    // (status → "withdrawn") since there is no equivalent milestone for archiving.
    await recordEvent({
      type: "transaction_status_changed",
      agencyId: session.user.agencyId || undefined,
      userId: session.user.id,
      entityType: "PropertyTransaction",
      entityId: transactionId,
      metadata: { from: tx.status, to: status },
    });
    if (status === "withdrawn") {
      // Extend the existing transaction_archived event metadata with the
      // cancellation summary captured inside the $transaction above
      // (Phase-2 PR 1). Doing this here rather than emitting a separate
      // reminder_cancelled_at_fall_through event avoids a Prisma enum
      // migration; the existing event already fires per withdraw so the
      // audit row count stays at 1-per-withdraw.
      await recordEvent({
        type: "transaction_archived",
        agencyId: session.user.agencyId || undefined,
        userId: session.user.id,
        entityType: "PropertyTransaction",
        entityId: transactionId,
        metadata: {
          ...(fallThroughReason ? { reason: fallThroughReason } : {}),
          ...(cancellationSummary
            ? {
                cancellation: {
                  hookPoint: "withdraw" as const,
                  reason: "sale fell through",
                  buyerRoundId: cancellationSummary.buyerRoundId,
                  cancelledLogIds: cancellationSummary.cancelledLogIds,
                  cancelledChaseIds: cancellationSummary.cancelledChaseIds,
                  cancelledClientChaseStateCount: cancellationSummary.cancelledClientChaseStateCount,
                  holdsClosed: cancellationSummary.holdsClosed,
                },
              }
            : {}),
        },
      });
    }

    const reasonNote = status === "withdrawn" && fallThroughReason
      ? ` Reason: ${fallThroughReason}.`
      : "";

    await prisma.outboundMessage.create({
      data: {
        transactionId,
        type: "internal_note",
        contactIds: [],
        content: `Sale status changed from ${STATUS_LABELS[tx.status]} to ${STATUS_LABELS[status]}.${reasonNote}`,
        createdById: session.user.id,
        isAuditNote: true,
      },
    });

    if (status === "completed") {
      // Phase 1 perceived-performance (2026-09-17): was a bare fire-and-forget
      // with no guaranteed runway once the response ended; after() keeps the
      // invocation alive until the surveys are handed off. Same call, same
      // logging.
      after(async () => {
        await sendCompletionSurveys(transactionId).catch(console.error);
      });
    }

    if (!approval && status === "withdrawn" && tx.chainLinkId) {
      after(async () => {
        try {
          await withdrawChain();
        } catch (err) {
          console.error("[changeStatusAction] chain cascade/split failed", err);
        }
      });
    }
  };
  if (reply) reply.onCommit(finalize);
  else await finalize();
}

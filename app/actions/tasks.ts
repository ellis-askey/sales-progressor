"use server";

import { assignedTransactionWhere } from "@/lib/security/access-scope";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { hasAdminPowers } from "@/lib/agent-session";
import { txWhereWorkQueue } from "@/lib/services/work-queue";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeChaseTaskWhere, scopeReminderLogWhere, TSP_ONLY_TX_WHERE } from "@/lib/security/access-scope";
import { completeChaseTask, advanceChaseTask, advanceChasesForMilestones, snoozeReminderLog, wakeUpReminderLog, recordManualChase, escalateChaseTask, runReminderEngine, evaluateTransactionReminders, setUkChaseTime, isUniqueViolation, type SnoozeWake, type SnoozeResult } from "@/lib/services/reminders";
import { completeMilestone, maybeAutoCompleteTransaction } from "@/lib/services/milestones";
import { sendMilestoneConfirmationNotifications } from "@/lib/services/milestone-confirm-notify";
import { createCommunicationRecord } from "@/lib/services/comms";
import { postChaseEcho, classifyChaseFromCode } from "@/lib/services/chase-echo";
import { prisma } from "@/lib/prisma";
import { touchLastActivity } from "@/lib/services/activity";
import { reminderWakeTime } from "@/lib/reminders/snooze-time";
import { formatDate } from "@/lib/utils";
import { pushChaseEscalation } from "@/lib/agent/push-events";
import type { AccessScope } from "@/lib/security/access-scope";

// Options a snooze carries from the menu: how long (a quick gap or a picked
// date) and an optional agent reason.
export interface SnoozeOptions {
  hours?: number;
  untilISO?: string;
  reason?: string | null;
}

// Post an internal note on the file's Activity tab recording the snooze, so the
// rest of the team can see it (and why, if a reason was given). Best-effort:
// a note failure never blocks the snooze itself.
async function logSnoozeNote(input: {
  transactionId: string;
  milestoneNames: string[];
  wakeDate: Date;
  reason: string | null;
  createdById: string;
  createdByRole: string;
  scope: AccessScope;
}) {
  const when = formatDate(input.wakeDate);
  const names = input.milestoneNames;
  const head = names.length === 1
    ? `"${names[0]}" snoozed until ${when}.`
    : `${names.length} reminders snoozed until ${when}: ${names.join(", ")}.`;
  const content = input.reason ? `${head} ${input.reason}` : head;
  await createCommunicationRecord({
    transactionId: input.transactionId,
    type: "internal_note",
    contactIds: [],
    content,
    createdById: input.createdById,
    createdByRole: input.createdByRole,
    scope: input.scope,
  }).catch(() => {});
}

// Reminder mutations happen from two surfaces: the work queue itself and a
// property's Reminders tab. Revalidating only the acting page left the OTHER
// surface stale (up to the work queue's 5-min client cache). Always freshen both.
function revalidateReminderSurfaces(pathname: string) {
  revalidatePath(pathname, "page");
  if (pathname !== "/agent/work-queue") revalidatePath("/agent/work-queue", "page");
}

export type CompleteTaskResult =
  | { ok: true }
  | {
      blocked: true;
      reason: "prerequisites_not_complete";
      // Caller surfaces these to the user via a toast so they know
      // exactly which earlier milestone needs confirming first.
      missing: { code: string; name: string }[];
    };

export async function completeTaskAction(
  taskId: string,
  pathname: string,
  // The real EVENT date (when something happened/is scheduled): the
  // exchange/completion date, or the survey/valuation booking date. Captured
  // only for milestones whose definition carries eventDateRequired. Null/omitted
  // for every ordinary step. Passed through to the notification step so the
  // completion email isn't wrongly suppressed by the 24h staleness rule, and so
  // the file's recorded exchange/completion date is set. Never carries a plain
  // "when I confirmed this" date — that is confirmationDate below.
  eventDate?: string | null,
  // The CONFIRMATION date — when the agent confirmed the step (defaults today,
  // editable so a step confirmed late can be backdated). Distinct from eventDate:
  // persisted as MilestoneCompletion.completedAt (which the portal/timeline read
  // as "confirmed on", falling back behind eventDate). Omitted => completeMilestone
  // stamps the moment of confirmation, preserving every existing caller's behaviour.
  confirmationDate?: string | null,
): Promise<CompleteTaskResult> {
  const session = await requireSession();
  const { transactionId, targetMilestoneCode } = await completeChaseTask(
    taskId,
    getAccessScope(session),
  );

  if (targetMilestoneCode) {
    // Full hint shape (Phase 4, PERF-12): same single query, and
    // completeMilestone below skips its own definition re-read.
    const def = await prisma.milestoneDefinition.findUnique({
      where: { code: targetMilestoneCode },
      select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
    });
    if (def) {
      try {
        await completeMilestone({
          transactionId,
          milestoneDefinitionId: def.id,
          confirmer: { kind: "user", id: session.user.id, name: session.user.name ?? "" },
          eventDate: eventDate ? new Date(eventDate) : null,
          // Backdatable confirmation date → completedAt. Undefined keeps the
          // engine's default (now), so Hub/other callers are unchanged.
          completedAt: confirmationDate ? new Date(confirmationDate) : undefined,
        }, undefined, { def });
        // completeMilestone auto-closes the reminder log AND cancels its pending
        // chase (autoCompleteRemindersForMilestone). Now that the confirm has
        // succeeded, stamp the chase "done" (not just cancelled) so history and
        // analytics read it as a genuine agent completion. Done AFTER the confirm,
        // so a failed confirm never leaves a false "done".
        await prisma.chaseTask.update({ where: { id: taskId }, data: { status: "done" } }).catch(() => {});

        // Record the real exchange/completion date on the file when captured, so
        // the diary/forecast and the completion-email staleness check see the
        // right date. Mirrors the date syncs in confirmMilestoneAction (the
        // Steps-tab path). Best-effort — never blocks the confirm.
        if (eventDate && (targetMilestoneCode === "VM19" || targetMilestoneCode === "PM26")) {
          await prisma.propertyTransaction.update({
            where: { id: transactionId },
            data: { expectedExchangeDate: new Date(eventDate) },
          }).catch((err) => console.error("[completeTaskAction] expectedExchangeDate sync failed:", err));
        }
        if (eventDate && (targetMilestoneCode === "VM20" || targetMilestoneCode === "PM27")) {
          const actualDate = new Date(eventDate);
          const txData = await prisma.propertyTransaction.findFirst({
            where: { id: transactionId },
            select: { completionDate: true },
          });
          const existingDate = txData?.completionDate;
          const dateMismatch = !existingDate ||
            Math.abs(actualDate.getTime() - existingDate.getTime()) > 12 * 3600 * 1000;
          if (dateMismatch) {
            await prisma.propertyTransaction.update({
              where: { id: transactionId },
              data: { completionDate: actualDate },
            }).catch((err) => console.error("[completeTaskAction] completionDate sync failed:", err));
          }
        }

        // Auto-flip tx.status to "completed" once both completion milestones
        // land. Mirrors confirmMilestoneAction line 232 + the reconciliation
        // action fix from 2026-08-08. Without this, ticking Done on a
        // completion-milestone reminder from the Reminders queue leaves the
        // file in Active until the 03:45 UTC cron catches it.
        if (targetMilestoneCode === "VM20" || targetMilestoneCode === "PM27") {
          await maybeAutoCompleteTransaction(transactionId, {
            actorUserId: session.user.id,
          });
        }

        // Fire the SAME client/agent notifications the Steps-tab confirm sends
        // for this milestone. This is the fix for confirmations made from the
        // Reminders surfaces (page, in-file tab, work queue, next-action card)
        // silently completing steps without emailing the buyer/seller.
        // includeCounterpartEmail: false — a "Done" completes only this
        // milestone, so the bilateral counterpart (e.g. PM27 when VM20 is
        // ticked) is NOT auto-emailed; its own reminder fires its email when
        // confirmed. Best-effort; never blocks the confirm.
        //
        // Phase 1 perceived-performance (2026-09-17): the fan-out was awaited
        // on the response path; it now runs post-response via after() — same
        // arguments, same logging, guaranteed execution.
        after(async () => {
          await sendMilestoneConfirmationNotifications({
            transactionId,
            milestoneCode: targetMilestoneCode,
            eventDate: eventDate ?? null,
            confirmerUserId: session.user.id,
            confirmerName: session.user.name ?? null,
            confirmerRole: session.user.role,
            includeCounterpartEmail: false,
          }).catch((err) => console.error("[completeTaskAction] milestone notifications failed:", err));
        });
      } catch (err) {
        const e = err as Error & { missing?: { code: string; name: string }[] };
        if (e.message === "PREREQUISITES_NOT_COMPLETE") {
          // Caller can't confirm yet because an earlier milestone is
          // still outstanding. Do NOT force-close the reminder log —
          // that was the old behaviour and it caused the regen loop
          // (engine immediately created a fresh log on next eval).
          // Instead, leave the log active; the engine's new prereq gate
          // (lib/services/reminders.ts) will deactivate it on this same
          // eval pass since the prereqs are still unmet. Return
          // structured so the UI can toast the reason.
          // Phase 1: was a bare `void` promise — now after(), so the pass is
          // guaranteed to run instead of depending on leftover runway.
          after(async () => {
            await evaluateTransactionReminders(transactionId).catch(console.error);
          });
          revalidateReminderSurfaces(pathname);
          return {
            blocked: true,
            reason: "prerequisites_not_complete",
            missing: e.missing ?? [],
          };
        }
        // Any other error: leave everything as it was. The chase was NOT marked
        // done (that only happens after a successful confirm now), and the log
        // stays active with its pending chase — so nothing is lost and the agent
        // can retry. No regen loop, because the pending chase still exists (the
        // read/engine only create when there's none). Previously this closed the
        // log, which would now strand the still-pending chase on a closed reminder.
        console.error("[completeTaskAction] completeMilestone failed:", err);
      }
    }
  }

  // Activate any downstream reminders whose anchor milestone just completed.
  // Phase 1: was a bare `void` promise (its only runway was the awaited
  // notification fan-out above, which has moved to after()); now scheduled
  // via after() itself — same call, same logging, guaranteed execution.
  after(async () => {
    await evaluateTransactionReminders(transactionId).catch(console.error);
  });
  revalidateReminderSurfaces(pathname);
  return { ok: true };
}

export async function snoozeTaskAction(taskId: string, opts: SnoozeOptions, pathname: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const reason = opts.reason?.trim() || null;
  const wake: SnoozeWake = opts.untilISO ? { untilISO: opts.untilISO } : { hours: opts.hours };
  const res = await prisma.$transaction((tx) => snoozeReminderLog(taskId, wake, reason, scope, tx));
  await logSnoozeNote({
    transactionId: res.transactionId,
    milestoneNames: [res.milestoneName],
    wakeDate: res.wakeDate,
    reason,
    createdById: session.user.id,
    createdByRole: session.user.role,
    scope,
  });
  revalidateReminderSurfaces(pathname);
}

// Snooze several reminders on one file at once (the "Snooze all" control), with a
// single shared reason and one combined Activity note rather than N near-identical
// ones. All ids are expected to belong to the same file.
export async function snoozeManyAction(taskIds: string[], opts: SnoozeOptions, pathname: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const reason = opts.reason?.trim() || null;
  const wake: SnoozeWake = opts.untilISO ? { untilISO: opts.untilISO } : { hours: opts.hours };

  const results: SnoozeResult[] = [];
  const succeededTaskIds: string[] = [];
  for (const id of new Set(taskIds)) {
    try {
      results.push(await prisma.$transaction((tx) => snoozeReminderLog(id, wake, reason, scope, tx)));
      succeededTaskIds.push(id);
    } catch {
      // A single bad id shouldn't abort the rest of the batch.
    }
  }
  if (results.length > 0) {
    await logSnoozeNote({
      transactionId: results[0].transactionId,
      milestoneNames: results.map((r) => r.milestoneName),
      wakeDate: results[0].wakeDate,
      reason,
      createdById: session.user.id,
      createdByRole: session.user.role,
      scope,
    });
  }
  revalidateReminderSurfaces(pathname);
  return { succeededTaskIds };
}

export async function extendReminderSnoozeAction(logId: string, choice: SnoozeOptions, pathname: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const reason = choice.reason?.trim() || null;
  const wakeDate = reminderWakeTime(choice);
  const result = await prisma.reminderLog.updateMany({
    where: { AND: [scopeReminderLogWhere(scope, logId), { status: "active", snoozedUntil: { gt: new Date() } }] },
    data: { snoozedUntil: wakeDate, nextDueDate: wakeDate, statusReason: reason },
  });
  revalidateReminderSurfaces(pathname);
  return { ok: result.count === 1 };
}

export async function wakeupReminderAction(logId: string, pathname: string) {
  const session = await requireSession();
  await wakeUpReminderLog(logId, getAccessScope(session));
  revalidateReminderSurfaces(pathname);
}

// Agent chooses to chase this reminder BEFORE its scheduled start date. Creates
// the ChaseTask that would normally be created by the cron's self-heal, and
// wakes the reminder log so its nextDueDate is now — the drawer opens against
// the returned task id so the agent can send immediately.
// Idempotent: if a pending task already exists for the log, returns its id
// without creating a duplicate.
export async function chaseNowFromLogAction(
  logId: string,
  pathname: string,
): Promise<{ taskId: string }> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  let result: { taskId: string; transactionId: string };
  try {
    result = await prisma.$transaction(async (tx) => {
      const log = await tx.reminderLog.findFirst({
        where: scopeReminderLogWhere(scope, logId),
        select: {
          id: true,
          transactionId: true,
          status: true,
          // Finding C: inherit the buyer round + the file's assignee so a chaseNow task
          // matches the engine / read-path creates (relist KEY 1 round-match, correct
          // assignee display + teammate re-pooling).
          buyerRoundId: true,
          transaction: { select: { assignedUserId: true } },
          chaseTasks: {
            where: { status: "pending" },
            select: { id: true },
            take: 1,
          },
        },
      });
      if (!log) throw new Error("Reminder log not found");
      if (log.status !== "active") throw new Error("Reminder log is not active");

      if (log.chaseTasks.length > 0) {
        return { taskId: log.chaseTasks[0].id, transactionId: log.transactionId };
      }

      const task = await tx.chaseTask.create({
        data: {
          transactionId: log.transactionId,
          reminderLogId: log.id,
          dueDate: new Date(),
          status: "pending",
          priority: "normal",
          chaseCount: 0,
          // Finding C: match every other create path (engine + read-path self-heal). A VM
          // (vendor) log carries buyerRoundId null, so inheriting it reproduces the correct
          // file-level null automatically; a PM (purchaser) log carries its round, so the
          // relist round-keyed cancellation (KEY 1) catches it directly, not only via KEY 3.
          buyerRoundId: log.buyerRoundId,
          assignedToId: log.transaction.assignedUserId,
        },
        select: { id: true },
      });

      await tx.reminderLog.update({
        where: { id: log.id },
        data: { nextDueDate: setUkChaseTime(new Date()), snoozedUntil: null, statusReason: null },
      });

      return { taskId: task.id, transactionId: log.transactionId };
    });
  } catch (e) {
    // Lost the "one pending chase per reminder" race (another create won, e.g. the
    // engine on the same open). The unique-index P2002 aborts this transaction, so
    // recover outside it: return the pending chase that now exists.
    if (isUniqueViolation(e)) {
      const existing = await prisma.chaseTask.findFirst({ where: { reminderLogId: logId, status: "pending" }, select: { id: true } });
      const log = await prisma.reminderLog.findFirst({ where: scopeReminderLogWhere(scope, logId), select: { transactionId: true } });
      if (existing && log) result = { taskId: existing.id, transactionId: log.transactionId };
      else throw e;
    } else throw e;
  }

  after(async () => {
    await touchLastActivity(result.transactionId).catch(() => {});
  });
  revalidateReminderSurfaces(pathname);
  return { taskId: result.taskId };
}

// The single-task core of "mark chased", shared by the one-task action and the
// file-level "Mark all chased" batch. Scope-guarded; fires the portal echo only
// on the FIRST chase of a step. The ↻ path picks no recipient, so it's
// inferred from the step; shared client+solicitor steps are skipped.
async function advanceOneChaseTask(
  taskId: string,
  session: Awaited<ReturnType<typeof requireSession>>,
  scope: ReturnType<typeof getAccessScope>,
) {
  const task = await prisma.chaseTask.findFirst({
    where: scopeChaseTaskWhere(scope, taskId),
    select: {
      chaseCount: true,
      transactionId: true,
      reminderLog: { select: { reminderRule: { select: { targetMilestoneCode: true } } } },
    },
  });
  if (!(await advanceChaseTask(taskId, scope))) return false;
  const code = task?.reminderLog?.reminderRule?.targetMilestoneCode ?? null;
  if (task && task.chaseCount === 0 && code) {
    const cls = classifyChaseFromCode(code);
    if (cls) {
      after(async () => {
        await postChaseEcho({
          transactionId: task.transactionId,
          code,
          recipientType: cls.recipientType,
          chasedSide: cls.chasedSide,
          actorUserId: session.user.id,
        }).catch(() => {});
      });
    }
  }
  return true;
}

export async function advanceChaseTaskAction(taskId: string, pathname: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const ok = await advanceOneChaseTask(taskId, session, scope);
  revalidateReminderSurfaces(pathname);
  return { ok };
}

// File-level "Mark all chased": every open task on the file advances in one
// action + one revalidate. Mirrors snoozeManyAction: a single bad id never
// aborts the rest of the batch.
export async function advanceManyChaseTasksAction(taskIds: string[], pathname: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const succeededTaskIds: string[] = [];
  for (const id of new Set(taskIds)) {
    try {
      if (await advanceOneChaseTask(id, session, scope)) succeededTaskIds.push(id);
    } catch {
      /* skip bad id, keep the batch going */
    }
  }
  revalidateReminderSurfaces(pathname);
  return { succeededTaskIds };
}

// One tap after the WhatsApp check-in copy: stamps a manual chase on every
// copied step that has an open chase task. Returns how many actually got
// stamped so the button can report honestly.
export async function markStepsChasedAction(
  transactionId: string,
  milestoneCodes: string[],
  pathname: string,
): Promise<{ marked: number }> {
  const session = await requireSession();
  const marked = await advanceChasesForMilestones(
    transactionId,
    milestoneCodes,
    getAccessScope(session),
  );
  if (marked > 0) {
    after(async () => {
      await touchLastActivity(transactionId).catch(() => {});
    });
  }
  revalidateReminderSurfaces(pathname);
  return { marked };
}

export async function recordManualChaseAction(taskId: string, pathname: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  // One implementation, shared with the MCP write path (lib/services/reminders.ts).
  const { transactionId } = await recordManualChase(taskId, scope, session.user.id);
  after(async () => {
    await touchLastActivity(transactionId).catch(() => {});
  });
  revalidateReminderSurfaces(pathname);
}

export async function escalateTaskAction(taskId: string, pathname: string, reason?: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  // 2026-07-13 (Chunk 6d): store the reason + who + when on the ChaseTask
  // so the escalated chip can surface it on hover. reason is optional -
  // callers that don't collect one (bulk actions, keyboard-shortcut path)
  // still work; reason stays null.
  const trimmedReason = reason?.trim() || null;
  // One implementation, shared with the MCP write path (lib/services/reminders.ts).
  // The lib service writes only the ChaseTask state; the notification effects below
  // stay the caller's post-commit concern (never inside the write transaction).
  const { wasEscalated, transactionId, milestoneLabel } = await escalateChaseTask(taskId, scope, trimmedReason, session.user.id);

  // Fire push + activity-feed entry only on the transition
  // non-escalated → escalated. Skipping when already escalated avoids
  // double-notify if the user clicks Escalate twice on the same row.
  if (!wasEscalated) {
    after(async () => {
      await pushChaseEscalation(transactionId, milestoneLabel).catch(() => {});

      // 2026-07-13 (Chunk 6e): write to the activity feed so the file owner
      // can see the escalation happened (with who + why) even if the chip
      // gets chased-through and cleared. Fire-and-forget - a feed failure
      // shouldn't roll back the escalation write above.
      const label = milestoneLabel ?? "chase";
      const suffix = trimmedReason ? ` Reason: ${trimmedReason}` : "";
      await prisma.outboundMessage.create({
        data: {
          transactionId,
          type: "internal_note",
          contactIds: [],
          content: `"${label}" escalated.${suffix}`,
          createdById: session.user.id,
        },
      }).catch(() => {});
    });
  }

  revalidateReminderSurfaces(pathname);
}

export async function runReminderEngineAction(pathname: string, expiredSnoozesOnly = false) {
  const session = await requireSession();
  // Freshness backstop on work-queue mount (PERF-03, 2026-09-18) — kept.
  // What changed (2026-10-12, perf audit follow-up): the revalidate below
  // used to fire unconditionally, purging the router cache on EVERY visit,
  // so the work queue never rode the 5-minute client cache the other agent
  // pages use. The engine run almost never changes anything mid-session
  // (the nightly cron + every mutation path already keep it fresh), so we
  // fingerprint the viewer's reminder rows before and after and only
  // revalidate when the engine actually wrote something. The fingerprint
  // scope mirrors runReminderEngine's own scoping exactly.
  const u = session.user;
  const internal = u.role === "admin" || u.role === "sales_progressor" || u.role === "viewer";
  const visibility = internal
    ? resolveInternalVisibility(u.id, u.role, hasAdminPowers(session), u.progressionBusinessId, u.progressionBusinessRole, u.canViewAllFiles)
    : await resolveAgentVisibility(u.id, u.agencyId);
  const txWhere = {
    AND: [
      txWhereWorkQueue(visibility),
      { status: "active" as const, isDemo: false },
      ...(visibility.internalMode === "assigned" ? [{ serviceType: "outsourced" as const }] : []),
    ],
  };
  const fingerprint = async () => {
    const [logs, tasks] = await Promise.all([
      prisma.reminderLog.aggregate({ where: { transaction: txWhere }, _count: { _all: true }, _max: { updatedAt: true } }),
      prisma.chaseTask.aggregate({ where: { transaction: txWhere }, _count: { _all: true }, _max: { updatedAt: true } }),
    ]);
    return [
      logs._count._all, logs._max.updatedAt?.getTime() ?? 0,
      tasks._count._all, tasks._max.updatedAt?.getTime() ?? 0,
    ].join("|");
  };
  const before = await fingerprint();
  const engineWhere = expiredSnoozesOnly
    ? { AND: [txWhere, { reminderLogs: { some: { status: "active" as const, snoozedUntil: { lte: new Date() } } } }] }
    : txWhere;
  await runReminderEngine(undefined, undefined, engineWhere);
  if ((await fingerprint()) !== before) {
    revalidateReminderSurfaces(pathname);
  }
}

export async function getTransactionReminderCountAction(transactionId: string): Promise<number> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const where = scope.kind === "all"
    ? { transactionId, transaction: TSP_ONLY_TX_WHERE }
    : scope.kind === "platform"
    ? { transactionId }
    : scope.kind === "assigned"
    ? { transactionId, transaction: assignedTransactionWhere(scope) }
    : scope.kind === "business"
    ? { transactionId, transaction: { progressionBusinessId: scope.businessId } }
    : scope.kind === "demo"
    ? { transactionId, transaction: { id: { in: scope.transactionIds }, isDemo: true } }
    : { transactionId, transaction: { agencyId: scope.agencyIds[0] } };
  return prisma.reminderLog.count({ where: { ...where, chaseTasks: { some: { status: "pending" } } } });
}

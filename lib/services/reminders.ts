import { agentAssignedTransactionWhere } from "@/lib/services/agent";
// lib/services/reminders.ts — Sprint 3 v2
// Updated engine: graceDays, repeatEveryDays, escalateAfterChases, priority, chaseCount

import { prisma } from "@/lib/prisma";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";
import { Prisma } from "@prisma/client";
import type { ReminderLogStatus, ChaseTaskStatus, TaskPriority, PrismaClient } from "@prisma/client";

// I-1B injectable-db contract (shared by the UI server actions and the restricted
// MCP transaction). A function taking `db` defaults to the app singleton (so the
// ordinary application path is byte-identical) and, when the MCP write path passes
// its scoped `tx`, runs every statement on that one pinned restricted-role
// connection under RLS. Mirrors createNote / updateInternalManualTask.
type InjectableDb = Prisma.TransactionClient | PrismaClient;
import { TSP_ONLY_TX_WHERE } from "@/lib/security/access-scope";
import { createCommunicationRecord } from "@/lib/services/comms";
import type { AgentVisibility } from "@/lib/services/agent";
import { scopeOwnershipWhere, scopeChaseTaskWhere, scopeReminderLogWhere, type AccessScope } from "@/lib/security/access-scope";
import { toUKDateStr } from "@/lib/utils";
import { reminderWakeTime, setUkChaseTime } from "@/lib/reminders/snooze-time";
import { rollToWorkingDay, addWorkingDays } from "@/lib/emails/working-hours";
import { chaseHandoverDate, chaseHandoverPhase, type ChaseSnapshot } from "@/lib/reminders/chase-escalation";
import { COMPLETION_REMINDER_CODES } from "@/lib/reminders/completion-codes";
import { solicitorCodesForSide, type SolicitorSide } from "@/lib/solicitor-confirm/codes";
import { solChasesInRound } from "@/lib/chase/solicitor-round";
import { pushChaseEscalation } from "@/lib/agent/push-events";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { ENQUIRY_SATISFIED_CODE, enquirySatisfiedChaseAllowed, enquirySatisfiedDeferUntil, type EnquirySatisfiedGate } from "@/lib/enquiries/satisfied-gate";

// Pass 3 B7 — vendor milestone codes whose state is reset to "incomplete"
// at relist (see RELIST_RESET_VM_CODES in app/actions/transactions.ts —
// kept in sync; the canonical list lives there because the reset action
// owns it). When a chase rule TARGETS one of these codes, its post-relist
// anchor must be clamped forward to the active round's createdAt so the
// fresh chase clock starts now, not 8 weeks ago.
const RELIST_RESET_VM_CODE_SET = new Set([
  "VM2", "VM7",
  // Retired enquiry sub-steps VM11–15 dropped (enquiries rework) — mirror of
  // RELIST_RESET_VM_CODES in app/actions/transactions.ts.
  "VM10", "VM16", "VM17",
  "VM18", "VM19", "VM20",
  "VM21",
]);

// Critique #23: when a chase re-anchors on an expected "due back" date
// (useExpectedDate, e.g. PM13 searches), the first chase fires ON that date if
// the step is still outstanding (0 = the day itself), NOT the rule's ordered-step
// graceDays — which would push the chase weeks past the date the results were
// due. After that first chase, the rule's normal repeat + escalate apply
// unchanged. Shared by the agent engine + the client-chase cron so both agree.
// Bump above 0 if a buffer past the estimate is ever wanted.
export const EXPECTED_DATE_GRACE_DAYS = 0;

// ─── UK chase-time helper ───────────────────────────────────────────────────
//
// Normalises a Date to 06:00 in Europe/London on the same calendar day.
// All chase tasks fire BEFORE the working day starts so the morning view
// of the work-queue / hub is the complete picture for today — agents
// shouldn't see "10 more appeared" at 14:00 because of time-of-day drift
// inherited from arbitrary anchor timestamps. The morning sweep cron at
// /api/reminders/run (04:00 UTC) populates ReminderLog rows; by 06:00 UK
// every eligible row is past `lte: now` and visible.
//
// Implementation: get the UK calendar date string, construct a candidate
// at 06:00 UTC on that date, then check what UK time the candidate
// represents (BST = UTC+1 in summer, GMT = UTC+0 in winter) and adjust.
// Idempotent — re-applying to an already-normalised date is a no-op.
//
// Was 09:30 UK pre-2026-05-30; moved earlier so reminders surface before
// any reasonable working day starts.
export { setUkChaseTime };

// ─── Public read helpers (server-only) ───────────────────────────────────────

// Returns a map of milestone code → graceDays (smallest across active rules
// targeting that code). Used by the staleness badge (Change 5 of the
// visibility-pass) to render "Awaiting N days" on any available milestone
// that has been sitting longer than its chase rule's grace window.
//
// "Smallest" is intentional: when multiple rules target the same code, the
// shortest graceDays is the first chase that fires — i.e. the earliest
// moment the milestone is officially overdue. Picking the smallest matches
// the user-facing meaning of "this has been waiting too long".
//
// Codes with no active rule are absent from the map. Caller treats absence
// as "no badge" (computeStaleness returns null for null/undefined graceDays).
export async function getGraceDaysByMilestoneCode(): Promise<Map<string, number>> {
  const rules = await prisma.reminderRule.findMany({
    where: { isActive: true, targetMilestoneCode: { not: null } },
    select: { targetMilestoneCode: true, graceDays: true },
  });
  const m = new Map<string, number>();
  for (const r of rules) {
    if (!r.targetMilestoneCode) continue;
    const existing = m.get(r.targetMilestoneCode);
    if (existing == null || r.graceDays < existing) {
      m.set(r.targetMilestoneCode, r.graceDays);
    }
  }
  return m;
}

// ─── Types ────────────────────────────────────────────────────────────────────

// A losing race against the "one live chase / one active reminder" partial unique
// indexes (migration 20260922150000) surfaces as P2002. Treat it as success and
// return the row the winner created, so a concurrent engine-run + page-read (which
// both create on work-queue open) can never 500 or duplicate.
export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

async function createPendingChaseTaskSafe(data: Prisma.ChaseTaskUncheckedCreateInput): Promise<{ id: string }> {
  try {
    return await prisma.chaseTask.create({ data, select: { id: true } });
  } catch (e) {
    if (isUniqueViolation(e)) {
      const existing = await prisma.chaseTask.findFirst({ where: { reminderLogId: data.reminderLogId, status: "pending" }, select: { id: true } });
      if (existing) return existing;
    }
    throw e;
  }
}

async function createActiveReminderLogSafe(data: Prisma.ReminderLogUncheckedCreateInput): Promise<{ id: string }> {
  try {
    return await prisma.reminderLog.create({ data, select: { id: true } });
  } catch (e) {
    if (isUniqueViolation(e)) {
      const existing = await prisma.reminderLog.findFirst({ where: { transactionId: data.transactionId, reminderRuleId: data.reminderRuleId, status: "active" }, select: { id: true } });
      if (existing) return existing;
    }
    throw e;
  }
}

export type ReminderLogWithRule = {
  id: string;
  transactionId: string;
  reminderRuleId: string;
  status: ReminderLogStatus;
  nextDueDate: Date;
  snoozedUntil: Date | null;
  sourceDateUsed: Date | null;
  statusReason: string | null;
  buyerRoundId: string | null;
  createdAt: Date;
  updatedAt: Date;
  reminderRule: {
    id: string;
    name: string;
    description?: string | null;
    targetMilestoneCode: string | null;
    graceDays: number;
    repeatEveryDays: number;
    escalateAfterChases: number;
    anchorMilestone: { name: string } | null;
  };
  chaseTasks: {
    id: string;
    status: ChaseTaskStatus;
    priority: TaskPriority;
    chaseCount: number;
    manualChaseCount: number;
    dueDate: Date;
    // Agent's last chase of this task (Mark chased / drawer send) — feeds the
    // hand-over schedule so a human chase resets the surfacing clock.
    lastChasedAt?: Date | null;
    fallbackKind: string | null;
    // 2026-07-13 (Chunk 8): manual-escalation trio - null on engine-triggered
    // escalations. Read by the tooltip on the "Escalated" chip.
    escalationReason: string | null;
    escalatedAt: Date | null;
    escalatedBy: { name: string | null } | null;
    // Actor fields are only selected by getAgentReminderLogs (the work queue),
    // so they're optional — the file-detail query omits them.
    communications: {
      createdAt: Date;
      method: string | null;
      isAutomated?: boolean;
      createdById?: string | null;
      createdBy?: { name: string | null } | null;
    }[];
  }[];
};

// ─── Queries ──────────────────────────────────────────────────────────────────

// Access contract (Law 7): `agencyId` scopes the read to that agency. `null` is
// the DELIBERATE internal-staff "see any file" case (admin/superadmin/sales_
// progressor), and every caller that passes null gates access first (file page
// via loadFilePageContext's scoped getTransaction; the Ellis-only summary action).
// Guarded below so only an explicit null is unscoped — an accidental empty/blank
// agencyId scopes to nothing (returns "not found") instead of silently leaking.
export async function getReminderLogsForTransaction(
  transactionId: string,
  agencyId: string | null
): Promise<ReminderLogWithRule[]> {
  const tx = await prisma.propertyTransaction.findFirst({
    where: agencyId === null ? { id: transactionId } : { id: transactionId, agencyId },
    select: { id: true, activeBuyerRoundId: true, assignedUserId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Round-scoped: orphan-cleanup must match the chase engine's view of
  // "this milestone is satisfied" exactly — the engine reads active
  // round PMs + vendor file-level via forRound (line ~322), and so
  // must this filter or we'd surface logs whose target is satisfied
  // in an archived round (false-positive orphan).
  const scope = forRound(tx.activeBuyerRoundId, transactionId);

  const [logs, completedCodes] = await Promise.all([
    prisma.reminderLog.findMany({
      // Phase-2 PR 5 (ReminderLog read-path scoping): belt-and-braces
      // beyond PR 1's cancellation. PR 1 marks old-round PM logs as
      // status="cancelled" at fall-through and relist; the work-queue
      // surfaces filter on status="active" so don't see them. THIS
      // surface (file-detail reminders tab) doesn't filter on status —
      // it shows the full reminder ledger for the file — so an old-
      // round log that PR 1 missed (e.g. a regression in the
      // cancellation logic, or a row created out of the normal flow)
      // would otherwise still render here. The OR filter scopes
      // visible rows to file-level (vendor rules, NULL by design) +
      // active-round purchaser rules.
      where: {
        transactionId,
        OR: [
          { buyerRoundId: null },
          ...(tx.activeBuyerRoundId ? [{ buyerRoundId: tx.activeBuyerRoundId }] : []),
        ],
      },
      orderBy: { nextDueDate: "asc" },
      include: {
        reminderRule: {
          select: { id: true, name: true, description: true, targetMilestoneCode: true, graceDays: true, repeatEveryDays: true, escalateAfterChases: true, anchorMilestone: { select: { name: true } } },
        },
        chaseTasks: {
          select: {
            id: true, status: true, priority: true, chaseCount: true, manualChaseCount: true, dueDate: true, lastChasedAt: true, fallbackKind: true,
            // 2026-07-13 (Chunk 8): mirror getAgentReminderLogs shape so
            // the reminders panel on file-detail can render the same
            // Escalated tooltip as the work queue.
            escalationReason: true,
            escalatedAt: true,
            escalatedBy: { select: { name: true } },
            communications: {
              where: { type: "outbound" },
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { createdAt: true, method: true },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    }) as Promise<ReminderLogWithRule[]>,
    prisma.milestoneCompletion.findMany({
      // Both complete AND not_required count as "this milestone is satisfied".
      // The engine treats them equivalently at evaluateTransactionReminders
      // line ~304, and so must the read-time filter.
      where: {
        transactionId,
        state: { in: ["complete", "not_required"] },
        ...milestoneScopeWhere(scope),
      },
      select: { state: true, milestoneDefinition: { select: { code: true } } },
    }).then((rows) => new Map(rows.map((r) => [r.milestoneDefinition.code, r.state]))),
  ]);

  // Orphan cleanup: any active log whose target milestone is already
  // complete/not_required is stuck data (migration race, missed engine
  // pass, or any "edit while on hold" flow). Filter them out of the
  // response AND fire-and-forget mark them completed in the DB so the
  // next read doesn't have to re-filter. Mirrors the existing self-heal
  // pattern below for "active log with no pending ChaseTask".
  const orphans = logs.filter((l) =>
    l.status === "active"
    && l.reminderRule.targetMilestoneCode
    && completedCodes.has(l.reminderRule.targetMilestoneCode),
  );
  if (orphans.length > 0) {
    // Bucket by reason so the audit-log statusReason matches what
    // actually closed the milestone (Complete vs Not required).
    const byReason = new Map<string, Set<string>>();
    for (const o of orphans) {
      const code = o.reminderRule.targetMilestoneCode!;
      const state = completedCodes.get(code);
      const reason = state === "not_required" ? "Milestone marked not required" : "Milestone completed";
      const codes = byReason.get(reason) ?? new Set<string>();
      codes.add(code);
      byReason.set(reason, codes);
    }
    // 2026-07-13 fix (Chunk 1a): await the cleanup instead of firing it
    // and forgetting. The previous fire-and-forget left a race window
    // where a concurrent request could read the same orphan as "active",
    // create a fresh ChaseTask, and end up with a task attached to a
    // log that was about to be cancelled - the task then vanished from
    // the work queue without leaving any trace in the activity feed.
    // Cost is a small amount of extra latency on this read; benefit is
    // tasks never disappear inexplicably.
    try {
      await Promise.all(
        Array.from(byReason.entries()).flatMap(([reason, codes]) =>
          Array.from(codes).map((code) =>
            autoCompleteRemindersForMilestone(transactionId, code, reason),
          ),
        ),
      );
    } catch (err) {
      console.error("[getReminderLogsForTransaction] orphan cleanup failed:", err);
    }
  }
  const orphanIds = new Set(orphans.map((o) => o.id));
  const visible = logs.filter((l) => !orphanIds.has(l.id));

  const todayUKStr = toUKDateStr(new Date());
  const dueWithNoTask = visible.filter((l) => {
    return l.status === "active" && !l.chaseTasks.some((t) => t.status === "pending") && toUKDateStr(l.nextDueDate) <= todayUKStr;
  });
  if (dueWithNoTask.length > 0) {
    await Promise.all(
      dueWithNoTask.map((l) =>
        // Inherit the round + assignee stamp from the parent log (same rule as the
        // engine create). Without buyerRoundId, a relist's round-keyed cancellation
        // can't find a read-path-created PM chase, so it survives to chase the
        // withdrawn buyer. Safe-create so a race with the engine no-ops (P2002).
        createPendingChaseTaskSafe({ transactionId, reminderLogId: l.id, dueDate: l.nextDueDate, status: "pending", priority: "normal", chaseCount: 0, buyerRoundId: l.buyerRoundId, assignedToId: tx.assignedUserId })
      )
    );
    return getReminderLogsForTransaction(transactionId, agencyId);
  }

  return visible;
}

export async function getAgentReminderLogs(vis: AgentVisibility, opts?: { transactionId?: string; readOnly?: boolean }) {
  // Internal staff paths: no agencyId filter; serviceType filter reversed (their files are outsourced).
  // Agent paths: existing agencyId + serviceType (self_managed only) logic unchanged.
  //
  // On-hold files are excluded — the work queue is a "what should I act on
  // right now" surface and on-hold means paused everywhere. The cron + engine
  // also skip on-hold files so nothing fires automatically while they're frozen.
  let txWhere: Record<string, unknown>;
  if (vis.internalMode === "admin_all") {
    // Internal team (admin/superadmin) only progresses outsourced files.
    // Self-managed files belong to their agency and appear on that agency's
    // own reminder queue — surfacing them here (bug pre-2026-07-06, spotted
    // via "8 Goodwins Mead" on Cesare & Co) forces the internal team to
    // wade past sales they don't touch.
    // isDemo:false — a never-expiring TSP-business portal-preview demo is outsourced +
    // TSP-owned, so without this it would surface on the internal cross-file queue
    // (finding A). Paired with txWhereWorkQueue + agent.ts admin_all so the list and
    // the file count stay consistent. The file-scoped tab (opts.transactionId) is
    // unfiltered, so a demo file's own Reminders tab is unaffected.
    txWhere = { status: "active" as const, serviceType: "outsourced" as const, isDemo: false, ...TSP_ONLY_TX_WHERE };
  } else if (vis.internalMode === "assigned") {
    txWhere = { ...agentAssignedTransactionWhere(vis), status: "active" as const, serviceType: "outsourced" as const };
  } else {
    // isDemo:false — the demo showcase file now carries seeded reminders (so
    // its own Reminders tab is alive); they must not spill into the agency's
    // cross-file reminder queue. Mirrors the work-queue guard.
    // serviceType positive allow-list (finding B): "self_managed" states the authoritative
    // rule (agencies only chase files they progress themselves) and matches txWhereWorkQueue.
    // Identical result to the old { not: "outsourced" } on the current two-value enum, but
    // safe if a third service type is ever added.
    const baseTxWhere = { agencyId: vis.agencyId, status: "active" as const, serviceType: "self_managed" as const, isDemo: false };
    txWhere = vis.seeAll
      ? vis.firmName
        ? { ...baseTxWhere, agentUser: { firmName: vis.firmName } }
        : baseTxWhere
      // "Just mine" = files I own as the agency agent OR the assigned progressor,
      // matching the Hub's "Mine" (lib/services/agent.ts). Was agentUserId-only,
      // so in-house-progression files owned via the progressor slot never showed
      // here (Ellis, 2026-11-06).
      : { ...baseTxWhere, OR: [{ agentUserId: vis.userId }, { assignedUserId: vis.userId }] };
  }

  // File-scoped (the Reminders TAB on a property file): one already-authorised
  // file, shown regardless of the agency / on-hold / demo filters above — the file
  // page gated access, and its tab must surface that file's reminders even when
  // it's on hold or the demo. Everything downstream (hand-over, autopilot) is
  // unchanged, so the tab is the Reminders page scoped to one property.
  if (opts?.transactionId) {
    // Finding D: keep tenant isolation on the file-scoped tab. Agency users AND the id with
    // their agencyId, so a cross-agency id returns nothing (the demo / on-hold file still
    // shows — it belongs to their agency, and status/serviceType aren't re-applied here).
    // Internal staff (agencyId null) are already proven to have access to this exact file
    // upstream (loadFilePageContext → getTransactionByScopeCached / ownership guard), so
    // their id stays as-is rather than re-applying the narrower cross-file internal scope,
    // which could over-filter a file legitimately opened via platform / all scope.
    txWhere = vis.agencyId ? { agencyId: vis.agencyId, id: opts.transactionId } : { id: opts.transactionId };
  }

  // PHASE 1 (b)-CLASS — drives chase decisions, restructured as
  // two-step. The orphan filter below removes stale logs whose target
  // milestone is already satisfied; under-scoping the satisfied check
  // (archived rounds' completions) would falsely mark a current
  // round's reminder as orphan and hide it from the agent, so the
  // satisfied-codes-per-tx must be round-scoped. Prisma's nested
  // where can't reference the parent tx's activeBuyerRoundId, so we
  // fetch the logs (without the MC include), then per-tx fetch the
  // round-scoped satisfied codes in a single batch query.
  const allLogs = await prisma.reminderLog.findMany({
    where: {
      status: "active",
      transaction: txWhere,
      // Completion (VM20/PM27) is no longer a reminder — it lives on the
      // Completions page (+ one hub Diary mention + the file's exchange→completion
      // block). Keep nulls and every other code; only drop the two completion ones.
      NOT: { reminderRule: { targetMilestoneCode: { in: [...COMPLETION_REMINDER_CODES] } } },
    },
    include: {
      reminderRule: {
        select: { name: true, description: true, targetMilestoneCode: true, repeatEveryDays: true, escalateAfterChases: true, graceDays: true, anchorMilestone: { select: { name: true, blocksExchange: true } } },
      },
      chaseTasks: {
        where: { status: "pending" },
        select: {
          id: true, status: true, priority: true, chaseCount: true, manualChaseCount: true, dueDate: true, lastChasedAt: true, fallbackKind: true,
          // 2026-07-13 (Chunk 8): expose the manual-escalation trio so the
          // work-queue can tooltip "escalated by X on Y - reason: Z" on the
          // Escalated chip. All three null on engine-triggered escalations
          // (cadence rule fires without a user), and the tooltip falls
          // back to a generic "auto-escalated after N chases" line.
          escalationReason: true,
          escalatedAt: true,
          escalatedBy: { select: { name: true } },
          communications: {
            where: { type: "outbound" },
            orderBy: { createdAt: "desc" },
            take: 1,
            // Actor on the last chase so the card can say "last chased by
            // <you / full name / Autopilot>". isAutomated true → Autopilot;
            // otherwise createdBy.name (compared to the viewer for "you").
            select: { createdAt: true, method: true, isAutomated: true, createdById: true, createdBy: { select: { name: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      transaction: {
        select: {
          id: true,
          propertyAddress: true,
          photoStoragePath: true,
          activeBuyerRoundId: true,
          assignedUserId: true,
          // Autopilot eligibility (see lib/services/reminder-autopilot.ts).
          agencyId: true,
          clientEmailsPaused: true,
          vendorSolicitorEmailsPaused: true,
          purchaserSolicitorEmailsPaused: true,
          contacts: { select: { id: true, name: true, roleType: true, image: true, email: true, phone: true, portalToken: true, unsubscribedAt: true, emailBouncedAt: true, chasesPausedUntil: true, buyerRoundId: true } },
          // Real solicitors so the work-queue chase drawer can offer the
          // right-side solicitor as a recipient (they aren't Contact rows).
          vendorSolicitorFirm: { select: { id: true, name: true } },
          vendorSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
          purchaserSolicitorFirm: { select: { id: true, name: true } },
          purchaserSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
        },
      },
    },
    orderBy: { nextDueDate: "asc" },
  });

  // Relist safety (belt-and-braces): never surface a reminder that belongs to an
  // ARCHIVED buyer round. Vendor / file-level logs (buyerRoundId null) and the
  // active round's logs stay; a stale old-round log that somehow survived the
  // relist cancellation sweep is dropped here so it can't render an old-buyer
  // date (read straight off nextDueDate as "overdue" and even queued for an
  // immediate auto-chase). Mirrors the per-file getChaseTasksForTransaction
  // round filter — the cross-file query can't express "= this tx's active round"
  // in Prisma, so we filter in memory using the activeBuyerRoundId we already
  // selected per log.
  // Apply each sale agency's own solicitor-detail variations so the drawer's
  // solicitor recipients carry the corrected name/email/CC (not the shared row).
  await Promise.all(allLogs.map((l) => applyAgencySolicitorOverrides(l.transaction)));
  const logs = allLogs.filter(
    (l) => l.buyerRoundId == null || l.buyerRoundId === l.transaction.activeBuyerRoundId,
  );

  // Step 2: build a per-tx round-scoped map of satisfied codes via raw
  // SQL DISTINCT so the per-tx OR clause can reference the parent.
  // Pre-relist (one round) this returns the same set as the prior
  // nested include; post-relist it correctly excludes archived rounds'
  // satisfied codes from the orphan check.
  const txInfo = new Map(
    logs.map((l) => [l.transaction.id, l.transaction.activeBuyerRoundId]),
  );
  const txIds = Array.from(txInfo.keys());
  const satisfiedByTx = new Map<string, Set<string>>(txIds.map((id) => [id, new Set<string>()]));
  if (txIds.length > 0) {
    const rows = await prisma.$queryRaw<{ transactionId: string; code: string }[]>`
      SELECT mc."transactionId", md.code
      FROM "MilestoneCompletion" mc
      JOIN "MilestoneDefinition" md ON mc."milestoneDefinitionId" = md.id
      JOIN "PropertyTransaction" pt ON mc."transactionId" = pt.id
      WHERE mc."transactionId" = ANY(${txIds})
        AND mc.state IN ('complete', 'not_required')
        AND (
          mc."buyerRoundId" IS NULL
          OR mc."buyerRoundId" = pt."activeBuyerRoundId"
        )
    `;
    for (const r of rows) {
      satisfiedByTx.get(r.transactionId)?.add(r.code);
    }
  }

  // Filter orphan logs: rule has targetMilestoneCode that's already
  // satisfied (complete/NR) on this transaction's active round (or
  // vendor file-level). Don't write here — the work queue is hot. The
  // DB heals when the per-file getReminderLogsForTransaction next loads.
  const visibleLogs = logs.filter((l) => {
    const target = l.reminderRule.targetMilestoneCode;
    if (!target) return true;
    const codes = satisfiedByTx.get(l.transaction.id);
    return !codes?.has(target);
  });

  // ── Chase hand-over schedule (compute-on-read) ──────────────────────────────
  // A client-chaseable step is hidden from this queue while the autopilot owns it
  // (resolveAutopilot), and is meant to reappear when the autopilot hands it back
  // via the daily cron. If that cron stalls, the step is lost silently. So we
  // derive the hand-over date here from the chase state and surface the step on a
  // fixed schedule — Coming up a few days early, Needs you on the day —
  // independent of the cron. See lib/reminders/chase-escalation.ts.
  const codesForChase = Array.from(
    new Set(visibleLogs.map((l) => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c)),
  );
  const chaseByTxCode = new Map<string, ChaseSnapshot>();
  if (txIds.length > 0 && codesForChase.length > 0) {
    const rawStates = await prisma.clientChaseState.findMany({
      where: { transactionId: { in: txIds }, milestoneCode: { in: codesForChase }, status: { in: ["active", "escalated"] } },
      select: { transactionId: true, milestoneCode: true, chaseCount: true, firstChasedAt: true, lastChasedAt: true, lastEngagedAt: true, buyerRoundId: true },
    });
    // Relist safety: ignore chase state from an ARCHIVED buyer round. An old
    // buyer's chase state (left active/escalated after a relist — the relist
    // sweep doesn't clear ClientChaseState) would otherwise feed the hand-over
    // compute below and override the NEW reminder's real due date with a stale
    // old-round date. This is exactly what surfaced a relisted PM8 at the
    // previous buyer's June chase date. Keep file-level (null round) + the active
    // round only — mirrors the reminder-log round filter above. txInfo maps each
    // tx to its activeBuyerRoundId.
    const states = rawStates.filter(
      (s) => s.buyerRoundId == null || s.buyerRoundId === txInfo.get(s.transactionId),
    );
    // Aggregate couple-as-one per (tx, milestone): furthest-along chase count,
    // earliest first-chase, latest last-chase + last-engagement.
    for (const s of states) {
      const key = `${s.transactionId}:${s.milestoneCode}`;
      const cur = chaseByTxCode.get(key);
      if (!cur) {
        chaseByTxCode.set(key, { chaseCount: s.chaseCount, firstChasedAt: s.firstChasedAt, lastChasedAt: s.lastChasedAt, lastEngagedAt: s.lastEngagedAt });
      } else {
        cur.chaseCount = Math.max(cur.chaseCount, s.chaseCount);
        if (s.firstChasedAt && (!cur.firstChasedAt || s.firstChasedAt < cur.firstChasedAt)) cur.firstChasedAt = s.firstChasedAt;
        if (s.lastChasedAt && (!cur.lastChasedAt || s.lastChasedAt > cur.lastChasedAt)) cur.lastChasedAt = s.lastChasedAt;
        if (s.lastEngagedAt && (!cur.lastEngagedAt || s.lastEngagedAt > cur.lastEngagedAt)) cur.lastEngagedAt = s.lastEngagedAt;
      }
    }
  }
  const nowForChase = new Date();
  // Per-log: the effective due date when it's within/past its hand-over schedule.
  const handoverDueById = new Map<string, Date>();
  for (const l of visibleLogs) {
    const code = l.reminderRule.targetMilestoneCode;
    if (!code) continue;
    // No hand-over when client chasing is paused for this file: there's no live
    // autopilot to hand over FROM, so the step must not sit in "Coming up" waiting
    // for a hand-over that will never come. Skipping the override lets it fall
    // through to its real due date and land in "Needs you" if it's overdue.
    if (l.transaction.clientEmailsPaused) continue;
    const snap = chaseByTxCode.get(`${l.transaction.id}:${code}`);
    if (!snap) continue;
    // Fold in the agent's own last chase of this step (Mark chased / drawer
    // send stamp ChaseTask.lastChasedAt) so a human chase resets the hand-over
    // clock — without it, chased rows boomeranged straight back into Needs you.
    const lastManualChaseAt = l.chaseTasks.reduce<Date | null>(
      (max, t) => (t.lastChasedAt && (!max || t.lastChasedAt > max) ? t.lastChasedAt : max),
      null,
    );
    const handoverDate = chaseHandoverDate({ ...snap, lastManualChaseAt }, l.reminderRule.repeatEveryDays, nowForChase);
    if (chaseHandoverPhase(handoverDate, nowForChase) && handoverDate) handoverDueById.set(l.id, handoverDate);
  }
  const todayUKStr = toUKDateStr(new Date());
  // Only pre-create tasks for rows genuinely due by their OWN schedule (existing
  // behaviour). Hand-over rows surface without a pre-created task — the chase
  // drawer makes one on demand — so a big backlog doesn't trigger a write storm
  // on first load.
  const dueWithNoTask = visibleLogs.filter((l) => {
    return l.chaseTasks.length === 0 && toUKDateStr(l.nextDueDate) <= todayUKStr;
  });
  if (!opts?.readOnly && dueWithNoTask.length > 0) {
    await Promise.all(
      dueWithNoTask.map((l) =>
        // Inherit round + assignee from the parent log (relist cancellation +
        // assignee-scoped views). Safe-create so a race with the engine no-ops.
        createPendingChaseTaskSafe({ transactionId: l.transaction.id, reminderLogId: l.id, dueDate: l.nextDueDate, status: "pending", priority: "normal", chaseCount: 0, buyerRoundId: l.buyerRoundId, assignedToId: l.transaction.assignedUserId })
      )
    );
    return getAgentReminderLogs(vis, opts);
  }

  // Solicitor hand-over (compute-on-read, mirrors the client backstop above).
  // A solicitor step whose auto-chases have run out — escalated, or chased up to
  // its cap — must land on the agent's desk. The solicitor cron only rings a bell
  // on escalation and never creates a task, and resolveAutopilot otherwise keeps
  // the row showing "on autopilot" forever, so without this a solicitor chase can
  // stall silently. Surfaced NOW (nextDueDate → today) so it lands in Needs you,
  // independent of the cron.
  const solHandoverById = new Map<string, Date>();
  // Solicitor chases that have run out (escalated / hit their cap). The cron won't
  // send these again, so they must NOT read as "on autopilot" — whether or not
  // they're due right now. Due ones hand over to Needs you (solHandoverById); a
  // just-chased one (due date pushed out) drops to manual so it can sit in "Chased".
  const solCappedIds = new Set<string>();
  const hasSolCodes = visibleLogs.some((l) => {
    const c = l.reminderRule.targetMilestoneCode;
    return !!c && solicitorCodesForSide(c.startsWith("PM") ? "purchaser" : "vendor").has(c);
  });
  if (txIds.length > 0 && hasSolCodes) {
    const [solStates, solRules, roundRows, clientStates] = await Promise.all([
      prisma.solicitorChaseState.findMany({
        where: { transactionId: { in: txIds }, resolvedAt: null },
        select: { transactionId: true, side: true, milestoneCode: true, chaseCount: true, firstChasedAt: true, lastChasedAt: true, status: true, snoozeUntil: true },
      }),
      prisma.solicitorReminderRule.findMany({ select: { milestoneCode: true, maxChases: true } }),
      // Relist boundary per file: solicitor chases before the current buyer began
      // belong to the previous buyer and must not count toward the cap (#299).
      prisma.propertyTransaction.findMany({ where: { id: { in: txIds } }, select: { id: true, activeBuyerRoundId: true, activeBuyerRound: { select: { createdAt: true } } } }),
      // Client lane for the both-lanes hand-off (#299): a step is only handed over
      // when the client lane is ALSO out of auto-chases, so load it to tell whether
      // the client is still auto-chasing the same step.
      prisma.clientChaseState.findMany({
        where: { transactionId: { in: txIds } },
        select: { transactionId: true, milestoneCode: true, chaseCount: true, status: true, buyerRoundId: true },
      }),
    ]);
    const CLIENT_CHASE_CAP = 2;
    const maxByCode = new Map(solRules.map((r) => [r.milestoneCode, r.maxChases]));
    const roundStartByTx = new Map(roundRows.map((t) => [t.id, t.activeBuyerRound?.createdAt ?? null]));
    const activeRoundByTx = new Map(roundRows.map((t) => [t.id, t.activeBuyerRoundId]));
    const solStateByKey = new Map(solStates.map((s) => [`${s.transactionId}:${s.side}:${s.milestoneCode}`, s]));
    // Steps whose client lane is still auto-chasing (active, under cap, current round).
    const clientStillAuto = new Set(
      clientStates
        .filter((c) => c.status === "active" && c.chaseCount < CLIENT_CHASE_CAP && (c.buyerRoundId == null || c.buyerRoundId === activeRoundByTx.get(c.transactionId)))
        .map((c) => `${c.transactionId}:${c.milestoneCode}`),
    );
    for (const l of visibleLogs) {
      const code = l.reminderRule.targetMilestoneCode;
      if (!code) continue;
      const side: SolicitorSide = code.startsWith("PM") ? "purchaser" : "vendor";
      if (!solicitorCodesForSide(side).has(code)) continue;
      const st = solStateByKey.get(`${l.transaction.id}:${side}:${code}`);
      if (!st) continue;
      // A solicitor-given expected date legitimately parks it — that's a snooze,
      // not "run out" — so leave those on autopilot.
      if (st.snoozeUntil && st.snoozeUntil > nowForChase) continue;
      // Round-scope the counter to the current buyer (#299): a stale row's
      // previous-buyer chases don't count, and its old "escalated" status is
      // ignored, so a relisted file isn't wrongly handed over on old chases.
      const scoped = solChasesInRound(st, side, roundStartByTx.get(l.transaction.id) ?? null);
      const effStatus = scoped.stale ? "active" : st.status;
      const ranOut = effStatus === "escalated" || scoped.count >= (maxByCode.get(code) ?? 2);
      if (!ranOut) continue;
      // Both lanes (#299): if the client is still auto-chasing this step, autopilot
      // isn't finished — keep it on autopilot rather than hand the solicitor over.
      if (clientStillAuto.has(`${l.transaction.id}:${code}`)) continue;
      // Capped: never "on autopilot" (the cron is done with it), regardless of date.
      solCappedIds.add(l.id);
      // Hand over to Needs you only when it's actually DUE. A human "Mark chased"
      // (or drawer send) advances the reminder's nextDueDate to the next cycle, so
      // a just-chased capped row isn't due — it drops to manual and sits in "Chased"
      // rather than boomeranging back to Needs you.
      if (toUKDateStr(l.nextDueDate) <= todayUKStr) solHandoverById.set(l.id, nowForChase);
    }
  }

  // Surface the hand-over schedule: override nextDueDate to the hand-over date and
  // flag the row, so resolveAutopilot pulls it off autopilot and the date buckets
  // it into Coming up (a few days before) / Needs you (on the day). Solicitor
  // hand-over rows surface in Needs you today via solicitorHandoverDue.
  return visibleLogs.map((l) => {
    const clientDue = handoverDueById.get(l.id);
    const solDue = solHandoverById.get(l.id);
    const due = clientDue ?? solDue;
    return { ...l, nextDueDate: due ?? l.nextDueDate, handoverDue: !!clientDue, solicitorHandoverDue: !!solDue, solicitorCapped: solCappedIds.has(l.id) };
  });
}

export async function getChaseTasksForTransaction(transactionId: string, scope: AccessScope) {
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Phase-2 PR 6 (ChaseTask read-path scoping): belt-and-braces after PR 1
  // cancellation + PR 5 ReminderLog scoping. PR 1 marks old-round buyer-
  // side ChaseTasks as status="cancelled" at withdraw/relist; PR 5 hides
  // old-round ReminderLog rows so the parent include is naturally
  // scoped. THIS surface (per-tx ChaseTask fetch, used by the chase-
  // management views) returns the full ledger for the file regardless
  // of status — without the OR filter, an old-round chase that PR 1
  // missed (regression, out-of-flow row) would still render.
  return prisma.chaseTask.findMany({
    where: {
      transactionId,
      OR: [
        { buyerRoundId: null },
        ...(tx.activeBuyerRoundId ? [{ buyerRoundId: tx.activeBuyerRoundId }] : []),
      ],
    },
    orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
    include: {
      reminderLog: {
        include: { reminderRule: { select: { name: true, targetMilestoneCode: true } } },
      },
      assignedTo: { select: { id: true, name: true } },
    },
  });
}

// ─── Core engine ──────────────────────────────────────────────────────────────

export async function evaluateTransactionReminders(
  transactionId: string,
  opts?: { anchorCodes?: string[] },
) {
  // opts.anchorCodes is a performance filter, not a behaviour change.
  //
  // Without it, every confirm-path caller re-evaluates all ~40 seeded reminder
  // rules, each doing 3-5 serial queries — 6-10 seconds of the click. When the
  // caller knows which milestone codes just changed, passing them here filters
  // the rules query to (a) rules anchored on those codes (their nextDueDate
  // needs recomputing now the anchor has a completedAt), (b) rules targeting
  // those codes (deactivation — autoCompleteRemindersForMilestone already
  // does this, filter kept for defence-in-depth), and (c) all exchange-gated
  // rules (an exchange gate might have just unlocked, so any rule with
  // requiresExchangeReady=true must be re-checked regardless of anchor).
  // Rules matching none of these have no reason to re-evaluate on this
  // specific confirm — skipping them is safe.
  //
  // Callers that don't know a specific code (nightly cron, bulk migrate, etc.)
  // omit the opt and get the original behaviour (all rules).
  //
  // CRITICAL ROUND-SCOPING: this is the chase engine. Reading archived
  // rounds' PMs here would cause every rule to misfire post-relist:
  // a target marked complete on the OLD round would deactivate the
  // rule on the CURRENT round; an anchor from the OLD round would
  // mis-date the next-due-date. The completionBy* maps below MUST
  // contain only vendor file-level + active round PMs.
  //
  // Two-step fetch: parent row first (gives us activeBuyerRoundId),
  // then a round-scoped MilestoneCompletion fetch using forRound. The
  // include syntax can't reference the parent's column in its nested
  // where, so the split is unavoidable for round-correctness.
  const transaction = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      id: true,
      status: true,
      assignedUserId: true,
      activeBuyerRoundId: true,
      createdAt: true,
      // Post-exchange completion-anchored rules (VM20 / PM27) read this
      // instead of the exchange milestone's completedAt so the reminder
      // fires on the agreed completion day, not the morning after exchange.
      completionDate: true,
      // Pass 3 B7: used to clamp vendor-reset-rule anchors forward at
      // relist so the new chase clock doesn't open 47 days overdue.
      activeBuyerRound: { select: { createdAt: true } },
    },
  });

  if (!transaction) return;
  if (transaction.status !== "active") return;

  const scopedCompletions = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId,
      ...milestoneScopeWhere(forRound(transaction.activeBuyerRoundId, transactionId)),
    },
    include: { milestoneDefinition: true },
  });
  // Repackaged into the shape the rest of this function consumed
  // before the refactor. Keeps the downstream code unchanged.
  const assignedUserId = transaction.assignedUserId ?? "";

  // Build completion map: milestoneDefinitionId -> completion
  const completionByDefId = new Map(
    scopedCompletions.map((c) => [c.milestoneDefinitionId, c])
  );

  // Build completion map by code: code -> completion
  const completionByCode = new Map(
    scopedCompletions.map((c) => [c.milestoneDefinition.code, c])
  );

  // Exchange readiness: all blocksExchange milestones complete or not-required
  const allBlockers = await prisma.milestoneDefinition.findMany({
    where: { blocksExchange: true },
  });
  const exchangeReady = allBlockers.every((def) => {
    const c = completionByDefId.get(def.id);
    return c && (c.state === "complete" || c.state === "not_required");
  });

  // Load reminder rules — filtered by anchorCodes when the caller passed
  // them (see the opts.anchorCodes comment on this function's signature).
  const anchorCodes = opts?.anchorCodes?.filter(Boolean) ?? [];
  const rules = await prisma.reminderRule.findMany({
    where: {
      isActive: true,
      ...(anchorCodes.length > 0
        ? {
            OR: [
              { anchorMilestone: { code: { in: anchorCodes } } },
              { targetMilestoneCode: { in: anchorCodes } },
              { requiresExchangeReady: true },
            ],
          }
        : {}),
    },
    include: { anchorMilestone: true },
  });

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayUKStr = toUKDateStr(today);

  // Enquiry-satisfied gate (#63): the PM20 "all enquiries satisfied" chase must
  // never come due while the ball is in the seller's court. Load the tracker
  // once; used below to defer PM20's nextDueDate until the gate opens. A court
  // flip re-triggers this engine (logEnquiryMovement), so the defer recomputes
  // the moment the seller's full replies land.
  const enquiryGate: EnquirySatisfiedGate | null = await (async () => {
    const t = await prisma.enquiryTracker.findUnique({
      where: { transactionId },
      select: {
        currentlyWith: true, openedAt: true, lastMovementAt: true, closedAt: true,
        // Movement count decides hands-off (0 → 4-week fallback) vs engaged flow.
        // Tracker creation logs none and system chases don't log movements, so 0
        // genuinely means "no human has worked the back-and-forth yet".
        _count: { select: { movements: true } },
      },
    });
    if (!t || t.closedAt) return null;
    const flip = await prisma.enquiryMovement.findFirst({
      where: { tracker: { transactionId }, flipsCourtTo: "buyer_solicitor" },
      orderBy: { occurredAt: "desc" },
      select: { occurredAt: true },
    });
    return {
      currentlyWith: t.currentlyWith as EnquirySatisfiedGate["currentlyWith"],
      openedAt: t.openedAt,
      flipToBuyerAt: flip?.occurredAt ?? t.lastMovementAt ?? null,
      movementCount: t._count.movements,
    };
  })();
  const enquirySatisfiedAllowed = enquirySatisfiedChaseAllowed(enquiryGate, today);

  // ── Phase 4 perceived-performance (2026-09-18, PERF-08) ──────────────────
  // Per-rule read batching. The loop below used to issue up to three
  // findFirst reads per rule across two key families — "this rule's active
  // log" (three call sites, incl. inside deactivateLog) and "that log's
  // chase tasks" (chased-before check + open-pending check). At 3-5 serial
  // queries × up to ~40 rules that was the bulk of the engine's cost. One
  // snapshot per family, taken up front, served from Maps.
  //
  // Behaviour-preserving because every write inside the loop is partitioned
  // by the CURRENT rule's own log (deactivations, snooze-wakes, due-date
  // moves and task creates all key on reminderRuleId/reminderLogId belonging
  // to the iterating rule), so a pre-loop snapshot for rule X is still exact
  // when X's iteration runs. Two reads deliberately stay live:
  //   - the post-write `log` re-read inside the loop (it must observe the
  //     SAME iteration's create/update, and under a concurrent evaluation
  //     it must be able to see an external deactivation);
  //   - nothing else — the pending-task snapshot is safe even though the
  //     same iteration may move a task's dueDate first, because the
  //     escalation branch only reads manualChaseCount / lastChasedAt /
  //     priority, never dueDate.
  const activeLogsSnapshot = await prisma.reminderLog.findMany({
    // Relist safety (defence-in-depth): the engine only re-evaluates the active
    // round's logs (+ file-level VM). Archived-round PM logs are cancelled at
    // relist, but scoping here means a surviving one can never be advanced or
    // escalated onto the new round even if that cancellation regressed.
    where: { transactionId, status: "active", OR: [{ buyerRoundId: null }, { buyerRoundId: transaction.activeBuyerRoundId }] },
    include: { reminderRule: { select: { name: true } } },
  });
  const activeLogByRuleId = new Map(activeLogsSnapshot.map((l) => [l.reminderRuleId, l]));
  const activeLogIds = activeLogsSnapshot.map((l) => l.id);
  const chasedRows = activeLogIds.length > 0
    ? await prisma.chaseTask.findMany({
        // A CANCELLED chase (e.g. cancelled at relist) must not count as "still
        // chased" — otherwise the relist clamp that re-anchors a reset step's due
        // date is skipped and the step keeps its stale pre-relist date.
        where: { reminderLogId: { in: activeLogIds }, chaseCount: { gt: 0 }, status: { not: "cancelled" } },
        select: { reminderLogId: true },
      })
    : [];
  const pendingTasksSnapshot = activeLogIds.length > 0
    ? await prisma.chaseTask.findMany({
        where: { reminderLogId: { in: activeLogIds }, status: "pending" },
      })
    : [];
  const hasChasesLogIds = new Set(chasedRows.map((r) => r.reminderLogId));
  const pendingTaskByLogId = new Map<string, (typeof pendingTasksSnapshot)[number]>();
  for (const t of pendingTasksSnapshot) {
    if (!pendingTaskByLogId.has(t.reminderLogId)) pendingTaskByLogId.set(t.reminderLogId, t);
  }

  for (const rule of rules) {
    // Exchange-gated: skip if not ready
    if (rule.requiresExchangeReady && !exchangeReady) {
      await deactivateLog(transactionId, rule.id, "Exchange not yet ready", assignedUserId, activeLogByRuleId.get(rule.id) ?? null);
      continue;
    }

    // Bilateral-gate pre-check for the contracts-exchanged rules.
    // VM19 (seller side) and PM26 (buyer side) are confirmed together in
    // one bilateral write — you cannot exchange contracts until BOTH
    // solicitors have signalled readiness (VM18 vendor, PM25 purchaser).
    // The two contracts-exchanged chase rules anchor on their own side's
    // gate (VM19→VM18, PM26→PM25), so without this check whichever side
    // confirmed first kicks off a reminder the agent can't action — the
    // exchange physically can't happen until the other gate also lands.
    // Suppress until both gates are complete or not-required; the existing
    // grace clock then fires off the older anchor, which lands the chase
    // the next morning after both gates are in.
    // The exchange reminder's clock starts from whichever readiness gate landed
    // LAST, so "N days after both sides are ready" is honest. Otherwise a file
    // whose seller was ready weeks ago pops the card the instant the buyer gate
    // lands. See docs/active/exchange-reminder-retune-PLAN.md.
    let exchangeReadyAnchor: Date | null = null;
    if (rule.targetMilestoneCode === "VM19" || rule.targetMilestoneCode === "PM26") {
      const vm18 = completionByCode.get("VM18");
      const pm25 = completionByCode.get("PM25");
      const vm18Ready = vm18 && (vm18.state === "complete" || vm18.state === "not_required");
      const pm25Ready = pm25 && (pm25.state === "complete" || pm25.state === "not_required");
      if (!vm18Ready || !pm25Ready) {
        await deactivateLog(transactionId, rule.id, "Awaiting both exchange-ready gates (VM18 + PM25)", assignedUserId, activeLogByRuleId.get(rule.id) ?? null);
        continue;
      }
      const vm18At = vm18!.eventDate ?? vm18!.completedAt ?? null;
      const pm25At = pm25!.eventDate ?? pm25!.completedAt ?? null;
      exchangeReadyAnchor = vm18At && pm25At ? (vm18At > pm25At ? vm18At : pm25At) : (vm18At ?? pm25At ?? null);

      // Exchange-push stand-down: both sides are ready AND this sale is in a
      // chain, so the "chase the chain to exchange" surface (file panel + the
      // chains "Push to exchange" tab) now owns the chase. Retire the weekly
      // "Awaiting exchange" reminder so the agent isn't nagged while they work
      // the chain. A sale with no chain keeps the reminder — there's no chain to
      // chase. Critique 2026-10-02.
      const inChain = await prisma.propertyTransaction.findFirst({
        where: { id: transactionId, chainLinkId: { not: null } },
        select: { id: true },
      });
      if (inChain) {
        await deactivateLog(transactionId, rule.id, "In exchange-push: chasing the chain to exchange", assignedUserId, activeLogByRuleId.get(rule.id) ?? null);
        continue;
      }
    }

    // Check if target milestone is already confirmed — if so, deactivate
    if (rule.targetMilestoneCode) {
      const targetCompletion = completionByCode.get(rule.targetMilestoneCode);
      if (targetCompletion && (targetCompletion.state === "complete" || targetCompletion.state === "not_required")) {
        await deactivateLog(transactionId, rule.id, "Target milestone confirmed", assignedUserId, activeLogByRuleId.get(rule.id) ?? null);
        continue;
      }

      // Prerequisite gate: don't surface a chase for a milestone whose
      // direct prereqs aren't yet complete or not-required. Without this
      // the engine generated a reminder the agent couldn't action — the
      // milestone-level confirm path blocks on the same prereqs, so the
      // Done click would silently fail and the row immediately
      // regenerated. See the 46 Ramilles Close incident (PM7 reminder
      // looped while PM4 was still available). The target milestone-confirmation
      // path is the authoritative prereq check; we mirror it here so the
      // chase never appears in the first place.
      const prereqCodes = DIRECT_PREREQUISITES[rule.targetMilestoneCode] ?? [];
      if (prereqCodes.length > 0) {
        const unmet = prereqCodes.filter((code) => {
          const c = completionByCode.get(code);
          return !c || (c.state !== "complete" && c.state !== "not_required");
        });
        if (unmet.length > 0) {
          await deactivateLog(
            transactionId,
            rule.id,
            `Awaiting prerequisite milestone${unmet.length === 1 ? "" : "s"}: ${unmet.join(", ")}`,
            assignedUserId,
        activeLogByRuleId.get(rule.id) ?? null,
          );
          continue;
        }
      }
    }

    // Determine anchor date
    let anchorDate: Date | null = null;

    if (rule.anchorMilestoneId) {
      const anchorCompletion = completionByDefId.get(rule.anchorMilestoneId);
      // Treat both "complete" and "not_required" as valid anchors. NR anchors
      // are how the engine handles cases like PM25's chase rule (anchored on
      // PM24) when PM24 is auto-NR'd for cash_from_proceeds files — without
      // this, the dependent chase silently deactivates. Fall-through to the
      // anchorDate resolution below; the NR row's completedAt (or
      // transaction.createdAt) supplies a usable schedule origin.
      if (!anchorCompletion || (anchorCompletion.state !== "complete" && anchorCompletion.state !== "not_required")) {
        await deactivateLog(transactionId, rule.id, "Anchor milestone not yet confirmed", assignedUserId, activeLogByRuleId.get(rule.id) ?? null);
        continue;
      }
      if (anchorCompletion.reconciledAtClaim) {
        // Reconciled at claim: completedAt is the claim day, not the real-world event.
        // Always use eventDate. If eventDate is null (agent didn't supply a date) we
        // have no usable anchor and must deactivate — otherwise the reminder would
        // fire graceDays from the claim, which is misleading for backdated work.
        if (!anchorCompletion.eventDate) {
          await deactivateLog(
            transactionId,
            rule.id,
            "Waiting on a real date for the earlier step before we can chase this one",
            assignedUserId,
        activeLogByRuleId.get(rule.id) ?? null,
          );
          continue;
        }
        anchorDate = anchorCompletion.eventDate;
      } else {
        // Anchor origin preference: the real event date, then when it
        // completed, then when it was resolved (not-required timestamp, else the
        // row's last-changed time). Do NOT fall straight to transaction.createdAt
        // for a satisfied-but-dateless anchor (e.g. a step flipped not_required
        // with no completedAt/notRequiredAt): that anchors a LATE-created reminder
        // to the file-start date, so its nextDueDate lands a month before the log
        // even existed ("born overdue" — e.g. PM20 anchored on an NR'd PM19, due
        // createdAt+28d). updatedAt is when the anchor was actually resolved:
        // stable, and a far more accurate origin than the file-start date.
        anchorDate = (rule.useEventDate && anchorCompletion.eventDate)
          ? anchorCompletion.eventDate
          : (anchorCompletion.completedAt ?? anchorCompletion.notRequiredAt ?? anchorCompletion.updatedAt ?? transaction.createdAt);
      }
    } else {
      anchorDate = transaction.createdAt;
    }

    // Completion-anchored rules (VM20 / PM27): the anchor milestone is the
    // exchange (VM19/PM26) — kept above as a gate so the reminder only
    // exists post-exchange — but the actual due date measures from the
    // agreed completion date stamped on the transaction at exchange time.
    // Without this branch, the engine would chase the solicitor for sale-
    // completion confirmation the morning after exchange, days before
    // completion is even meant to happen (Akeman Residential pair, 2026-06).
    if (rule.useCompletionDate) {
      if (!transaction.completionDate) {
        await deactivateLog(
          transactionId,
          rule.id,
          "Waiting for exchange to record the completion date",
          assignedUserId,
        activeLogByRuleId.get(rule.id) ?? null,
        );
        continue;
      }
      anchorDate = transaction.completionDate;
    }

    // Critique #23: expected-date re-anchoring (searches "due back", and any
    // step given an expected date). When the rule opts in and the TARGET
    // milestone has an expectedDate set (by the solicitor or agent), measure the
    // chase from that date instead of the predecessor anchor, so we don't chase
    // before it's due. No expectedDate → keep the anchor computed above. The
    // anchor-milestone gate above still governs whether the reminder exists at
    // all (PM13 only after PM8/searches-ordered completes).
    let expectedDateAnchored = false;
    if (rule.useExpectedDate && rule.targetMilestoneCode) {
      const targetCompletion = completionByCode.get(rule.targetMilestoneCode);
      if (targetCompletion?.expectedDate) {
        anchorDate = targetCompletion.expectedDate;
        expectedDateAnchored = true;
      }
    }

    // Pass 3 B7: vendor chase clock reset at relist. If this rule TARGETS a
    // vendor milestone that gets reset by relist, AND the computed anchor
    // pre-dates the active round's start, clamp the anchor forward to the
    // relist time. Without this, the post-relist engine pass produces a
    // ReminderLog whose nextDueDate is anchor+graceDays = relist−47d
    // (e.g. tx.createdAt fallback or an old vendor PM completedAt) → the
    // live file's chase reads "47d overdue" the instant the new sale starts.
    // The archived drawer's Sale-1 record still captures the historical
    // truth (PR 1 cancellation stamped the old chase as cancelled).
    //
    // 2026-09-28: the SAME clamp must apply to EVERY buyer (PM) chase. A new
    // buyer restarts the whole purchase journey, so a buyer chase can never
    // legitimately be due before their round began. Four buyer rules anchor
    // to tx.createdAt (no anchorMilestone): PM1, PM2, PM5, PM9 — on a relisted
    // file that's the ORIGINAL file-creation date, so they were "born overdue"
    // by (today − file creation − grace) for the incoming buyer (Old Oak
    // Gardens PM9 read "96 days overdue"). Predecessor-anchored PM rules are
    // unaffected: their anchor completes on the current round, always ≥ the
    // round start, so the clamp is a no-op for them. Single-round files are
    // unaffected too (round start ≈ tx.createdAt). Only ever moves forward.
    const isResetVmTarget =
      !!rule.targetMilestoneCode && RELIST_RESET_VM_CODE_SET.has(rule.targetMilestoneCode);
    const isPurchaserTarget = rule.targetMilestoneCode?.startsWith("PM") ?? false;
    if (
      (isResetVmTarget || isPurchaserTarget)
      && transaction.activeBuyerRound?.createdAt
      && anchorDate.getTime() < transaction.activeBuyerRound.createdAt.getTime()
    ) {
      anchorDate = transaction.activeBuyerRound.createdAt;
    }

    // Exchange reminder: measure from the later readiness gate (computed above).
    if (exchangeReadyAnchor) anchorDate = exchangeReadyAnchor;

    // Calculate first due date: anchor + graceDays, normalised to 06:00 UK
    // on the resulting calendar day (so chases fire before the working day
    // starts, not at the random hour the anchor milestone was confirmed).
    // Re-anchored on an expected due-back date → first chase fires ON that date
    // (EXPECTED_DATE_GRACE_DAYS = 0), not the ordered-step grace (which would land
    // the chase weeks after the results were due). Otherwise the rule's normal
    // grace applies. Repeat + escalate are the rule's usual values either way.
    const graceForDue = expectedDateAnchored ? EXPECTED_DATE_GRACE_DAYS : rule.graceDays;
    // Business-days step 3 (critique #281): grace COUNTS WORKING DAYS — stored
    // values were converted once (see lib/reminders/working-day-conversion.ts).
    // The roll only matters for grace 0 on a weekend anchor (e.g. a milestone
    // confirmed on a Saturday); any grace >= 1 already lands on a working day.
    let firstDueDate = setUkChaseTime(rollToWorkingDay(addWorkingDays(anchorDate, graceForDue)));

    // Find existing active log (Phase 4: served from the pre-loop snapshot;
    // see the batching comment above the loop for the safety argument).
    const existingLog = activeLogByRuleId.get(rule.id) ?? null;

    // Safety net: a reminder must never be scheduled before it exists. If the
    // anchor maths lands earlier than the reminder's own creation moment (a
    // stale or backdated anchor slipping through), floor it to that moment so it
    // can't be "born overdue". Uses the log's own createdAt (stable) rather than
    // "now", so the floor can't drift forward on every engine pass.
    const createdFloor = existingLog?.createdAt ?? new Date();
    if (firstDueDate.getTime() < createdFloor.getTime()) {
      firstDueDate = setUkChaseTime(createdFloor);
    }

    // #63: hold the "enquiries satisfied" (PM20) chase until the tracker says the
    // ball is with the buyer's solicitor AND the timeframes have passed (3 weeks
    // since raised, 5 working days since full replies landed). Defer nextDueDate
    // so every surface + the client-chase cron keep it out of the "due" bucket;
    // the court-flip trigger recomputes this the moment replies come in.
    if (rule.targetMilestoneCode === ENQUIRY_SATISFIED_CODE && !enquirySatisfiedAllowed) {
      firstDueDate = setUkChaseTime(enquirySatisfiedDeferUntil(enquiryGate, today));
    }

    // Wake snoozed-but-elapsed logs in-line. Previously a snoozed log only
    // woke when the wake cron ran (or via wakeUpReminderLog called
    // explicitly) — which left "wakes 26 May" reminders still snoozed on
    // pages loaded on 26 May, until the next cron pass. Clearing here means
    // every page render that touches evaluateTransactionReminders also
    // wakes anything past its snooze.
    if (existingLog && existingLog.snoozedUntil && existingLog.snoozedUntil.getTime() <= Date.now()) {
      await prisma.reminderLog.update({
        where: { id: existingLog.id },
        data: { snoozedUntil: null },
      });
      existingLog.snoozedUntil = null;
    }

    // A reminder snoozed into the FUTURE is deliberately parked. Elapsed snoozes
    // were just cleared above, so a snoozedUntil still set here is future-dated.
    // Don't let the engine move its date or spawn a fresh pending ChaseTask while
    // it's parked — on a never-yet-chased log that would resurrect the chase with
    // a past due date and make it reappear as "overdue" (critique #293). Normal
    // processing resumes automatically the moment the snooze elapses (cleared above).
    const snoozedInFuture = !!existingLog?.snoozedUntil;

    if (existingLog) {
      // Pre-2026-06-01: this branch always recomputed nextDueDate from
      // anchor+graceDays and overwrote when diff > 1 hour. That clobbered
      // chase-advanced dates back to the anchor-derived first-due date
      // every time the engine ran (via revalidatePath after any action).
      // Net result: rows that had been chased many times kept snapping
      // back to dates months in the past, looking permanently stuck in
      // Overdue. applyChaseToTask's date advance was overridden minutes
      // after every chase.
      //
      // Fix: once ANY chase has been recorded against this log, the
      // cadence belongs to applyChaseToTask (lastChasedAt + repeatEveryDays).
      // The engine no longer touches nextDueDate. It still owns the
      // INITIAL value (created from anchor+grace) on chaseCount=0 logs
      // — that's the only place this branch fires now.
      // Phase 4: served from the pre-loop snapshot (nothing in this loop
      // ever creates a chaseCount>0 task, so the set cannot go stale).
      const hasChases = hasChasesLogIds.has(existingLog.id);
      if (!hasChases && !snoozedInFuture) {
        // Update if due date shifted significantly (e.g. event_date changed,
        // or — as of the useCompletionDate rule — the anchor moved from
        // exchange-day to the agreed completion date).
        const diff = Math.abs(existingLog.nextDueDate.getTime() - firstDueDate.getTime());
        if (diff > 60 * 60 * 1000) {
          await prisma.reminderLog.update({
            where: { id: existingLog.id },
            data: { nextDueDate: firstDueDate, sourceDateUsed: anchorDate },
          });
          // Keep any pending ChaseTask in sync. While chaseCount=0 the task
          // date belongs to the engine alongside nextDueDate; without this
          // an already-created today-dated task lingers in DB even after
          // the reminder shifts to a future day. The work-queue UI reads
          // from ReminderLog so the user-visible bucket is correct either
          // way — this keeps the underlying ChaseTask row truthful.
          await prisma.chaseTask.updateMany({
            where: {
              reminderLogId: existingLog.id,
              status: "pending",
              chaseCount: 0,
            },
            data: { dueDate: firstDueDate },
          });
          await writeEngineAudit(
            transactionId,
            `"${rule.name}" chase moved to ${formatEngineDate(firstDueDate)}.`,
            assignedUserId
          );
        }
      }
    } else {
      // Commit 4c-followup (2026-06-04) — stamp buyerRoundId per the same
      // rule createInitialRemindersInline uses: PM-targeted rules get the
      // active round's id; VM-targeted (and untargeted) rules stay file-
      // level. Without this stamp, the relist action's round-keyed
      // cancellation sweep can't find engine-created PM ReminderLogs on
      // a subsequent relist — they'd survive to fire about a dead buyer.
      const isPurchaserTarget = rule.targetMilestoneCode?.startsWith("PM") ?? false;
      await createActiveReminderLogSafe({
        transactionId,
        reminderRuleId: rule.id,
        status: "active",
        nextDueDate: firstDueDate,
        sourceDateUsed: anchorDate,
        buyerRoundId: isPurchaserTarget ? (transaction.activeBuyerRoundId ?? null) : null,
      });
      await writeEngineAudit(
        transactionId,
        `Automated chase scheduled for "${rule.name}": first reminder ${formatEngineDate(firstDueDate)}.`,
        assignedUserId
      );
    }

    // Get the current active log
    const log = await prisma.reminderLog.findFirst({
      where: { transactionId, reminderRuleId: rule.id, status: "active" },
    });

    if (!log) continue;

    // Find existing open chase task for this log (Phase 4: served from the
    // pre-loop snapshot — a log created THIS iteration has no tasks, so the
    // map miss is exactly what a live read would return; and the escalation
    // branch below never reads dueDate, the only field this iteration may
    // have just changed).
    const openTask = pendingTaskByLogId.get(log.id) ?? null;

    if (openTask) {
      // Escalation gate (2026-06 timing rule):
      // chaseCount is NEVER incremented on calendar arithmetic alone.
      // Escalation flips when the agent has chased the threshold number
      // of times AND graceDays have elapsed since the last actual chase
      // (lastChasedAt + graceDays ago).
      //
      // Worked example with escalateAfterChases=3, graceDays=3 (counting
      // the agent's OWN chases via manualChaseCount):
      //   Day 0 — agent chases for the 3rd time. manualChaseCount hits cap,
      //           nextDueDate advances by repeatEveryDays, row returns
      //           to Coming Up.
      //   Day 1–2 — quiet. graceDays haven't elapsed yet → still Coming
      //           Up / Overdue (depending on repeatEveryDays).
      //   Day 3 — graceDays have now elapsed since lastChasedAt and
      //           chaseCount >= threshold → row escalates.
      //
      // Replaces the pre-2026-06 rule that used repeatEveryDays as the
      // post-cap timer. graceDays is the right knob — it's the "grace
      // period before urgent" concept already used at chase setup time;
      // here it's the "grace period after final chase before urgent".
      const threshold = rule.escalateAfterChases;
      // Escalation counts HUMAN chases only. Automated client-chase digest
      // sends bump chaseCount (the total) but must not push a file toward
      // the urgent flag on their own — the auto-pilot has its own handback
      // when its two nudges go unanswered. So escalateAfterChases now means
      // "N chases by a person", which is what agents always assumed it meant.
      const chasedEnough = openTask.manualChaseCount >= threshold;
      const graceMs = rule.graceDays * 86400000;
      const graceElapsedSinceLastChase = openTask.lastChasedAt
        ? (today.getTime() - openTask.lastChasedAt.getTime()) >= graceMs
        : false;
      const shouldEscalate =
        openTask.priority !== "escalated" &&
        chasedEnough &&
        graceElapsedSinceLastChase;
      if (shouldEscalate) {
        await prisma.chaseTask.update({
          where: { id: openTask.id },
          data: { priority: "escalated" },
        });
        const milestoneLabel = rule.name.replace(/^Chase:\s*/i, "");
        pushChaseEscalation(transactionId, milestoneLabel).catch(() => {});
      }
    } else {
      if (!snoozedInFuture && toUKDateStr(log.nextDueDate) <= todayUKStr) {
        // Commit 4c-followup — inherit the buyerRoundId from the parent
        // ReminderLog (now correctly stamped above). Same rule as the
        // ChaseTask.createMany in createInitialRemindersInline.
        await createPendingChaseTaskSafe({
          transactionId,
          reminderLogId: log.id,
          assignedToId: transaction.assignedUserId,
          dueDate: log.nextDueDate,
          status: "pending",
          priority: "normal",
          chaseCount: 0,
          buyerRoundId: log.buyerRoundId,
        });
        // No audit entry — duplicates the "Automated chase scheduled…"
        // line written when the reminder log was created. Agents don't
        // need to see both events.
      }
    }
  }
}

// Fast batched inline creation for new transactions — 3 queries total, no N+1
// Only handles non-anchor, non-exchange-gated rules (the ones active from day 0)
export async function createInitialRemindersInline(
  transactionId: string,
  createdAt: Date,
  assignedUserId: string | null,
  completedMilestoneCodes: string[] = [],
  // Phase 1 commit 3: when supplied, purchaser-targeted rules
  // (targetMilestoneCode starts with 'PM') get their ReminderLog and
  // any inline-created ChaseTask stamped with this round id. Vendor-
  // targeted rules stay file-level. Same attribution rule as Phase 0
  // backfill.
  buyerRoundId?: string | null
): Promise<void> {
  const rules = await prisma.reminderRule.findMany({
    where: { isActive: true, anchorMilestoneId: null, requiresExchangeReady: false },
    select: { id: true, graceDays: true, targetMilestoneCode: true },
  });

  const eligibleRules = completedMilestoneCodes.length > 0
    ? rules.filter((r) => !r.targetMilestoneCode || !completedMilestoneCodes.includes(r.targetMilestoneCode))
    : rules;

  if (eligibleRules.length === 0) return;

  await prisma.reminderLog.createMany({
    skipDuplicates: true, // one active reminder per (tx, rule) — a re-run no-ops
    data: eligibleRules.map((rule) => {
      const dueDate = new Date(createdAt);
      dueDate.setDate(dueDate.getDate() + rule.graceDays);
      // Normalise to 06:00 UK on the resulting day so the chase is live
      // before the working day starts (rather than inheriting createdAt's hour).
      const normalised = setUkChaseTime(dueDate);
      const isPurchaserTarget = rule.targetMilestoneCode?.startsWith("PM") ?? false;
      return {
        transactionId,
        reminderRuleId: rule.id,
        status: "active" as const,
        nextDueDate: normalised,
        sourceDateUsed: createdAt,
        buyerRoundId: isPurchaserTarget ? (buyerRoundId ?? null) : null,
      };
    }),
  });

  const logs = await prisma.reminderLog.findMany({
    where: { transactionId, reminderRuleId: { in: eligibleRules.map((r) => r.id) }, status: "active" },
    select: { id: true, nextDueDate: true, buyerRoundId: true },
  });

  const nowUKStr = toUKDateStr(new Date());
  const dueLogs = logs.filter((l) => toUKDateStr(l.nextDueDate) <= nowUKStr);
  if (dueLogs.length === 0) return;

  await prisma.chaseTask.createMany({
    skipDuplicates: true, // one pending chase per reminder — a re-run no-ops
    data: dueLogs.map((log) => ({
      transactionId,
      reminderLogId: log.id,
      assignedToId: assignedUserId,
      dueDate: log.nextDueDate,
      status: "pending" as const,
      priority: "normal" as const,
      chaseCount: 0,
      // Inherit attribution from the parent ReminderLog (same rule as
      // Phase 0's ChaseTask backfill).
      buyerRoundId: log.buyerRoundId,
    })),
  });
}

export async function runReminderEngine(agencyId?: string, assignedUserId?: string, authorisedWhere?: import("@prisma/client").Prisma.PropertyTransactionWhereInput) {
  const where = authorisedWhere ? { AND: [authorisedWhere, { status: "active" as const, isDemo: false }] } : assignedUserId
    ? { status: "active" as const, assignedUserId }
    : agencyId
    ? { status: "active" as const, agencyId }
    : { status: "active" as const };

  const transactions = await prisma.propertyTransaction.findMany({
    where,
    select: { id: true },
  });

  let processed = 0;
  let errors = 0;

  // Process in parallel batches of 8 — reduces total time ~8× vs sequential
  const BATCH = 8;
  for (let i = 0; i < transactions.length; i += BATCH) {
    const batch = transactions.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map((tx) => evaluateTransactionReminders(tx.id))
    );
    for (const r of results) {
      if (r.status === "fulfilled") processed++;
      else {
        errors++;
        console.error("Reminder engine error:", r.reason);
      }
    }
  }

  return { processed, errors, total: transactions.length };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Exported for the timing-baseline tests only (characterisation of the engine's
// grace-day arithmetic before any business-day work touches it). Note the mixed
// semantics the tests pin: local-calendar day addition, then zeroed to UTC
// midnight. The engine always passes the result through setUkChaseTime.
export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  result.setUTCHours(0, 0, 0, 0);
  return result;
}

function formatEngineDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

async function writeEngineAudit(transactionId: string, content: string, createdById: string) {
  if (!createdById) return;
  await prisma.outboundMessage.create({
    // isAutomated marks these as chase-engine bookkeeping ("Automated chase
    // scheduled / moved / closed"). The agent activity feed hides them —
    // that lifecycle now lives in the chase timeline
    // (components/transaction/ChaseTimeline.tsx). Unlike the fallback
    // "handed back to agent" notes, these carry no chaseTaskId, which is
    // how getActivityTimeline tells the two apart.
    data: { transactionId, type: "internal_note", contactIds: [], content, createdById, isAutomated: true },
  });
}

async function deactivateLog(
  transactionId: string,
  reminderRuleId: string,
  reason: string,
  assignedUserId: string,
  // Phase 4 (PERF-08): caller-prefetched active log for this rule.
  // `null` means the caller KNOWS there is no active log (snapshot miss);
  // `undefined` (omitted) preserves the original live read for any other
  // caller. The engine's writes are partitioned per rule, so its snapshot
  // entry is always exact at call time.
  prefetched?: { id: string; reminderRule: { name: string } } | null,
) {
  const existing =
    prefetched !== undefined
      ? prefetched
      : await prisma.reminderLog.findFirst({
          where: { transactionId, reminderRuleId, status: "active" },
          include: { reminderRule: { select: { name: true } } },
        });
  if (!existing) return;

  await prisma.reminderLog.update({
    where: { id: existing.id },
    data: { status: "inactive", statusReason: reason },
  });

  await prisma.chaseTask.updateMany({
    where: { reminderLogId: existing.id, status: "pending" },
    data: { status: "inactive" },
  });

  await writeEngineAudit(
    transactionId,
    `"${existing.reminderRule.name}" chase closed: ${reason}.`,
    assignedUserId
  );
}

// ─── Task actions ─────────────────────────────────────────────────────────────

// Pure write helper: records a chase against a ChaseTask. Bumps chaseCount,
// stamps lastChasedAt, resets priority to "normal", AND advances the
// associated ReminderLog.nextDueDate forward by repeatEveryDays from
// max(currentDue, now). Single source of truth for the "what happens when
// the agent chases" data writes — called from both code paths that
// represent a chase action:
//
//   1. advanceChaseTask  — agent clicks the ↻ Chased button (mark-only,
//                          no email sent)
//   2. createCommunicationRecord — agent sends an outbound chase comm
//                          via the big Chase button (drawer / email send)
//
// Before 2026-06: only path 1 advanced nextDueDate. Path 2 bumped
// chaseCount but left nextDueDate stuck in the past, so rows chased via
// the drawer never moved out of Overdue. Now both paths share this helper.
//
// No scope check here — callers are responsible for verifying the task
// belongs to the actor's scope BEFORE calling this.
export async function applyChaseToTask(
  chaseTaskId: string,
  opts?: { origin?: "manual" | "auto"; transaction?: Prisma.TransactionClient },
): Promise<boolean> {
  // Default "manual": the two direct human paths (↻ Chased button, drawer
  // send) are the common callers. The one automated caller (client-chase
  // digest) passes origin:"auto" explicitly. Defaulting to manual fails
  // safe — a forgotten caller over-counts human chases (escalates sooner)
  // rather than under-counting (could miss a stuck file).
  const origin = opts?.origin ?? "manual";
  const db = opts?.transaction ?? prisma;
  const task = await db.chaseTask.findUnique({
    where: { id: chaseTaskId },
    select: {
      id: true,
      chaseCount: true,
      manualChaseCount: true,
      reminderLog: {
        select: {
          id: true,
          nextDueDate: true,
          reminderRule: { select: { repeatEveryDays: true } },
        },
      },
    },
  });
  if (!task) return false;

  const newChaseCount = task.chaseCount + 1;
  const repeatDays = task.reminderLog.reminderRule.repeatEveryDays;
  const nowTs = Date.now();
  // Base the new due date on max(today, currentDue) so chasing an overdue
  // row always lands the next chase in the future — early/proactive chases
  // still preserve the rule's cadence.
  // Repeat gaps count working days and resume at 6 am UK.
  const nextDue = nextChaseDueDate(task.reminderLog.nextDueDate, repeatDays, nowTs);

  const updateTask = () => db.chaseTask.update({
    where: { id: chaseTaskId },
    data: {
      chaseCount: newChaseCount,
      // Only a human chase bumps the escalation-facing counter. An
      // automated digest send moves chaseCount + nextDueDate but leaves
      // manualChaseCount untouched, so it can't arm escalation alone.
      ...(origin === "manual" ? { manualChaseCount: task.manualChaseCount + 1 } : {}),
      priority: "normal",
      lastChasedAt: new Date(nowTs),
      // 2026-07-13 (Chunk 6d): chasing the row through clears the manual
      // escalation trio. If a fresh escalation lands later it should
      // capture a NEW reason + actor + moment, not resurface the stale
      // one from a previous cycle.
      escalationReason: null,
      escalatedAt: null,
      escalatedById: null,
    },
  });
  const updateReminder = () => db.reminderLog.update({
    where: { id: task.reminderLog.id },
    data: { nextDueDate: nextDue },
  });
  if (opts?.transaction) {
    await updateTask();
    await updateReminder();
  } else {
    await prisma.$transaction([updateTask(), updateReminder()]);
  }
  return true;
}

// Start the same pending task as the Hub drawer. A task may already exist
// because the engine ran between the file read and the user's click.
export async function startChaseFromLog(tx: Prisma.TransactionClient, scope: AccessScope, logId: string) {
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
}

export function nextChaseDueDate(due: Date, repeatDays: number, nowTs = Date.now()) {
  const base = due.getTime() > nowTs ? due : new Date(nowTs);
  return setUkChaseTime(rollToWorkingDay(addWorkingDays(base, repeatDays)));
}

export async function advanceChaseTask(taskId: string, scope: AccessScope) {
  // Scope guard — ensure the task belongs to a tx in the caller's scope.
  const task = await prisma.chaseTask.findFirst({
    where: scopeChaseTaskWhere(scope, taskId),
    select: { id: true },
  });
  if (!task) throw new Error("Task not found");
  // ↻ Chased button — a human chase.
  return applyChaseToTask(taskId, { origin: "manual" });
}

/**
 * Bulk ↻ Chased for the WhatsApp check-in button: after the agent copies a
 * check-in message, one tap stamps a manual chase on every copied step's
 * open task. Steps without an open chase task (chase not started yet, or
 * already done) are skipped silently — the returned count is what actually
 * got stamped, and the UI reports that number.
 */
export async function advanceChasesForMilestones(
  transactionId: string,
  milestoneCodes: string[],
  scope: AccessScope,
): Promise<number> {
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");
  if (milestoneCodes.length === 0) return 0;

  const tasks = await prisma.chaseTask.findMany({
    where: {
      transactionId,
      status: "pending",
      reminderLog: { reminderRule: { targetMilestoneCode: { in: milestoneCodes } } },
    },
    select: { id: true },
  });
  for (const task of tasks) {
    await applyChaseToTask(task.id, { origin: "manual" });
  }
  return tasks.length;
}

export async function completeChaseTask(
  taskId: string,
  scope: AccessScope,
): Promise<{ transactionId: string; reminderLogId: string; targetMilestoneCode: string | null }> {
  const task = await prisma.chaseTask.findFirst({
    where: scopeChaseTaskWhere(scope, taskId),
    select: {
      id: true,
      reminderLogId: true,
      transactionId: true,
      reminderLog: {
        select: { reminderRule: { select: { targetMilestoneCode: true } } },
      },
    },
  });
  if (!task) throw new Error("Task not found");

  const targetMilestoneCode = task.reminderLog.reminderRule.targetMilestoneCode;

  // No target milestone: this chase IS the completion, so mark it done and close
  // the reminder now. WITH a target milestone we deliberately do NOT write here —
  // the caller confirms the milestone, whose auto-complete closes the log AND
  // cancels this pending chase. That keeps completion all-or-nothing: a failed (or
  // never-attempted) confirm leaves the chase untouched, instead of a false "done"
  // over a still-active reminder that then regenerates a fresh chase.
  if (!targetMilestoneCode) {
    await prisma.chaseTask.update({ where: { id: taskId }, data: { status: "done" } });
    await prisma.reminderLog.update({
      where: { id: task.reminderLogId },
      data: { status: "completed", statusReason: "Chase task marked done" },
    });
  }

  return { transactionId: task.transactionId, reminderLogId: task.reminderLogId, targetMilestoneCode };
}

export async function cancelChaseTask(taskId: string, agencyId: string) {
  const task = await prisma.chaseTask.findFirst({
    where: { id: taskId, transaction: { agencyId } },
    select: { id: true },
  });
  if (!task) throw new Error("Task not found");

  await prisma.chaseTask.update({
    where: { id: taskId },
    data: { status: "cancelled" },
  });
}

export async function extendReminderSnooze(
  logId: string,
  choice: SnoozeWake & { reason?: string | null },
  scope: AccessScope,
  db: InjectableDb = prisma,
) {
  const reason = choice.reason?.trim() || null;
  const wakeDate = reminderWakeTime(choice);
  const result = await db.reminderLog.updateMany({
    where: { AND: [scopeReminderLogWhere(scope, logId), { status: "active", snoozedUntil: { gt: new Date() } }] },
    data: { snoozedUntil: wakeDate, nextDueDate: wakeDate, statusReason: reason },
  });
  return { ok: result.count === 1, wakeDate };
}

// Snooze until a calendar day or use the menu's quick gap.
export interface SnoozeWake {
  hours?: number;
  untilISO?: string;
}

export interface SnoozeResult {
  transactionId: string;
  milestoneName: string;
  wakeDate: Date;
}

export async function snoozeReminderLog(
  taskId: string,
  wake: SnoozeWake,
  reason: string | null,
  scope: AccessScope,
  // I-1B: defaults to the app singleton (UI path unchanged). The MCP write path
  // passes its scoped restricted-role tx so the cancel + log update commit
  // atomically on one pinned connection under RLS.
  db: InjectableDb = prisma,
): Promise<SnoozeResult> {
  const task = await db.chaseTask.findFirst({
    where: { AND: [scopeChaseTaskWhere(scope, taskId), { status: "pending" }] },
    select: {
      id: true,
      reminderLogId: true,
      reminderLog: {
        select: {
          transactionId: true,
          reminderRule: { select: { name: true, anchorMilestone: { select: { name: true } } } },
        },
      },
    },
  });
  if (!task) throw new Error("Task not found");

  // Wake moment: an explicit picked date, else the quick gap from now. Quick
  // gaps count WORKING days (critique #281, step 3): the menu's hour values map
  // Tomorrow→1, In 2 days→2, In 3 days→3, Next week→5 working days, so a
  // Thursday "In 2 days" wakes Monday. (Hours stay the wire format for API
  // compatibility.) Picked dates are stamped at noon UTC so DST can't shift the
  // day. Either way the wake normalises to 06:00 UK and never lands on a
  // weekend or bank holiday — picking a Saturday wakes the following Monday.
  const snoozedUntil = reminderWakeTime(wake);

  await db.chaseTask.update({
    where: { id: taskId },
    data: { status: "cancelled" },
  });

  // The reason rides on statusReason so it shows on the snoozed row. Cleared on
  // wake (wakeUpReminderLog / chaseNowFromLogAction) so it can't go stale.
  await db.reminderLog.update({
    where: { id: task.reminderLogId },
    data: { snoozedUntil, nextDueDate: snoozedUntil, statusReason: reason },
  });

  const rule = task.reminderLog.reminderRule;
  const milestoneName = rule.anchorMilestone?.name ?? rule.name.replace(/^Chase:\s*/i, "");
  return { transactionId: task.reminderLog.transactionId, milestoneName, wakeDate: snoozedUntil };
}

export async function wakeUpReminderLog(logId: string, scope: AccessScope, db: InjectableDb = prisma) {
  const log = await db.reminderLog.findFirst({
    where: scopeReminderLogWhere(scope, logId),
    select: { id: true },
  });
  if (!log) throw new Error("Reminder log not found");

  return db.reminderLog.update({
    where: { id: logId },
    data: { snoozedUntil: null, nextDueDate: setUkChaseTime(new Date()), statusReason: null },
    select: { transactionId: true, nextDueDate: true, status: true },
  });
}

// ─── Record a manual chase ("I phoned / chased them") — NO send ──────────────
//
// The canonical body of recordManualChaseAction (app/actions/tasks.ts), extracted
// so the UI action and the MCP write path share ONE implementation. Bumps the
// chase + manual counters, stamps lastChasedAt, de-escalates the row's priority,
// and writes an INTERNAL OutboundMessage record (contactIds:[], not client-visible,
// no email/push). Purely internal state — no cadence reschedule, no portal echo.
// Scope-guarded (scopeChaseTaskWhere) on both paths; under MCP the restricted-role
// RLS is the DB-level guard and `db` is the scoped tx. The lastActivity touch is
// the caller's post-commit concern (UI: after(); MCP: in-tx), matching the action.
export async function recordManualChase(
  taskId: string,
  scope: AccessScope,
  actorUserId: string,
  db: InjectableDb = prisma,
): Promise<{ transactionId: string }> {
  const task = await db.chaseTask.findFirst({
    where: scopeChaseTaskWhere(scope, taskId),
    select: { id: true, chaseCount: true, manualChaseCount: true, transactionId: true },
  });
  if (!task) throw new Error("Task not found");
  await db.chaseTask.update({
    where: { id: taskId },
    data: {
      chaseCount: task.chaseCount + 1,
      // Manual "I chased them" — a human chase, so it counts toward escalation.
      manualChaseCount: task.manualChaseCount + 1,
      lastChasedAt: new Date(),
      priority: "normal",
    },
  });
  await db.outboundMessage.create({
    data: {
      transactionId: task.transactionId,
      chaseTaskId: taskId,
      createdById: actorUserId,
      type: "outbound",
      contactIds: [],
      content: "Manual chase recorded.",
    },
  });
  return { transactionId: task.transactionId };
}

// ─── Escalate a chase to the file owner (internal) ───────────────────────────
//
// The DB-write core of escalateTaskAction (app/actions/tasks.ts), extracted so the
// UI action and the MCP write path share ONE implementation. Writes ONLY the
// ChaseTask state change (priority → escalated + reason/when/by). The NOTIFICATION
// EFFECTS (the internal-staff push + the internal activity note) are the CALLER's
// post-commit concern — never inside a DB transaction (requirement: no external
// sends in a tx) — and are fired only on the non-escalated → escalated transition,
// which `wasEscalated` reports. Returns the label/transaction so the caller can
// compose that note + push. Scope-guarded; `db` is the scoped restricted tx under MCP.
export async function escalateChaseTask(
  taskId: string,
  scope: AccessScope,
  reason: string | null,
  actorUserId: string,
  db: InjectableDb = prisma,
): Promise<{ wasEscalated: boolean; transactionId: string; milestoneLabel: string | null }> {
  const task = await db.chaseTask.findFirst({
    where: scopeChaseTaskWhere(scope, taskId),
    select: {
      id: true,
      priority: true,
      transactionId: true,
      reminderLog: { select: { reminderRule: { select: { name: true } } } },
    },
  });
  if (!task) throw new Error("Task not found");
  const wasEscalated = task.priority === "escalated";
  const trimmedReason = reason?.trim() || null;
  await db.chaseTask.update({
    where: { id: taskId },
    data: {
      priority: "escalated",
      escalationReason: trimmedReason,
      escalatedAt: new Date(),
      escalatedById: actorUserId,
    },
  });
  const milestoneLabel = task.reminderLog?.reminderRule?.name?.replace(/^Chase:\s*/i, "") ?? null;
  return { wasEscalated, transactionId: task.transactionId, milestoneLabel };
}

export async function autoCompleteRemindersForMilestone(
  transactionId: string,
  milestoneCode: string,
  // Audit-trail reason for the status flip. Defaults to the common case
  // (milestone marked Complete). Pass "Milestone marked not required"
  // when the trigger was an NR flip, so the log's statusReason matches
  // what actually closed the milestone.
  reason: string = "Milestone completed",
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? prisma;

  const logs = await db.reminderLog.findMany({
    where: {
      transactionId,
      status: "active",
      reminderRule: { targetMilestoneCode: milestoneCode },
    },
    select: { id: true },
  });
  if (logs.length === 0) return;

  const logIds = logs.map((l) => l.id);

  await db.chaseTask.updateMany({
    where: { reminderLogId: { in: logIds }, status: "pending" },
    data: { status: "cancelled" },
  });

  await db.reminderLog.updateMany({
    where: { id: { in: logIds } },
    data: { status: "completed", statusReason: reason },
  });
}

// ─── Fail-soft fallback helper (A4 + B3 of the client-chase arc) ────────────
//
// Creates an agent ChaseTask for a milestone when automated client chasing
// has failed — every failure mode that means "system can't / won't chase
// this client any further" routes here, so the agent gets the file back
// with a clear human-readable reason. The leverage is making the reason
// visible: the agent sees WHY this landed on them, not just THAT it did.
//
// Five fallback kinds today (B8 will add hard_bounce_on_last_send later
// alongside the SendGrid webhook):
//   - client_opted_out          (A2/A3 contact-unsubscribe path)
//   - max_chases_exhausted      (Sub-arc B escalation: chaseCount >= 2)
//   - days_cap_exhausted        (Sub-arc B escalation: 14d silence)
//   - no_email_on_contact       (data gap: chase would fail-deliver)
//   - no_portalToken_on_contact (data gap: chase has nowhere to link to)
//
// Writes three artefacts:
//   1. ChaseTask row — fallbackKind set so the UI renders the kind-specific
//      chip; assigned to the file's progressor (or agent if self-managed);
//      status pending, priority normal.
//   2. ReminderLog parent — statusReason set with the structured reason for
//      this kind. Queryable provenance field.
//   3. OutboundMessage internal-note — populates the activity feed with a
//      kind-specific human-readable explanation so a year later you can see
//      exactly when and why this turned manual.
//
// Idempotent re-call: if an active log + pending task already exist for
// this (transaction, rule), no second task is created.
//
// Sub-arc B's cron (B7) is the production caller. B3 leaves no callers
// added yet; the helper is testable via scripts/verify-b3.ts.
export type FallbackKind =
  | "client_opted_out"
  | "max_chases_exhausted"
  | "days_cap_exhausted"
  | "no_email_on_contact"
  | "no_portalToken_on_contact"
  | "client_emails_paused"
  // A chase email was actually attempted but the provider rejected it
  // permanently (bad/bounced address, etc.) — the send never happened, so the
  // chase is handed to a person to fix the address or reach out another way.
  | "chase_send_failed"
  // The chase is due but there is NO client on the relevant side of the file at
  // all (no seller/buyer contact record) — nobody to send to. Handed to the
  // agent to add the client's details or follow up manually.
  | "no_contact_on_side";

// Structured statusReason text written to ReminderLog.statusReason. Locked
// at user sign-off — do not edit without the corresponding chip-text + audit-
// note copy review.
const FALLBACK_REASON: Record<FallbackKind, string> = {
  client_opted_out:             "Client opted out of automated chases, handed to agent",
  max_chases_exhausted:         "Client chased twice, no response, handed to agent",
  days_cap_exhausted:           "Client silent for 14 days, handed to agent",
  no_email_on_contact:          "Client contact missing email address, handed to agent",
  no_portalToken_on_contact:    "Client contact missing portal access, handed to agent",
  client_emails_paused:         "Client emails paused on this file, handed to agent",
  chase_send_failed:            "Couldn't email the client (address failed). Handed to agent.",
  no_contact_on_side:           "No client on file to chase, handed to agent",
};

// Common input fields every kind requires.
type FallbackInputBase = {
  transactionId: string;
  milestoneCode: string;
  contactName: string;
};

// Discriminated input — kind determines what additional context is required.
// Forces callers to supply the right metadata at compile time.
export type FallbackInput =
  | (FallbackInputBase & { kind: "client_opted_out";          optedOutAt: Date })
  | (FallbackInputBase & { kind: "max_chases_exhausted";      chaseCount: number; lastChasedAt: Date })
  | (FallbackInputBase & { kind: "days_cap_exhausted";        firstChasedAt: Date })
  | (FallbackInputBase & { kind: "no_email_on_contact" })
  | (FallbackInputBase & { kind: "no_portalToken_on_contact" })
  | (FallbackInputBase & { kind: "client_emails_paused";      pausedScope: "agency" | "file" | "contact" })
  | (FallbackInputBase & { kind: "chase_send_failed" })
  | (FallbackInputBase & { kind: "no_contact_on_side";        side: "vendor" | "purchaser" });

// Human-readable activity-feed note. Each kind gets a kind-specific
// rendering using its required context. Date formatting matches the rest of
// the activity timeline.
function fallbackActivityNote(input: FallbackInput): string {
  const dateFmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  switch (input.kind) {
    case "client_opted_out":
      return `We've stopped chasing ${input.contactName}: they opted out on ${dateFmt(input.optedOutAt)}. This reminder is back with you.`;
    case "max_chases_exhausted":
      return `We've stopped chasing ${input.contactName}: ${input.chaseCount} chase${input.chaseCount === 1 ? "" : "s"} (last on ${dateFmt(input.lastChasedAt)}) with no response. This reminder is back with you.`;
    case "days_cap_exhausted":
      return `We've stopped chasing ${input.contactName}: no response since the first chase on ${dateFmt(input.firstChasedAt)} (14-day limit reached). This reminder is back with you.`;
    case "no_email_on_contact":
      return `We couldn't chase ${input.contactName}: no email address on file. This reminder is back with you.`;
    case "no_portalToken_on_contact":
      return `We couldn't chase ${input.contactName}: no portal access yet. This reminder is back with you.`;
    case "chase_send_failed":
      return `We couldn't reach ${input.contactName}: the email failed to send. This reminder is back with you.`;
    case "no_contact_on_side":
      return `We couldn't chase: there's no ${input.side === "vendor" ? "seller" : "buyer"} on file. Add their details to switch chasing on, or follow up yourself.`;
    case "client_emails_paused":
      if (input.pausedScope === "contact") {
        return `Chasing is paused for ${input.contactName} on this file. This reminder is back with you.`;
      }
      return input.pausedScope === "agency"
        ? `Chasing is switched off across the agency. This reminder is back with you.`
        : `Chasing is paused for this file. This reminder is back with you.`;
  }
}

export async function createAgentChaseTaskForMilestone(
  input: FallbackInput
): Promise<{ logId: string; taskId: string } | null> {
  const { transactionId, milestoneCode, kind } = input;

  // Resolve the file's agent / progressor — the task gets assigned to them.
  // Commit 4c-followup — also fetch activeBuyerRoundId for round stamping.
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { agentUserId: true, assignedUserId: true, activeBuyerRoundId: true },
  });
  if (!tx) return null;
  const assignedToId = tx.assignedUserId ?? tx.agentUserId;
  if (!assignedToId) return null;
  // PM-targeted fallback rows stamp the active round; VM-targeted stay file-level.
  const stampRoundId = milestoneCode.startsWith("PM") ? (tx.activeBuyerRoundId ?? null) : null;

  // Find the active ReminderRule that targets this milestone. If multiple
  // rules target the same code (rare), use the first — matches the existing
  // engine's behaviour at `evaluateTransactionReminders`.
  const rule = await prisma.reminderRule.findFirst({
    where: { isActive: true, targetMilestoneCode: milestoneCode },
    select: { id: true },
  });
  if (!rule) return null;

  // Find-or-create the ReminderLog for this (transaction, rule). Mirrors the
  // engine's idempotency pattern.
  const existingLog = await prisma.reminderLog.findFirst({
    where: { transactionId, reminderRuleId: rule.id, status: "active" },
    select: { id: true },
  });

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const log = existingLog
    ? await prisma.reminderLog.update({
        where: { id: existingLog.id },
        data: {
          statusReason: FALLBACK_REASON[kind],
          nextDueDate: today,
        },
        select: { id: true },
      })
    : await createActiveReminderLogSafe({
        transactionId,
        reminderRuleId: rule.id,
        status: "active",
        nextDueDate: today,
        sourceDateUsed: today,
        statusReason: FALLBACK_REASON[kind],
        // Commit 4c-followup — same PM*-targeted → active round stamp.
        buyerRoundId: stampRoundId,
      });

  // Find-or-create the pending ChaseTask. If one is already pending for this
  // log, update it with the fallback marker; never create a second.
  const existingTask = await prisma.chaseTask.findFirst({
    where: { reminderLogId: log.id, status: "pending" },
    select: { id: true },
  });

  const task = existingTask
    ? await prisma.chaseTask.update({
        where: { id: existingTask.id },
        data: { fallbackKind: kind, assignedToId, dueDate: today, priority: "normal" },
        select: { id: true },
      })
    : await createPendingChaseTaskSafe({
        transactionId,
        reminderLogId: log.id,
        assignedToId,
        dueDate: today,
        status: "pending",
        priority: "normal",
        chaseCount: 0,
        fallbackKind: kind,
        // Commit 4c-followup — inherit the parent ReminderLog's stamp.
        buyerRoundId: stampRoundId,
      });

  // Activity-feed note — surfaces the reason in the agent's comm timeline so
  // it isn't only visible on the work-queue row.
  await prisma.outboundMessage.create({
    data: {
      transactionId,
      type: "internal_note",
      content: fallbackActivityNote(input),
      createdById: assignedToId,
      chaseTaskId: task.id,
      isAutomated: true,
    },
  });

  return { logId: log.id, taskId: task.id };
}

// Auto-clear the manual-handoff marker once a milestone is genuinely chaseable
// again (email added, contact resubscribed, emails unpaused). The fallback
// never created a SEPARATE task — it decorated the milestone's existing pending
// ChaseTask with `fallbackKind` and stamped a FALLBACK_REASON on the log. So
// clearing = revert both back to an ordinary reminder: null the `fallbackKind`
// and drop the fallback statusReason. The reminder itself stays (the agent may
// still want it); only the amber "handed to agent" chip disappears.
//
// Called from the client-chase cron for every milestone that re-enters the
// chaseable set on a pass. Idempotent: a no-op when nothing was flagged.
// Returns true only when it actually cleared a marker (for observable counts).
export async function clearFallbackForMilestone(
  transactionId: string,
  milestoneCode: string,
): Promise<boolean> {
  const rule = await prisma.reminderRule.findFirst({
    where: { isActive: true, targetMilestoneCode: milestoneCode },
    select: { id: true },
  });
  if (!rule) return false;

  const log = await prisma.reminderLog.findFirst({
    where: { transactionId, reminderRuleId: rule.id, status: "active" },
    select: { id: true, statusReason: true },
  });
  if (!log) return false;

  // Only clear a pending task that actually carries a fallback marker.
  const flagged = await prisma.chaseTask.findFirst({
    where: { reminderLogId: log.id, status: "pending", fallbackKind: { not: null } },
    select: { id: true },
  });
  if (!flagged) return false;

  await prisma.chaseTask.update({
    where: { id: flagged.id },
    data: { fallbackKind: null },
  });

  // Drop the fallback statusReason so the chase-history panel stops reading
  // "handed to agent" once auto-chasing has resumed. Only clears if the log's
  // reason is one of the known fallback strings (don't stomp an unrelated one).
  const fallbackReasons = new Set<string>(Object.values(FALLBACK_REASON));
  if (log.statusReason && fallbackReasons.has(log.statusReason)) {
    await prisma.reminderLog.update({
      where: { id: log.id },
      data: { statusReason: null },
    });
  }

  return true;
}

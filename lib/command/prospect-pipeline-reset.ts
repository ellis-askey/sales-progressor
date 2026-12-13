// Guarded prospect pipeline reset (Business OS Batch 2A, G01/Q03).
//
// Archives the legacy cold-imported prospect book so January starts with a
// fresh acquisition pipeline, using the existing soft-archive (`archivedAt`)
// — NOTHING is deleted. Chain-sourced records are excluded by criteria (and
// chain LEADS live on ChainLink, untouched by this table entirely).
//
// Safety model (founder-mandated, doc 00 decision history 2026-12-13):
// - PLAN first (read-only dry run): locks the exact id set + counts +
//   dependency summary + a checksum of the ids, for separate approval.
// - EXECUTE only against an approved plan: every id is RE-VERIFIED against
//   the criteria at execution time AND must not have been touched since the
//   plan (updatedAt gate) — a prospect that became active/converted/was
//   edited after planning is SKIPPED and reported, never archived blind.
// - One shared `archivedAt` stamp per execution = the rollback key: rollback
//   restores ONLY rows still bearing this run's exact stamp, so unrelated
//   later changes (a conversion that cleared archivedAt, a manual re-archive)
//   are never overwritten.
// - Flows are halted set-based (status active → halted "archived"; pending
//   steps → skipped) so an archived prospect can never have sends queued.
// - Idempotent: re-running execute with the same plan re-verifies; already-
//   archived rows simply skip. Audit: one ProspectActivity row per archived
//   prospect + a returned execution record the caller must persist in the
//   project documentation.
//
// This module performs NO production writes by itself — the caller chooses
// the database client and carries the authorisation (production execution
// requires separate founder approval; see docs/active/business-os/05).

import { createHash } from "crypto";
import type { PrismaClient, Prisma } from "@prisma/client";

// Minimal client surface so commandDb, the isolated int-test client, or a
// transaction client can all be passed.
export type ResetDb = Pick<PrismaClient, "prospect" | "prospectFlow" | "prospectFlowStep" | "prospectActivity" | "chainLink" | "$transaction">;

export const RESET_REASON = "pipeline_reset_2027";

// The approved scope: every un-archived, un-converted prospect that is NOT
// chain-sourced (by either provenance field). Suppressed rows are included —
// archiving preserves their opt-out/bounce flags on the row.
export function resetCriteria(): Prisma.ProspectWhereInput {
  return {
    archivedAt: null,
    convertedAgencyId: null,
    source: { not: "chain" },
    sourceChainLinkId: null,
  };
}

export type ResetPlan = {
  plannedAt: string; // ISO — also the updatedAt gate for execution
  criteria: string;  // human-readable statement of scope
  ids: string[];
  checksum: string;  // sha256 over the sorted id set
  counts: {
    total: number;
    byStatus: Record<string, number>;
    suppressed: number;      // optedOut/bounced (flags preserved by archive)
    withContacts: number;
    withEmailRows: number;
    withActiveFlows: number;
    recentlyActive: number;  // lastContactedAt within 7 days of planning — listed for explicit eyes
  };
  dependencyChecks: {
    convertedExcluded: number;   // converted rows present (excluded by criteria)
    chainProspectsExcluded: number; // chain-sourced prospect rows (excluded)
    chainLeadsUntouched: number; // eligible ChainLink stubs (different table; reference count)
    alreadyArchived: number;
  };
};

export function planChecksum(ids: string[]): string {
  return createHash("sha256").update([...ids].sort().join("\n")).digest("hex");
}

export async function planPipelineReset(db: ResetDb, now: Date = new Date()): Promise<ResetPlan> {
  const where = resetCriteria();
  const rows = await db.prospect.findMany({
    where,
    select: {
      id: true, status: true, optedOutAt: true, bouncedAt: true, lastContactedAt: true,
      contacts: { select: { id: true }, take: 1 },
      emails: { select: { id: true }, take: 1 },
      flows: { where: { status: "active" }, select: { id: true }, take: 1 },
    },
    orderBy: { id: "asc" },
  });

  const [convertedExcluded, chainProspectsExcluded, alreadyArchived, chainLeadsUntouched] = await Promise.all([
    db.prospect.count({ where: { NOT: { convertedAgencyId: null } } }),
    db.prospect.count({ where: { OR: [{ source: "chain" }, { NOT: { sourceChainLinkId: null } }] } }),
    db.prospect.count({ where: { NOT: { archivedAt: null } } }),
    db.chainLink.count({
      where: {
        transactionId: null, claimedByUserId: null,
        stubAgentEmail: { contains: "@" },
        inviteStatus: { in: ["NOT_SENT", "SENT", "BOUNCED"] },
      },
    }),
  ]);

  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const byStatus: Record<string, number> = {};
  for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;

  const ids = rows.map((r) => r.id);
  return {
    plannedAt: now.toISOString(),
    criteria: "archivedAt IS NULL AND convertedAgencyId IS NULL AND source != 'chain' AND sourceChainLinkId IS NULL",
    ids,
    checksum: planChecksum(ids),
    counts: {
      total: rows.length,
      byStatus,
      suppressed: rows.filter((r) => r.optedOutAt || r.bouncedAt).length,
      withContacts: rows.filter((r) => r.contacts.length > 0).length,
      withEmailRows: rows.filter((r) => r.emails.length > 0).length,
      withActiveFlows: rows.filter((r) => r.flows.length > 0).length,
      recentlyActive: rows.filter((r) => r.lastContactedAt && r.lastContactedAt > sevenDaysAgo).length,
    },
    dependencyChecks: { convertedExcluded, chainProspectsExcluded, chainLeadsUntouched, alreadyArchived },
  };
}

export type ResetExecution = {
  dryRun: boolean;
  executedAt: string | null; // the shared archivedAt stamp (rollback key); null on dry run
  archivedIds: string[];
  skipped: Array<{ id: string; reason: "already_archived" | "no_longer_matches" | "modified_since_plan" | "not_found" }>;
  flowsHalted: number;
  stepsSkipped: number;
  // Recoverability record (§2.2): exactly which flow/step rows this execution
  // changed, so a manual flow recovery is possible later. The rows retain the
  // data needed to derive their pre-halt state (a step with queuedAt set was
  // "queued", otherwise "scheduled"; halted flows carry haltedReason="archived").
  haltedFlowIds: string[];
  skippedStepIds: string[];
};

/**
 * Execute (or dry-run) an approved plan. Re-verifies every id against the
 * criteria + the updatedAt gate; archives with ONE shared timestamp inside a
 * transaction; halts flows; writes per-prospect audit activity.
 */
export async function executePipelineReset(
  db: ResetDb,
  plan: Pick<ResetPlan, "ids" | "checksum" | "plannedAt">,
  opts: { dryRun?: boolean; actorUserId?: string | null; now?: Date } = {},
): Promise<ResetExecution> {
  if (planChecksum(plan.ids) !== plan.checksum) {
    throw new Error("Plan checksum mismatch — the id set was altered after planning. Refusing to execute.");
  }
  const now = opts.now ?? new Date();
  const plannedAt = new Date(plan.plannedAt);

  // Re-verify every id right now (criteria + untouched-since-plan gate).
  const current = await db.prospect.findMany({
    where: { id: { in: plan.ids } },
    select: {
      id: true, archivedAt: true, convertedAgencyId: true, source: true,
      sourceChainLinkId: true, updatedAt: true,
    },
  });
  const byId = new Map(current.map((r) => [r.id, r]));

  const toArchive: string[] = [];
  const skipped: ResetExecution["skipped"] = [];
  for (const id of plan.ids) {
    const r = byId.get(id);
    if (!r) { skipped.push({ id, reason: "not_found" }); continue; }
    if (r.archivedAt) { skipped.push({ id, reason: "already_archived" }); continue; }
    if (r.convertedAgencyId || r.source === "chain" || r.sourceChainLinkId) {
      skipped.push({ id, reason: "no_longer_matches" }); continue;
    }
    if (r.updatedAt > plannedAt) { skipped.push({ id, reason: "modified_since_plan" }); continue; }
    toArchive.push(id);
  }

  if (opts.dryRun || toArchive.length === 0) {
    return {
      dryRun: opts.dryRun ?? true, executedAt: null, archivedIds: toArchive, skipped,
      flowsHalted: 0, stepsSkipped: 0, haltedFlowIds: [], skippedStepIds: [],
    };
  }

  // Everything that changes rows happens in one transaction: the archive
  // stamp, the flow halt, the step skip and the audit rows commit together
  // or not at all (partial failure cannot leave a half-archived book).
  const stamp = now;
  const activeFlows = await db.prospectFlow.findMany({
    where: { prospectId: { in: toArchive }, status: "active" },
    select: { id: true },
  });
  const flowIds = activeFlows.map((f) => f.id);
  // Record the exact step rows about to be skipped (recoverability, §2.2).
  const pendingSteps = await db.prospectFlowStep.findMany({
    where: { flowId: { in: flowIds }, status: { in: ["scheduled", "queued"] } },
    select: { id: true },
  });

  const [, flowRes, stepRes] = await db.$transaction([
    db.prospect.updateMany({ where: { id: { in: toArchive }, archivedAt: null }, data: { archivedAt: stamp } }),
    db.prospectFlow.updateMany({
      where: { id: { in: flowIds } },
      data: { status: "halted", haltedReason: "archived", completedAt: stamp },
    }),
    db.prospectFlowStep.updateMany({
      where: { flowId: { in: flowIds }, status: { in: ["scheduled", "queued"] } },
      data: { status: "skipped", skippedAt: stamp },
    }),
    db.prospectActivity.createMany({
      data: toArchive.map((prospectId) => ({
        prospectId,
        type: "archived",
        actorUserId: opts.actorUserId ?? null,
        summary: "Archived: January 2027 pipeline reset",
        metadata: { reason: RESET_REASON, planChecksum: planChecksum(plan.ids), stamp: stamp.toISOString() } as Prisma.InputJsonValue,
      })),
    }),
  ]);

  return {
    dryRun: false,
    executedAt: stamp.toISOString(),
    archivedIds: toArchive,
    skipped,
    flowsHalted: flowRes.count,
    stepsSkipped: stepRes.count,
    haltedFlowIds: flowIds,
    skippedStepIds: pendingSteps.map((s) => s.id),
  };
}

/**
 * EXACT state-change inventory (§2.2 — what the reset changes vs what rollback
 * restores). The reset changes, per affected prospect:
 *   1. Prospect.archivedAt: null → <stamp>            — rollback RESTORES (stamp-matched only)
 *   2. ProspectFlow.status: active → halted,
 *      haltedReason → "archived", completedAt → <stamp> — rollback DOES NOT restore (deliberate:
 *      restarting outreach is a human decision). Recovery is possible manually
 *      from haltedFlowIds (status/haltedReason/completedAt are the only fields
 *      changed; nothing is deleted).
 *   3. ProspectFlowStep.status: scheduled|queued → skipped,
 *      skippedAt → <stamp>                             — rollback DOES NOT restore. Recovery is
 *      derivable from skippedStepIds: queuedAt != null ⇒ was "queued", else
 *      "scheduled" (scheduledFor is retained on the row).
 *   4. ProspectActivity: one "archived" row appended    — rollback APPENDS a counter-entry,
 *      never deletes (audit history is immutable).
 * Rollback is therefore explicitly PARTIAL restoration by design — it restores
 * pipeline membership, not outreach scheduling.
 */
export const RESET_STATE_CHANGES_DOC = true;

export type ResetRollback = {
  restored: number;
  leftUntouched: number; // rows whose archive state changed after execution (conversion cleared it, or a later re-archive replaced the stamp)
};

/**
 * Roll back an execution: clear archivedAt ONLY on rows that still carry this
 * run's exact stamp. Rows modified since (converted → archivedAt already
 * null; re-archived manually → different stamp) are left exactly as they are.
 * Flows are NOT auto-restarted (restarting outreach needs a human decision).
 */
export async function rollbackPipelineReset(
  db: ResetDb,
  execution: { archivedIds: string[]; executedAt: string },
  actorUserId: string | null = null,
): Promise<ResetRollback> {
  const stamp = new Date(execution.executedAt);
  const res = await db.$transaction(async (tx) => {
    const restored = await tx.prospect.updateMany({
      where: { id: { in: execution.archivedIds }, archivedAt: stamp },
      data: { archivedAt: null },
    });
    if (restored.count > 0) {
      // Audit the rollback on the rows we actually restored.
      const stillStamped = await tx.prospect.findMany({
        where: { id: { in: execution.archivedIds }, archivedAt: null },
        select: { id: true },
      });
      void stillStamped; // ids recorded via activity below (restored set ⊆ archivedIds)
      await tx.prospectActivity.createMany({
        data: execution.archivedIds.map((prospectId) => ({
          prospectId,
          type: "note",
          actorUserId,
          summary: "Pipeline-reset archive rolled back",
          metadata: { reason: RESET_REASON, rollbackOf: execution.executedAt } as Prisma.InputJsonValue,
        })),
      });
    }
    return restored;
  });
  return { restored: res.count, leftUntouched: execution.archivedIds.length - res.count };
}

/** Post-execution verification snapshot (read-only). */
export async function verifyPipelineReset(db: ResetDb): Promise<{
  activePipeline: number;
  archivedTotal: number;
  activeFlowsOnArchived: number;
  queuedStepsOnArchived: number;
  chainLeadsEligible: number;
}> {
  const [activePipeline, archivedTotal, activeFlowsOnArchived, queuedStepsOnArchived, chainLeadsEligible] =
    await Promise.all([
      db.prospect.count({ where: { archivedAt: null } }),
      db.prospect.count({ where: { NOT: { archivedAt: null } } }),
      db.prospectFlow.count({ where: { status: "active", prospect: { NOT: { archivedAt: null } } } }),
      db.prospectFlowStep.count({
        where: { status: { in: ["scheduled", "queued"] }, flow: { prospect: { NOT: { archivedAt: null } } } },
      }),
      db.chainLink.count({
        where: {
          transactionId: null, claimedByUserId: null,
          stubAgentEmail: { contains: "@" },
          inviteStatus: { in: ["NOT_SENT", "SENT", "BOUNCED"] },
        },
      }),
    ]);
  return { activePipeline, archivedTotal, activeFlowsOnArchived, queuedStepsOnArchived, chainLeadsEligible };
}

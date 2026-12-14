// Persistent operational exception lifecycle (Business OS Batch 8D).
//
// Batch 1 built the live exceptions feed (lib/command/exceptions.ts) with
// STABLE ids per source+condition (e.g. "cron:signals:failed") and deferred
// persistence. This module makes the feed a persistent lifecycle:
//
//   open → acknowledged → investigating → recovered → resolved → reopened
//
// Honesty rules (founder-mandated, from the Batch 2 proposal):
// - SOURCE-derived recovery is NOT operator-confirmed resolution. When a
//   collector stops reporting a key, the record becomes "recovered" — never
//   "resolved". Only an operator with a required note can resolve.
// - Acknowledging is not resolving: it never touches resolution fields.
// - Resolution never suppresses a genuine recurrence: a resolved record whose
//   source reports the problem again is REOPENED into a new open cycle
//   (reopenCount++), with the full history preserved in append-only events.
// - A record is never silently deleted.
// - Recovery is only derived from sources that could actually be READ this
//   run: an unreadable Sentry/Better Stack never "recovers" its records by
//   silence (the same rule the feed itself encodes).
//
// Writes go through the shared prisma client (same as lib/command/audit/
// write.ts and runJob) — these are platform-level tables with no tenancy
// scope, rendered only on the superadmin-gated Command Centre. This module
// performs NO writes to Sentry or Better Stack: it imports only the dedicated
// read modules (sentry-read / betterstack-read), which expose no mutation
// methods.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { commandDb } from "@/lib/command/prisma";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import { getCronRegistry, type CronRegistryEntry } from "@/lib/cron/registry";
import { deriveJobStatus, type DerivedJobStatus } from "@/lib/cron/health";
import { getSentryIssues } from "@/lib/command/sentry-read";
import { getUptimeStatus } from "@/lib/command/betterstack-read";
import { getRecentSendFailures } from "@/lib/services/send-failures";
import { cronInfo } from "@/lib/command/cron-info";
import {
  collectCronExceptions,
  collectSentryExceptions,
  collectEmailExceptions,
  collectWhatsAppExceptions,
  collectOutreachMailboxExceptions,
  collectUptimeExceptions,
  type CronFailureAgg,
  type OperationalException,
} from "@/lib/command/exceptions";

// ---------------------------------------------------------------------------
// Types + constants
// ---------------------------------------------------------------------------

export type ExceptionRecordStatus =
  | "open"
  | "acknowledged"
  | "investigating"
  | "recovered"
  | "resolved";

export type ExceptionEventKind =
  | "seen"
  | "acknowledged"
  | "investigating_started"
  | "note_added"
  | "source_recovered"
  | "resolved"
  | "reopened";

/** Statuses in which the underlying problem is still being worked/live. */
export const ACTIVE_STATUSES: ExceptionRecordStatus[] = [
  "open",
  "acknowledged",
  "investigating",
];

/** At most one "seen" event per record per hour — counters update every run. */
const SEEN_EVENT_THROTTLE_MS = 60 * 60 * 1000;

export type ReconcileCounts = {
  created: number;
  bumped: number;
  recovered: number;
  reopened: number;
};

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Whitelisted diagnostic payload carried from a collector exception: the
 *  refs the collector already exposes (Sentry shortId/permalink, cron jobName
 *  + route hint, uptime monitor/incident links) plus the affected summary.
 *  Nothing else is stored — no raw payloads, no secrets. */
export function diagnosticRefsFor(e: OperationalException): Record<string, unknown> {
  return {
    refs: e.refs.map((r) => ({
      label: r.label,
      ...(r.href ? { href: r.href } : {}),
      ...(r.hint ? { hint: r.hint } : {}),
    })),
    ...(e.affected ? { affected: e.affected } : {}),
  };
}

// ---------------------------------------------------------------------------
// Reconciler — cron-driven UPSERT per stable exception key
// ---------------------------------------------------------------------------

async function appendEvent(
  recordId: string,
  kind: ExceptionEventKind,
  note: string | null,
  actorUserId: string | null,
  at: Date,
): Promise<void> {
  await prisma.operationalExceptionEvent.create({
    data: { recordId, kind, note, actorUserId, at },
  });
}

/**
 * Reconcile the collected live exceptions into the persistent records.
 *
 * - new key                          → open record + "seen" event
 * - active (open/ack/investigating)
 *   and still collected              → update counters/facts; one "seen"
 *                                      event per hour max
 * - active but NOT collected, and
 *   its source was readable          → status "recovered" + "source_recovered"
 *                                      event (SOURCE-derived — never resolved)
 * - recovered/resolved + reappears   → status "open" again, "reopened" event,
 *                                      reopenCount++ (a recurrence after
 *                                      resolution must surface — resolution
 *                                      never suppresses)
 *
 * `readableSources` lists the source keys ("cron" | "sentry" | "email" |
 * "whatsapp" | "uptime") whose collector could actually be read this run.
 * Records of unreadable sources are left untouched — absence of data is
 * never treated as recovery.
 */
export async function reconcileExceptions(
  collected: OperationalException[],
  readableSources: string[],
  now: Date = new Date(),
): Promise<ReconcileCounts> {
  const counts: ReconcileCounts = { created: 0, bumped: 0, recovered: 0, reopened: 0 };
  const readable = new Set(readableSources);

  // Only exceptions the collectors report as LIVE ("open") count as currently
  // firing. A collector's own computed "recovered" entries (e.g. a cron that
  // failed this week but succeeded last run) share the stable id and mean the
  // source no longer reports the problem live.
  const firing = collected.filter((e) => e.status === "open");
  const firingKeys = new Set(firing.map((e) => e.id));

  const records = await prisma.operationalExceptionRecord.findMany({
    where: {
      OR: [
        { exceptionKey: { in: [...firingKeys] } },
        { status: { in: ACTIVE_STATUSES } },
      ],
    },
  });
  const byKey = new Map(records.map((r) => [r.exceptionKey, r]));

  for (const e of firing) {
    const facts = {
      source: e.source,
      lastSeverity: e.severity,
      lastTitle: truncate(e.title, 300),
      lastDetail: e.detail ? truncate(e.detail, 500) : null,
      // Prisma Json input: the refs are a plain JSON-serialisable whitelist
      // (diagnosticRefsFor), typed to InputJsonValue for the create/update inputs.
      diagnosticRefs: diagnosticRefsFor(e) as Prisma.InputJsonValue,
      lastSeenAt: e.lastSeen ?? now,
    };
    const existing = byKey.get(e.id);

    if (!existing) {
      const created = await prisma.operationalExceptionRecord.create({
        data: {
          exceptionKey: e.id,
          status: "open",
          firstSeenAt: e.firstSeen ?? now,
          occurrenceCount: Math.max(1, e.count),
          ...facts,
        },
      });
      await appendEvent(created.id, "seen", null, null, now);
      counts.created++;
      continue;
    }

    if ((ACTIVE_STATUSES as string[]).includes(existing.status)) {
      // Still live — update facts/counters every run; throttle the event spam
      // to one "seen" event per hour.
      await prisma.operationalExceptionRecord.update({
        where: { id: existing.id },
        data: {
          ...facts,
          // Never decreases: collectors report windowed counts (e.g. failures
          // in 7 days) which can shrink while the problem persists.
          occurrenceCount: Math.max(existing.occurrenceCount, e.count),
        },
      });
      const recentSeen = await prisma.operationalExceptionEvent.findFirst({
        where: {
          recordId: existing.id,
          kind: "seen",
          at: { gte: new Date(now.getTime() - SEEN_EVENT_THROTTLE_MS) },
        },
        orderBy: { at: "desc" },
      });
      if (!recentSeen) await appendEvent(existing.id, "seen", null, null, now);
      counts.bumped++;
      continue;
    }

    // recovered OR resolved and the source reports it again → NEW open cycle.
    // Resolution never suppresses a genuine recurrence; the previous cycle's
    // acknowledgement/resolution stays in the append-only events.
    await prisma.operationalExceptionRecord.update({
      where: { id: existing.id },
      data: {
        ...facts,
        status: "open",
        reopenCount: existing.reopenCount + 1,
        occurrenceCount: Math.max(existing.occurrenceCount, e.count),
        acknowledgedAt: null,
        acknowledgedById: null,
        resolvedAt: null,
        resolvedById: null,
        resolutionNote: null,
      },
    });
    await appendEvent(
      existing.id,
      "reopened",
      existing.status === "resolved"
        ? "The source reports this problem again after it was resolved — new cycle."
        : "The source reports this problem again after recovery.",
      null,
      now,
    );
    counts.reopened++;
  }

  // Source-derived recovery: an active record whose key the (readable) source
  // no longer reports. NOT resolution — an operator still owns closing it.
  for (const rec of records) {
    if (!(ACTIVE_STATUSES as string[]).includes(rec.status)) continue;
    if (firingKeys.has(rec.exceptionKey)) continue;
    if (!readable.has(rec.source)) continue; // unreadable ≠ recovered
    await prisma.operationalExceptionRecord.update({
      where: { id: rec.id },
      data: { status: "recovered" },
    });
    await appendEvent(
      rec.id,
      "source_recovered",
      "The source stopped reporting this problem. Source-derived — not operator-confirmed resolution.",
      null,
      now,
    );
    counts.recovered++;
  }

  return counts;
}

// ---------------------------------------------------------------------------
// Gather — the full collector assembly (same facts the Monitoring page reads)
// ---------------------------------------------------------------------------

export type GatheredExceptions = {
  exceptions: OperationalException[];
  /** Source keys whose collector could actually be read this run. */
  readableSources: string[];
};

/** Assemble every collector's current exceptions (the same bounded reads the
 *  System status page performs), plus which sources were readable — so the
 *  reconciler never mistakes an unreadable source for a recovered one. */
export async function gatherOperationalExceptions(
  now: Date = new Date(),
): Promise<GatheredExceptions> {
  const since7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const since60 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const [latestRuns, failureAggs, lastErrors, sendFailures, whatsAppErrorNumbers, sentry, outreachConn, outreachUnmatched, uptime] =
    await Promise.all([
      commandDb.$queryRaw<Array<{ jobName: string; startedAt: Date; finishedAt: Date | null; success: boolean | null }>>`
        SELECT DISTINCT ON ("jobName") "jobName", "startedAt", "finishedAt", "success"
        FROM "JobRun"
        WHERE "startedAt" >= ${since60}
        ORDER BY "jobName", "startedAt" DESC
      `,
      commandDb.$queryRaw<Array<{ jobName: string; failures: bigint; firstAt: Date; lastAt: Date }>>`
        SELECT "jobName", COUNT(*) AS "failures", MIN("startedAt") AS "firstAt", MAX("startedAt") AS "lastAt"
        FROM "JobRun"
        WHERE "startedAt" >= ${since7} AND "success" = false
        GROUP BY "jobName"
      `,
      commandDb.$queryRaw<Array<{ jobName: string; errorMessage: string | null }>>`
        SELECT DISTINCT ON ("jobName") "jobName", "errorMessage"
        FROM "JobRun"
        WHERE "startedAt" >= ${since7} AND "success" = false
        ORDER BY "jobName", "startedAt" DESC
      `,
      getRecentSendFailures(now, 24, commandDb),
      commandDb.whatsAppBusinessNumber.findMany({
        where: { status: "error" },
        select: { phoneNumberId: true, displayPhone: true, lastError: true, updatedAt: true },
      }),
      getSentryIssues({ statsPeriod: "7d", limit: 25 }),
      // Migration-resilient (same guard as StatusView): until the Batch 2B
      // migration reaches an environment these columns may not exist.
      Promise.resolve()
        .then(() =>
          commandDb.outlookConnection.findFirst({
            where: { purpose: "outreach" },
            select: { email: true, needsReconnect: true, lastError: true, lastInboxSyncAt: true },
          }),
        )
        .catch(() => null),
      Promise.resolve()
        .then(() => commandDb.outreachMailboxMessage.count({ where: { classification: "unmatched", processedAt: null } }))
        .catch(() => 0),
      getUptimeStatus(),
    ]);

  const latestByJob = new Map(latestRuns.map((r) => [r.jobName, r]));
  const errByJob = new Map(lastErrors.map((r) => [r.jobName, r.errorMessage]));
  const aggByJob = new Map<string, CronFailureAgg>(
    failureAggs.map((a) => [
      a.jobName,
      {
        jobName: a.jobName,
        failures7d: Number(a.failures),
        firstFailureAt: a.firstAt,
        lastFailureAt: a.lastAt,
        lastErrorMessage: errByJob.get(a.jobName) ?? null,
      },
    ]),
  );

  const jobs = getCronRegistry().map((entry: CronRegistryEntry) => {
    const last = latestByJob.get(entry.jobName) ?? null;
    const status: DerivedJobStatus = deriveJobStatus(
      entry,
      last ? { startedAt: last.startedAt, finishedAt: last.finishedAt, success: last.success } : null,
      now,
    );
    return {
      entry,
      label: cronInfo(entry.name).label,
      status,
      lastRunAt: last?.startedAt ?? null,
      failureAgg: aggByJob.get(entry.jobName) ?? null,
    };
  });

  const watchdogJob = jobs.find((j) => j.entry.name === "whatsapp-cloud-health");
  const cron = collectCronExceptions(jobs, now);
  const sentryCol = collectSentryExceptions(sentry);
  const email = collectEmailExceptions(sendFailures, now);
  const whatsapp = collectWhatsAppExceptions(
    whatsAppErrorNumbers,
    { lastRunAt: watchdogJob?.lastRunAt ?? null, stateKnown: Boolean(watchdogJob?.lastRunAt) },
    now,
  );
  const outreachMailbox = collectOutreachMailboxExceptions(outreachConn, outreachUnmatched, now);
  const uptimeCol = collectUptimeExceptions(uptime, now);

  // Readability: DB-backed sources are always readable here (the queries above
  // would have thrown otherwise); Sentry/Better Stack only when their read
  // actually succeeded — "not_configured"/"error" must never recover records.
  const readableSources = ["cron", "email", "whatsapp"];
  if (sentry.state === "ok") readableSources.push("sentry");
  if (uptime.state === "ok") readableSources.push("uptime");

  return {
    exceptions: [
      ...cron.exceptions,
      ...sentryCol.exceptions,
      ...email.exceptions,
      ...whatsapp.exceptions,
      ...outreachMailbox.exceptions,
      ...uptimeCol.exceptions,
    ],
    readableSources,
  };
}

// ---------------------------------------------------------------------------
// Operator actions — each writes an append-only event + an admin audit row
// ---------------------------------------------------------------------------

async function getRecordOrThrow(recordId: string) {
  const rec = await prisma.operationalExceptionRecord.findUnique({ where: { id: recordId } });
  if (!rec) throw new Error("That exception record no longer exists.");
  return rec;
}

/** open → acknowledged. Never touches resolution fields — acknowledging an
 *  exception is not resolving it. */
export async function acknowledgeException(recordId: string, actorUserId: string): Promise<void> {
  const rec = await getRecordOrThrow(recordId);
  if (rec.status !== "open") {
    throw new Error("Only an open exception can be acknowledged.");
  }
  const now = new Date();
  await prisma.operationalExceptionRecord.update({
    where: { id: rec.id },
    data: { status: "acknowledged", acknowledgedAt: now, acknowledgedById: actorUserId },
  });
  await appendEvent(rec.id, "acknowledged", null, actorUserId, now);
  await recordAdminActionSafe({
    adminUserId: actorUserId,
    action: "operational_exception_acknowledge",
    targetType: "OperationalExceptionRecord",
    targetId: rec.id,
    beforeValue: { status: rec.status },
    afterValue: { status: "acknowledged", exceptionKey: rec.exceptionKey },
  });
}

/** open | acknowledged → investigating. */
export async function startInvestigating(recordId: string, actorUserId: string): Promise<void> {
  const rec = await getRecordOrThrow(recordId);
  if (rec.status !== "open" && rec.status !== "acknowledged") {
    throw new Error("Only an open or acknowledged exception can move to investigating.");
  }
  const now = new Date();
  await prisma.operationalExceptionRecord.update({
    where: { id: rec.id },
    data: { status: "investigating" },
  });
  await appendEvent(rec.id, "investigating_started", null, actorUserId, now);
  await recordAdminActionSafe({
    adminUserId: actorUserId,
    action: "operational_exception_investigate",
    targetType: "OperationalExceptionRecord",
    targetId: rec.id,
    beforeValue: { status: rec.status },
    afterValue: { status: "investigating", exceptionKey: rec.exceptionKey },
  });
}

/** Append a note to the record's history. Any status — notes never change state. */
export async function addNote(recordId: string, actorUserId: string, note: string): Promise<void> {
  const trimmed = note.trim();
  if (!trimmed) throw new Error("A note needs some text.");
  const rec = await getRecordOrThrow(recordId);
  await appendEvent(rec.id, "note_added", truncate(trimmed, 2000), actorUserId, new Date());
  await recordAdminActionSafe({
    adminUserId: actorUserId,
    action: "operational_exception_note",
    targetType: "OperationalExceptionRecord",
    targetId: rec.id,
    afterValue: { exceptionKey: rec.exceptionKey },
  });
}

/** Operator-confirmed resolution — a note is REQUIRED. Allowed from any
 *  non-resolved state (including "recovered": the operator confirms the
 *  source-derived recovery is genuinely dealt with). */
export async function resolveException(recordId: string, actorUserId: string, note: string): Promise<void> {
  const trimmed = note.trim();
  if (!trimmed) throw new Error("A resolution note is required — say what was done.");
  const rec = await getRecordOrThrow(recordId);
  if (rec.status === "resolved") throw new Error("This exception is already resolved.");
  const now = new Date();
  await prisma.operationalExceptionRecord.update({
    where: { id: rec.id },
    data: {
      status: "resolved",
      resolvedAt: now,
      resolvedById: actorUserId,
      resolutionNote: truncate(trimmed, 2000),
    },
  });
  await appendEvent(rec.id, "resolved", truncate(trimmed, 2000), actorUserId, now);
  await recordAdminActionSafe({
    adminUserId: actorUserId,
    action: "operational_exception_resolve",
    targetType: "OperationalExceptionRecord",
    targetId: rec.id,
    beforeValue: { status: rec.status },
    afterValue: { status: "resolved", exceptionKey: rec.exceptionKey },
    reason: truncate(trimmed, 500),
  });
}

/** Manual reopen (resolved | recovered → open). The reconciler reopens
 *  automatically on recurrence; this is the operator's own judgement call. */
export async function reopenException(recordId: string, actorUserId: string, note?: string): Promise<void> {
  const rec = await getRecordOrThrow(recordId);
  if (rec.status !== "resolved" && rec.status !== "recovered") {
    throw new Error("Only a resolved or recovered exception can be reopened.");
  }
  const now = new Date();
  await prisma.operationalExceptionRecord.update({
    where: { id: rec.id },
    data: {
      status: "open",
      reopenCount: rec.reopenCount + 1,
      acknowledgedAt: null,
      acknowledgedById: null,
      resolvedAt: null,
      resolvedById: null,
      resolutionNote: null,
    },
  });
  await appendEvent(rec.id, "reopened", note?.trim() ? truncate(note.trim(), 2000) : "Manually reopened.", actorUserId, now);
  await recordAdminActionSafe({
    adminUserId: actorUserId,
    action: "operational_exception_reopen",
    targetType: "OperationalExceptionRecord",
    targetId: rec.id,
    beforeValue: { status: rec.status },
    afterValue: { status: "open", exceptionKey: rec.exceptionKey },
  });
}

// Support messenger (Business OS Batch 7B, M4) — current operational
// exceptions for the Support context panel's incident-link picker.
//
// REUSES the Monitoring collectors' output (lib/command/exceptions.ts) via the
// same bounded assembly the Daily Ops Health section runs (lib/command/
// daily-ops.ts): one latest-run-per-job read, one cached Better Stack read,
// one timeout-bounded Sentry read. Returns only OPEN exceptions, id-first —
// the Support workspace links by stable exception id and NEVER owns or
// mutates the incident (doc 07 §7: Monitoring keeps authority; resolving a
// conversation never resolves an incident).
//
// Fetched once per conversation open (not on the 12 s poll) and degrades to
// an empty list on any source failure — the panel then still shows the ids
// already linked, which is the honest minimum.

import { commandDb } from "@/lib/command/prisma";
import { getCronRegistry } from "@/lib/cron/registry";
import { deriveJobStatus } from "@/lib/cron/health";
import { getSentryIssues } from "@/lib/command/sentry-read";
import { getUptimeStatus } from "@/lib/command/betterstack-read";
import {
  collectCronExceptions,
  collectSentryExceptions,
  collectUptimeExceptions,
  sortExceptions,
} from "@/lib/command/exceptions";
import { cronInfo } from "@/lib/command/cron-info";

export interface SupportLinkableException {
  id: string;
  title: string;
  severity: "critical" | "error" | "warning";
  source: string;
}

const MAX_LINKABLE = 20;

/** Current OPEN operational exceptions, bounded to the top 20 by severity +
 *  recency. Superadmin-only data — the caller (support-admin action) gates. */
export async function listCurrentSupportLinkableExceptions(): Promise<SupportLinkableException[]> {
  const now = new Date();
  const since60 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
  const [latestRuns, uptime, sentry] = await Promise.all([
    commandDb.$queryRaw<
      Array<{ jobName: string; startedAt: Date; finishedAt: Date | null; success: boolean | null }>
    >`
      SELECT DISTINCT ON ("jobName") "jobName", "startedAt", "finishedAt", "success"
      FROM "JobRun"
      WHERE "startedAt" >= ${since60}
      ORDER BY "jobName", "startedAt" DESC
    `,
    getUptimeStatus(),
    getSentryIssues({ statsPeriod: "7d", limit: 25 }),
  ]);
  const latestByJob = new Map(latestRuns.map((r) => [r.jobName, r]));
  const jobs = getCronRegistry().map((entry) => {
    const last = latestByJob.get(entry.jobName) ?? null;
    return {
      entry,
      label: cronInfo(entry.name).label,
      status: deriveJobStatus(
        entry,
        last ? { startedAt: last.startedAt, finishedAt: last.finishedAt, success: last.success } : null,
        now,
      ),
      lastRunAt: last?.startedAt ?? null,
      failureAgg: null,
    };
  });
  const cron = collectCronExceptions(jobs, now);
  const uptimeCol = collectUptimeExceptions(uptime, now);
  const sentryCol = collectSentryExceptions(sentry);
  const open = sortExceptions(
    [...cron.exceptions, ...uptimeCol.exceptions, ...sentryCol.exceptions].filter(
      (e) => e.status === "open",
    ),
  );
  return open.slice(0, MAX_LINKABLE).map((e) => ({
    id: e.id,
    title: e.title,
    severity: e.severity,
    source: e.source,
  }));
}

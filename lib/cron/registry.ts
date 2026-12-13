// Authoritative scheduled-job registry (Business OS Batch 1).
//
// One place that knows, for every cron route in the app: its path, its
// schedule (from vercel.json — the deployment source of truth), and the EXACT
// JobRun.jobName its handler writes. The System status page and the
// operational exceptions feed read this instead of fuzzy-matching names, so a
// job can never be mis-attributed or silently dropped from monitoring.
//
// Conventions this file encodes (verified against the route sources):
// - Every runJob()-wrapped route uses the last segment of its path as the
//   jobName, EXCEPT the overrides listed below.
// - Routes in UNSCHEDULED_JOBS exist and are callable (CRON_SECRET-gated) but
//   are intentionally absent from vercel.json — on-demand, not scheduled.
//   They are registered so they appear honestly as "not scheduled" rather
//   than disappearing from monitoring or being counted as failures.

import vercelConfig from "@/vercel.json";

export type CronRegistryEntry = {
  /** Route path, e.g. "/api/cron/signals". */
  path: string;
  /** Display key — the path's last segment, e.g. "signals". */
  name: string;
  /** The exact JobRun.jobName the route writes. */
  jobName: string;
  /** Cron expression from vercel.json, or null when intentionally unscheduled. */
  schedule: string | null;
};

// Routes whose JobRun name differs from the path tail. rollup-metrics logs
// itself by hand (predates runJob) under a "-nightly" suffix; the route is
// left untouched (behaviour preservation) and mapped exactly here instead.
const JOB_NAME_OVERRIDES: Record<string, string> = {
  "rollup-metrics": "rollup-metrics-nightly",
};

// Intentionally unscheduled, on-demand cron routes (exist in app/api/cron/,
// absent from vercel.json by design — see each route's header comment).
export const UNSCHEDULED_JOBS: ReadonlyArray<{ path: string; name: string }> = [
  { path: "/api/cron/content-batch", name: "content-batch" },
  { path: "/api/cron/content-inbox", name: "content-inbox" },
  { path: "/api/cron/content-schedule-reminder", name: "content-schedule-reminder" },
  { path: "/api/cron/content-topics", name: "content-topics" },
];

function nameOf(path: string): string {
  return path.split("/").pop() ?? path;
}

export function jobNameFor(name: string): string {
  return JOB_NAME_OVERRIDES[name] ?? name;
}

/** Every known cron route: scheduled ones first (vercel.json), then on-demand. */
export function getCronRegistry(): CronRegistryEntry[] {
  const scheduled: CronRegistryEntry[] = ((vercelConfig.crons ?? []) as Array<{ path: string; schedule: string }>).map(
    (c) => {
      const name = nameOf(c.path);
      return { path: c.path, name, jobName: jobNameFor(name), schedule: c.schedule };
    },
  );
  const unscheduled: CronRegistryEntry[] = UNSCHEDULED_JOBS.map((u) => ({
    path: u.path,
    name: u.name,
    jobName: jobNameFor(u.name),
    schedule: null,
  }));
  return [...scheduled, ...unscheduled];
}

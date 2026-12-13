// Scheduled-job health derivation (Business OS Batch 1).
//
// Pure functions: given a job's registry entry, its latest JobRun facts and
// "now", derive an honest state. Never guesses: a job with no evidence is
// "never ran", not "ok"; a missed schedule is "overdue" after a grace period
// scaled to how often the job fires; an intentionally unscheduled job is
// "not scheduled", never a failure. Read-only — nothing here touches job
// execution, retries or side effects.

export type CronJobState =
  | "ok"            // last run finished successfully and no fire has been missed
  | "failed"        // last run failed (threw, or returned >=500)
  | "overdue"       // a scheduled fire came and went (past grace) with no run
  | "never_ran"     // scheduled, but no run record exists at all
  | "running"       // a run started recently and hasn't finished yet
  | "interrupted"   // a run started, never finished, and is past any plausible duration
  | "not_scheduled" // intentionally absent from vercel.json (on-demand route)
  | "not_logged";   // no instrumentation (shouldn't occur post-Batch 1; kept for honesty)

export type LastRunFacts = {
  startedAt: Date;
  finishedAt: Date | null;
  success: boolean | null;
} | null;

// Vercel function ceiling is 300s (maxDuration); anything unfinished well past
// that was killed or lost its connection — "interrupted", not "running".
const RUNNING_CEILING_MS = 15 * 60 * 1000;
const MIN_GRACE_MS = 15 * 60 * 1000;
const MAX_GRACE_MS = 24 * 60 * 60 * 1000;

// Most recent scheduled fire at or before `from` (UTC), or null if none found
// within the horizon. Mirrors nextRun()'s field semantics, scanning backwards.
export function prevRun(expr: string, from: Date): Date | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minF, hourF, domF, monF, dowF] = parts;
  const mins = parseField(minF, 0, 59);
  const hours = parseField(hourF, 0, 23);
  const doms = parseField(domF, 1, 31);
  const mons = parseField(monF, 1, 12);
  const dows = parseField(dowF, 0, 6);
  const domRestricted = domF !== "*";
  const dowRestricted = dowF !== "*";

  const start = new Date(from);
  start.setUTCSeconds(0, 0);
  // 62-day horizon covers monthly jobs in every case (same as nextRun).
  const horizon = new Date(start.getTime() - 62 * 24 * 60 * 60 * 1000);

  for (let t = new Date(start); t >= horizon; t.setUTCMinutes(t.getUTCMinutes() - 1)) {
    if (!mins.has(t.getUTCMinutes())) continue;
    if (!hours.has(t.getUTCHours())) continue;
    if (!mons.has(t.getUTCMonth() + 1)) continue;
    const domOk = doms.has(t.getUTCDate());
    const dowOk = dows.has(t.getUTCDay());
    if (domRestricted && dowRestricted) {
      if (!domOk && !dowOk) continue;
    } else {
      if (!domOk || !dowOk) continue;
    }
    return new Date(t);
  }
  return null;
}

// Local copy of next-run.ts's field parser (kept in sync; both are tested).
function parseField(field: string, min: number, max: number): Set<number> {
  const out = new Set<number>();
  for (const part of field.split(",")) {
    if (part === "*") {
      for (let v = min; v <= max; v++) out.add(v);
      continue;
    }
    const stepMatch = part.match(/^(\*|\d+-\d+)\/(\d+)$/);
    if (stepMatch) {
      const [, range, stepStr] = stepMatch;
      const step = Number(stepStr);
      let lo = min, hi = max;
      if (range !== "*") {
        const [a, b] = range.split("-").map(Number);
        lo = a; hi = b;
      }
      for (let v = lo; v <= hi; v += step) out.add(v);
      continue;
    }
    if (part.includes("-")) {
      const [a, b] = part.split("-").map(Number);
      for (let v = a; v <= b; v++) if (v >= min && v <= max) out.add(v);
      continue;
    }
    const n = Number(part);
    if (!Number.isNaN(n) && n >= min && n <= max) out.add(n);
  }
  return out;
}

/**
 * The gap between the two most recent fires — the job's effective period at
 * this point in the week/month (a weekday-only job's period over a weekend is
 * the Friday→Monday gap, which is exactly the tolerance we want).
 */
export function currentPeriodMs(expr: string, now: Date): number | null {
  const prev = prevRun(expr, now);
  if (!prev) return null;
  const prev2 = prevRun(expr, new Date(prev.getTime() - 60 * 1000));
  if (!prev2) return null;
  return prev.getTime() - prev2.getTime();
}

/** Grace before a missed fire counts as overdue: ¼ of the period, clamped 15m–24h. */
export function graceMsFor(periodMs: number | null): number {
  if (!periodMs || periodMs <= 0) return MAX_GRACE_MS;
  return Math.min(MAX_GRACE_MS, Math.max(MIN_GRACE_MS, Math.round(periodMs / 4)));
}

export type DerivedJobStatus = {
  state: CronJobState;
  /** The scheduled fire considered missed, when state is overdue/never_ran. */
  missedFireAt?: Date | null;
  graceMs?: number;
};

export function deriveJobStatus(
  entry: { schedule: string | null },
  lastRun: LastRunFacts,
  now: Date,
): DerivedJobStatus {
  if (entry.schedule === null) return { state: "not_scheduled" };

  const period = currentPeriodMs(entry.schedule, now);
  const grace = graceMsFor(period);
  const prev = prevRun(entry.schedule, now);
  const prevIsPastGrace = prev !== null && now.getTime() - prev.getTime() > grace;

  if (!lastRun) {
    return prevIsPastGrace
      ? { state: "never_ran", missedFireAt: prev, graceMs: grace }
      : { state: "never_ran", missedFireAt: null, graceMs: grace };
  }

  // Unfinished run: either still going, or killed/lost.
  if (lastRun.finishedAt === null) {
    const age = now.getTime() - lastRun.startedAt.getTime();
    return age <= RUNNING_CEILING_MS ? { state: "running" } : { state: "interrupted" };
  }

  // Missed the most recent scheduled fire (past grace) → overdue trumps the
  // stale ok/fail of an old run: the live problem is that it stopped firing.
  if (prevIsPastGrace && prev && lastRun.startedAt.getTime() < prev.getTime()) {
    return { state: "overdue", missedFireAt: prev, graceMs: grace };
  }

  if (lastRun.success === false) return { state: "failed" };
  return { state: "ok" };
}

/** True when the state represents something the founder should act on. */
export function isExceptionState(state: CronJobState): boolean {
  return state === "failed" || state === "overdue" || state === "never_ran" || state === "interrupted";
}

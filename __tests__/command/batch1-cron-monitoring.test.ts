/**
 * Business OS Batch 1 — cron truth + exceptions feed (static + unit evidence).
 *
 * Covers the founder's Batch 1 verification items that can be proven without a
 * database or live integrations:
 *  - every vercel.json cron is accounted for in the registry (exact identity);
 *  - every known cron route is instrumented (runJob or equivalent manual log)
 *    with its auth check BEFORE the run record (401s are not "runs");
 *  - intentionally unscheduled routes are registered as such (never failures);
 *  - a controlled failing job / missed execution / interrupted run / disabled
 *    job each derive the correct state, with cadence-scaled grace;
 *  - exception grouping has stable ids (recurrence ≠ duplicates) and reopens
 *    after recovery by construction.
 */
import fs from "fs";
import path from "path";
import vercelConfig from "../../vercel.json";
import { getCronRegistry, jobNameFor, UNSCHEDULED_JOBS } from "@/lib/cron/registry";
import {
  prevRun,
  currentPeriodMs,
  graceMsFor,
  deriveJobStatus,
  isExceptionState,
} from "@/lib/cron/health";
import {
  collectCronExceptions,
  collectSentryExceptions,
  collectEmailExceptions,
  collectWhatsAppExceptions,
  sortExceptions,
} from "@/lib/command/exceptions";

const ROOT = process.cwd();

function routeFileFor(routePath: string): string {
  return path.join(ROOT, "app", ...routePath.replace(/^\//, "").split("/"), "route.ts");
}

describe("cron registry — exact scheduled-job identity", () => {
  const registry = getCronRegistry();
  const scheduledPaths = (vercelConfig.crons ?? []).map((c: { path: string }) => c.path);

  it("covers every vercel.json cron exactly once", () => {
    const registryScheduled = registry.filter((e) => e.schedule !== null).map((e) => e.path);
    expect(registryScheduled.sort()).toEqual([...scheduledPaths].sort());
  });

  it("has no duplicate names or jobNames", () => {
    const names = registry.map((e) => e.name);
    const jobNames = registry.map((e) => e.jobName);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(jobNames).size).toBe(jobNames.length);
  });

  it("maps rollup-metrics to its historical JobRun name exactly", () => {
    expect(jobNameFor("rollup-metrics")).toBe("rollup-metrics-nightly");
  });

  it("registers the on-demand content routes as unscheduled (not failures)", () => {
    const unscheduled = registry.filter((e) => e.schedule === null).map((e) => e.name);
    expect(unscheduled.sort()).toEqual(
      ["content-batch", "content-inbox", "content-schedule-reminder", "content-topics"].sort(),
    );
    for (const u of UNSCHEDULED_JOBS) {
      expect(fs.existsSync(routeFileFor(u.path))).toBe(true);
    }
    // And a disabled job is never classified as a failure state:
    const status = deriveJobStatus({ schedule: null }, null, new Date());
    expect(status.state).toBe("not_scheduled");
    expect(isExceptionState(status.state)).toBe(false);
  });
});

describe("cron instrumentation — every route writes an exact run record", () => {
  const registry = getCronRegistry();

  for (const entry of registry) {
    it(`${entry.name} is instrumented under jobName "${entry.jobName}" with auth first`, () => {
      const file = routeFileFor(entry.path);
      const src = fs.readFileSync(file, "utf8");

      const authIdx = src.search(/CRON_SECRET/);
      expect(authIdx).toBeGreaterThan(-1);

      const wrapped = src.indexOf(`runJob("${entry.jobName}"`);
      const manual = src.indexOf(`jobRun.create({ data: { jobName: "${entry.jobName}" } })`);
      const logIdx = wrapped !== -1 ? wrapped : manual;
      expect(logIdx).toBeGreaterThan(-1);

      // The 401 path must precede the run record — unauthorized hits aren't runs.
      expect(authIdx).toBeLessThan(logIdx);
    });
  }
});

describe("schedule maths — prevRun / period / grace", () => {
  // Wed 2026-12-09 12:00:00 UTC
  const wedNoon = new Date(Date.UTC(2026, 11, 9, 12, 0, 0));

  it("finds the previous fire for a daily job", () => {
    expect(prevRun("0 3 * * *", wedNoon)?.toISOString()).toBe("2026-12-09T03:00:00.000Z");
  });

  it("finds the previous fire for a step schedule", () => {
    expect(prevRun("*/15 6-9 * * 1-5", wedNoon)?.toISOString()).toBe("2026-12-09T09:45:00.000Z");
  });

  it("finds the previous fire for a weekly job across days", () => {
    // Monday 07:00 job, asked on Wednesday → last Monday.
    expect(prevRun("0 7 * * 1", wedNoon)?.toISOString()).toBe("2026-12-07T07:00:00.000Z");
  });

  it("finds the previous fire for a monthly job", () => {
    expect(prevRun("0 5 1 * *", wedNoon)?.toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  it("weekday-only jobs tolerate the weekend gap via the current period", () => {
    // Monday 05:00, just after the weekend, for a weekday-daily 04:00 job:
    const monMorning = new Date(Date.UTC(2026, 11, 7, 5, 0, 0));
    const period = currentPeriodMs("0 4 * * 1-5", monMorning);
    // Friday 04:00 → Monday 04:00 = 72h
    expect(period).toBe(72 * 60 * 60 * 1000);
  });

  it("grace is a quarter of the cadence, clamped to 15min–24h", () => {
    expect(graceMsFor(24 * 60 * 60 * 1000)).toBe(6 * 60 * 60 * 1000); // daily → 6h
    expect(graceMsFor(5 * 60 * 1000)).toBe(15 * 60 * 1000); // 5-min job → floor 15min
    expect(graceMsFor(31 * 24 * 60 * 60 * 1000)).toBe(24 * 60 * 60 * 1000); // monthly → cap 24h
    expect(graceMsFor(null)).toBe(24 * 60 * 60 * 1000);
  });
});

describe("job state derivation — controlled scenarios", () => {
  const daily = { schedule: "0 3 * * *" };
  const now = new Date(Date.UTC(2026, 11, 9, 12, 0, 0)); // Wed 12:00; daily fire was 03:00 (9h ago > 6h grace)

  it("controlled failing job → failed", () => {
    const s = deriveJobStatus(daily, {
      startedAt: new Date(Date.UTC(2026, 11, 9, 3, 0, 5)),
      finishedAt: new Date(Date.UTC(2026, 11, 9, 3, 0, 9)),
      success: false,
    }, now);
    expect(s.state).toBe("failed");
  });

  it("deliberately missed execution → overdue (last ran yesterday, today's fire passed grace)", () => {
    const s = deriveJobStatus(daily, {
      startedAt: new Date(Date.UTC(2026, 11, 8, 3, 0, 5)),
      finishedAt: new Date(Date.UTC(2026, 11, 8, 3, 0, 9)),
      success: true,
    }, now);
    expect(s.state).toBe("overdue");
    expect(s.missedFireAt?.toISOString()).toBe("2026-12-09T03:00:00.000Z");
  });

  it("within grace, yesterday's success is still ok", () => {
    const justAfterFire = new Date(Date.UTC(2026, 11, 9, 4, 0, 0)); // 1h after fire < 6h grace
    const s = deriveJobStatus(daily, {
      startedAt: new Date(Date.UTC(2026, 11, 8, 3, 0, 5)),
      finishedAt: new Date(Date.UTC(2026, 11, 8, 3, 0, 9)),
      success: true,
    }, justAfterFire);
    expect(s.state).toBe("ok");
  });

  it("scheduled but no record at all → never_ran (flagged once past grace)", () => {
    const s = deriveJobStatus(daily, null, now);
    expect(s.state).toBe("never_ran");
    expect(s.missedFireAt).not.toBeNull();
  });

  it("recent unfinished run → running; ancient unfinished run → interrupted", () => {
    const running = deriveJobStatus(daily, {
      startedAt: new Date(now.getTime() - 2 * 60 * 1000), finishedAt: null, success: null,
    }, now);
    expect(running.state).toBe("running");

    const interrupted = deriveJobStatus(daily, {
      startedAt: new Date(now.getTime() - 60 * 60 * 1000), finishedAt: null, success: null,
    }, now);
    expect(interrupted.state).toBe("interrupted");
  });

  it("successful on-time run → ok", () => {
    const s = deriveJobStatus(daily, {
      startedAt: new Date(Date.UTC(2026, 11, 9, 3, 0, 5)),
      finishedAt: new Date(Date.UTC(2026, 11, 9, 3, 1, 0)),
      success: true,
    }, now);
    expect(s.state).toBe("ok");
  });
});

describe("exceptions feed — grouping, stable ids, honest source health", () => {
  const now = new Date(Date.UTC(2026, 11, 9, 12, 0, 0));
  const entry = { path: "/api/cron/signals", name: "signals", jobName: "signals", schedule: "0 3 * * *" };

  function jobWith(state: "failed" | "ok", failures7d: number) {
    return {
      entry,
      label: "Signal detectors",
      status: { state } as ReturnType<typeof deriveJobStatus>,
      lastRunAt: new Date(Date.UTC(2026, 11, 9, 3, 0, 0)),
      failureAgg: failures7d > 0 ? {
        jobName: "signals",
        failures7d,
        firstFailureAt: new Date(Date.UTC(2026, 11, 7, 3, 0, 0)),
        lastFailureAt: new Date(Date.UTC(2026, 11, 9, 3, 0, 0)),
        lastErrorMessage: "boom",
      } : null,
    };
  }

  it("repeated failures stay ONE exception with a bumped count (stable id)", () => {
    const { exceptions } = collectCronExceptions([jobWith("failed", 4)], now);
    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].id).toBe("cron:signals:failed");
    expect(exceptions[0].count).toBe(4);
    expect(exceptions[0].status).toBe("open");
  });

  it("recovery flips the SAME id to recovered; a new failure would reopen it", () => {
    const recovered = collectCronExceptions([jobWith("ok", 2)], now);
    expect(recovered.exceptions).toHaveLength(1);
    expect(recovered.exceptions[0].id).toBe("cron:signals:failed"); // same identity
    expect(recovered.exceptions[0].status).toBe("recovered");

    const reopened = collectCronExceptions([jobWith("failed", 3)], now);
    expect(reopened.exceptions[0].id).toBe("cron:signals:failed");
    expect(reopened.exceptions[0].status).toBe("open");
  });

  it("source health is failed/degraded/healthy from live states, never from silence", () => {
    expect(collectCronExceptions([jobWith("failed", 1)], now).health.state).toBe("failed");
    expect(collectCronExceptions([jobWith("ok", 0)], now).health.state).toBe("healthy");
  });

  it("Sentry not configured → health not_configured, zero exceptions, no green", () => {
    const { exceptions, health } = collectSentryExceptions({ state: "not_configured", fetchedAt: null, issues: [] });
    expect(exceptions).toHaveLength(0);
    expect(health.state).toBe("not_configured");
    expect(health.detail).toMatch(/OFF, not clean/);
  });

  it("Sentry fetch error → health unknown (stale), never healthy", () => {
    const { health } = collectSentryExceptions({
      state: "error", fetchedAt: now, issues: [], error: "Sentry API responded 401 Unauthorized",
    });
    expect(health.state).toBe("unknown");
    expect(health.detail).toContain("401");
  });

  it("email failures become one grouped exception; zero failures → healthy", () => {
    const some = collectEmailExceptions({ total: 3, items: [{ reason: "bounced", errorAt: now }] }, now);
    expect(some.exceptions).toHaveLength(1);
    expect(some.exceptions[0].id).toBe("email:send-failures-24h");
    expect(some.exceptions[0].count).toBe(3);
    expect(collectEmailExceptions({ total: 0, items: [] }, now).exceptions).toHaveLength(0);
  });

  it("a silent WhatsApp watchdog reports stale, not healthy", () => {
    const { health } = collectWhatsAppExceptions([], { lastRunAt: null, stateKnown: false }, now);
    expect(health.state).toBe("stale");
    const fresh = collectWhatsAppExceptions([], { lastRunAt: new Date(now.getTime() - 60 * 60 * 1000), stateKnown: true }, now);
    expect(fresh.health.state).toBe("healthy");
  });

  it("sorts critical > error > warning, newest first within severity", () => {
    const sorted = sortExceptions([
      { id: "a", source: "cron", severity: "warning", title: "w", firstSeen: null, lastSeen: now, count: 1, status: "open", refs: [] },
      { id: "b", source: "sentry", severity: "critical", title: "c", firstSeen: null, lastSeen: now, count: 1, status: "open", refs: [] },
      { id: "c", source: "cron", severity: "error", title: "e", firstSeen: null, lastSeen: now, count: 1, status: "open", refs: [] },
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["b", "c", "a"]);
  });
});

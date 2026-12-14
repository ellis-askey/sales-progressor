import { commandDb } from "@/lib/command/prisma";
import { cronInfo, CRON_GROUP_ORDER, type CronGroup } from "@/lib/command/cron-info";
import { nextRun } from "@/lib/cron/next-run";
import { getCronRegistry, type CronRegistryEntry } from "@/lib/cron/registry";
import { deriveJobStatus, type DerivedJobStatus, type CronJobState } from "@/lib/cron/health";
import { getSentryIssues, isSentryReadConfigured } from "@/lib/command/sentry-read";
import { getUptimeStatus } from "@/lib/command/betterstack-read";
import {
  collectCronExceptions,
  collectSentryExceptions,
  collectEmailExceptions,
  collectWhatsAppExceptions,
  collectOutreachMailboxExceptions,
  collectUptimeExceptions,
  sortExceptions,
  type CronFailureAgg,
  type SourceHealth,
  type HealthState,
} from "@/lib/command/exceptions";
import InfoTip from "@/components/command/shared/InfoTip";
import { getRecentSendFailures, emailTypeLabel } from "@/lib/services/send-failures";
import ExceptionRecordCard, {
  type ExceptionRecordView,
  type ExceptionEventView,
} from "@/components/command/system/monitoring/ExceptionRecordCard";

// System workspace → Monitoring → Status view ("System status").
// Batch 1 (Business OS, T01/T03/T08): operational exceptions feed v1 + Sentry
// issue reads + exact scheduled-job identity (lib/cron/registry) + honest job
// states (ok / failed / overdue / never ran / running / interrupted / not
// scheduled) with grace periods derived from each job's own cadence.
// Read-only: no job behaviour, retries or side effects are touched.

function fmtTs(d: Date | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    timeZone: "Europe/London",
  });
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Turns a cron expression into something readable. Covers the shapes we use;
// falls back to the raw expression for anything unusual.
function cronToHuman(expr: string): string {
  const [min, hour, dom, mon, dow] = expr.trim().split(/\s+/);
  if (!min || !hour) return expr;
  const at = hour !== "*" && min !== "*" ? `${hour.padStart(2, "0")}:${min.padStart(2, "0")}` : null;
  if (hour === "*") return min === "0" ? "Every hour" : `Every hour at :${min}`;
  if (dom === "*" && mon === "*") {
    if (dow === "*") return `Daily ${at} UTC`;
    if (dow.includes("-")) {
      const [a, b] = dow.split("-").map((n) => DOW[Number(n)] ?? n);
      return `${a}–${b} ${at} UTC`;
    }
    const day = DOW[Number(dow)] ?? dow;
    return `${day} ${at} UTC`;
  }
  return expr;
}

function duration(start: Date, end: Date | null): string {
  if (!end) return "running…";
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms / 60_000)}m`;
}

const STATE_BADGE: Record<CronJobState, { label: string; cls: string }> = {
  ok:            { label: "ok",            cls: "bg-emerald-950 text-emerald-400 border border-emerald-900" },
  failed:        { label: "failed",        cls: "bg-red-950 text-red-400 border border-red-900" },
  overdue:       { label: "overdue",       cls: "bg-red-950 text-red-400 border border-red-900" },
  never_ran:     { label: "never ran",     cls: "bg-amber-950 text-amber-400 border border-amber-900" },
  running:       { label: "running",       cls: "bg-sky-950 text-sky-400 border border-sky-900" },
  interrupted:   { label: "interrupted",   cls: "bg-amber-950 text-amber-400 border border-amber-900" },
  not_scheduled: { label: "not scheduled", cls: "bg-neutral-800 text-neutral-500" },
  not_logged:    { label: "not logged",    cls: "bg-neutral-800 text-neutral-500" },
};

const HEALTH_CHIP: Record<HealthState, string> = {
  healthy:        "bg-emerald-950 text-emerald-400 border-emerald-900",
  degraded:       "bg-amber-950 text-amber-400 border-amber-900",
  failed:         "bg-red-950 text-red-400 border-red-900",
  stale:          "bg-amber-950 text-amber-400 border-amber-900",
  unknown:        "bg-neutral-800 text-neutral-400 border-neutral-700",
  not_configured: "bg-neutral-900 text-neutral-500 border-neutral-700 border-dashed",
};

const HEALTH_LABEL: Record<HealthState, string> = {
  healthy: "healthy",
  degraded: "degraded",
  failed: "failed",
  stale: "stale",
  unknown: "unknown",
  not_configured: "not configured",
};

const SEVERITY_DOT: Record<string, string> = {
  critical: "bg-red-500",
  error: "bg-red-400",
  warning: "bg-amber-400",
};

export async function StatusView() {
  const now = new Date();
  const since7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  // Latest-run lookback must exceed the monthly jobs' period, or a healthy
  // monthly job reads as "never ran" most of the month.
  const since60 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const registry = getCronRegistry();

  const [latestRuns, failureAggs, lastErrors, recentRuns, deployments, sendFailures, whatsAppErrorNumbers, sentry, outreachConn, outreachUnmatched, uptime] =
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
      commandDb.jobRun.findMany({
        where: { startedAt: { gte: since7 } },
        orderBy: { startedAt: "desc" },
        take: 50,
      }),
      commandDb.deployment.findMany({ orderBy: { deployedAt: "desc" }, take: 10 }),
      getRecentSendFailures(new Date(), 24, commandDb),
      commandDb.whatsAppBusinessNumber.findMany({
        where: { status: "error" },
        select: { phoneNumberId: true, displayPhone: true, lastError: true, updatedAt: true },
      }),
      getSentryIssues({ statsPeriod: "7d", limit: 25 }),
      // Migration-resilient (the /command/mcp `safe()` precedent): until the
      // Batch 2B migration reaches this environment, these columns/tables —
      // or even the CLIENT PROPERTY on an older generated client — may not
      // exist. Promise.resolve().then(...) defers the property access into the
      // chain so a synchronous throw also lands in .catch; Monitoring renders
      // "not configured", never a crash.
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

  // Exact identity: registry jobName ↔ JobRun.jobName. No substring matching.
  const jobs = registry.map((entry: CronRegistryEntry) => {
    const info = cronInfo(entry.name);
    const last = latestByJob.get(entry.jobName) ?? null;
    const status: DerivedJobStatus = deriveJobStatus(
      entry,
      last ? { startedAt: last.startedAt, finishedAt: last.finishedAt, success: last.success } : null,
      now,
    );
    return {
      entry,
      info,
      label: info.label,
      status,
      lastRunAt: last?.startedAt ?? null,
      failureAgg: aggByJob.get(entry.jobName) ?? null,
      nextRunAt: entry.schedule ? nextRun(entry.schedule, now) : null,
    };
  });

  // Operational exceptions feed v1 — collectors are pure; data fetched above.
  const cron = collectCronExceptions(jobs, now);
  const sentryCol = collectSentryExceptions(sentry);
  const email = collectEmailExceptions(sendFailures, now);
  const watchdogJob = jobs.find((j) => j.entry.name === "whatsapp-cloud-health");
  const whatsapp = collectWhatsAppExceptions(
    whatsAppErrorNumbers,
    { lastRunAt: watchdogJob?.lastRunAt ?? null, stateKnown: Boolean(watchdogJob?.lastRunAt) },
    now,
  );
  const outreachMailbox = collectOutreachMailboxExceptions(outreachConn, outreachUnmatched, now);
  const uptimeCol = collectUptimeExceptions(uptime, now);

  const openExceptions = sortExceptions(
    [...uptimeCol.exceptions, ...cron.exceptions, ...sentryCol.exceptions, ...email.exceptions, ...whatsapp.exceptions, ...outreachMailbox.exceptions].filter(
      (e) => e.status === "open",
    ),
  );
  const recoveredExceptions = sortExceptions(
    [...cron.exceptions].filter((e) => e.status === "recovered"),
  );
  const sourceHealths: SourceHealth[] = [uptimeCol.health, cron.health, sentryCol.health, email.health, whatsapp.health, outreachMailbox.health];

  // ── Persistent exception records (Batch 8D) ────────────────────────────────
  // The feed renders FROM the reconciled OperationalExceptionRecord rows (the
  // /api/cron/exceptions-reconcile job writes them every 5 minutes — a page
  // render never writes). Migration-resilient (the `safe()` precedent): until
  // the 20261214110000 migration reaches this environment the tables may not
  // exist, so these reads degrade to null and the live-only rendering below
  // takes over — never a crash.
  const ACTIVE_RECORD_STATUSES = ["open", "acknowledged", "investigating"];
  const [activeRecordsRaw, historyRecordsRaw] = await Promise.all([
    Promise.resolve()
      .then(() =>
        commandDb.operationalExceptionRecord.findMany({
          where: { status: { in: ACTIVE_RECORD_STATUSES } },
          include: { events: { orderBy: { at: "desc" as const }, take: 10 } },
        }),
      )
      .catch(() => null),
    Promise.resolve()
      .then(() =>
        commandDb.operationalExceptionRecord.findMany({
          where: { status: { in: ["recovered", "resolved"] } },
          include: { events: { orderBy: { at: "desc" as const }, take: 10 } },
          orderBy: { updatedAt: "desc" as const },
          take: 20,
        }),
      )
      .catch(() => null),
  ]);
  const ledgerAvailable = activeRecordsRaw !== null && historyRecordsRaw !== null;

  // Severity first, then lifecycle status (open before acknowledged before
  // investigating), then recency — per the founder's sort decision.
  const SEV_ORDER: Record<string, number> = { critical: 0, error: 1, warning: 2 };
  const STATUS_SORT: Record<string, number> = { open: 0, acknowledged: 1, investigating: 2 };
  const activeRecords = (activeRecordsRaw ?? []).slice().sort((a, b) => {
    const s = (SEV_ORDER[a.lastSeverity] ?? 3) - (SEV_ORDER[b.lastSeverity] ?? 3);
    if (s !== 0) return s;
    const st = (STATUS_SORT[a.status] ?? 9) - (STATUS_SORT[b.status] ?? 9);
    if (st !== 0) return st;
    return b.lastSeenAt.getTime() - a.lastSeenAt.getTime();
  });
  const historyRecords = historyRecordsRaw ?? [];

  // Resolve actor names for acknowledgement/resolution and the event history.
  const actorIds = new Set<string>();
  for (const r of [...activeRecords, ...historyRecords]) {
    if (r.acknowledgedById) actorIds.add(r.acknowledgedById);
    if (r.resolvedById) actorIds.add(r.resolvedById);
    for (const ev of r.events) if (ev.actorUserId) actorIds.add(ev.actorUserId);
  }
  const actors = actorIds.size
    ? await commandDb.user.findMany({ where: { id: { in: [...actorIds] } }, select: { id: true, name: true } })
    : [];
  const actorName = new Map(actors.map((u) => [u.id, u.name ?? "Unknown user"]));

  type RecordWithEvents = (typeof activeRecords)[number];
  function toRecordView(r: RecordWithEvents): ExceptionRecordView {
    const refsRaw = (r.diagnosticRefs as { refs?: Array<{ label?: unknown; href?: unknown; hint?: unknown }>; affected?: unknown } | null) ?? null;
    const refs = Array.isArray(refsRaw?.refs)
      ? refsRaw.refs
          .filter((x) => typeof x?.label === "string")
          .map((x) => ({
            label: x.label as string,
            ...(typeof x.href === "string" ? { href: x.href } : {}),
            ...(typeof x.hint === "string" ? { hint: x.hint } : {}),
          }))
      : [];
    const events: ExceptionEventView[] = r.events.map((ev) => ({
      kind: ev.kind,
      note: ev.note,
      at: fmtTs(ev.at),
      actor: ev.actorUserId ? actorName.get(ev.actorUserId) ?? "Unknown user" : null,
    }));
    // The copy-diagnostics payload: the record + its recent events, with ISO
    // timestamps and the whitelisted refs — enough to investigate from the
    // authoritative sources without pasting screenshots around.
    const diagnosticsJson = JSON.stringify(
      {
        exceptionKey: r.exceptionKey,
        status: r.status,
        severity: r.lastSeverity,
        source: r.source,
        title: r.lastTitle,
        detail: r.lastDetail,
        affected: typeof refsRaw?.affected === "string" ? refsRaw.affected : null,
        occurrenceCount: r.occurrenceCount,
        reopenCount: r.reopenCount,
        firstSeenAt: r.firstSeenAt.toISOString(),
        lastSeenAt: r.lastSeenAt.toISOString(),
        acknowledgedAt: r.acknowledgedAt?.toISOString() ?? null,
        resolvedAt: r.resolvedAt?.toISOString() ?? null,
        resolutionNote: r.resolutionNote,
        refs,
        events: r.events.map((ev) => ({
          kind: ev.kind,
          note: ev.note,
          at: ev.at.toISOString(),
          actorUserId: ev.actorUserId,
        })),
      },
      null,
      2,
    );
    return {
      id: r.id,
      exceptionKey: r.exceptionKey,
      status: r.status as ExceptionRecordView["status"],
      severity: r.lastSeverity,
      source: r.source,
      title: r.lastTitle,
      detail: r.lastDetail,
      affected: typeof refsRaw?.affected === "string" ? refsRaw.affected : null,
      occurrenceCount: r.occurrenceCount,
      reopenCount: r.reopenCount,
      firstSeen: fmtTs(r.firstSeenAt),
      lastSeen: fmtTs(r.lastSeenAt),
      acknowledgedBy: r.acknowledgedById ? actorName.get(r.acknowledgedById) ?? "Unknown user" : null,
      resolvedBy: r.resolvedById ? actorName.get(r.resolvedById) ?? "Unknown user" : null,
      resolvedAt: r.resolvedAt ? fmtTs(r.resolvedAt) : null,
      resolutionNote: r.resolutionNote,
      refs,
      events,
      diagnosticsJson,
    };
  }
  const activeRecordViews = activeRecords.map(toRecordView);
  const historyRecordViews = historyRecords.map(toRecordView);

  // Live findings the reconciler hasn't persisted yet (new since its last run,
  // or a recurrence of a resolved/recovered record awaiting its reopen).
  const activeKeys = new Set(activeRecords.map((r) => r.exceptionKey));
  const notYetRecorded = ledgerAvailable ? openExceptions.filter((e) => !activeKeys.has(e.id)) : [];

  const notProd = process.env.VERCEL_ENV !== "production";
  const failingNow = jobs.filter((j) => j.status.state === "failed").length;
  const overdueNow = jobs.filter((j) => j.status.state === "overdue").length;

  // Group jobs by category, preserving the defined group order.
  const byGroup = new Map<CronGroup, typeof jobs>();
  for (const g of CRON_GROUP_ORDER) byGroup.set(g, []);
  for (const j of jobs) {
    const arr = byGroup.get(j.info.group) ?? [];
    arr.push(j);
    byGroup.set(j.info.group, arr);
  }
  for (const [g, arr] of byGroup) byGroup.set(g, arr.sort((a, b) => a.label.localeCompare(b.label)));

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-neutral-400">
          The {jobs.filter((j) => j.entry.schedule).length} scheduled background jobs (+
          {jobs.filter((j) => !j.entry.schedule).length} on-demand), what each does, when it last ran, and
          anything that currently needs attention.
        </p>
        {notProd && (
          <p className="text-[12px] text-amber-400/80 mt-1">
            This is not the production environment — scheduled jobs fire on production, so run records and
            overdue states here reflect this environment&rsquo;s database, not the live schedule.
          </p>
        )}
      </div>

      {/* ───────────────── Operational exceptions (feed v1) ───────────────── */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">
          Operational exceptions
        </h2>

        {/* Source health strip — every source states its own health; absence of
            exceptions from an unreadable source is never shown as healthy. */}
        <div className="flex flex-wrap gap-2 mb-3">
          {sourceHealths.map((h) => (
            <div
              key={h.source}
              className={`px-3 py-1.5 rounded-lg border text-[11px] ${HEALTH_CHIP[h.state]}`}
              title={h.detail}
            >
              <span className="font-medium">{h.source}</span>
              <span className="mx-1.5 opacity-50">·</span>
              <span>{HEALTH_LABEL[h.state]}</span>
              <span className="ml-1.5 opacity-60">
                {h.checkedAt ? `checked ${fmtTs(h.checkedAt)}` : "never checked"}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-neutral-600 mb-3">
          {sourceHealths.map((h) => `${h.source}: ${h.detail}`).join(" · ")}
        </p>

        {ledgerAvailable && activeRecordViews.length === 0 && notYetRecorded.length === 0 ? (
          <div className="border border-neutral-800 rounded-xl bg-neutral-900 px-5 py-4">
            <p className="text-sm text-neutral-400">
              No open operational exceptions from the sources that could be read.
            </p>
            <p className="text-[11px] text-neutral-600 mt-0.5">
              Sources marked “not configured”, “unknown” or “stale” above are not being monitored — that is
              not the same as healthy.
            </p>
          </div>
        ) : null}

        {/* Persistent lifecycle records (Batch 8D) — the feed is rendered FROM
            the reconciled records, with acknowledge/investigate/note/resolve
            controls. The reconcile cron writes; this render only reads. */}
        {ledgerAvailable && activeRecordViews.length > 0 && (
          <div className="border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800">
            {activeRecordViews.map((r) => (
              <ExceptionRecordCard key={r.id} record={r} />
            ))}
          </div>
        )}

        {/* Live findings the reconciler hasn't persisted yet. When the ledger
            is unavailable (migration not applied here) this is the WHOLE live
            list, exactly as before. */}
        {(ledgerAvailable ? notYetRecorded : openExceptions).length > 0 && (
          <div className={`border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800 ${ledgerAvailable && activeRecordViews.length > 0 ? "mt-2" : ""}`}>
            {(ledgerAvailable ? notYetRecorded : openExceptions).map((e) => (
              <div key={e.id} className="px-5 py-3 flex items-start gap-3">
                <span className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${SEVERITY_DOT[e.severity]}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-neutral-200">
                    {e.title}
                    {ledgerAvailable && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-950 text-amber-400 border border-amber-900 whitespace-nowrap">
                        not yet recorded — next reconcile run
                      </span>
                    )}
                  </p>
                  {e.detail && <p className="text-[11px] text-neutral-500 mt-0.5 break-words">{e.detail}</p>}
                  <p className="text-[10px] text-neutral-600 mt-1">
                    <span className="font-mono">{e.id}</span>
                    {e.affected ? ` · ${e.affected}` : ""}
                    {` · ${e.count}× `}
                    {e.firstSeen ? ` · first ${fmtTs(e.firstSeen)}` : ""}
                    {e.lastSeen ? ` · last ${fmtTs(e.lastSeen)}` : ""}
                  </p>
                  {e.refs.length > 0 && (
                    <p className="text-[10px] mt-1">
                      {e.refs.map((r, i) =>
                        r.href ? (
                          <a
                            key={i}
                            href={r.href}
                            target={r.href.startsWith("http") ? "_blank" : undefined}
                            rel="noreferrer"
                            className="text-sky-400 hover:text-sky-300 underline decoration-sky-800 mr-3"
                          >
                            {r.label} ↗
                          </a>
                        ) : (
                          <span key={i} className="text-neutral-500 font-mono mr-3" title={r.hint}>
                            {r.label}
                          </span>
                        ),
                      )}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {!ledgerAvailable && (
          <p className="text-[11px] text-neutral-600 mt-2">
            The persistent exception ledger isn&rsquo;t in this environment yet (migration
            20261214110000 not applied) — the list above is live-only, with no acknowledge/resolve
            history.
          </p>
        )}

        {/* Recovered + resolved history — persisted records, collapsed. */}
        {ledgerAvailable && historyRecordViews.length > 0 && (
          <details className="mt-2">
            <summary className="text-[11px] text-neutral-500 cursor-pointer hover:text-neutral-300 select-none">
              Recovered and resolved — recent {historyRecordViews.length}
            </summary>
            <div className="mt-2 border border-neutral-800/60 rounded-xl bg-neutral-950/40 overflow-hidden divide-y divide-neutral-800/60">
              {historyRecordViews.map((r) => (
                <ExceptionRecordCard key={r.id} record={r} />
              ))}
            </div>
          </details>
        )}

        {/* Live cron recovered-this-week strip — only when the ledger can't
            hold the history in this environment (unchanged legacy behaviour). */}
        {!ledgerAvailable && recoveredExceptions.length > 0 && (
          <div className="mt-2 border border-neutral-800/60 rounded-xl bg-neutral-950/40 overflow-hidden divide-y divide-neutral-800/60">
            {recoveredExceptions.map((e) => (
              <div key={`rec:${e.id}`} className="px-5 py-2 flex items-start gap-3 opacity-70">
                <span className="w-2 h-2 rounded-full shrink-0 mt-1.5 bg-neutral-600" />
                <p className="text-[11px] text-neutral-500 flex-1 min-w-0">
                  {e.title}
                  {e.lastSeen ? ` · last failure ${fmtTs(e.lastSeen)}` : ""}
                  <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-500">recovered</span>
                </p>
              </div>
            ))}
          </div>
        )}

        {!isSentryReadConfigured() && (
          <p className="text-[11px] text-neutral-600 mt-2">
            To light up Sentry here: set <span className="font-mono">SENTRY_READ_TOKEN</span> (the dedicated
            read-only integration token — never the deploy token), <span className="font-mono">SENTRY_ORG</span> and{" "}
            <span className="font-mono">SENTRY_PROJECT</span>.
          </p>
        )}
      </section>

      {/* Client email delivery — genuine send failures in the last 24h. */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">
          Client email delivery — last 24h
        </h2>
        {sendFailures.total === 0 ? (
          <div className="border border-emerald-900 rounded-xl bg-emerald-950/20 px-5 py-4">
            <p className="text-sm text-emerald-400/90">All client emails sent cleanly in the last 24h.</p>
          </div>
        ) : (
          <div className="border border-red-900 rounded-xl bg-red-950/30 overflow-hidden">
            <div className="px-5 py-3 border-b border-red-900/60">
              <p className="text-sm font-medium text-red-400">
                {sendFailures.total} client email{sendFailures.total > 1 ? "s" : ""} failed to send
              </p>
              <p className="text-[11px] text-neutral-500 mt-0.5">
                These recipients did not receive that email. Dead-round skips and manual cancellations are excluded.
              </p>
            </div>
            <ul className="divide-y divide-red-900/40">
              {sendFailures.items.map((f, i) => (
                <li key={i} className="px-5 py-2.5 flex items-start gap-3">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-800 text-neutral-300 shrink-0 mt-0.5">
                    {emailTypeLabel(f.emailType)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-neutral-200 truncate">
                      {f.propertyAddress ?? f.recipientEmail}
                      {f.owner && <span className="text-neutral-500"> · {f.owner}</span>}
                    </p>
                    <p className="text-[10px] text-red-400/80 truncate mt-0.5">{f.reason}</p>
                  </div>
                  <span className="text-[10px] text-neutral-600 shrink-0 whitespace-nowrap">{fmtTs(f.errorAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Scheduled jobs, grouped — exact identity, honest states */}
      <div>
        <p className="text-[12px] text-neutral-600">
          {failingNow > 0 || overdueNow > 0 ? (
            <span className="text-red-400">
              {failingNow > 0 ? `${failingNow} job${failingNow > 1 ? "s" : ""} failing` : ""}
              {failingNow > 0 && overdueNow > 0 ? " · " : ""}
              {overdueNow > 0 ? `${overdueNow} job${overdueNow > 1 ? "s" : ""} overdue` : ""}
              .{" "}
            </span>
          ) : (
            <span className="text-emerald-400/80">All scheduled jobs on time and succeeding. </span>
          )}
          Every job is matched to its run records by exact name; overdue means a scheduled fire passed its
          grace period (¼ of the job&rsquo;s own cadence, 15&nbsp;min–24&nbsp;h) with no run.
        </p>
      </div>

      {CRON_GROUP_ORDER.map((group) => {
        const groupJobs = byGroup.get(group) ?? [];
        if (groupJobs.length === 0) return null;
        return (
          <section key={group}>
            <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">{group}</h2>
            <div className="overflow-x-auto border border-neutral-800 rounded-xl bg-neutral-900">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="bg-neutral-950/60">
                    <th className="text-left px-5 py-2.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">Job</th>
                    <th className="text-left px-4 py-2.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">Schedule</th>
                    <th className="text-center px-4 py-2.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">Status</th>
                    <th className="text-right px-4 py-2.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">Last run</th>
                    <th className="text-right px-4 py-2.5 text-[10px] font-mono uppercase tracking-wider text-neutral-500">Next run</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                  {groupJobs.map((j) => {
                    const badge = STATE_BADGE[j.status.state];
                    return (
                      <tr key={j.entry.name} className="hover:bg-neutral-950/40 transition-colors align-top">
                        <td className="px-5 py-3">
                          <div className="text-xs text-neutral-200 font-medium">{j.label}</div>
                          {j.info.desc && (
                            <div className="text-[11px] text-neutral-500 mt-0.5 max-w-md leading-relaxed">{j.info.desc}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-neutral-400 whitespace-nowrap">
                          {j.entry.schedule ? cronToHuman(j.entry.schedule) : <span className="text-neutral-600">on demand</span>}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${badge.cls}`}>
                            {badge.label}
                            {j.status.state === "not_scheduled" && (
                              <span className="ml-1 inline-block align-middle">
                                <InfoTip label="Not scheduled">
                                  This route exists and is callable on demand, but it is intentionally not in the
                                  deployment schedule — so it is never counted as overdue or failed for not running.
                                </InfoTip>
                              </span>
                            )}
                            {j.status.state === "never_ran" && (
                              <span className="ml-1 inline-block align-middle">
                                <InfoTip label="Never ran">
                                  No run record exists for this job{j.status.missedFireAt ? " although its schedule has already passed — it may not be executing" : " yet"}.
                                </InfoTip>
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-neutral-400 whitespace-nowrap">
                          {j.lastRunAt ? fmtTs(j.lastRunAt) : <span className="text-neutral-600">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-neutral-500 whitespace-nowrap">{fmtTs(j.nextRunAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      {/* Recent individual runs */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-4">
          Recent runs — last 50
        </h2>
        {recentRuns.length === 0 ? (
          <p className="text-sm text-neutral-600">No runs recorded in the last 7 days.</p>
        ) : (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden divide-y divide-neutral-800">
            {recentRuns.map((r) => (
              <div key={r.id} className="px-4 py-3 flex items-start gap-3">
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 mt-0.5 ${
                  r.success === null ? "bg-neutral-800 text-neutral-500" :
                  r.success ? "bg-emerald-950 text-emerald-400 border border-emerald-900" : "bg-red-950 text-red-400 border border-red-900"
                }`}>
                  {r.success === null ? "?" : r.success ? "ok" : "fail"}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-mono text-neutral-300">{r.jobName}</p>
                  {r.errorMessage && (
                    <p className="text-[10px] text-red-400 truncate mt-0.5">{r.errorMessage}</p>
                  )}
                  {r.rowsWritten != null && (
                    <p className="text-[10px] text-neutral-600 mt-0.5">{r.rowsWritten} rows</p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[10px] text-neutral-500 whitespace-nowrap">{fmtTs(r.startedAt)}</p>
                  <p className="text-[10px] text-neutral-600">{duration(r.startedAt, r.finishedAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Deployment history */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-4">
          Deployment history — last 10
        </h2>
        {deployments.length === 0 ? (
          <p className="text-sm text-neutral-600">No deployments yet. Configure the Vercel webhook to start tracking.</p>
        ) : (
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden divide-y divide-neutral-800">
            {deployments.map((d) => (
              <div key={d.id} className="px-5 py-3.5 flex items-start gap-3">
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-neutral-800 text-neutral-300 shrink-0 mt-0.5">
                  {d.environment}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-mono text-neutral-300">{d.version}</p>
                  {d.releaseNotes && (
                    <p className="text-[10px] text-neutral-500 truncate mt-0.5">{d.releaseNotes}</p>
                  )}
                  <p className="text-[10px] text-neutral-600 mt-0.5 capitalize">
                    {d.triggerType}{d.triggeredBy ? ` · ${d.triggeredBy}` : ""}
                  </p>
                </div>
                <span className="text-[10px] text-neutral-500 shrink-0 whitespace-nowrap">{fmtTs(d.deployedAt)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

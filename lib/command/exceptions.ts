// Operational exceptions feed v1 (Business OS Batch 1, T03/T04/T08).
//
// A reusable shape for "something operational needs attention", designed so
// later integrations (Vercel usage, Supabase health, uptime monitors, Stripe
// webhook failures, Graph sync, MCP) plug in as further collectors rather
// than new dashboards. Pure functions over data the caller fetched — nothing
// here performs I/O, so every grouping/severity rule is unit-testable.
//
// Honesty rules encoded here (founder-mandated):
// - Every SOURCE reports its own health including "unknown" and
//   "not_configured" — the absence of reported exceptions from a source that
//   couldn't be read is NEVER shown as healthy.
// - Exceptions have stable ids: a recurring failure updates one entry's
//   count/lastSeen instead of spawning duplicates, and a recovered-then-
//   failing-again id naturally reopens (status is computed from live facts).
// - v1 statuses are computed (open / recovered). Persistent acknowledgement
//   history needs a table (migration) — deliberately deferred; the shape
//   already carries `status` so the field doesn't change when that lands.

import type { CronRegistryEntry } from "@/lib/cron/registry";
import type { DerivedJobStatus } from "@/lib/cron/health";
import type { SentryIssuesResult } from "@/lib/command/sentry-read";

export type HealthState = "healthy" | "degraded" | "failed" | "stale" | "unknown" | "not_configured";

export type SourceHealth = {
  source: string;        // e.g. "Scheduled jobs"
  state: HealthState;
  detail: string;        // one plain-English sentence
  checkedAt: Date | null; // when the underlying data was evaluated (freshness)
};

export type ExceptionSeverity = "critical" | "error" | "warning";
export type ExceptionStatus = "open" | "recovered";

export type OperationalException = {
  /** Stable identity — same underlying problem always maps to the same id. */
  id: string;
  source: "cron" | "sentry" | "email" | "whatsapp" | "uptime";
  severity: ExceptionSeverity;
  title: string;
  detail?: string;
  /** What's affected in founder terms (feature/account), when safely known. */
  affected?: string;
  firstSeen: Date | null;
  lastSeen: Date | null;
  count: number;
  status: ExceptionStatus;
  /** Diagnostic references for Claude Code / the founder: links or lookups. */
  refs: Array<{ label: string; href?: string; hint?: string }>;
};

const SEVERITY_ORDER: Record<ExceptionSeverity, number> = { critical: 0, error: 1, warning: 2 };

export function sortExceptions(list: OperationalException[]): OperationalException[] {
  return [...list].sort((a, b) => {
    const s = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (s !== 0) return s;
    return (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0);
  });
}

// ---------------------------------------------------------------------------
// Scheduled jobs
// ---------------------------------------------------------------------------

export type CronFailureAgg = {
  jobName: string;
  failures7d: number;
  firstFailureAt: Date | null;
  lastFailureAt: Date | null;
  lastErrorMessage: string | null;
};

export function collectCronExceptions(
  jobs: Array<{
    entry: CronRegistryEntry;
    label: string;
    status: DerivedJobStatus;
    lastRunAt: Date | null;
    failureAgg: CronFailureAgg | null;
  }>,
  now: Date,
): { exceptions: OperationalException[]; health: SourceHealth } {
  const exceptions: OperationalException[] = [];
  let failed = 0;
  let overdue = 0;

  for (const j of jobs) {
    const refHint = `JobRun.jobName = "${j.entry.jobName}" · route ${j.entry.path}`;
    const baseRefs = [{ label: j.entry.jobName, hint: refHint }];

    if (j.status.state === "failed") {
      failed++;
      exceptions.push({
        id: `cron:${j.entry.name}:failed`,
        source: "cron",
        severity: "error",
        title: `${j.label} failed on its last run`,
        detail: j.failureAgg?.lastErrorMessage ?? undefined,
        affected: j.label,
        firstSeen: j.failureAgg?.firstFailureAt ?? j.lastRunAt,
        lastSeen: j.failureAgg?.lastFailureAt ?? j.lastRunAt,
        count: Math.max(1, j.failureAgg?.failures7d ?? 1),
        status: "open",
        refs: baseRefs,
      });
    } else if (j.status.state === "overdue" || (j.status.state === "never_ran" && j.status.missedFireAt)) {
      overdue++;
      exceptions.push({
        id: `cron:${j.entry.name}:overdue`,
        source: "cron",
        severity: "error",
        title:
          j.status.state === "never_ran"
            ? `${j.label} has never recorded a run`
            : `${j.label} stopped running`,
        detail: j.status.missedFireAt
          ? `Expected around ${j.status.missedFireAt.toISOString().slice(0, 16).replace("T", " ")} UTC; no run since${j.lastRunAt ? ` ${j.lastRunAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : " ever"}.`
          : undefined,
        affected: j.label,
        firstSeen: j.status.missedFireAt ?? null,
        lastSeen: now,
        count: 1,
        status: "open",
        refs: baseRefs,
      });
    } else if (j.status.state === "interrupted") {
      failed++;
      exceptions.push({
        id: `cron:${j.entry.name}:interrupted`,
        source: "cron",
        severity: "warning",
        title: `${j.label} started but never finished`,
        detail: "The run began and recorded no completion — likely killed or lost its connection.",
        affected: j.label,
        firstSeen: j.lastRunAt,
        lastSeen: j.lastRunAt,
        count: 1,
        status: "open",
        refs: baseRefs,
      });
    } else if (j.failureAgg && j.failureAgg.failures7d > 0 && j.status.state === "ok") {
      // Recovered: failures this week but the latest run succeeded. Visible
      // (history preserved) without being treated as live.
      exceptions.push({
        id: `cron:${j.entry.name}:failed`,
        source: "cron",
        severity: "warning",
        title: `${j.label} failed ${j.failureAgg.failures7d}× this week, now recovered`,
        detail: j.failureAgg.lastErrorMessage ?? undefined,
        affected: j.label,
        firstSeen: j.failureAgg.firstFailureAt,
        lastSeen: j.failureAgg.lastFailureAt,
        count: j.failureAgg.failures7d,
        status: "recovered",
        refs: baseRefs,
      });
    }
  }

  const health: SourceHealth = {
    source: "Scheduled jobs",
    checkedAt: now,
    state: failed > 0 ? "failed" : overdue > 0 ? "degraded" : "healthy",
    detail:
      failed > 0
        ? `${failed} job${failed > 1 ? "s" : ""} failing or interrupted`
        : overdue > 0
          ? `${overdue} job${overdue > 1 ? "s" : ""} overdue or never ran`
          : "All scheduled jobs ran on time and succeeded",
  };
  return { exceptions, health };
}

// ---------------------------------------------------------------------------
// Sentry
// ---------------------------------------------------------------------------

function sentrySeverity(level: string): ExceptionSeverity {
  if (level === "fatal") return "critical";
  if (level === "warning" || level === "info") return "warning";
  return "error";
}

export function collectSentryExceptions(result: SentryIssuesResult): {
  exceptions: OperationalException[];
  health: SourceHealth;
} {
  if (result.state === "not_configured") {
    return {
      exceptions: [],
      health: {
        source: "Sentry",
        state: "not_configured",
        detail: "No read token configured (SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT) — error visibility is OFF, not clean.",
        checkedAt: null,
      },
    };
  }
  if (result.state === "error") {
    return {
      exceptions: [],
      health: {
        source: "Sentry",
        state: "unknown",
        detail: `Could not read Sentry: ${result.error}. Issue list unavailable — not necessarily clean.`,
        checkedAt: result.fetchedAt,
      },
    };
  }
  const exceptions: OperationalException[] = result.issues.map((i) => ({
    id: `sentry:${i.shortId}`,
    source: "sentry",
    severity: sentrySeverity(i.level),
    title: i.title,
    detail: i.culprit ?? undefined,
    affected: i.userCount > 0 ? `${i.userCount} user${i.userCount > 1 ? "s" : ""} affected` : undefined,
    firstSeen: i.firstSeen ? new Date(i.firstSeen) : null,
    lastSeen: i.lastSeen ? new Date(i.lastSeen) : null,
    count: i.count,
    status: "open",
    refs: [{ label: i.shortId, href: i.permalink, hint: `Sentry issue ${i.shortId}` }],
  }));
  return {
    exceptions,
    health: {
      source: "Sentry",
      state: "healthy", // the INTEGRATION is healthy; issues are listed separately
      detail:
        exceptions.length === 0
          ? "Connected; no unresolved issues in the window"
          : `Connected; ${exceptions.length} unresolved issue${exceptions.length > 1 ? "s" : ""}`,
      checkedAt: result.fetchedAt,
    },
  };
}

// ---------------------------------------------------------------------------
// Client email delivery (SendGrid operational sends)
// ---------------------------------------------------------------------------

export function collectEmailExceptions(sendFailures: {
  total: number;
  items: Array<{ reason: string; errorAt: Date }>;
}, now: Date): { exceptions: OperationalException[]; health: SourceHealth } {
  const exceptions: OperationalException[] =
    sendFailures.total > 0
      ? [
          {
            id: "email:send-failures-24h",
            source: "email",
            severity: "error",
            title: `${sendFailures.total} client email${sendFailures.total > 1 ? "s" : ""} failed to send in the last 24h`,
            detail: "Details in the Client email delivery section below.",
            affected: "Client/operational email",
            firstSeen: sendFailures.items.at(-1)?.errorAt ?? null,
            lastSeen: sendFailures.items[0]?.errorAt ?? null,
            count: sendFailures.total,
            status: "open",
            refs: [{ label: "OutboundEmailQueue failures", hint: "lib/services/send-failures.ts (24h window)" }],
          },
        ]
      : [];
  return {
    exceptions,
    health: {
      source: "Client email",
      state: sendFailures.total > 0 ? "degraded" : "healthy",
      detail:
        sendFailures.total > 0
          ? `${sendFailures.total} genuine send failure${sendFailures.total > 1 ? "s" : ""} in 24h`
          : "No genuine send failures in 24h",
      checkedAt: now,
    },
  };
}

// ---------------------------------------------------------------------------
// Uptime (Batch 4A — Better Stack monitors + incidents)
// ---------------------------------------------------------------------------

import type { UptimeResult } from "@/lib/command/betterstack-read";

const MONITOR_STALE_MS = 10 * 60 * 1000; // 3-min checks → >10 min silent = stale

export function collectUptimeExceptions(result: UptimeResult, now: Date): {
  exceptions: OperationalException[];
  health: SourceHealth;
} {
  if (result.state === "not_configured") {
    return {
      exceptions: [],
      health: {
        source: "Uptime",
        state: "not_configured",
        detail: "No Better Stack token in this environment (production-only credential) — external availability is not being read here.",
        checkedAt: null,
      },
    };
  }
  if (result.state === "error") {
    return {
      exceptions: [],
      health: {
        source: "Uptime",
        state: "unknown",
        detail: `Could not read Better Stack: ${result.error}. Monitor state unavailable — NOT proof of availability.`,
        checkedAt: result.fetchedAt,
      },
    };
  }

  const exceptions: OperationalException[] = [];
  let down = 0;
  let notUp = 0;
  let stale = 0;

  for (const m of result.monitors) {
    const lastChecked = m.lastCheckedAt ? new Date(m.lastCheckedAt) : null;
    const isStale = !lastChecked || now.getTime() - lastChecked.getTime() > MONITOR_STALE_MS;
    if (m.status === "down") {
      down++;
      exceptions.push({
        id: `uptime:monitor:${m.id}:down`,
        source: "uptime",
        severity: "critical",
        title: `${m.name || m.url} is DOWN`,
        detail: m.url,
        affected: m.name || m.url,
        firstSeen: lastChecked,
        lastSeen: lastChecked ?? now,
        count: 1,
        status: "open",
        refs: [{ label: `Better Stack monitor ${m.id}`, href: `https://uptime.betterstack.com/monitors/${m.id}` }],
      });
    } else if (m.status === "paused" || m.status === "maintenance" || m.status === "pending" || m.status === "validating") {
      notUp++;
      exceptions.push({
        id: `uptime:monitor:${m.id}:${m.status}`,
        source: "uptime",
        severity: "warning",
        title: `${m.name || m.url} monitoring is ${m.status} — availability is NOT being verified`,
        detail: m.url,
        affected: m.name || m.url,
        firstSeen: null,
        lastSeen: lastChecked ?? now,
        count: 1,
        status: "open",
        refs: [{ label: `Better Stack monitor ${m.id}`, href: `https://uptime.betterstack.com/monitors/${m.id}` }],
      });
    } else if (isStale) {
      stale++;
      exceptions.push({
        id: `uptime:monitor:${m.id}:stale`,
        source: "uptime",
        severity: "warning",
        title: `${m.name || m.url}: no check observation in over 10 minutes`,
        detail: "An up status without fresh observations is unknown, not up.",
        affected: m.name || m.url,
        firstSeen: lastChecked,
        lastSeen: lastChecked ?? now,
        count: 1,
        status: "open",
        refs: [{ label: `Better Stack monitor ${m.id}`, href: `https://uptime.betterstack.com/monitors/${m.id}` }],
      });
    }
  }

  for (const i of result.incidents) {
    if (i.resolvedAt) continue; // unresolved endpoint, but belt-and-braces
    exceptions.push({
      id: `uptime:incident:${i.id}`,
      source: "uptime",
      severity: "critical",
      title: `Uptime incident: ${i.monitorName ?? "monitor"} — ${i.cause || "cause unknown"}`,
      detail: i.acknowledgedAt ? "Acknowledged, not resolved." : undefined,
      affected: i.monitorName ?? undefined,
      firstSeen: i.startedAt ? new Date(i.startedAt) : null,
      lastSeen: now,
      count: 1,
      status: "open",
      refs: [{ label: `Incident ${i.id}`, href: i.dashboardUrl }],
    });
  }

  const health: SourceHealth = {
    source: "Uptime",
    checkedAt: result.fetchedAt,
    state:
      down > 0 || result.incidents.length > 0
        ? "failed"
        : notUp > 0 || stale > 0
          ? "degraded"
          : result.monitors.length === 0
            ? "unknown"
            : "healthy",
    detail:
      result.monitors.length === 0
        ? "Connected, but no monitors returned — nothing is being verified."
        : down > 0
          ? `${down} monitor${down > 1 ? "s" : ""} DOWN`
          : result.incidents.length > 0
            ? `${result.incidents.length} active incident${result.incidents.length > 1 ? "s" : ""}`
            : notUp + stale > 0
              ? `${notUp + stale} monitor${notUp + stale > 1 ? "s" : ""} not actively verifying (paused/maintenance/stale)`
              : `${result.monitors.length} monitors up with fresh checks`,
  };
  return { exceptions, health };
}

// ---------------------------------------------------------------------------
// Outreach mailbox (Batch 2B — purpose="outreach" connection + ledger health)
// ---------------------------------------------------------------------------

import { deriveOutreachMailboxHealth } from "@/lib/outreach/mailbox-ingest";

export function collectOutreachMailboxExceptions(
  conn: { email: string; needsReconnect: boolean; lastError: string | null; lastInboxSyncAt: Date | null } | null,
  unmatchedCount: number,
  now: Date,
): { exceptions: OperationalException[]; health: SourceHealth } {
  const h = deriveOutreachMailboxHealth(conn, unmatchedCount, now);
  const exceptions: OperationalException[] = [];
  if (conn && (h.state === "failed" || h.state === "degraded")) {
    exceptions.push({
      id: `outreach-mailbox:${conn.email}:${h.state === "failed" ? "connection" : "attention"}`,
      source: "email",
      severity: h.state === "failed" ? "error" : "warning",
      title:
        h.state === "failed"
          ? `Outreach mailbox ${conn.email} is disconnected`
          : `Outreach mailbox ${conn.email} needs attention`,
      detail: h.detail,
      affected: "Cold outreach synchronisation",
      firstSeen: null,
      lastSeen: h.checkedAt ?? now,
      count: Math.max(1, unmatchedCount),
      status: "open",
      refs: [{ label: "OutlookConnection purpose=outreach", hint: "lib/outreach/mailbox-ingest.ts" }],
    });
  }
  return {
    exceptions,
    health: { source: "Outreach mailbox", state: h.state, detail: h.detail, checkedAt: h.checkedAt },
  };
}

// ---------------------------------------------------------------------------
// WhatsApp (watchdog-stamped states; freshness = the watchdog's own last run)
// ---------------------------------------------------------------------------

export function collectWhatsAppExceptions(
  errorNumbers: Array<{ phoneNumberId: string; displayPhone: string | null; lastError: string | null; updatedAt: Date }>,
  watchdog: { lastRunAt: Date | null; stateKnown: boolean },
  now: Date,
): { exceptions: OperationalException[]; health: SourceHealth } {
  const exceptions: OperationalException[] = errorNumbers.map((n) => ({
    id: `whatsapp:${n.phoneNumberId}`,
    source: "whatsapp",
    severity: "error",
    title: `WhatsApp number ${n.displayPhone ?? n.phoneNumberId} needs attention`,
    detail: n.lastError ?? undefined,
    affected: "WhatsApp capture/send",
    firstSeen: null,
    lastSeen: n.updatedAt,
    count: 1,
    status: "open",
    refs: [{ label: "Operations → Messaging → WhatsApp", href: "/command/operations?tab=messaging&view=whatsapp" }],
  }));

  // Stale watchdog = we genuinely don't know; say so instead of green.
  const watchdogStale =
    !watchdog.stateKnown ||
    watchdog.lastRunAt === null ||
    now.getTime() - watchdog.lastRunAt.getTime() > 26 * 60 * 60 * 1000; // 2 runs/day + grace

  return {
    exceptions,
    health: {
      source: "WhatsApp",
      state: watchdogStale ? "stale" : exceptions.length > 0 ? "failed" : "healthy",
      detail: watchdogStale
        ? "The WhatsApp watchdog hasn't reported recently — current state unknown."
        : exceptions.length > 0
          ? `${exceptions.length} number${exceptions.length > 1 ? "s" : ""} flagged by the watchdog`
          : "Watchdog ran recently and raised nothing",
      checkedAt: watchdog.lastRunAt,
    },
  };
}

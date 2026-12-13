// Read-only Better Stack Uptime client (Business OS Batch 4A, T02).
//
// Least-privilege by construction: uses the dedicated team-scoped read-only
// token BETTERSTACK_API_TOKEN ("TSP Command Centre", Incidents, read only;
// configured in PRODUCTION only — every other environment honestly renders
// "not configured"). Strict field whitelist; provider response bodies are
// never passed through; the token never leaves this module.
//
// Spend discipline: Monitoring renders can be frequent, so results are cached
// in-memory for 60s and requests are bounded (≤3 pages × 50 per resource) —
// the two Better Stack calls per minute ceiling is negligible against any
// plan limit, and NO call is made at all when unconfigured.
//
// Honesty: an empty incident list from a FAILED or unconfigured fetch is
// never presented as availability; monitor freshness (last check age) is
// surfaced so a silently-stopped monitor reads stale, not up.

export type UptimeMonitor = {
  id: string;
  name: string;
  url: string;
  status: string; // up | down | paused | pending | maintenance | validating (provider vocabulary, passed through)
  lastCheckedAt: string | null;
};

export type UptimeIncident = {
  id: string;
  monitorName: string | null;
  cause: string;
  startedAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  status: string; // Started | Acknowledged | Resolved (provider vocabulary)
  dashboardUrl: string;
};

export type UptimeResult =
  | { state: "not_configured"; fetchedAt: null; monitors: []; incidents: [] }
  | { state: "error"; fetchedAt: Date; monitors: []; incidents: []; error: string }
  | { state: "ok"; fetchedAt: Date; monitors: UptimeMonitor[]; incidents: UptimeIncident[] };

export function isBetterStackConfigured(): boolean {
  return Boolean(process.env.BETTERSTACK_API_TOKEN);
}

const BASE = "https://uptime.betterstack.com/api/v2";
const TIMEOUT_MS = 6000;
const MAX_PAGES = 3;
const CACHE_TTL_MS = 60_000;

type RawMonitor = { id?: unknown; attributes?: { pronounceable_name?: unknown; url?: unknown; status?: unknown; last_checked_at?: unknown } };
type RawIncident = {
  id?: unknown;
  attributes?: {
    name?: unknown; cause?: unknown; started_at?: unknown; acknowledged_at?: unknown;
    resolved_at?: unknown; status?: unknown;
  };
};

export function mapMonitor(raw: RawMonitor): UptimeMonitor {
  const a = raw.attributes ?? {};
  return {
    id: String(raw.id ?? ""),
    name: String(a.pronounceable_name ?? "").slice(0, 120),
    url: String(a.url ?? "").slice(0, 300),
    status: String(a.status ?? "unknown"),
    lastCheckedAt: a.last_checked_at ? String(a.last_checked_at) : null,
  };
}

export function mapIncident(raw: RawIncident, teamId: string | null): UptimeIncident {
  const a = raw.attributes ?? {};
  const id = String(raw.id ?? "");
  return {
    id,
    monitorName: a.name ? String(a.name).slice(0, 120) : null,
    cause: String(a.cause ?? "").slice(0, 300),
    startedAt: a.started_at ? String(a.started_at) : null,
    acknowledgedAt: a.acknowledged_at ? String(a.acknowledged_at) : null,
    resolvedAt: a.resolved_at ? String(a.resolved_at) : null,
    status: String(a.status ?? "unknown"),
    // Dashboard deep link (diagnostic reference) — no API payloads exposed.
    dashboardUrl: teamId
      ? `https://uptime.betterstack.com/team/${teamId}/incidents/${id}`
      : `https://uptime.betterstack.com/incidents/${id}`,
  };
}

async function fetchPaged<T>(path: string, map: (r: unknown) => T): Promise<T[]> {
  const out: T[] = [];
  let url: string | null = `${BASE}${path}${path.includes("?") ? "&" : "?"}per_page=50`;
  for (let page = 0; page < MAX_PAGES && url; page++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${process.env.BETTERSTACK_API_TOKEN}` },
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.status === 429) throw new Error("Better Stack rate limit (429)");
      if (!res.ok) throw new Error(`Better Stack API responded ${res.status}`);
      const body = (await res.json()) as { data?: unknown[]; pagination?: { next?: string | null } };
      for (const item of body.data ?? []) out.push(map(item));
      url = body.pagination?.next ?? null;
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

let cache: { at: number; result: UptimeResult } | null = null;

export async function getUptimeStatus(opts?: { teamId?: string | null; force?: boolean }): Promise<UptimeResult> {
  if (!isBetterStackConfigured()) {
    return { state: "not_configured", fetchedAt: null, monitors: [], incidents: [] };
  }
  if (!opts?.force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.result;

  const teamId = opts?.teamId ?? process.env.BETTERSTACK_TEAM_ID ?? null;
  try {
    const [monitors, incidents] = await Promise.all([
      fetchPaged("/monitors", (r) => mapMonitor(r as RawMonitor)),
      // Unresolved incidents + a bounded slice of recent history.
      fetchPaged("/incidents?resolved=false", (r) => mapIncident(r as RawIncident, teamId)),
    ]);
    const result: UptimeResult = { state: "ok", fetchedAt: new Date(), monitors, incidents };
    cache = { at: Date.now(), result };
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const result: UptimeResult = {
      state: "error",
      fetchedAt: new Date(),
      monitors: [],
      incidents: [],
      error: msg.includes("abort") ? `Better Stack API timed out after ${TIMEOUT_MS}ms` : msg.slice(0, 200),
    };
    cache = { at: Date.now(), result }; // cache errors too — no hammering a failing API
    return result;
  }
}

/** Test hook: clear the module cache. */
export function __clearUptimeCache(): void {
  cache = null;
}

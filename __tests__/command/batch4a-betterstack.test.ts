/**
 * Business OS Batch 4A — Better Stack read client + uptime collector.
 * Mocked provider responses only: configuration honesty, whitelist mapping,
 * pagination bounds, caching, status vocabulary (up/down/paused/maintenance/
 * pending/stale/unknown/not-configured), incident exceptions with stable ids,
 * and the absence-is-not-availability rule.
 */
import {
  getUptimeStatus,
  isBetterStackConfigured,
  mapMonitor,
  mapIncident,
  __clearUptimeCache,
} from "@/lib/command/betterstack-read";
import { collectUptimeExceptions } from "@/lib/command/exceptions";

const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ["BETTERSTACK_API_TOKEN", "BETTERSTACK_TEAM_ID"]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  __clearUptimeCache();
});
afterEach(() => {
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  jest.restoreAllMocks();
});

const now = new Date("2026-12-13T12:00:00Z");
const fresh = new Date(now.getTime() - 2 * 60 * 1000).toISOString();
const old = new Date(now.getTime() - 20 * 60 * 1000).toISOString();

function okResult(monitors: unknown[], incidents: unknown[] = []) {
  return {
    state: "ok" as const, fetchedAt: now,
    monitors: monitors.map((m) => mapMonitor(m as Parameters<typeof mapMonitor>[0])),
    incidents: incidents.map((i) => mapIncident(i as Parameters<typeof mapIncident>[0], "t653385")),
  };
}
const mon = (id: string, status: string, lastCheckedAt: string | null = fresh, extra: Record<string, unknown> = {}) => ({
  id, attributes: { pronounceable_name: `Mon ${id}`, url: `https://x${id}.example`, status, last_checked_at: lastCheckedAt, ...extra },
});

describe("configuration + fetch honesty", () => {
  it("not configured → not_configured, zero fetches (production-only token honoured)", async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    expect(isBetterStackConfigured()).toBe(false);
    const res = await getUptimeStatus();
    expect(res.state).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("API error → error state with reason; errors are cached (no hammering)", async () => {
    process.env.BETTERSTACK_API_TOKEN = "bs_test_token_never_shown";
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    global.fetch = fetchMock as unknown as typeof fetch;
    const res = await getUptimeStatus();
    expect(res.state).toBe("error");
    if (res.state === "error") expect(res.error).toContain("401");
    const callsAfterFirst = fetchMock.mock.calls.length;
    await getUptimeStatus(); // within TTL → cached
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });

  it("maps a whitelist only, paginates boundedly, sends the bearer token and never returns it", async () => {
    process.env.BETTERSTACK_API_TOKEN = "bs_test_token_never_shown";
    const page = (data: unknown[], next: string | null) => ({
      ok: true, status: 200, json: async () => ({ data, pagination: { next } }),
    });
    // Route by URL (monitors + incidents run concurrently — ordered mocks interleave).
    const fetchMock = jest.fn(async (url: string) => {
      if (url.includes("/incidents")) return page([], null);
      if (url.includes("nextB")) return page([mon("3", "up")], "https://uptime.betterstack.com/api/v2/monitors?page=4-should-not-be-fetched");
      if (url.includes("nextA")) return page([mon("2", "up")], "https://uptime.betterstack.com/api/v2/monitors?cursor=nextB");
      // first monitors page — pretend the API offers endless pages; client stops at 3
      return page([mon("1", "up", fresh, { secret_config: "leak-me" })], "https://uptime.betterstack.com/api/v2/monitors?cursor=nextA");
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const res = await getUptimeStatus({ teamId: "t653385" });
    expect(res.state).toBe("ok");
    if (res.state !== "ok") return;
    expect(res.monitors).toHaveLength(3); // 3 pages max
    const allCalls = fetchMock.mock.calls as unknown as Array<[string, RequestInit | undefined]>;
    const monitorCalls = allCalls.filter(([u]) => !String(u).includes("/incidents")).length;
    expect(monitorCalls).toBe(3); // bounded pagination
    const init = allCalls[0][1];
    expect((init as { headers: Record<string, string> }).headers.Authorization).toContain("bs_test_token_never_shown");
    const json = JSON.stringify(res);
    expect(json).not.toContain("bs_test_token_never_shown");
    expect(json).not.toContain("leak-me"); // non-whitelisted provider fields never pass through
  });
});

describe("uptime collector — honest states", () => {
  it("not_configured / error are never healthy and say why", () => {
    const nc = collectUptimeExceptions({ state: "not_configured", fetchedAt: null, monitors: [], incidents: [] }, now);
    expect(nc.health.state).toBe("not_configured");
    const er = collectUptimeExceptions({ state: "error", fetchedAt: now, monitors: [], incidents: [], error: "timeout" }, now);
    expect(er.health.state).toBe("unknown");
    expect(er.health.detail).toMatch(/NOT proof of availability/);
  });

  it("down → critical exception + failed; paused/maintenance/pending → warning 'not verified'", () => {
    const r = collectUptimeExceptions(okResult([mon("5413374", "down"), mon("2", "paused")]), now);
    expect(r.health.state).toBe("failed");
    expect(r.exceptions.find((e) => e.id === "uptime:monitor:5413374:down")?.severity).toBe("critical");
    expect(r.exceptions.find((e) => e.id === "uptime:monitor:2:paused")?.title).toMatch(/NOT being verified/);
  });

  it("an 'up' monitor with stale observations reads stale, not up", () => {
    const r = collectUptimeExceptions(okResult([mon("1", "up", old)]), now);
    expect(r.health.state).toBe("degraded");
    expect(r.exceptions[0].id).toBe("uptime:monitor:1:stale");
  });

  it("active incidents become critical exceptions with stable ids + dashboard refs; ack ≠ resolved", () => {
    const r = collectUptimeExceptions(
      okResult(
        [mon("1", "up")],
        [{ id: "inc9", attributes: { name: "TSP Application", cause: "Connection timeout", started_at: fresh, acknowledged_at: fresh, resolved_at: null, status: "Acknowledged" } }],
      ),
      now,
    );
    expect(r.health.state).toBe("failed");
    const inc = r.exceptions.find((e) => e.id === "uptime:incident:inc9");
    expect(inc?.detail).toMatch(/Acknowledged, not resolved/);
    expect(inc?.refs[0].href).toContain("/team/t653385/incidents/inc9");
  });

  it("zero monitors returned is unknown — absence is not availability", () => {
    const r = collectUptimeExceptions(okResult([]), now);
    expect(r.health.state).toBe("unknown");
    expect(r.health.detail).toMatch(/nothing is being verified/i);
  });

  it("all up + fresh → healthy", () => {
    const r = collectUptimeExceptions(okResult([mon("1", "up"), mon("2", "up")]), now);
    expect(r.health.state).toBe("healthy");
    expect(r.exceptions).toHaveLength(0);
  });
});

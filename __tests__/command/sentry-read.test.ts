/**
 * Business OS Batch 1 — Sentry read client: least-privilege + honest states.
 *
 * Proves without any live call that:
 *  - absent configuration → "not_configured" (never presented as connected);
 *  - API failure → "error" with the status, no issue data invented;
 *  - the field mapping is a strict whitelist — extra fields Sentry returns
 *    (event payloads, user data, tokens) can never pass through;
 *  - the auth token is sent in the request header and never appears in output.
 */
import { getSentryIssues, mapSentryIssue, isSentryReadConfigured } from "@/lib/command/sentry-read";

const ENV_KEYS = ["SENTRY_READ_TOKEN", "SENTRY_AUTH_TOKEN", "SENTRY_ORG", "SENTRY_PROJECT"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  jest.restoreAllMocks();
});

function configure() {
  process.env.SENTRY_READ_TOKEN = "sntrys_test_token_never_shown";
  process.env.SENTRY_ORG = "tsp-org";
  process.env.SENTRY_PROJECT = "tsp-project";
}

describe("configuration honesty", () => {
  it("reports not_configured when env is absent", async () => {
    expect(isSentryReadConfigured()).toBe(false);
    const res = await getSentryIssues();
    expect(res.state).toBe("not_configured");
    expect(res.issues).toHaveLength(0);
  });

  it("NEVER falls back to the deploy/release token (SENTRY_AUTH_TOKEN)", async () => {
    // Deploy credential present, read token absent → still not configured.
    process.env.SENTRY_AUTH_TOKEN = "sntrys_deploy_token_do_not_use";
    process.env.SENTRY_ORG = "tsp-org";
    process.env.SENTRY_PROJECT = "tsp-project";
    expect(isSentryReadConfigured()).toBe(false);
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    const res = await getSentryIssues();
    expect(res.state).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled(); // no request with the wrong credential
  });

  it("reports error (not healthy, not empty-green) on a non-200 response", async () => {
    configure();
    global.fetch = jest.fn().mockResolvedValue({
      ok: false, status: 401, statusText: "Unauthorized",
    }) as unknown as typeof fetch;
    const res = await getSentryIssues();
    expect(res.state).toBe("error");
    if (res.state === "error") expect(res.error).toContain("401");
  });
});

describe("strict whitelist mapping", () => {
  const rawWithSensitiveExtras = {
    shortId: "TSP-123",
    title: "TypeError: cannot read x",
    level: "error",
    status: "unresolved",
    count: "17",
    userCount: 3,
    firstSeen: "2026-12-08T10:00:00Z",
    lastSeen: "2026-12-09T11:00:00Z",
    culprit: "app/api/cron/signals/route.ts",
    permalink: "https://sentry.io/organizations/tsp-org/issues/123/",
    // Things that must NEVER pass through:
    latestEvent: { request: { headers: { Authorization: "Bearer leak" } }, user: { email: "someone@x.com" } },
    metadata: { value: "secret stack" },
    project: { dsn: "https://key@sentry.io/1" },
  };

  it("maps only the whitelisted fields — nothing else survives", () => {
    const mapped = mapSentryIssue(rawWithSensitiveExtras);
    expect(Object.keys(mapped).sort()).toEqual(
      ["count", "culprit", "firstSeen", "lastSeen", "level", "permalink", "shortId", "status", "title", "userCount"].sort(),
    );
    expect(JSON.stringify(mapped)).not.toContain("leak");
    expect(JSON.stringify(mapped)).not.toContain("someone@x.com");
    expect(JSON.stringify(mapped)).not.toContain("secret stack");
    expect(mapped.count).toBe(17);
  });

  it("fetches with the bearer token but never returns it", async () => {
    configure();
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true, status: 200, statusText: "OK",
      json: async () => [rawWithSensitiveExtras],
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const res = await getSentryIssues({ statsPeriod: "24h", limit: 5 });
    expect(res.state).toBe("ok");
    if (res.state !== "ok") return;

    // Request carried auth + correct read endpoint…
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/0/projects/tsp-org/tsp-project/issues/");
    expect(String(url)).toContain("statsPeriod=24h");
    expect((init as { headers: Record<string, string> }).headers.Authorization).toContain("sntrys_test_token_never_shown");

    // …and the OUTPUT carries no token and only whitelisted data.
    expect(JSON.stringify(res)).not.toContain("sntrys_test_token_never_shown");
    expect(res.issues[0].shortId).toBe("TSP-123");
    expect(res.issues[0].permalink).toContain("sentry.io");
  });
});

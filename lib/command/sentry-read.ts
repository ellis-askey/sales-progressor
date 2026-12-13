// Read-only Sentry issue retrieval (Business OS Batch 1, T01/T05).
//
// Least-privilege by construction: needs only a read-scoped org auth token
// (org:read, project:read, event:read) in SENTRY_AUTH_TOKEN plus SENTRY_ORG and
// SENTRY_PROJECT slugs. Fetches the unresolved ISSUE list only — never event
// payloads, request bodies, headers or user data — and maps a strict whitelist
// of fields, so nothing sensitive can leak into the Command Centre even if
// Sentry returns more. Honest states: "not_configured" when env is absent,
// "error" (with the reason) when the API call fails — never a silent green.
//
// The permalink + shortId are the diagnostic references Claude Code uses to
// investigate an issue directly (via the Sentry MCP connector or API) without
// anyone copy-pasting stack traces.

export type SentryIssue = {
  shortId: string;
  title: string;
  level: string;        // e.g. "error" | "warning" | "fatal"
  status: string;       // e.g. "unresolved"
  count: number;        // events in the stats period
  userCount: number;    // distinct users affected (0 when not tracked)
  firstSeen: string;    // ISO timestamps as returned by Sentry
  lastSeen: string;
  culprit: string | null; // the failing function/route label Sentry derives
  permalink: string;
};

export type SentryIssuesResult =
  | { state: "not_configured"; fetchedAt: null; issues: [] }
  | { state: "error"; fetchedAt: Date; issues: []; error: string }
  | { state: "ok"; fetchedAt: Date; issues: SentryIssue[] };

/**
 * Credential separation (Batch 4A): reads use ONLY the dedicated least-
 * privilege token SENTRY_READ_TOKEN (internal integration "TSP Command
 * Centre": Project/Issue&Event/Org = Read, everything else No Access).
 * SENTRY_AUTH_TOKEN remains the pre-existing deploy/release/source-map
 * credential and is DELIBERATELY never used here — no silent fallback.
 */
export function isSentryReadConfigured(): boolean {
  return Boolean(
    process.env.SENTRY_READ_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT,
  );
}

const TIMEOUT_MS = 6000;

type RawIssue = {
  shortId?: unknown;
  title?: unknown;
  level?: unknown;
  status?: unknown;
  count?: unknown;
  userCount?: unknown;
  firstSeen?: unknown;
  lastSeen?: unknown;
  culprit?: unknown;
  permalink?: unknown;
};

/**
 * Free-text redaction (§1.4): titles/culprits are exception messages and can
 * embed emails, tokens or keys. The whitelist controls WHICH fields pass; this
 * controls WHAT the permitted free text may contain. Rendering is plain React
 * text (escaped — no dangerouslySetInnerHTML anywhere in the feed), and the
 * surface is superadmin-gated; this is defence in depth, not the only wall.
 */
export function scrubSensitiveText(text: string): string {
  return (
    text
      // email addresses → keep the domain for diagnosis, mask the person
      .replace(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, "[email@$1]")
      // bearer/authorization values
      .replace(/\b(bearer|token|authorization)[\s:=]+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [redacted]")
      // JWTs
      .replace(/\beyJ[A-Za-z0-9._-]{20,}/g, "[jwt]")
      // common secret-key shapes (sk-…, sntrys_…, SG.…, whsec_…, AKIA…)
      .replace(/\b(sk-[A-Za-z0-9_-]{10,}|sntrys_[A-Za-z0-9_-]{8,}|SG\.[A-Za-z0-9._-]{10,}|whsec_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{12,})\b/g, "[key]")
      // long opaque hex blobs (hashes are fine to lose; 32+ chars)
      .replace(/\b[0-9a-f]{32,}\b/gi, "[hex]")
  );
}

/** Strict whitelist mapping — anything not listed here never leaves this module. */
export function mapSentryIssue(raw: RawIssue): SentryIssue {
  return {
    shortId: String(raw.shortId ?? ""),
    title: scrubSensitiveText(String(raw.title ?? "")).slice(0, 300),
    level: String(raw.level ?? "error"),
    status: String(raw.status ?? "unresolved"),
    count: Number(raw.count ?? 0) || 0,
    userCount: Number(raw.userCount ?? 0) || 0,
    firstSeen: String(raw.firstSeen ?? ""),
    lastSeen: String(raw.lastSeen ?? ""),
    culprit: raw.culprit ? scrubSensitiveText(String(raw.culprit)).slice(0, 200) : null,
    permalink: String(raw.permalink ?? ""),
  };
}

export async function getSentryIssues(opts?: {
  statsPeriod?: "24h" | "7d" | "14d";
  limit?: number;
}): Promise<SentryIssuesResult> {
  if (!isSentryReadConfigured()) {
    return { state: "not_configured", fetchedAt: null, issues: [] };
  }
  const org = process.env.SENTRY_ORG as string;
  const project = process.env.SENTRY_PROJECT as string;
  const statsPeriod = opts?.statsPeriod ?? "7d";
  const limit = Math.min(opts?.limit ?? 25, 100);

  const url =
    `https://sentry.io/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(project)}/issues/` +
    `?query=${encodeURIComponent("is:unresolved")}&statsPeriod=${statsPeriod}&limit=${limit}&sort=date`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.SENTRY_READ_TOKEN}` },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      // Status + statusText only — response bodies can carry account details.
      return {
        state: "error",
        fetchedAt: new Date(),
        issues: [],
        error: `Sentry API responded ${res.status} ${res.statusText}`.trim(),
      };
    }
    const body = (await res.json()) as unknown;
    const list = Array.isArray(body) ? (body as RawIssue[]) : [];
    return { state: "ok", fetchedAt: new Date(), issues: list.map(mapSentryIssue) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      state: "error",
      fetchedAt: new Date(),
      issues: [],
      error: msg.includes("abort") ? `Sentry API timed out after ${TIMEOUT_MS}ms` : msg.slice(0, 200),
    };
  } finally {
    clearTimeout(timer);
  }
}

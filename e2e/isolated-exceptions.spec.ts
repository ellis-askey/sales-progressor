// Business OS Batch 8D — persistent operational exception lifecycle, verified
// end-to-end in the isolated harness (disposable DB, :3100, external keys
// blanked — scripts/e2e-isolated.mjs). Proves the founder's flow: the
// reconcile cron persists the live feed by stable key; a pre-seeded RESOLVED
// record for a still-failing source REOPENS (resolution never suppresses a
// recurrence); the Monitoring UI shows the persisted record with status chips
// + occurrence counts; acknowledge/note/resolve work with an audited trail and
// a REQUIRED resolution note; and a second reconcile after resolving reopens
// the record again. Conventions copied from isolated-cc-monitoring.spec.ts
// (hybrid-superadmin login, raw pg seeding, cold-start timeouts) and
// isolated-support-drafts.spec.ts (cron auth assertion with maxRedirects:0).
import { test, expect, type Page } from "@playwright/test";
// Raw pg, NOT @prisma/client (harness regenerates the client engine-less,
// which rejects postgresql:// URLs in this process).
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";
const KEY = "cron:signals:failed";

function guardedDbUrl(): string {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-exceptions must only run inside the e2e-isolated harness");
  }
  return url;
}

async function withDb<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: guardedDbUrl() });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

type RecordRow = {
  id: string;
  status: string;
  occurrenceCount: number;
  reopenCount: number;
  resolutionNote: string | null;
};

async function recordRow(): Promise<RecordRow | null> {
  const res = await withDb((c) =>
    c.query(
      `SELECT "id","status","occurrenceCount","reopenCount","resolutionNote"
       FROM "OperationalExceptionRecord" WHERE "exceptionKey" = $1`,
      [KEY],
    ),
  );
  return res.rows[0] ?? null;
}

async function eventKinds(recordId: string): Promise<string[]> {
  const res = await withDb((c) =>
    c.query(
      `SELECT "kind" FROM "OperationalExceptionEvent" WHERE "recordId" = $1 ORDER BY "at" ASC, "id" ASC`,
      [recordId],
    ),
  );
  return res.rows.map((r) => r.kind as string);
}

test.beforeAll(async () => {
  await withDb(async (client) => {
    // A controlled FAILING job (same seed as isolated-cc-monitoring) — the
    // collector derives the stable key "cron:signals:failed" from it.
    await client.query(
      `INSERT INTO "JobRun" ("id","jobName","startedAt","finishedAt","success","errorMessage") VALUES
       ('e2e-x-jr-fail','signals', now() - interval '50 minutes', now() - interval '49 minutes', false, 'Synthetic signals failure for the exceptions lifecycle E2E')
       ON CONFLICT ("id") DO NOTHING`,
    );
    // A PRE-EXISTING RESOLVED record for the same key: the recurrence case.
    // The first reconcile must REOPEN it, not leave it suppressed.
    await client.query(
      `INSERT INTO "OperationalExceptionRecord"
       ("id","exceptionKey","status","source","lastSeverity","lastTitle","lastDetail",
        "firstSeenAt","lastSeenAt","occurrenceCount","resolvedAt","resolvedById","resolutionNote","reopenCount","createdAt","updatedAt")
       VALUES
       ('e2e-x-rec', $1, 'resolved', 'cron', 'error', 'Signal detectors failed on its last run', 'old failure',
        now() - interval '3 days', now() - interval '2 days', 2, now() - interval '1 day', NULL, 'Previously fixed (seeded for the recurrence case).', 0, now() - interval '3 days', now() - interval '1 day')
       ON CONFLICT ("id") DO NOTHING`,
      [KEY],
    );
    await client.query(
      `INSERT INTO "OperationalExceptionEvent" ("id","recordId","kind","note","at") VALUES
       ('e2e-x-ev-seen','e2e-x-rec','seen', NULL, now() - interval '3 days'),
       ('e2e-x-ev-res','e2e-x-rec','resolved','Previously fixed (seeded for the recurrence case).', now() - interval '1 day')
       ON CONFLICT ("id") DO NOTHING`,
    );
  });
});

// ── The reconcile cron ────────────────────────────────────────────────────────

async function runReconcile(page: Page): Promise<Record<string, unknown>> {
  const res = await page.request.get("/api/cron/exceptions-reconcile", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
  });
  expect(res.status()).toBe(200);
  const json = await res.json();
  expect(json.ok).toBe(true);
  // The harness app has the tables (db push) — a silent skip would hide a bug.
  expect(json.skipped).toBeUndefined();
  return json;
}

async function openMonitoring(page: Page) {
  // First Monitoring request on cold `next start` warms a large module graph.
  test.setTimeout(180_000);
  await login(page, SUPERADMIN, PASSWORD);
  // login() returns before the redirect — navigating immediately would abort
  // the in-flight credential POST.
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/system?tab=monitoring", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /operational exceptions/i })).toBeVisible({ timeout: 20000 });
}

function recordCard(page: Page) {
  return page.locator(`[data-exception-key="${KEY}"]`).first();
}

// ── 1. Auth + recurrence-reopen via the cron alone ───────────────────────────

test("the cron is gated, and a resolved record whose source still fails REOPENS on reconcile", async ({ page }) => {
  // Middleware guards /api/cron/* first (no bearer → 307 to login); the
  // route's own 401 is defence-in-depth behind it.
  const unauthorized = await page.request.get("/api/cron/exceptions-reconcile", { maxRedirects: 0 });
  expect([307, 401]).toContain(unauthorized.status());

  // Seeded state: resolved, reopenCount 0.
  const before = await recordRow();
  expect(before).not.toBeNull();
  expect(before!.status).toBe("resolved");

  const counts = await runReconcile(page);
  expect(Number(counts.reopened)).toBeGreaterThanOrEqual(1);

  const after = await recordRow();
  expect(after!.status).toBe("open"); // new cycle — resolution never suppresses
  expect(after!.reopenCount).toBe(1);
  expect(after!.resolutionNote).toBeNull(); // current cycle is unresolved again
  // History intact and append-only: the old resolution is still there.
  const kinds = await eventKinds(after!.id);
  expect(kinds).toEqual(["seen", "resolved", "reopened"]);
});

// ── 2. The persisted record renders with status + occurrence count ───────────

test("Monitoring renders the persisted record with its chip, occurrence count and reopen badge", async ({ page }) => {
  await openMonitoring(page);
  const card = recordCard(page);
  await expect(card).toBeVisible();
  await expect(card.getByText(/signal detectors failed on its last run/i)).toBeVisible();
  await expect(card.getByText("open", { exact: true })).toBeVisible();
  await expect(card.getByText(/reopened ×1/)).toBeVisible();
  await expect(card.getByText(new RegExp(`${KEY}`)).first()).toBeVisible();
  // Occurrence count preserved from the previous cycle (seeded 2×).
  await expect(card.getByText(/· 2×/)).toBeVisible();
});

// ── 3. Acknowledge → chip changes; the action is audited ─────────────────────

test("acknowledge flips the chip and writes the admin audit row", async ({ page }) => {
  await openMonitoring(page);
  const card = recordCard(page);
  await expect(async () => {
    const ackBtn = card.getByRole("button", { name: "Acknowledge" });
    if (await ackBtn.isVisible().catch(() => false)) await ackBtn.click();
    // Scope to the status CHIP (a text pill), not the append-only event-history
    // row which also renders the kind label "acknowledged".
    await expect(
      card.locator("span.rounded-full").filter({ hasText: "acknowledged" }),
    ).toBeVisible({ timeout: 10000 });
  }).toPass({ timeout: 60_000 });

  // DB truth: status + audit trail.
  const rec = await recordRow();
  expect(rec!.status).toBe("acknowledged");
  const audit = await withDb((c) =>
    c.query(
      `SELECT "action" FROM "AdminAuditLog" WHERE "targetId" = $1 ORDER BY "occurredAt" ASC`,
      [rec!.id],
    ),
  );
  expect(audit.rows.map((r) => r.action)).toContain("operational_exception_acknowledge");
});

// ── 4. Add a note — it lands in the append-only history ──────────────────────

test("a note is appended to the record's history", async ({ page }) => {
  await openMonitoring(page);
  const card = recordCard(page);
  await expect(async () => {
    await card.getByRole("button", { name: "Add note" }).click();
    await expect(card.getByPlaceholder("What do we know?")).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
  await card.getByPlaceholder("What do we know?").fill("E2E note: investigating the env var.");
  await card.getByRole("button", { name: "Save note" }).click();

  await expect
    .poll(async () => (await eventKinds((await recordRow())!.id)).filter((k) => k === "note_added").length, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(1);
});

// ── 5. Resolve — the note is REQUIRED; record moves to history ───────────────

test("resolve demands a note, then the record leaves the active feed", async ({ page }) => {
  await openMonitoring(page);
  const card = recordCard(page);
  await expect(async () => {
    await card.getByRole("button", { name: "Resolve…" }).click();
    await expect(page.getByRole("dialog", { name: /resolve exception/i })).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });

  const dialog = page.getByRole("dialog", { name: /resolve exception/i });
  // Honest requirement: no note, no resolve.
  await expect(dialog.getByRole("button", { name: "Resolve", exact: true })).toBeDisabled();
  await dialog.getByPlaceholder("What was done to resolve it?").fill("E2E resolution: re-ran signals after the fix.");
  await dialog.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect(dialog).toBeHidden({ timeout: 15000 });

  const rec = await recordRow();
  expect(rec!.status).toBe("resolved");
  expect(rec!.resolutionNote).toBe("E2E resolution: re-ran signals after the fix.");
});

// ── 6. Recurrence after the UI resolution → visibly reopened again ──────────

test("a second reconcile with the failure still present reopens the resolved record visibly", async ({ page }) => {
  // The seeded JobRun failure is still the latest 'signals' run, so the
  // collector still reports the key — a genuine recurrence.
  const counts = await runReconcile(page);
  expect(Number(counts.reopened)).toBeGreaterThanOrEqual(1);

  const rec = await recordRow();
  expect(rec!.status).toBe("open");
  expect(rec!.reopenCount).toBe(2);

  await openMonitoring(page);
  const card = recordCard(page);
  await expect(card).toBeVisible();
  await expect(card.getByText("open", { exact: true })).toBeVisible();
  await expect(card.getByText(/reopened ×2/)).toBeVisible();

  // Full lifecycle history, append-only, in order.
  const kinds = await eventKinds(rec!.id);
  expect(kinds).toEqual([
    "seen",
    "resolved",
    "reopened",
    "acknowledged",
    "note_added",
    "resolved",
    "reopened",
  ]);
});

// ── 7. Mobile 390px — no horizontal body scroll ──────────────────────────────

test("mobile 390px: the record card renders without horizontal body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMonitoring(page);
  await expect(recordCard(page)).toBeVisible();
  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);
});

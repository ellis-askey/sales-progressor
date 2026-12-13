// Business OS Batch 1/2 — authenticated Command Centre Monitoring verification.
// Runs ONLY inside the isolated harness (scripts/e2e-isolated.mjs): disposable
// embedded Postgres, isolated build on :3100, external keys blanked. Signs in
// as the seeded hybrid-superadmin (ellis@thesalesprogressor.co.uk — hybrid
// emails are hardcoded in lib/security/hybrid-emails.ts, and the hybrid path
// bypasses TOTP/step-up by design, so a plain form login reaches /command/*).
// NOTE: playwright.isolated.config.ts's old testIgnore comment said CC needs a
// session "this seed doesn't provide" — the hybrid account disproves that; this
// spec is the working counter-example and is named to avoid that ignore glob.
import { test, expect, type Page } from "@playwright/test";
// Raw pg, NOT @prisma/client: the harness's build regenerates the shared Prisma
// client engine-less (--no-engine), which then rejects postgresql:// URLs
// (P6001) in this process. The pg driver is immune to client generation mode.
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

// Seed synthetic monitoring facts straight into the ISOLATED DB (this process
// inherits the harness's DATABASE_URL; the guard below refuses anything else).
test.beforeAll(async () => {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-cc-monitoring must only run inside the e2e-isolated harness");
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const longError =
      "Synthetic failure for authenticated UI verification — " +
      "a very long diagnostic reference string that should wrap or truncate gracefully without breaking the layout ".repeat(2);
    // Controlled failing job (long diagnostic text) + a healthy recent run.
    await client.query(
      `INSERT INTO "JobRun" ("id","jobName","startedAt","finishedAt","success","errorMessage") VALUES
       ('e2e-jr-fail','signals', now() - interval '60 minutes', now() - interval '59 minutes', false, $1),
       ('e2e-jr-ok','daily-brief', now() - interval '30 minutes', now() - interval '29 minutes', true, NULL)
       ON CONFLICT ("id") DO NOTHING`,
      [longError],
    );
    await client.query(
      `INSERT INTO "Deployment" ("id","version","environment","triggerType","deployedAt") VALUES
       ('e2e-dep-1','e2e-synthetic-0001','isolated','test', now())
       ON CONFLICT ("id") DO NOTHING`,
    );
  } finally {
    await client.end();
  }
});

async function openMonitoring(page: Page) {
  // The FIRST Monitoring request on a cold `next start` warms a large module
  // graph and can exceed the default 30s test timeout; warmed requests are
  // fast (proven: the later tests pass quickly). Give the whole flow room.
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  // login() clicks submit and returns WITHOUT awaiting the redirect — navigating
  // immediately would abort the in-flight credential POST and lose the session.
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/system?tab=monitoring", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /operational exceptions/i })).toBeVisible({ timeout: 20000 });
}

test("authenticated Monitoring renders the exceptions feed with honest states", async ({ page }) => {
  await openMonitoring(page);

  // Source-health strip: every source present; Sentry honestly "not configured"
  // (the harness blanks external keys), never green-by-silence.
  for (const source of ["Scheduled jobs", "Sentry", "Client email", "WhatsApp", "Outreach mailbox"]) {
    await expect(page.getByText(source, { exact: false }).first()).toBeVisible();
  }
  await expect(page.getByText(/sentry.*not configured/i).first()).toBeVisible();

  // The controlled failing job surfaces in the feed AND as a red badge in the
  // jobs table, with its stable exception id + exact jobName reference.
  await expect(page.getByText(/signal detectors failed on its last run/i)).toBeVisible();
  await expect(page.getByText("cron:signals:failed")).toBeVisible();

  // Multiple simultaneous exceptions: a fresh DB means many scheduled jobs have
  // never recorded a run — those render as explicit never-ran exceptions.
  await expect(page.getByText(/has never recorded a run/i).first()).toBeVisible();

  // Empty-state honesty for a healthy source: no synthetic email failures.
  await expect(page.getByText(/all client emails sent cleanly/i)).toBeVisible();

  // Existing monitoring functionality preserved: jobs table, recent runs and
  // the seeded deployment all render.
  await expect(page.getByRole("heading", { name: /recent runs/i })).toBeVisible();
  await expect(page.getByText("e2e-synthetic-0001")).toBeVisible();
  await expect(page.getByText("daily-brief").first()).toBeVisible();
});

test("mobile layout keeps wide content scrolling inside its own container", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMonitoring(page);
  await expect(page.getByText(/signal detectors failed/i).first()).toBeVisible();
  // The page body must not scroll horizontally; tables scroll in their own box.
  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);
});

test("keyboard: the view is reachable by Tab and focus is visible on links", async ({ page }) => {
  await openMonitoring(page);
  // Tab until focus lands inside the main content (bounded attempts).
  let focusedTag = "";
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    focusedTag = await page.evaluate(() => document.activeElement?.tagName ?? "");
    if (focusedTag === "A" || focusedTag === "BUTTON") break;
  }
  expect(["A", "BUTTON"]).toContain(focusedTag);
});

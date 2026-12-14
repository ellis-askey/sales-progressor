// Business OS Batch 8C — Customer health card: authenticated UI verification in
// the isolated harness (disposable DB, :3100, external keys blanked).
//
// Seeds AUTHORITATIVE records straight into the isolated DB (raw pg, guarded):
// the seeded Hartwell agency is given the exact rows that make it derive
// "Healthy" (backdated account age, a recorded sign-in, a real sale, a portal
// invite as first activity), plus one synthetic fresh agency with nothing —
// which must derive "Needs onboarding", never a risk state. Verifies the card
// on /command/agency/<id>: the state chip, at least one evidence sentence, the
// onboarding checklist with optional items visually distinguished, the honest
// not-configured answer from the draft action (keys are blanked here), the
// businesses-page render for a minimal synthetic progression business, and
// 390px mobile with no horizontal body scroll.
import { test, expect, type Page } from "@playwright/test";
// Raw pg, NOT @prisma/client (same reason as isolated-daily-ops.spec.ts).
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

// ── Isolated-DB access (guarded) ─────────────────────────────────────────────

function guardedDbUrl(): string {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-customer-health must only run inside the e2e-isolated harness");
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

// ── Seed the authoritative records the derivation reads ──────────────────────
// Shapes verified against lib/command/customer-health.ts: healthy needs a
// non-fresh account (createdAt >= 14d old), a recorded sign-in
// (User.lastLoginAt), >= 1 non-demo non-migrated sale, and first meaningful
// activity (here: a portal-invited Contact). Nothing else is required —
// optional milestones (team, chase timings, sender, exchange) stay undone and
// must NOT count against the state.

let hartwellAgencyId = "";

test.beforeAll(async () => {
  await withDb(async (c) => {
    const user = await c.query(
      `SELECT "id","agencyId" FROM "User" WHERE "email" = 'alex@hartwellpartners.co.uk'`,
    );
    if (user.rows.length !== 1 || !user.rows[0].agencyId) {
      throw new Error("expected the seeded Hartwell director (alex@hartwellpartners.co.uk) with an agencyId");
    }
    hartwellAgencyId = user.rows[0].agencyId as string;

    // Hartwell → Healthy: past the fresh-account window, signed in recently.
    await c.query(`UPDATE "Agency" SET "createdAt" = now() - interval '60 days' WHERE "id" = $1`, [
      hartwellAgencyId,
    ]);
    await c.query(`UPDATE "User" SET "lastLoginAt" = now() - interval '2 days' WHERE "id" = $1`, [
      user.rows[0].id,
    ]);
    // A real (non-demo, non-migrated) sale whose updatedAt is recent activity.
    await c.query(
      `INSERT INTO "PropertyTransaction" ("id","propertyAddress","agencyId","status","updatedAt")
       VALUES ('e2e-ch-tx1','12 Health Check Road',$1,'active', now())
       ON CONFLICT ("id") DO NOTHING`,
      [hartwellAgencyId],
    );
    // First meaningful activity: a portal invite (Contact with a portalToken).
    await c.query(
      `INSERT INTO "Contact" ("id","propertyTransactionId","name","roleType","portalToken","updatedAt")
       VALUES ('e2e-ch-contact1','e2e-ch-tx1','Avery Seller','vendor','e2e-ch-portal-token-1', now())
       ON CONFLICT ("id") DO NOTHING`,
    );

    // Fresh synthetic agency: created now, nobody has signed in, no sales →
    // the mandatory onboarding gaps must read as Needs onboarding (never a
    // risk state on a fresh account).
    await c.query(
      `INSERT INTO "Agency" ("id","name","updatedAt")
       VALUES ('e2e-ch-fresh','E2E Fresh Agency', now())
       ON CONFLICT ("id") DO NOTHING`,
    );

    // Minimal synthetic progression business for the businesses-page check —
    // one row, every other column defaulted (cheap, per the brief).
    await c.query(
      `INSERT INTO "ProgressionBusiness" ("id","name","updatedAt")
       VALUES ('e2e-ch-biz','E2E Progression Co', now())
       ON CONFLICT ("id") DO NOTHING`,
    );
  });
});

// ── Helpers ──────────────────────────────────────────────────────────────────

async function openAgency(page: Page, agencyId: string) {
  // First hit on a cold `next start` warms a large module graph; warmed loads
  // are fast (same allowance as the other isolated CC specs).
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto(`/command/agency/${agencyId}?tab=overview`, { timeout: 90_000 });
  await expect(page.getByTestId("customer-health-card")).toBeVisible({ timeout: 30000 });
}

const card = (page: Page) => page.getByTestId("customer-health-card");
const chip = (page: Page) => page.getByTestId("customer-health-state");

// ── 1. Hartwell derives Healthy, with evidence + the full checklist ──────────

test("Hartwell derives Healthy from its authoritative records, with evidence and the onboarding checklist", async ({ page }) => {
  await openAgency(page, hartwellAgencyId);

  // The exact expected state chip.
  await expect(chip(page)).toHaveText("Healthy");

  // At least one evidence sentence with real numbers/dates behind it.
  const reasons = card(page).getByTestId("customer-health-reasons").locator("li");
  expect(await reasons.count()).toBeGreaterThanOrEqual(1);
  await expect(card(page)).toContainText(/Last activity \d+ day|Activity recorded today/);

  // Onboarding checklist: all four essentials done; optional items present and
  // visually distinguished by the "optional" marker, never read as failures.
  await expect(card(page)).toContainText("4/4 essential");
  const optionalTags = card(page).getByText("optional", { exact: true });
  expect(await optionalTags.count()).toBeGreaterThanOrEqual(4);
  await expect(card(page)).toContainText("First sale added");
  await expect(card(page)).toContainText("First activity on a sale");
  // The sign-in proxy is honestly labelled.
  await expect(card(page)).toContainText("latest recorded sign-in");

  // The draft block never claims a capability it doesn't have: with keys
  // blanked in this harness, preparing answers honestly instead of faking.
  await card(page).getByRole("button", { name: "Prepare a draft" }).click();
  await expect(card(page)).toContainText("AI drafting isn't configured in this environment.", {
    timeout: 20000,
  });

  await page.screenshot({ path: "e2e/.artifacts/customer-health-agency-desktop.png", fullPage: true });
});

// ── 2. A fresh empty agency is Needs onboarding — never a risk state ─────────

test("a fresh synthetic agency derives Needs onboarding with its outstanding essentials named", async ({ page }) => {
  await openAgency(page, "e2e-ch-fresh");

  await expect(chip(page)).toHaveText("Needs onboarding");
  // The evidence names the actual gaps.
  await expect(card(page)).toContainText("Still outstanding:");
  await expect(card(page)).toContainText(/signed in/i);
  await expect(card(page)).toContainText(/first sale added/i);
  // Honest essentials counter: only account creation is done.
  await expect(card(page)).toContainText("1/4 essential");
  // A fresh account must never read as a risk state.
  await expect(chip(page)).not.toHaveText(/Retention risk|Reduced engagement/);
});

// ── 3. Businesses page renders the same card for a progression business ──────

test("the businesses workspace renders the health card for a minimal progression business", async ({ page }) => {
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/businesses/e2e-ch-biz?tab=overview", { timeout: 90_000 });

  await expect(card(page)).toBeVisible({ timeout: 30000 });
  // Nothing exists on this business beyond the row itself → the mandatory
  // gaps (sign-in, client agency, first sale, first activity) read as
  // Needs onboarding.
  await expect(chip(page)).toHaveText("Needs onboarding");
  await expect(card(page)).toContainText("First client agency connected");
  await page.screenshot({ path: "e2e/.artifacts/customer-health-business-desktop.png", fullPage: true });
});

// ── 4. Mobile 390px — no horizontal body scroll ──────────────────────────────

test("mobile 390px: the health card renders without horizontal body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAgency(page, hartwellAgencyId);
  await expect(chip(page)).toBeVisible();

  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);

  await page.screenshot({ path: "e2e/.artifacts/customer-health-mobile.png", fullPage: true });
});

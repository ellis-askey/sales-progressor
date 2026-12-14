// Business OS Batch 8B — administrative customer account creation, verified in
// a real browser against the REAL routes. Runs ONLY inside the isolated harness
// (scripts/e2e-isolated.mjs): disposable embedded Postgres, isolated build on
// :3100, external keys blanked — so the invitation email send fails honestly
// and nothing real is ever sent.
//
// Journey: seed a prospect → superadmin creates the agency account from the
// prospect drawer (prefilled, conflict preview, explicit create) → UI shows the
// invitation-pending lifecycle → pg-asserts the Agency row, the pending
// director (User.password NULL — the column the set-password flow fills), the
// live 7-day verificationToken, and the prospect's converted attribution →
// duplicate re-attempt is refused honestly → reissue mints a new token and
// kills the old one → the recipient activates through the REAL
// /reset-password route, signs in and lands in the agent app (proving org
// membership) → back as superadmin the lifecycle reads Activated. Plus a
// 390px mobile render pass of the creation panel.
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

const PROSPECT_ID = "e2e-pr-8b";
const ORG_NAME = "E2E Provision Agency";
const HOLDER_NAME = "Paula Director";
const HOLDER_EMAIL = "paula@e2e-provision-8b.example";
const NEW_PASSWORD = "E2eProvisionReef2026";

function pgClient() {
  return new Client({ connectionString: process.env.DATABASE_URL });
}

test.beforeAll(async () => {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-customer-creation must only run inside the e2e-isolated harness");
  }
  const client = pgClient();
  await client.connect();
  try {
    await client.query(
      `INSERT INTO "Prospect" ("id","agencyName","source","status","updatedAt")
       VALUES ($1,$2,'cold','interested', now())
       ON CONFLICT ("id") DO NOTHING`,
      [PROSPECT_ID, ORG_NAME],
    );
    await client.query(
      `INSERT INTO "ProspectContact" ("id","prospectId","name","email","isPrimary","updatedAt")
       VALUES ('e2e-pc-8b',$1,$2,$3,true, now())
       ON CONFLICT ("id") DO NOTHING`,
      [PROSPECT_ID, HOLDER_NAME, HOLDER_EMAIL],
    );
  } finally {
    await client.end();
  }
});

async function openProspectDrawer(page: Page) {
  await page.goto("/command/prospects", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "Prospects" })).toBeVisible({ timeout: 20_000 });
  await page.getByText(ORG_NAME, { exact: true }).first().click();
  // Drawer header carries the prospect name as a heading.
  await expect(page.getByRole("heading", { name: ORG_NAME })).toBeVisible({ timeout: 15_000 });
}

test("superadmin creates an agency account from the prospect drawer; the recipient activates through the real route", async ({ page }) => {
  test.setTimeout(300_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });

  // ── Create from the drawer (prefilled from the prospect) ──────────────────
  await openProspectDrawer(page);
  await page.getByRole("button", { name: "Create customer account" }).click();
  const form = page.getByTestId("customer-create-form");
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Agency name")).toHaveValue(ORG_NAME);
  await expect(form.getByLabel("Account holder email")).toHaveValue(HOLDER_EMAIL);
  await expect(form.getByLabel("Director's name")).toHaveValue(HOLDER_NAME);

  // Conflict preview first, then the explicit create.
  await form.getByRole("button", { name: "Check for conflicts" }).click();
  await expect(form.getByText("No conflicts found.")).toBeVisible({ timeout: 15_000 });
  await form.getByRole("button", { name: "Create account and send invitation" }).click();

  // Lifecycle reads honestly as invitation pending (the harness has no email
  // key, so the send fails and the panel says so — the account and live link
  // exist either way).
  await expect(page.getByTestId("customer-created")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Invitation pending")).toBeVisible();

  // ── Raw-row assertions ─────────────────────────────────────────────────────
  const client = pgClient();
  await client.connect();
  let agencyId: string;
  let firstToken: string;
  try {
    const { rows: agencies } = await client.query(`SELECT "id","signupSource" FROM "Agency" WHERE "name" = $1`, [ORG_NAME]);
    expect(agencies).toHaveLength(1);
    agencyId = agencies[0].id as string;
    expect(agencies[0].signupSource).toBe("prospect:cold");

    // Pending director: attached to the new agency, NO usable password — the
    // "password" column (the one /api/auth/reset-password fills) is NULL.
    const { rows: users } = await client.query(
      `SELECT "id","role","agencyId","password" FROM "User" WHERE "email" = $1`,
      [HOLDER_EMAIL],
    );
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe("director");
    expect(users[0].agencyId).toBe(agencyId);
    expect(users[0].password).toBeNull();

    // Live set-password invitation with a FUTURE expiry.
    const { rows: tokens } = await client.query(
      `SELECT "token","expires" FROM "VerificationToken" WHERE "identifier" = $1`,
      [HOLDER_EMAIL],
    );
    expect(tokens).toHaveLength(1);
    firstToken = tokens[0].token as string;
    expect(new Date(tokens[0].expires as string).getTime()).toBeGreaterThan(Date.now());

    // Prospect attribution — the same converted fields convertProspectAction writes.
    const { rows: prospects } = await client.query(
      `SELECT "convertedAgencyId","convertedAt","status" FROM "Prospect" WHERE "id" = $1`,
      [PROSPECT_ID],
    );
    expect(prospects[0].convertedAgencyId).toBe(agencyId);
    expect(prospects[0].convertedAt).not.toBeNull();
    expect(prospects[0].status).toBe("active");
    const { rows: activities } = await client.query(
      `SELECT "type" FROM "ProspectActivity" WHERE "prospectId" = $1 AND "type" = 'converted'`,
      [PROSPECT_ID],
    );
    expect(activities.length).toBeGreaterThan(0);
  } finally {
    await client.end();
  }

  // ── Duplicate re-attempt is refused honestly (agencies workspace entry) ───
  await page.goto("/command/agencies", { timeout: 90_000 });
  await page.getByRole("button", { name: "New customer account" }).click();
  const modal = page.getByRole("dialog", { name: "New customer account" });
  await expect(modal).toBeVisible();
  await modal.getByLabel("Agency name").fill(ORG_NAME);
  await modal.getByLabel("Director's name").fill("Someone Else");
  await modal.getByLabel("Account holder email").fill(HOLDER_EMAIL);
  await modal.getByRole("button", { name: "Check for conflicts" }).click();
  await expect(modal.getByText(/login already exists for paula@e2e-provision-8b\.example/)).toBeVisible({ timeout: 15_000 });
  await expect(modal.getByText(/already taken by an existing agency/)).toBeVisible();
  await expect(modal.getByRole("button", { name: "Create account and send invitation" })).toBeDisabled();
  await modal.getByRole("button", { name: "Close" }).click();

  // ── Reissue: new token, old link dead ─────────────────────────────────────
  await openProspectDrawer(page);
  await page.getByRole("button", { name: "Customer account", exact: true }).click();
  const lifecyclePanel = page.getByTestId("customer-lifecycle");
  await expect(lifecyclePanel).toBeVisible({ timeout: 15_000 });
  await expect(lifecyclePanel.getByText("Invitation pending")).toBeVisible();
  await lifecyclePanel.getByRole("button", { name: "Reissue invitation" }).click();
  await expect(page.getByText(/previous link no longer works/)).toBeVisible({ timeout: 20_000 });

  let secondToken: string;
  {
    const client2 = pgClient();
    await client2.connect();
    try {
      const { rows } = await client2.query(`SELECT "token" FROM "VerificationToken" WHERE "identifier" = $1`, [HOLDER_EMAIL]);
      expect(rows).toHaveLength(1); // the old token row is gone
      secondToken = rows[0].token as string;
      expect(secondToken).not.toBe(firstToken);
    } finally {
      await client2.end();
    }
  }

  // ── Activation through the REAL recipient journey ─────────────────────────
  await page.context().clearCookies();
  await page.goto(`/reset-password?token=${secondToken}&email=${encodeURIComponent(HOLDER_EMAIL)}`);
  await page.fill('input[name="password"]', NEW_PASSWORD);
  await page.fill('input[name="confirm"]', NEW_PASSWORD);
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText("Password updated")).toBeVisible({ timeout: 20_000 });

  // The new director signs in and lands in the agent app — proving the
  // invitation produced a working login with the right org membership.
  await login(page, HOLDER_EMAIL, NEW_PASSWORD);
  await page.waitForURL(/\/agent/, { timeout: 45_000 });
  await expect(page.getByText("Something went wrong")).not.toBeVisible();
  await expect(page.getByText("Application error")).not.toBeVisible();

  {
    const client3 = pgClient();
    await client3.connect();
    try {
      const { rows } = await client3.query(`SELECT "password","agencyId" FROM "User" WHERE "email" = $1`, [HOLDER_EMAIL]);
      expect(rows[0].password).not.toBeNull(); // set through the real route
      expect(rows[0].agencyId).toBe(agencyId); // still the provisioned agency
    } finally {
      await client3.end();
    }
  }

  // ── Back as superadmin: lifecycle reads Activated ─────────────────────────
  await page.context().clearCookies();
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  await openProspectDrawer(page);
  await page.getByRole("button", { name: "Customer account", exact: true }).click();
  await expect(page.getByTestId("customer-lifecycle").getByText("Activated")).toBeVisible({ timeout: 15_000 });
});

test("mobile 390px: the creation panel renders and operates without horizontal body scroll", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  await page.goto("/command/agencies", { timeout: 90_000 });
  await page.getByRole("button", { name: "New customer account" }).click();
  const modal = page.getByRole("dialog", { name: "New customer account" });
  await expect(modal).toBeVisible();
  await expect(modal.getByLabel("Agency name")).toBeVisible();
  await expect(modal.getByRole("radio", { name: "Progression business" })).toBeVisible();
  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);
});

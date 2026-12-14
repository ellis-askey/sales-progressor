// Business OS Batch 8E — outreach connection card (Growth → Inbox), verified
// in a browser inside the isolated harness ONLY (scripts/e2e-isolated.mjs:
// disposable embedded Postgres, isolated build on :3100, external keys
// blanked — no Microsoft call can succeed, and none is attempted: the card is
// driven purely by seeded OutlookConnection rows via pg). Signs in as the
// seeded hybrid-superadmin. Covers: the honest not-connected state with a
// truthful Connect affordance, the missing-scopes Entra next-action, the
// healthy state's distinct member/mailbox identities with both activation
// switches restated OFF, and the 390px mobile pass.
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";
const MEMBER = "member@salesprogressorapp.co.uk";
const SHARED_SCOPES = "offline_access User.Read Mail.ReadWrite.Shared Mail.Send.Shared";
const INSUFFICIENT_SCOPES = "offline_access User.Read Mail.Read Mail.Send";
const ENTRA_LAST_ERROR =
  "missing shared-mailbox permissions — grant admin consent for Mail.ReadWrite.Shared and Mail.Send.Shared in Entra, then reconnect";

let connectionId: string;

async function withPg<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

test.beforeAll(async () => {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-outreach-connect must only run inside the e2e-isolated harness");
  }
  await withPg(async (client) => {
    const { rows: users } = await client.query(`SELECT "id" FROM "User" WHERE "email" = $1`, [SUPERADMIN]);
    if (!users[0]) throw new Error("seeded superadmin missing");
    // Reuse the outreach connection other Business OS specs may have seeded; create it when
    // this spec runs alone. Synthetic creds — never used (the harness blanks external keys).
    await client.query(
      `INSERT INTO "OutlookConnection"
        ("id","userId","microsoftUserId","email","accessToken","refreshToken","tokenExpiresAt","scope","purpose","lastInboxSyncAt","updatedAt")
       VALUES ('e2e-oc-outreach',$1,'e2e-ms-id',$2,'enc:aa:bb','enc:cc:dd', now() + interval '1 hour',$3,'outreach', now(), now())
       ON CONFLICT ("id") DO NOTHING`,
      [users[0].id, MEMBER, SHARED_SCOPES],
    );
    const { rows } = await client.query(
      `SELECT "id" FROM "OutlookConnection" WHERE "purpose" IN ('outreach','outreach_e2e_parked') ORDER BY "createdAt" LIMIT 1`,
    );
    if (!rows[0]) throw new Error("no outreach connection row available");
    connectionId = rows[0].id as string;
  });
});

// Put the shared row into exactly the state a test needs (idempotent — also
// un-parks it if an earlier test failed midway).
async function setConnectionState(s: {
  parked?: boolean;
  scope?: string;
  needsReconnect?: boolean;
  lastError?: string | null;
  synced?: boolean;
}) {
  await withPg(async (client) => {
    await client.query(
      `UPDATE "OutlookConnection"
         SET "purpose" = $2,
             "scope" = $3,
             "needsReconnect" = $4,
             "lastError" = $5,
             "lastInboxSyncAt" = ${s.synced === false ? "NULL" : "now()"},
             "updatedAt" = now()
       WHERE "id" = $1`,
      [
        connectionId,
        s.parked ? "outreach_e2e_parked" : "outreach",
        s.scope ?? SHARED_SCOPES,
        s.needsReconnect ?? false,
        s.lastError ?? null,
      ],
    );
  });
}

async function openInbox(page: Page) {
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/growth?tab=inbox", { timeout: 90_000 });
  await expect(page.getByTestId("outreach-connection-card")).toBeVisible({ timeout: 20000 });
}

test("no connection: honest not-connected state with a truthful Connect affordance", async ({ page }) => {
  await setConnectionState({ parked: true });
  await openInbox(page);

  const card = page.getByTestId("outreach-connection-card");
  await expect(card.getByTestId("occ-status")).toHaveText("not connected");
  // The Connect affordance is a real link to the superadmin-gated OAuth route —
  // present and truthful, not a dead control.
  const connect = card.getByRole("link", { name: "Connect outreach mailbox" });
  await expect(connect).toBeVisible();
  await expect(connect).toHaveAttribute("href", "/api/integrations/outlook/connect-outreach");
  // No identity is claimed while nothing is connected.
  await expect(card.getByTestId("occ-identity")).toHaveCount(0);
  // Connection ≠ activation is stated even before connecting.
  await expect(card.getByText(/Campaign dispatch switch:/)).toBeVisible();

  await page.screenshot({ path: "e2e/.artifacts/batch8e-connect-not-connected.png", fullPage: true });
});

test("missing scopes: the exact Entra admin-consent next-action is shown, with Reconnect", async ({ page }) => {
  await setConnectionState({
    scope: INSUFFICIENT_SCOPES,
    needsReconnect: true,
    lastError: ENTRA_LAST_ERROR,
    synced: false,
  });
  await openInbox(page);

  const card = page.getByTestId("outreach-connection-card");
  await expect(card.getByTestId("occ-status")).toHaveText("missing permissions");
  // The honest next-action (appears as the instruction; the stored lastError
  // repeats it in the detail line — match the first occurrence).
  await expect(
    card.getByText(/grant admin consent for Mail\.ReadWrite\.Shared and Mail\.Send\.Shared in Entra, then reconnect/i).first(),
  ).toBeVisible();
  await expect(card.getByRole("link", { name: "Reconnect" })).toBeVisible();
  // A half-consented connection gets no sync affordance.
  await expect(card.getByRole("button", { name: /Run first sync/i })).toHaveCount(0);

  await page.screenshot({ path: "e2e/.artifacts/batch8e-connect-missing-scopes.png", fullPage: true });
});

test("healthy: member and shared-mailbox identities shown distinctly; both activation switches OFF", async ({ page }) => {
  await setConnectionState({ scope: SHARED_SCOPES, needsReconnect: false, lastError: null, synced: true });
  await openInbox(page);

  const card = page.getByTestId("outreach-connection-card");
  await expect(card.getByTestId("occ-status")).toHaveText("connected");
  // The two identities, kept distinct: the member credential that signed in vs
  // the shared mailbox everything sends as.
  const identity = card.getByTestId("occ-identity");
  await expect(identity).toContainText(`Signed in as ${MEMBER}`);
  await expect(identity).toContainText("sending as hello@salesprogressorapp.co.uk");
  // Connection ≠ activation: both switches restated OFF on the card.
  const switches = card.getByText(/Campaign dispatch switch:/);
  await expect(switches).toContainText("OFF");
  await expect(switches).toContainText("reply switch:");
  await expect(card.getByText("ON", { exact: true })).toHaveCount(0);
  // Disconnect offered (superadmin-only surface); Connect no longer shown.
  await expect(card.getByRole("button", { name: "Disconnect" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Connect outreach mailbox" })).toHaveCount(0);

  await page.screenshot({ path: "e2e/.artifacts/batch8e-connect-healthy.png", fullPage: true });
});

test("mobile 390px: the connection card renders without horizontal overflow", async ({ page }) => {
  await setConnectionState({ scope: SHARED_SCOPES, needsReconnect: false, lastError: null, synced: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await openInbox(page);

  const card = page.getByTestId("outreach-connection-card");
  await expect(card.getByTestId("occ-status")).toHaveText("connected");
  await expect(card.getByTestId("occ-identity")).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.screenshot({ path: "e2e/.artifacts/batch8e-connect-mobile.png", fullPage: true });
});

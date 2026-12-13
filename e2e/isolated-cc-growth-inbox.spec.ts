// Business OS Batch 5 §3.6 — authenticated Growth → Inbox verification.
// Runs ONLY inside the isolated harness (scripts/e2e-isolated.mjs): disposable
// embedded Postgres, isolated build on :3100, external keys blanked. Signs in
// as the seeded hybrid-superadmin (TOTP/step-up bypassed for hybrid by design).
// Verifies the pilot reply surface end-to-end in a browser: honest mailbox +
// dispatch state, the four-way funnel distinction (§3.2), uncertain-send
// visibility (§3.3), replies with prospect context, unmatched triage,
// opt-outs, NDRs and mailbox-confirmed sent — desktop AND mobile.
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

test.beforeAll(async () => {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-cc-growth-inbox must only run inside the e2e-isolated harness");
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows: users } = await client.query(`SELECT "id" FROM "User" WHERE "email" = $1`, [SUPERADMIN]);
    if (!users[0]) throw new Error("seeded superadmin missing");
    const userId = users[0].id as string;

    // Outreach connection (synthetic creds — never used; the harness blanks keys).
    await client.query(
      `INSERT INTO "OutlookConnection"
        ("id","userId","microsoftUserId","email","accessToken","refreshToken","tokenExpiresAt","scope","purpose","lastInboxSyncAt","updatedAt")
       VALUES ('e2e-oc-outreach',$1,'e2e-ms-id','member@salesprogressorapp.co.uk','enc:aa:bb','enc:cc:dd', now() + interval '1 hour','Mail.ReadWrite.Shared Mail.Send.Shared','outreach', now() - interval '2 minutes', now())
       ON CONFLICT ("id") DO NOTHING`,
      [userId],
    );

    // Prospects: one replied, one opted out.
    await client.query(
      `INSERT INTO "Prospect" ("id","agencyName","source","status","updatedAt") VALUES
        ('e2e-pr-replied','E2E Replied Agency','cold','replied', now()),
        ('e2e-pr-optout','E2E OptOut Agency','cold','replied', now())
       ON CONFLICT ("id") DO NOTHING`,
    );
    await client.query(`UPDATE "Prospect" SET "optedOutAt" = now() WHERE "id" = 'e2e-pr-optout'`);

    // An experiment + ProspectEmail rows: one accepted, one UNCERTAIN (visible §3.3 state).
    await client.query(
      `INSERT INTO "OutreachExperiment" ("id","title","updatedAt") VALUES ('e2e-exp','E2E Funnel Experiment', now())
       ON CONFLICT ("id") DO NOTHING`,
    );
    await client.query(
      `INSERT INTO "ProspectEmail"
        ("id","prospectId","toEmail","subject","body","experimentId","sendDedupeKey","sendState","dispatchStartedAt","acceptedAt","sgMessageId","attemptCount")
       VALUES
        ('e2e-pe-acc','e2e-pr-replied','replied@agency.example','Hello there','b','e2e-exp','e2e-exp:e2e-pr-replied:0','accepted', now() - interval '50 minutes', now() - interval '49 minutes','IMM-E2E-1',1),
        ('e2e-pe-unc','e2e-pr-optout','optout@agency.example','Quick question','b','e2e-exp','e2e-exp:e2e-pr-optout:0','uncertain', now() - interval '40 minutes', NULL, NULL,1)
       ON CONFLICT ("id") DO NOTHING`,
    );
    await client.query(
      `UPDATE "ProspectEmail" SET "failReason" = 'UNRESOLVABLE: no provider id captured — requires manual mailbox check.' WHERE "id" = 'e2e-pe-unc'`,
    );

    // Ledger: a mailbox-confirmed sent row (matched), a reply, an NDR, an unmatched.
    await client.query(
      `INSERT INTO "OutreachMailboxMessage"
        ("id","connectionId","folder","direction","providerMessageId","conversationId","fromEmail","toEmail","subject","receivedAt","classification","matchedProspectId","matchedProspectEmailId","processedAt")
       VALUES
        ('e2e-mm-sent','e2e-oc-outreach','sentitems','outbound','IMM-E2E-1','conv-1','hello@salesprogressorapp.co.uk','replied@agency.example','Hello there', now() - interval '48 minutes','sent','e2e-pr-replied','e2e-pe-acc', now()),
        ('e2e-mm-reply','e2e-oc-outreach','inbox','inbound','IMM-E2E-R1','conv-1','replied@agency.example',NULL,'RE: Hello there — interested', now() - interval '30 minutes','reply','e2e-pr-replied','e2e-pe-acc', now()),
        ('e2e-mm-ndr','e2e-oc-outreach','inbox','inbound','IMM-E2E-N1',NULL,'postmaster@agency.example',NULL,'Undeliverable: Quick question', now() - interval '20 minutes','ndr',NULL,NULL, now()),
        ('e2e-mm-unm','e2e-oc-outreach','inbox','inbound','IMM-E2E-U1',NULL,'random@somewhere.example',NULL,'Invoice attached', now() - interval '10 minutes','unmatched',NULL,NULL,NULL)
       ON CONFLICT ("id") DO NOTHING`,
    );
  } finally {
    await client.end();
  }
});

async function openInbox(page: Page) {
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/growth?tab=inbox", { timeout: 90_000 });
  await expect(page.getByText(/outreach mailbox/i).first()).toBeVisible({ timeout: 20000 });
}

test("Growth Inbox: honest state, funnel distinctions, uncertain visibility, reply/triage lists (desktop)", async ({ page }) => {
  await openInbox(page);

  // Honest operational state: dispatch off by default (kill-switch), mailbox state shown.
  await expect(page.getByText(/off \(kill-switch\)/i)).toBeVisible();

  // §3.2 funnel: four DISTINCT stages + uncertain, with the seeded counts.
  await expect(page.getByText("Dispatch attempts")).toBeVisible();
  await expect(page.getByText("Provider accepted")).toBeVisible();
  // exact: the "Sent — mailbox-confirmed" list heading also contains the phrase
  await expect(page.getByText("Mailbox-confirmed", { exact: true })).toBeVisible();
  await expect(page.getByText("Prospects contacted")).toBeVisible();
  const funnel = page.locator("section", { has: page.getByText("Sending funnel") });
  await expect(funnel.getByText("2", { exact: true })).toBeVisible(); // attempts (acc + unc)

  // §3.3: the uncertain send is VISIBLE, marked for human resolution, and
  // explained (holds allowance; step cannot re-dispatch).
  await expect(page.getByText(/uncertain sends — awaiting evidence or manual resolution/i)).toBeVisible();
  await expect(page.getByText(/UNRESOLVABLE: no provider id captured/i)).toBeVisible();
  await expect(page.getByText(/hold their daily-allowance slot/i)).toBeVisible();

  // Replies with prospect context linking to the prospect.
  await expect(page.getByText("RE: Hello there — interested")).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Replied Agency" })).toBeVisible();

  // Unmatched triage (never silently dropped), opt-outs, NDRs, mailbox-confirmed sent.
  await expect(page.getByText(/1 need triage/i)).toBeVisible();
  await expect(page.getByText("Invoice attached")).toBeVisible();
  await expect(page.getByText("E2E OptOut Agency")).toBeVisible();
  await expect(page.getByText("Undeliverable: Quick question")).toBeVisible();
  await expect(page.getByText(/sent — mailbox-confirmed/i)).toBeVisible();
  await expect(page.getByText(/NOT recipient delivery/i)).toBeVisible();

  await page.screenshot({ path: "e2e/.artifacts/batch5-growth-inbox-desktop.png", fullPage: true });
});

test("Growth Inbox renders on mobile (390px) without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openInbox(page);

  await expect(page.getByText("Mailbox-confirmed", { exact: true })).toBeVisible();
  await expect(page.getByText(/uncertain sends/i)).toBeVisible();
  await expect(page.getByText("RE: Hello there — interested")).toBeVisible();

  // No horizontal scroll: document width must not exceed the viewport.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.screenshot({ path: "e2e/.artifacts/batch5-growth-inbox-mobile.png", fullPage: true });
});

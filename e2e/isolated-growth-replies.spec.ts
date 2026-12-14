// Business OS Batch 7 §2.2 — Growth inbox response workflow corrections,
// verified in a real browser. Runs ONLY inside the isolated harness
// (scripts/e2e-isolated.mjs): disposable embedded Postgres, isolated build on
// :3100, external keys blanked. Signs in as the seeded hybrid-superadmin
// (TOTP/step-up bypassed for hybrid by design).
//
// Verifies correction A (real inbound content): a HOSTILE email body — seeded
// through the REAL server-side sanitiser (sanitiseEmailHtml, imported below) —
// renders its actual text with no script execution, remote images blocked
// behind the placeholder, links hardened with their true host shown, and the
// quoted history collapsed behind a toggle. Verifies correction B (reply state
// machine): a FAILED attempt renders retry-available, an UNCERTAIN attempt
// renders do-not-retry with the existing resolution controls, and the approve
// flow reaches the HONEST replies_disabled block (the replies switch defaults
// OFF; the harness env is fixed at app start, so the enabled-switch scenario
// cannot be exercised per-spec — asserted as the default-off state and noted).
import { test, expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { login } from "./helpers";
import { sanitiseEmailHtml, htmlToPlainText } from "../lib/outreach/message-content";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

// The hostile fixture (founder-specified shape): <script>, an inline event
// handler, a remote <img>, a mailto + https link, and a gmail_quote block.
const HOSTILE_HTML = [
  "<p>Hi Ellis, interested. What does it cost for 3 branches?</p>",
  '<p onclick="window.__stolen=true">See <a href="https://prospect-site.example/pricing">your pricing page</a> for context.</p>',
  "<script>document.body.insertAdjacentHTML('beforeend','<div id=\"e2e-pwned\">pwned</div>');</script>",
  '<img src="https://evil.example/pixel.png" width="1" height="1">',
  '<p>Or email <a href="mailto:sarah@agency.example">sarah@agency.example</a>.</p>',
  '<div class="gmail_quote">On Mon, 14 Dec 2026, hello@salesprogressorapp.co.uk wrote:<blockquote>Our original email body</blockquote></div>',
].join("\n");

test.beforeAll(async () => {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-growth-replies must only run inside the e2e-isolated harness");
  }
  // The cached body columns are produced by the REAL sanitiser — the browser
  // then proves what that sanitiser output actually does (and doesn't do).
  const bodyHtmlSanitised = sanitiseEmailHtml(HOSTILE_HTML);
  const bodyText = htmlToPlainText(bodyHtmlSanitised);

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows: users } = await client.query(`SELECT "id" FROM "User" WHERE "email" = $1`, [SUPERADMIN]);
    if (!users[0]) throw new Error("seeded superadmin missing");
    const userId = users[0].id as string;

    // Outreach connection (synthetic creds — never used; the harness blanks
    // keys and OUTREACH_MAILBOX_ADDRESS is unset, so the Graph client is null).
    // Same row id as isolated-cc-growth-inbox; bare ON CONFLICT so whichever
    // spec runs first wins idempotently.
    await client.query(
      `INSERT INTO "OutlookConnection"
        ("id","userId","microsoftUserId","email","accessToken","refreshToken","tokenExpiresAt","scope","purpose","lastInboxSyncAt","updatedAt")
       VALUES ('e2e-oc-outreach',$1,'e2e-ms-id','member@salesprogressorapp.co.uk','enc:aa:bb','enc:cc:dd', now() + interval '1 hour','Mail.ReadWrite.Shared Mail.Send.Shared','outreach', now() - interval '2 minutes', now())
       ON CONFLICT DO NOTHING`,
      [userId],
    );

    await client.query(
      `INSERT INTO "Prospect" ("id","agencyName","source","status","updatedAt") VALUES
        ('e2e-pr-conv','E2E Correspondence Agency','cold','replied', now())
       ON CONFLICT ("id") DO NOTHING`,
    );

    // Campaign context for the thread: the step they received.
    await client.query(
      `INSERT INTO "OutreachExperiment" ("id","title","updatedAt") VALUES ('e2e-exp7','E2E Replies Campaign', now())
       ON CONFLICT ("id") DO NOTHING`,
    );
    await client.query(
      `INSERT INTO "ProspectEmail"
        ("id","prospectId","toEmail","subject","body","experimentId","sendDedupeKey","sendState","dispatchStartedAt","acceptedAt","sgMessageId","attemptCount")
       VALUES
        ('e2e-pe7-out','e2e-pr-conv','sarah@agency.example','Progression for 3 branches','Hi Sarah, quick one about progression.','e2e-exp7','e2e-exp7:e2e-pr-conv:0','accepted', now() - interval '2 days', now() - interval '2 days','IMM-E2E7-OUT',1)
       ON CONFLICT ("id") DO NOTHING`,
    );

    // Reply attempts for correction B:
    // - e2e-pe7-failed: failed BEFORE acceptance; its ledger claim was released,
    //   so it is only findable via the [ledger:…] failReason marker → "failed",
    //   retry available.
    // - e2e-pe7-unc: ambiguous send; the ledger claim is KEPT → "uncertain",
    //   do not retry, resolution controls.
    await client.query(
      `INSERT INTO "ProspectEmail"
        ("id","prospectId","toEmail","subject","body","templateKey","sendState","dispatchStartedAt","sgMessageId","failReason","attemptCount")
       VALUES
        ('e2e-pe7-failed','e2e-pr-conv','sarah@agency.example','Re: A question about onboarding','b','growth-inbox-reply','failed_before_acceptance', now() - interval '3 hours', NULL,'[ledger:e2e-mm7-failed] reply draft failed: 403',1),
        ('e2e-pe7-unc','e2e-pr-conv','sarah@agency.example','Re: Can you call tomorrow','b','growth-inbox-reply','uncertain', now() - interval '2 hours','REPLY-IMM-E2E7','UNCERTAIN_SEND:REPLY-IMM-E2E7:timeout',1)
       ON CONFLICT ("id") DO NOTHING`,
    );

    // Ledger: outbound sent row for thread history + three inbound replies —
    // the hostile-content conversation (awaiting), a failed-attempt row
    // (claim released → NULL respondedByEmailId) and an uncertain-attempt row
    // (claim held). respondedAt stays NULL everywhere: nothing here was ever
    // provider-accepted, so nothing may read as answered.
    await client.query(
      `INSERT INTO "OutreachMailboxMessage"
        ("id","connectionId","folder","direction","providerMessageId","conversationId","fromEmail","toEmail","subject","receivedAt","classification","matchedProspectId","matchedProspectEmailId","processedAt","respondedByEmailId","bodyText","bodyHtmlSanitised","bodyFetchedAt")
       VALUES
        ('e2e-mm7-sent','e2e-oc-outreach','sentitems','outbound','IMM-E2E7-OUT','conv-e2e7','hello@salesprogressorapp.co.uk','sarah@agency.example','Progression for 3 branches', now() - interval '2 days','sent','e2e-pr-conv','e2e-pe7-out', now(), NULL, NULL, NULL, NULL),
        ('e2e-mm7-hostile','e2e-oc-outreach','inbox','inbound','IMM-E2E7-IN1','conv-e2e7','sarah@agency.example',NULL,'Re: Progression for 3 branches', now() - interval '1 hour','reply','e2e-pr-conv','e2e-pe7-out', now(), NULL, $1, $2, now()),
        ('e2e-mm7-failed','e2e-oc-outreach','inbox','inbound','IMM-E2E7-IN2',NULL,'sarah@agency.example',NULL,'A question about onboarding', now() - interval '4 hours','reply','e2e-pr-conv',NULL, now(), NULL, NULL, NULL, NULL),
        ('e2e-mm7-unc','e2e-oc-outreach','inbox','inbound','IMM-E2E7-IN3',NULL,'sarah@agency.example',NULL,'Can you call tomorrow', now() - interval '3 hours','reply','e2e-pr-conv',NULL, now(),'e2e-pe7-unc', NULL, NULL, NULL)
       ON CONFLICT DO NOTHING`,
      [bodyText, bodyHtmlSanitised],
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

test("hostile inbound content renders real text safely: no script, blocked images, hardened links, quoted toggle", async ({ page }) => {
  await openInbox(page);

  // Replies are OFF by default — the separate switch chip states it. (The
  // harness app env is fixed at start, so the enabled-switch scenario cannot
  // be exercised per-spec; the default-off posture is what we assert.)
  await expect(page.getByText("off (separate switch)")).toBeVisible();

  // The hostile conversation is OUTSTANDING (never answered) — open it.
  const row = page.locator("div.px-5", { hasText: "Re: Progression for 3 branches" }).first();
  await row.getByRole("button", { name: "Open conversation" }).click();

  // Prospect + campaign context strip.
  await expect(page.getByRole("link", { name: "E2E Correspondence Agency" }).first()).toBeVisible();
  await expect(page.getByText("campaign: E2E Replies Campaign (step 1)")).toBeVisible();
  // Thread history: our own sent body renders alongside.
  await expect(page.getByText("Hi Sarah, quick one about progression.")).toBeVisible();

  // The REAL message text, inside the sandboxed iframe.
  const frame = page.frameLocator('iframe[title="Message content"]');
  await expect(frame.getByText("What does it cost for 3 branches?")).toBeVisible();

  // No script executed anywhere: the fixture's injection marker must not exist
  // in the page OR the frame, and the onclick handler payload never ran.
  await expect(page.locator("#e2e-pwned")).toHaveCount(0);
  await expect(frame.locator("#e2e-pwned")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __stolen?: boolean }).__stolen)).toBeUndefined();

  // Remote image replaced by the placeholder; the remote URL is gone entirely.
  await expect(frame.getByText("External image blocked")).toBeVisible();
  await expect(frame.locator('img[src*="evil.example"]')).toHaveCount(0);

  // Links: hardened rel/target, actual host displayed; mailto preserved.
  const httpsLink = frame.locator('a[href="https://prospect-site.example/pricing"]');
  await expect(httpsLink).toBeVisible();
  await expect(httpsLink).toHaveAttribute("rel", "noopener noreferrer nofollow");
  await expect(httpsLink).toHaveAttribute("target", "_blank");
  await expect(frame.getByText("(prospect-site.example)")).toBeVisible();
  await expect(frame.locator('a[href^="mailto:sarah@agency.example"]')).toHaveCount(1);

  // Quoted history: collapsed behind the toggle, expands on demand.
  await expect(frame.getByText("Our original email body")).toBeHidden();
  await page.getByRole("button", { name: "Show quoted text" }).click();
  await expect(frame.getByText("Our original email body")).toBeVisible();
  await page.screenshot({ path: "e2e/.artifacts/batch7-growth-replies-content.png", fullPage: true });

  // Composer: suggest is present (disabled — no AI key in the harness, titled
  // honestly), and the approve flow reaches the HONEST replies_disabled block.
  const suggest = page.getByRole("button", { name: "Suggest a reply" });
  await expect(suggest).toBeVisible();
  await expect(suggest).toBeDisabled();
  await expect(page.getByText(/Replies are switched off/)).toBeVisible();
  await page.getByPlaceholder("Write the reply, or start from a suggestion").fill("Thanks Sarah, happy to talk pricing for three branches.");
  await page.getByRole("button", { name: "Approve and send" }).click();
  await page.getByRole("button", { name: "Send the reply" }).click();
  await expect(page.getByText(/blocked: replies_disabled/)).toBeVisible();

  await page.screenshot({ path: "e2e/.artifacts/batch7-growth-replies-desktop.png", fullPage: true });
});

test("reply state machine renders honestly: failed = retry available, uncertain = do not retry + resolution controls", async ({ page }) => {
  await openInbox(page);

  // FAILED attempt (claim released): outstanding, visually distinct, retryable.
  const failedRow = page.locator("div.px-5", { hasText: "A question about onboarding" }).first();
  await expect(failedRow.getByText(/failed before anything was sent/)).toBeVisible();
  await expect(failedRow.getByText(/retry available/)).toBeVisible();
  await failedRow.getByRole("button", { name: "Open conversation" }).click();
  await expect(page.getByText(/retrying is safe/)).toBeVisible();
  // The composer IS open for a failed attempt (that's what retry-available means).
  await expect(page.getByPlaceholder("Write the reply, or start from a suggestion")).toBeVisible();
  // Content for this one was never fetched and the harness has no Graph client:
  // the unavailable state is stated honestly. The exact reason suffix depends on
  // whether a mailbox is configured (not_connected vs could-not-retrieve) — both
  // are honest; assert the stable "unavailable" prefix, not the branch.
  await expect(page.getByText(/Message content unavailable/)).toBeVisible();

  // UNCERTAIN attempt (claim kept): NOT outstanding, do-not-retry, resolution controls.
  await expect(page.getByText("Reply attempts settling — not answered, not retryable")).toBeVisible();
  const uncRow = page.locator("div.px-5", { hasText: "Can you call tomorrow" }).first();
  await expect(uncRow.getByText(/Uncertain — do not retry/)).toBeVisible();
  await uncRow.getByRole("button", { name: "Open conversation" }).click();
  await expect(page.getByText("Reply outcome uncertain — do not retry.")).toBeVisible();
  // No composer — approving again is the duplicate-email path.
  await expect(uncRow.getByPlaceholder("Write the reply, or start from a suggestion")).toHaveCount(0);
  // The EXISTING resolution controls are linked right here.
  await expect(uncRow.getByRole("button", { name: "I found it in Sent Items" })).toBeVisible();
  await expect(uncRow.getByRole("button", { name: "Confirmed never sent" })).toBeVisible();

  await page.screenshot({ path: "e2e/.artifacts/batch7-growth-replies-states.png", fullPage: true });
});

test("Growth inbox with reply workspaces renders on mobile (390px) without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openInbox(page);

  await expect(page.getByText("Re: Progression for 3 branches")).toBeVisible();
  const row = page.locator("div.px-5", { hasText: "Re: Progression for 3 branches" }).first();
  await row.getByRole("button", { name: "Open conversation" }).click();
  const frame = page.frameLocator('iframe[title="Message content"]');
  await expect(frame.getByText("What does it cost for 3 branches?")).toBeVisible();

  // No horizontal scroll: document width must not exceed the viewport.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.screenshot({ path: "e2e/.artifacts/batch7-growth-replies-mobile.png", fullPage: true });
});

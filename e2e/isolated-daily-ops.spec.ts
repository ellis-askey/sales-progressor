// Business OS Batch 6D/7 — Daily Operations band: authenticated UI verification
// in the isolated harness (disposable DB, :3100, external keys blanked).
// Seeds the AUTHORITATIVE records the band composes (call_logged
// ProspectActivity rows exactly as logProspectCallAction writes them, a
// follow-up-due prospect, a waiting_tsp support conversation) straight into the
// isolated DB, then verifies /command/overview renders honest numbers and
// states, that each card links to the workspace that owns its number, that a
// newly completed call reflects automatically on the next load (no second
// manual record), and that 390px has no horizontal overflow.
import { test, expect, type Page } from "@playwright/test";
// Raw pg, NOT @prisma/client (same reason as isolated-cc-monitoring.spec.ts).
import { Client } from "pg";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

// ── Isolated-DB access (guarded) ─────────────────────────────────────────────

function guardedDbUrl(): string {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-daily-ops must only run inside the e2e-isolated harness");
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

// Europe/London day boundaries — the SAME derivation as startOfLondonDay in
// lib/outreach/send-limits.ts, expressed in SQL, so expected counts use the
// exact window the band queries.
const DAY_START_SQL = `(date_trunc('day', (now() AT TIME ZONE 'Europe/London')) AT TIME ZONE 'Europe/London')`;
const DAY_END_SQL = `((date_trunc('day', (now() AT TIME ZONE 'Europe/London')) + interval '1 day') AT TIME ZONE 'Europe/London')`;

// The conversation-outcome subset — mirrors CONVERSATION_OUTCOMES in
// lib/command/daily-ops.ts.
const CONVERSATION_OUTCOMES_SQL = `('spoke','interested','call_back','not_interested')`;

async function expectedCounts() {
  return withDb(async (c) => {
    const logged = await c.query(
      `SELECT count(*)::int AS n FROM "ProspectActivity"
       WHERE "type" = 'call_logged' AND "occurredAt" >= ${DAY_START_SQL}`,
    );
    const conversations = await c.query(
      `SELECT count(*)::int AS n FROM "ProspectActivity"
       WHERE "type" = 'call_logged' AND "occurredAt" >= ${DAY_START_SQL}
         AND ("metadata"->>'outcome') IN ${CONVERSATION_OUTCOMES_SQL}`,
    );
    const followUpsDue = await c.query(
      `SELECT count(*)::int AS n FROM "Prospect"
       WHERE "nextFollowUpAt" <= ${DAY_END_SQL} AND "archivedAt" IS NULL AND "optedOutAt" IS NULL`,
    );
    const waitingTsp = await c.query(
      `SELECT count(*)::int AS n FROM "SupportConversation" WHERE "status" = 'waiting_tsp'`,
    );
    const openWaiting = await c.query(
      `SELECT count(*)::int AS n FROM "SupportConversation" sc
       WHERE sc."status" = 'open'
         AND (SELECT sm."senderKind" FROM "SupportMessage" sm
              WHERE sm."conversationId" = sc."id"
              ORDER BY sm."createdAt" DESC LIMIT 1) = 'customer'`,
    );
    return {
      logged: logged.rows[0].n as number,
      conversations: conversations.rows[0].n as number,
      followUpsDue: followUpsDue.rows[0].n as number,
      waitingOnUs: (waitingTsp.rows[0].n as number) + (openWaiting.rows[0].n as number),
    };
  });
}

// ── Seed the authoritative records the band composes ─────────────────────────
// Shapes verified against the writers: logProspectCallAction stores
// type:"call_logged" with metadata { outcome: <CALL_OUTCOMES> }
// (app/actions/prospects.ts); support rows match lib/services/support/service.

test.beforeAll(async () => {
  await withDb(async (c) => {
    await c.query(
      `INSERT INTO "Prospect" ("id","agencyName","updatedAt")
       VALUES ('e2e-dop-p1','E2E Daily Ops Agency', now())
       ON CONFLICT ("id") DO NOTHING`,
    );
    await c.query(
      `INSERT INTO "Prospect" ("id","agencyName","nextFollowUpAt","updatedAt")
       VALUES ('e2e-dop-p2','E2E Follow-up Agency', now(), now())
       ON CONFLICT ("id") DO NOTHING`,
    );
    // 3 calls today: 2 real conversations (spoke, interested) + 1 attempt.
    await c.query(
      `INSERT INTO "ProspectActivity" ("id","prospectId","type","occurredAt","summary","metadata") VALUES
       ('e2e-dop-call-1','e2e-dop-p1','call_logged', now(), 'Call: Spoke',        '{"outcome":"spoke"}'::jsonb),
       ('e2e-dop-call-2','e2e-dop-p1','call_logged', now(), 'Call: Interested',   '{"outcome":"interested"}'::jsonb),
       ('e2e-dop-call-3','e2e-dop-p1','call_logged', now(), 'Call: No answer',    '{"outcome":"no_answer"}'::jsonb)
       ON CONFLICT ("id") DO NOTHING`,
    );
    // A support conversation waiting on us, owned by the seeded Hartwell
    // director's agency, with a customer message.
    const user = await c.query(
      `SELECT "id","agencyId" FROM "User" WHERE "email" = 'alex@hartwellpartners.co.uk'`,
    );
    if (user.rows.length !== 1 || !user.rows[0].agencyId) {
      throw new Error("expected the seeded Hartwell director (alex@hartwellpartners.co.uk) with an agencyId");
    }
    await c.query(
      `INSERT INTO "SupportConversation" ("id","agencyId","openedById","subject","status","lastMessageAt","lastPreview")
       VALUES ('e2e-dop-convo',$1,$2,'E2E daily ops support','waiting_tsp', now(), 'E2E daily ops support question')
       ON CONFLICT ("id") DO NOTHING`,
      [user.rows[0].agencyId, user.rows[0].id],
    );
    await c.query(
      `INSERT INTO "SupportMessage" ("id","conversationId","senderKind","senderUserId","body")
       VALUES ('e2e-dop-msg','e2e-dop-convo','customer',$1,'E2E daily ops support question')
       ON CONFLICT ("id") DO NOTHING`,
      [user.rows[0].id],
    );
  });
});

// ── Helpers ──────────────────────────────────────────────────────────────────

async function openOverview(page: Page) {
  // First hit on a cold `next start` warms a large module graph; warmed loads
  // are fast (same allowance as the other isolated CC specs).
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/overview", { timeout: 90_000 });
  await expect(page.getByText("Daily operations").first()).toBeVisible({ timeout: 30000 });
}

function callsCard(page: Page) {
  return page.locator('a[href="/command/prospects"]').filter({ hasText: "Calls" });
}

// Calls is honest about non-working days (weekend/bank holiday): the target
// bar only renders on working days, so assert whichever truth today carries.
async function expectCallsCard(page: Page, logged: number, conversations: number) {
  const card = callsCard(page);
  await expect(card).toBeVisible();
  const nonWorking = await card
    .getByText("Not a working day")
    .isVisible()
    .catch(() => false);
  if (nonWorking) {
    await expect(card).toContainText(`${logged} logged anyway`);
  } else {
    await expect(card).toContainText(`${logged}/20`);
    await expect(card).toContainText(`${conversations} conversation`);
  }
  return nonWorking;
}

// ── 1. The band renders seeded truth with honest states + correct links ──────

test("Daily operations composes the seeded records honestly, each card linking to its workspace", async ({ page }) => {
  const expected = await expectedCounts();
  // Sanity: the seed landed (other specs may add more — counts come from pg).
  expect(expected.logged).toBeGreaterThanOrEqual(3);
  expect(expected.conversations).toBeGreaterThanOrEqual(2);
  expect(expected.followUpsDue).toBeGreaterThanOrEqual(1);
  expect(expected.waitingOnUs).toBeGreaterThanOrEqual(1);

  await openOverview(page);

  // Calls — 3 logged (2 conversations) against the 20 target on working days.
  await expectCallsCard(page, expected.logged, expected.conversations);

  // Outreach — honest campaigns-off state (dispatch kill-switch default off).
  const outreach = page.locator('a[href="/command/growth"]').filter({ hasText: "Outreach" });
  await expect(outreach).toBeVisible();
  await expect(outreach).toContainText("Campaigns off");
  await expect(outreach).toContainText("dispatch kill-switch is off");

  // Correspondence — replies line + the seeded follow-up due, split across the
  // two links that own those numbers.
  const corrInbox = page.locator('a[href="/command/growth"]').filter({ hasText: "Correspondence" });
  await expect(corrInbox).toBeVisible();
  await expect(corrInbox).toContainText(/repl(y|ies)/);
  const corrProspects = page.locator('a[href="/command/prospects"]').filter({ hasText: "follow-up" });
  await expect(corrProspects).toBeVisible();
  await expect(corrProspects).toContainText(`${expected.followUpsDue} follow-up`);

  // Support — the seeded waiting_tsp conversation is waiting on us. Scoped by
  // the card's own copy: the sidebar also links /command/support.
  const support = page.locator('a[href="/command/support"]').filter({ hasText: "waiting on us" });
  await expect(support).toBeVisible();
  await expect(support).toContainText(`${expected.waitingOnUs} waiting on us`);

  // Health — renders with honest states: never green-by-silence. With external
  // keys blanked the not-configured sources are named; job states are derived
  // (a fresh DB surfaces never-ran/failed jobs rather than a fake all-clear).
  const health = page.locator('a[href="/command/system?tab=monitoring"]').filter({ hasText: "Health" });
  await expect(health).toBeVisible();
  await expect(health).toContainText(/No critical problems|critical|job/);
  await expect(health).toContainText("not configured");

  await page.screenshot({ path: "e2e/.artifacts/daily-ops-desktop.png", fullPage: true });
});

// ── 2. A completed call reflects automatically — no second manual action ─────

test("logging one more call increments the count on the next load, with no extra bookkeeping", async ({ page }) => {
  const before = await expectedCounts();
  await openOverview(page);
  await expectCallsCard(page, before.logged, before.conversations);

  // The call is logged once (the same authoritative ProspectActivity row the
  // prospects workspace's log-call action writes) — nothing else is touched.
  await withDb((c) =>
    c.query(
      `INSERT INTO "ProspectActivity" ("id","prospectId","type","occurredAt","summary","metadata")
       VALUES ('e2e-dop-call-4','e2e-dop-p1','call_logged', now(), 'Call: Spoke', '{"outcome":"spoke"}'::jsonb)
       ON CONFLICT ("id") DO NOTHING`,
    ),
  );

  await page.reload({ timeout: 90_000 });
  await expect(page.getByText("Daily operations").first()).toBeVisible({ timeout: 30000 });
  // The band reflects the completed activity automatically: +1 logged, +1
  // conversation (outcome "spoke"), from the single record above.
  await expectCallsCard(page, before.logged + 1, before.conversations + 1);
});

// ── 3. Mobile 390px — no horizontal body scroll ──────────────────────────────

test("mobile 390px: the band renders without horizontal body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openOverview(page);
  await expect(callsCard(page)).toBeVisible();

  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);

  await page.screenshot({ path: "e2e/.artifacts/daily-ops-mobile.png", fullPage: true });
});

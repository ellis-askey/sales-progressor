// Business OS Batch 7 §2.1 — Support messenger (M3): TRUE background draft
// preparation, verified end-to-end in the isolated harness (disposable DB,
// :3100, external keys blanked, SUPPORT_DRAFT_TEST_GENERATOR=true with a 2s
// debounce — scripts/e2e-isolated.mjs). The flow proves the founder's
// requirement: a suggested reply is WAITING without any admin page visit —
// the cron route alone prepares it — and a human always reviews, edits and
// sends; the raw draft never reaches the customer. Conventions copied from
// isolated-support.spec.ts (same accounts, login flow, hydration guards).
import { test, expect, type Page, type Locator } from "@playwright/test";
// Raw pg, NOT @prisma/client (same reason as isolated-cc-monitoring.spec.ts:
// the harness's engine-less client rejects postgresql:// URLs in this process).
import { Client } from "pg";
import { createHash } from "node:crypto";
import { login } from "./helpers";

const CUSTOMER = "alex@hartwellpartners.co.uk";
const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";
// The harness app's debounce (SUPPORT_DRAFT_DEBOUNCE_SECONDS=2) + headroom.
const DEBOUNCE_WAIT_MS = 2600;

// Stable per-run markers so each test finds exactly this run's messages.
const STAMP = Date.now();
const SUBJECT = `E2E drafts ${STAMP}`;
const QUESTION = `E2E draft question ${STAMP}`;
const EDITED = `E2E edited human reply ${STAMP}`;
const FOLLOWUP = `E2E draft follow-up ${STAMP}`;
const BURST_A = `E2E burst first ${STAMP}`;
const BURST_B = `E2E burst second ${STAMP}`;

// The deterministic test generator embeds an 8-char sha256 content hash of the
// LATEST customer message — keep in sync with testDraftMarker() in
// lib/services/support/drafts.ts.
function marker(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 8);
}

// ── Isolated-DB access (guarded) ─────────────────────────────────────────────

function guardedDbUrl(): string {
  const url = process.env.DATABASE_URL ?? "";
  if (!/127\.0\.0\.1|localhost/.test(url) || !/sp_e2e/.test(url)) {
    throw new Error("isolated-support-drafts must only run inside the e2e-isolated harness");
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

async function conversationId(): Promise<string> {
  const row = await withDb((c) =>
    c.query(`SELECT "id" FROM "SupportConversation" WHERE "subject" = $1`, [SUBJECT]),
  );
  expect(row.rows).toHaveLength(1);
  return row.rows[0].id as string;
}

type DraftRow = {
  status: string;
  body: string;
  basedOnMessageId: string;
  preparedAt: Date | null;
  model: string | null;
  error: string | null;
} | null;

async function draftRow(convoId: string): Promise<DraftRow> {
  const res = await withDb((c) =>
    c.query(
      `SELECT "status","body","basedOnMessageId","preparedAt","model","error"
       FROM "SupportDraft" WHERE "conversationId" = $1`,
      [convoId],
    ),
  );
  return res.rows[0] ?? null;
}

async function latestMessage(convoId: string): Promise<{ id: string; body: string; senderKind: string }> {
  const res = await withDb((c) =>
    c.query(
      `SELECT "id","body","senderKind" FROM "SupportMessage"
       WHERE "conversationId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
      [convoId],
    ),
  );
  expect(res.rows).toHaveLength(1);
  return res.rows[0];
}

// ── The cron (the TRUE background path) ──────────────────────────────────────

async function runDraftsCron(page: Page): Promise<{ ok: boolean; scanned: number; prepared: number; skippedFresh: number; failed: number }> {
  const res = await page.request.get("/api/cron/support-drafts", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
  });
  expect(res.status()).toBe(200);
  const json = await res.json();
  // Honest counts: every scanned conversation is accounted for exactly once.
  expect(json.ok).toBe(true);
  expect(json.scanned).toBe(json.prepared + json.skippedFresh + json.failed);
  return json;
}

// ── Shared helpers (copied from isolated-support.spec.ts) ────────────────────

async function openAgentSupport(page: Page) {
  test.setTimeout(150_000);
  await login(page, CUSTOMER, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/agent/support", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /message us/i })).toBeVisible({ timeout: 20000 });
  // The seeded director may never have dismissed the first-run welcome —
  // SelfManagedWelcomeModal's .pw-overlay intercepts every click. Dismiss it,
  // retrying because a click can land before React hydration wires `close`.
  const welcome = page.locator(".pw-overlay");
  if (await welcome.isVisible().catch(() => false)) {
    await expect(async () => {
      await welcome.getByRole("button", { name: "Close" }).click();
      await expect(welcome).toBeHidden({ timeout: 5000 });
    }).toPass({ timeout: 60_000 });
  }
}

async function openCommandSupport(page: Page) {
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/support", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: "Support" })).toBeVisible({ timeout: 20000 });
}

// Controlled composers gate the send button on React state; a fill() before
// hydration never reaches state. Probe until the button enables.
async function waitForControlledComposer(input: Locator, sendButton: Locator) {
  await expect(async () => {
    await input.fill("x");
    expect(await sendButton.isEnabled()).toBe(true);
  }).toPass({ timeout: 60_000 });
  await input.fill("");
}

// Row clicks can land pre-hydration (lost click). Retry until the effect shows.
async function clickUntil(target: Locator, effect: Locator) {
  await expect(async () => {
    await target.click();
    await expect(effect).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
}

// Customer in-thread send (SupportChat: "Write a reply…" + "Send").
async function customerSend(page: Page, body: string) {
  const box = page.getByPlaceholder("Write a reply…");
  const send = page.getByRole("button", { name: "Send", exact: true });
  await box.fill(body);
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByText(body).first()).toBeVisible({ timeout: 20000 });
}

// ── 1. Background preparation: cron alone, no admin visit ────────────────────

test("customer question → the cron prepares the draft in the background (honest counts, no page visit)", async ({ page }) => {
  await openAgentSupport(page);

  // Start the conversation (same flow as isolated-support.spec.ts).
  const newButton = page.getByRole("button", { name: /new conversation/i });
  if (await newButton.isVisible({ timeout: 3000 }).catch(() => false)) {
    await newButton.click();
  }
  await expect(page.getByText(/how can we help\?/i)).toBeVisible({ timeout: 15000 });
  const messageBox = page.getByPlaceholder("Your message…");
  const sendButton = page.getByRole("button", { name: /send message/i });
  await waitForControlledComposer(messageBox, sendButton);
  await page.getByPlaceholder("Subject (optional)").fill(SUBJECT);
  await messageBox.fill(QUESTION);
  await expect(sendButton).toBeEnabled();
  await sendButton.click();
  await expect(page.getByText(QUESTION).first()).toBeVisible({ timeout: 20000 });

  const convoId = await conversationId();
  const question = await latestMessage(convoId);
  expect(question.body).toBe(QUESTION);

  // No draft yet — nothing has run, and NO admin page has been visited.
  expect(await draftRow(convoId)).toBeNull();

  // The cron rejects a missing/wrong secret before doing anything. The edge
  // middleware guards /api/cron/* FIRST (no bearer → 307 to login, so the
  // request never reaches the job); the route's own 401 is defence-in-depth
  // behind it. Assert the protection without following the redirect.
  const unauthorized = await page.request.get("/api/cron/support-drafts", { maxRedirects: 0 });
  expect([307, 401]).toContain(unauthorized.status());

  // Debounce (2s in the harness) then the TRUE background path.
  await page.waitForTimeout(DEBOUNCE_WAIT_MS);
  const counts = await runDraftsCron(page);
  expect(counts.prepared).toBeGreaterThanOrEqual(1);

  // The draft exists, pinned to the exact question, via the test generator.
  const draft = await draftRow(convoId);
  expect(draft).not.toBeNull();
  expect(draft!.status).toBe("ready");
  expect(draft!.basedOnMessageId).toBe(question.id);
  expect(draft!.body).toContain(`test draft ${marker(QUESTION)}`);
  expect(draft!.model).toBe("test-generator");

  // A second tick re-uses the fresh draft — never regenerates on polling.
  const again = await runDraftsCron(page);
  expect(again.skippedFresh).toBeGreaterThanOrEqual(1);
  const after = await draftRow(convoId);
  expect(after!.preparedAt?.toISOString()).toBe(draft!.preparedAt?.toISOString());
});

// ── 2. The draft is WAITING for the founder; use → edit → send ───────────────

test("superadmin finds the prepared draft waiting, edits it, sends — the raw draft is never auto-sent", async ({ page }) => {
  await openCommandSupport(page);
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByText(QUESTION).first(),
  );

  // The prepared card is ALREADY waiting (the cron made it — opening the
  // thread merely re-used it) with the correspondence marker for the question.
  await expect(page.getByText("Prepared reply", { exact: false })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(`test draft ${marker(QUESTION)}`, { exact: false })).toBeVisible();

  const replyBox = page.getByPlaceholder("Reply as TSP…");
  const sendButton = page.getByRole("button", { name: "Send", exact: true });
  await waitForControlledComposer(replyBox, sendButton);

  // "Use draft" copies into the composer — it does NOT send.
  const useDraft = page.getByRole("button", { name: "Use draft" });
  await expect(async () => {
    await useDraft.click();
    expect(await replyBox.inputValue()).toContain(`test draft ${marker(QUESTION)}`);
  }).toPass({ timeout: 30_000 });
  const rawDraftBody = await replyBox.inputValue();

  // EDIT before sending — human approval and editability.
  await replyBox.fill(EDITED);
  await expect(sendButton).toBeEnabled();
  await sendButton.click();
  await expect(page.getByText(EDITED).first()).toBeVisible({ timeout: 20000 });

  // DB truth: exactly one TSP message, the EDITED text; the raw draft body was
  // never sent as a message; the consumed draft flipped to stale(tsp_reply).
  const convoId = await conversationId();
  const tspMessages = await withDb((c) =>
    c.query(
      `SELECT "body" FROM "SupportMessage" WHERE "conversationId" = $1 AND "senderKind" = 'tsp'`,
      [convoId],
    ),
  );
  expect(tspMessages.rows.map((r) => r.body)).toEqual([EDITED]);
  expect(tspMessages.rows.some((r) => r.body === rawDraftBody)).toBe(false);
  await expect
    .poll(async () => (await draftRow(convoId))?.status, { timeout: 15_000 })
    .toBe("stale");
  expect((await draftRow(convoId))!.error).toBe("tsp_reply");
});

// ── 3. The customer sees ONLY the edited human reply ─────────────────────────

test("customer sees the edited reply and never the replaced raw draft text", async ({ page }) => {
  await openAgentSupport(page);
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByText(EDITED).first(),
  );
  // The raw (replaced) draft text — recognisable by the test-generator phrase —
  // appears nowhere in the customer's view.
  await expect(page.getByText(/test draft/)).toHaveCount(0);
});

// ── 4. Follow-up → stale; regeneration tracks the newest message ─────────────

test("a follow-up invalidates the draft; the cron and Regenerate both rebuild it for the newest message", async ({ page, browser }) => {
  await openAgentSupport(page);
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByText(EDITED).first(),
  );
  const box = page.getByPlaceholder("Write a reply…");
  const send = page.getByRole("button", { name: "Send", exact: true });
  await waitForControlledComposer(box, send);
  await customerSend(page, FOLLOWUP);

  // Service truth: the new customer message marked the old draft STALE.
  // (The UI stale card is inherently transient here: the harness debounce is
  // 2s, and the admin fetch itself re-prepares once the debounce passes — so
  // the durable stale fact is asserted at the DB layer.)
  const convoId = await conversationId();
  await expect
    .poll(async () => (await draftRow(convoId))?.status, { timeout: 15_000 })
    .toBe("stale");
  // The stale REASON may be either: the earlier TSP reply already staled the
  // draft (invalidation is set-once while stale — a stale draft stays stale),
  // so the follow-up's invalidation can be a correct no-op. What matters is
  // the stale status (above) + the rebuild pinning to the newest message (below).
  expect(["new_customer_message", "tsp_reply"]).toContain((await draftRow(convoId))!.error);

  // Background rebuild via the cron — still no admin visit.
  await page.waitForTimeout(DEBOUNCE_WAIT_MS);
  const counts = await runDraftsCron(page);
  expect(counts.prepared).toBeGreaterThanOrEqual(1);
  const followUpMsg = await latestMessage(convoId);
  expect(followUpMsg.body).toBe(FOLLOWUP);
  const rebuilt = await draftRow(convoId);
  expect(rebuilt!.status).toBe("ready");
  expect(rebuilt!.basedOnMessageId).toBe(followUpMsg.id);
  expect(rebuilt!.body).toContain(`test draft ${marker(FOLLOWUP)}`);
  expect(rebuilt!.body).not.toContain(marker(QUESTION));

  // Admin view: the NEW draft is already waiting; the Regenerate button also
  // rebuilds against the newest message (deterministic generator → same body).
  const adminContext = await browser.newContext({ storageState: "e2e/.isolated-storage.json" });
  const adminPage = await adminContext.newPage();
  try {
    await openCommandSupport(adminPage);
    await clickUntil(
      adminPage.getByText(SUBJECT, { exact: false }).first(),
      adminPage.getByText(FOLLOWUP).first(),
    );
    await expect(adminPage.getByText(`test draft ${marker(FOLLOWUP)}`, { exact: false })).toBeVisible({ timeout: 20000 });
    const regenerate = adminPage.getByRole("button", { name: "Regenerate", exact: true });
    await regenerate.click();
    await expect(adminPage.getByText("Prepared reply", { exact: false })).toBeVisible({ timeout: 20000 });
    await expect(adminPage.getByText(`test draft ${marker(FOLLOWUP)}`, { exact: false })).toBeVisible({ timeout: 20000 });
  } finally {
    await adminContext.close();
  }
});

// ── 5. Burst: two quick messages → exactly ONE draft, for the LATEST ─────────

test("a burst of customer messages yields exactly one draft, based on the latest", async ({ page }) => {
  await openAgentSupport(page);
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByText(FOLLOWUP).first(),
  );
  const box = page.getByPlaceholder("Write a reply…");
  const send = page.getByRole("button", { name: "Send", exact: true });
  await waitForControlledComposer(box, send);
  await customerSend(page, BURST_A);
  await customerSend(page, BURST_B); // immediately — inside the debounce window

  const convoId = await conversationId();
  await page.waitForTimeout(DEBOUNCE_WAIT_MS);
  const counts = await runDraftsCron(page);
  expect(counts.prepared).toBeGreaterThanOrEqual(1);

  // Exactly ONE draft row for the conversation, pinned to the FINAL message.
  const draftCount = await withDb((c) =>
    c.query(`SELECT count(*)::int AS n FROM "SupportDraft" WHERE "conversationId" = $1`, [convoId]),
  );
  expect(draftCount.rows[0].n).toBe(1);
  const last = await latestMessage(convoId);
  expect(last.body).toBe(BURST_B);
  const draft = await draftRow(convoId);
  expect(draft!.status).toBe("ready");
  expect(draft!.basedOnMessageId).toBe(last.id);
  expect(draft!.body).toContain(`test draft ${marker(BURST_B)}`);
  expect(draft!.body).not.toContain(marker(BURST_A));
});

// ── 6. Mobile: the draft card renders without horizontal overflow ────────────

test("mobile 390px: the prepared draft card renders without horizontal body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCommandSupport(page);
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByPlaceholder("Reply as TSP…"),
  );
  await expect(page.getByText("Prepared reply", { exact: false })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(`test draft ${marker(BURST_B)}`, { exact: false })).toBeVisible();

  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);
});

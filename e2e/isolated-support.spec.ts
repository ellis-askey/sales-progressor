// Business OS Batch 4C — Support messenger (M1): authenticated UI verification.
// Isolated harness only (disposable DB, :3100, external keys blanked). Exercises
// the REAL round trip: a customer agent starts a conversation from
// /agent/support, the founder sees it in the /command/support inbox, replies
// and resolves, and the customer sees the reply — plus a mobile pass of the
// admin workspace. No emails, no push (M2), no production.
import { test, expect, type Page, type Locator } from "@playwright/test";
import { login } from "./helpers";

const CUSTOMER = "alex@hartwellpartners.co.uk";
const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

// Stable per-run markers so each test can find exactly this run's messages.
const STAMP = Date.now();
const SUBJECT = `E2E support ${STAMP}`;
const QUESTION = `E2E support question ${STAMP}`;
const REPLY = `E2E support reply ${STAMP}`;

async function openAgentSupport(page: Page) {
  test.setTimeout(150_000);
  await login(page, CUSTOMER, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/agent/support", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /message us/i })).toBeVisible({ timeout: 20000 });
  // The seeded director has never dismissed the first-run welcome
  // (hasSeenAgentWelcome defaults false), so SelfManagedWelcomeModal's
  // .pw-overlay covers the page and intercepts every click. Dismiss it —
  // retrying, because a click can land before React hydration wires `close`.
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

// The composers are React-CONTROLLED textareas gating their send button on
// state (disabled-until-input, the house pattern). A fill() that lands before
// React hydrates updates the DOM but never reaches React state, so the button
// stays disabled forever. Prove hydration first: retry a probe keystroke until
// it ENABLES the button (onChange wired), then the real values register.
async function waitForControlledComposer(input: Locator, sendButton: Locator) {
  await expect(async () => {
    await input.fill("x");
    expect(await sendButton.isEnabled()).toBe(true);
  }).toPass({ timeout: 60_000 });
  await input.fill(""); // clear the probe; state is live now
}

// Row clicks can also land pre-hydration (lost click: no handler attached yet).
// Retry the click until its expected effect is on screen.
async function clickUntil(target: Locator, effect: Locator) {
  await expect(async () => {
    await target.click();
    await expect(effect).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
}

test("customer starts a conversation and sends a message", async ({ page }) => {
  await openAgentSupport(page);

  // First-use or returning — either way the new-conversation form is reachable.
  const newButton = page.getByRole("button", { name: /new conversation/i });
  if (await newButton.isVisible({ timeout: 3000 }).catch(() => false)) {
    await newButton.click();
  }
  await expect(page.getByText(/how can we help\?/i)).toBeVisible({ timeout: 15000 });

  const messageBox = page.getByPlaceholder("Your message…");
  const sendButton = page.getByRole("button", { name: /send message/i });
  await waitForControlledComposer(messageBox, sendButton);

  // Hydrated — these fills reach React state (subject included).
  await page.getByPlaceholder("Subject (optional)").fill(SUBJECT);
  await messageBox.fill(QUESTION);
  await expect(sendButton).toBeEnabled();
  await sendButton.click();

  // The thread opens with the sent message confirmed. The text also appears in
  // the conversation-list preview, hence .first() (strict mode).
  await expect(page.getByText(QUESTION).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/with our team/i).first()).toBeVisible({ timeout: 20000 });
});

test("TSP sees it in /command/support, replies and resolves", async ({ page }) => {
  await openCommandSupport(page);

  // The conversation is in the inbox (triage puts waiting_tsp first). Retry the
  // row click until the thread renders (pre-hydration clicks are lost).
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByText(QUESTION).first(),
  );

  // Reply as TSP (controlled composer — same hydration guard).
  const replyBox = page.getByPlaceholder("Reply as TSP…");
  const sendButton = page.getByRole("button", { name: "Send", exact: true });
  await waitForControlledComposer(replyBox, sendButton);
  await replyBox.fill(REPLY);
  await expect(sendButton).toBeEnabled();
  await sendButton.click();
  await expect(page.getByText(REPLY).first()).toBeVisible({ timeout: 20000 });

  // Resolve — the status pill flips and the button becomes Reopen.
  await page.getByRole("button", { name: /^resolve$/i }).click();
  await expect(page.getByText("Resolved").first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: /reopen/i })).toBeVisible({ timeout: 20000 });
});

test("customer sees the TSP reply", async ({ page }) => {
  await openAgentSupport(page);

  // Returning user: the conversation list shows; open this run's conversation.
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByText(REPLY).first(),
  );
  // Resolved state is surfaced honestly, with the reopen-on-reply note.
  await expect(page.getByText(/resolved — replying will reopen it/i)).toBeVisible({ timeout: 20000 });
});

test("mobile: /command/support renders single-pane without horizontal body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCommandSupport(page);

  // Inbox pane is the single visible pane; this run's conversation is listed.
  await expect(page.getByText("Inbox")).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(SUBJECT, { exact: false }).first()).toBeVisible({ timeout: 20000 });

  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);

  // Drill into the conversation: the sticky composer + back button appear.
  await clickUntil(
    page.getByText(SUBJECT, { exact: false }).first(),
    page.getByPlaceholder("Reply as TSP…"),
  );
  await expect(page.getByRole("button", { name: "Back to inbox" })).toBeVisible({ timeout: 20000 });
});

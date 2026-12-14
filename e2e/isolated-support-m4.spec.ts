// Business OS Batch 7B — Support messenger (M4): authenticated UI verification.
// Isolated harness only (disposable DB, :3100, external keys blanked). Follows
// e2e/isolated-support.spec.ts conventions exactly (customer alex + superadmin
// ellis, welcome-modal dismissal, hydration-safe composer helpers) WITHOUT
// editing that spec. Covers: the kind picker (bug + suggestion), the kind chip
// on both sides, the admin inbox kind filter, the suggestion→feedback link in
// the context panel, reply round-trip, and a mobile pass.
//
// ATTACHMENTS — what this harness can honestly prove: the isolated app runs
// with ALL Supabase keys blanked (scripts/e2e-isolated.mjs isolation
// guarantee), so no upload can ever reach storage here. The spec therefore
// proves the HONEST-FAILURE path end to end: picking a real (tiny, valid) png
// surfaces the server's honest error on the attachment chip, the send stays
// blocked until the failed file is removed, and the message then sends
// normally. The happy upload/inline-render path needs a storage-configured
// environment (covered by unit tests + manual verification — see the batch
// record).
import { test, expect, type Page, type Locator } from "@playwright/test";
import { login } from "./helpers";

const CUSTOMER = "alex@hartwellpartners.co.uk";
const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

// Stable per-run markers so each test can find exactly this run's messages.
const STAMP = Date.now();
const BUG_SUBJECT = `E2E m4 bug ${STAMP}`;
const BUG_BODY = `E2E m4 bug body ${STAMP}`;
const REPLY = `E2E m4 reply ${STAMP}`;
const SUG_SUBJECT = `E2E m4 suggestion ${STAMP}`;
const SUG_BODY = `E2E m4 suggestion body ${STAMP}`;

// A tiny valid 1x1 transparent PNG (real bytes — the picker and client-side
// type/size validation treat it exactly like a user's screenshot).
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function openAgentSupport(page: Page) {
  test.setTimeout(150_000);
  await login(page, CUSTOMER, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/agent/support", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /message us/i })).toBeVisible({ timeout: 20000 });
  // Dismiss the first-run welcome overlay if present (same retry pattern as
  // isolated-support.spec.ts — a click can land before hydration wires close).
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

// Controlled-composer hydration guard (see isolated-support.spec.ts).
async function waitForControlledComposer(input: Locator, sendButton: Locator) {
  await expect(async () => {
    await input.fill("x");
    expect(await sendButton.isEnabled()).toBe(true);
  }).toPass({ timeout: 60_000 });
  await input.fill(""); // clear the probe; state is live now
}

// Retry a click until its expected effect is on screen (lost pre-hydration clicks).
async function clickUntil(target: Locator, effect: Locator) {
  await expect(async () => {
    await target.click();
    await expect(effect).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 60_000 });
}

// Reach the new-conversation form whether or not conversations already exist.
async function openNewConversationForm(page: Page) {
  const newButton = page.getByRole("button", { name: /new conversation/i });
  if (await newButton.isVisible({ timeout: 3000 }).catch(() => false)) {
    await newButton.click();
  }
  await expect(page.getByText(/how can we help\?/i)).toBeVisible({ timeout: 15000 });
}

test("customer starts a BUG conversation: kind picker + honest attachment failure", async ({ page }) => {
  await openAgentSupport(page);
  await openNewConversationForm(page);

  // Kind picker: choosing "Something's broken" switches the prompt to the
  // gentle what-happened/expected guidance.
  await page.getByRole("button", { name: /something.s broken/i }).click();
  const messageBox = page.getByPlaceholder(/what were you trying to do/i);
  await expect(messageBox).toBeVisible({ timeout: 10000 });

  const sendButton = page.getByRole("button", { name: /send message/i });
  await waitForControlledComposer(messageBox, sendButton);
  await page.getByPlaceholder("Subject (optional)").fill(BUG_SUBJECT);
  await messageBox.fill(BUG_BODY);

  // Attach a real tiny png. This harness has NO storage (keys blanked), so
  // the mint route fails and the chip must show the server's honest error —
  // never a fake success.
  await page.locator('input[type="file"]').setInputFiles({
    name: "screen.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });
  await expect(page.getByText(/couldn't start the upload/i)).toBeVisible({ timeout: 20000 });
  // A failed file blocks the send until it's removed — nothing silently drops.
  await expect(sendButton).toBeDisabled();
  await page.getByRole("button", { name: /remove screen\.png/i }).click();
  await expect(sendButton).toBeEnabled();

  await sendButton.click();
  // The thread opens with the sent message and the customer-facing kind chip.
  await expect(page.getByText(BUG_BODY).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/with our team/i).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Problem", { exact: true }).first()).toBeVisible({ timeout: 20000 });
});

test("admin sees the Bug chip, the kind filter works, and replies", async ({ page }) => {
  await openCommandSupport(page);

  // Kind filter: Bugs shows this run's conversation; Questions hides it.
  await page.getByRole("button", { name: "Bugs", exact: true }).click();
  await expect(page.getByText(BUG_SUBJECT, { exact: false }).first()).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await expect(page.getByText(BUG_SUBJECT, { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();

  // Open the conversation; the admin kind chip reads "Bug".
  await clickUntil(
    page.getByText(BUG_SUBJECT, { exact: false }).first(),
    page.getByText(BUG_BODY).first(),
  );
  await expect(page.getByText("Bug", { exact: true }).first()).toBeVisible({ timeout: 20000 });

  // Reply as TSP (controlled composer — same hydration guard).
  const replyBox = page.getByPlaceholder("Reply as TSP…");
  const sendButton = page.getByRole("button", { name: "Send", exact: true });
  await waitForControlledComposer(replyBox, sendButton);
  await replyBox.fill(REPLY);
  await expect(sendButton).toBeEnabled();
  await sendButton.click();
  await expect(page.getByText(REPLY).first()).toBeVisible({ timeout: 20000 });
});

test("customer sees the TSP reply on the bug conversation", async ({ page }) => {
  await openAgentSupport(page);
  await clickUntil(
    page.getByText(BUG_SUBJECT, { exact: false }).first(),
    page.getByText(REPLY).first(),
  );
});

test("suggestion kind creates a feedback-linked conversation", async ({ page }) => {
  await openAgentSupport(page);
  await openNewConversationForm(page);

  await page.getByRole("button", { name: /suggest an improvement/i }).first().click();
  const messageBox = page.getByPlaceholder(/what.s the idea/i);
  await expect(messageBox).toBeVisible({ timeout: 10000 });
  const sendButton = page.getByRole("button", { name: /send message/i });
  await waitForControlledComposer(messageBox, sendButton);
  await page.getByPlaceholder("Subject (optional)").fill(SUG_SUBJECT);
  await messageBox.fill(SUG_BODY);
  await sendButton.click();
  await expect(page.getByText(SUG_BODY).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Suggestion", { exact: true }).first()).toBeVisible({ timeout: 20000 });
});

test("admin context panel shows the suggestion in the one feedback stream, linked", async ({ page }) => {
  await openCommandSupport(page);

  await clickUntil(
    page.getByText(SUG_SUBJECT, { exact: false }).first(),
    page.getByText(SUG_BODY).first(),
  );
  // Context panel (desktop, lg+): the org's feedback list contains the row the
  // suggestion conversation created, already linked (Unlink affordance).
  await expect(page.getByText("Feedback", { exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Unlink" }).first()).toBeVisible({ timeout: 20000 });
  // Incident ownership stays separate — the panel says so in plain words.
  await expect(
    page.getByText(/resolving this conversation never resolves an incident/i),
  ).toBeVisible({ timeout: 20000 });
});

test("mobile: filter chips + kind chip render single-pane without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCommandSupport(page);

  await expect(page.getByText("Inbox")).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Bugs", exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(BUG_SUBJECT, { exact: false }).first()).toBeVisible({ timeout: 20000 });

  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);

  // Drill in: sticky composer, back button, kind chip.
  await clickUntil(
    page.getByText(BUG_SUBJECT, { exact: false }).first(),
    page.getByPlaceholder("Reply as TSP…"),
  );
  await expect(page.getByRole("button", { name: "Back to inbox" })).toBeVisible({ timeout: 20000 });
  // The inbox (and its chips) is display:none in the mobile thread view, so
  // assert the thread's own kind state via the reclassify control's value.
  await expect(page.getByLabel("Change kind")).toHaveValue("bug", { timeout: 20000 });
});

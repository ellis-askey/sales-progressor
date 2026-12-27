import { test, expect } from "@playwright/test";

// Run against a disposable local instance with a seeded Canonical reviewer.
// Exercise the signed-out page separately. The gallery uses sample data only.
const origin = process.env.WELCOME_E2E_ORIGIN;
test.skip(!origin, "Set WELCOME_E2E_ORIGIN for the isolated welcome check");
test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(110_000);

test.beforeEach(async ({ page }) => {
  const local = new URL(origin!);
  expect(local.hostname).toMatch(/^(127\.0\.0\.1|localhost)$/);
  const { csrfToken } = await (await page.request.get(local.origin + "/api/auth/csrf")).json();
  const email = process.env.WELCOME_E2E_EMAIL;
  const password = process.env.WELCOME_E2E_PASSWORD;
  if (!email || !password) throw new Error("Supply local welcome reviewer credentials");
  await page.request.post(local.origin + "/api/auth/callback/credentials", {
    form: { csrfToken, email, password, json: "true", callbackUrl: local.origin + "/agent/hub" },
  });
  const session = await (await page.request.get(local.origin + "/api/auth/session")).json();
  expect(session.user?.email).toBe(email);
});

test("all five switches stay off on return, and a sample sale never writes to the app", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", r => {
    if (r.method() === "POST" && (r.headers()["next-action"] || /\/api\/agent\//.test(r.url()))) writes.push(r.url());
  });
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=choices");
  const stage = page.frameLocator('iframe[title="Welcome to The Sales Progressor"]');
  await expect(stage.locator('.choice[data-on="true"]')).toHaveCount(5, { timeout: 25000 });
  await stage.getByRole("button", { name: "Switch all off" }).click();
  await stage.getByRole("button", { name: "Finish later" }).click();
  await page.getByRole("button", { name: /Continue your welcome/ }).click();
  await expect(stage.locator('.choice[data-on="false"]')).toHaveCount(5, { timeout: 25000 });
  await page.getByLabel("Review a scene").selectOption("final");
  const dialog = page.getByRole("dialog", { name: "Ready to add your first sale?" });
  await expect(dialog.getByRole("checkbox")).not.toBeChecked();
  await expect(dialog).toContainText("£625,000");
  await dialog.getByRole("button", { name: "Add sale" }).click();
  await expect(page.getByRole("status").filter({ hasText: "14 Rose Lane is on your Hub" })).toBeVisible();
  expect(writes).toEqual([]);
});

test("the mobile list clears the footer and preview stays separate from the switch", async ({ page }) => {
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=choices");
  const frame = page.locator('iframe[title="Welcome to The Sales Progressor"]');
  const stage = frame.contentFrame();
  await expect(stage.locator(".choice")).toHaveCount(5, { timeout: 30000 });
  // Allow for the review toolbar above the actual welcome viewport.
  const inset = await frame.evaluate(el => innerHeight - el.clientHeight);
  await page.setViewportSize({ width: 390, height: 690 + inset });
  await expect.poll(() => stage.locator(".pick-scroll").evaluate(el =>
    el.scrollHeight - el.clientHeight,
  )).toBeLessThanOrEqual(1);
  const last = stage.locator(".choice").last();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await last.getByRole("button", { name: "Preview chain updates" }).click();
  await expect(stage.locator("#reading")).toBeVisible();
  await expect(stage.locator('.choice[data-on="true"]')).toHaveCount(5);
});

test("the memorandum fixture stays sample-only", async ({ page }) => {
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=start");
  const stage = page.frameLocator('iframe[title="Welcome to The Sales Progressor"]');
  await stage.getByRole("button", { name: "Upload memorandum of sale" }).click({ timeout: 30000 });
  await expect(stage.getByRole("button", { name: /Use sample/ })).toBeVisible();
  await expect(stage.locator('input[type="file"]')).toHaveCount(0);
});

test("sign-in fits a phone but scrolls when there is too little room", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 690 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(origin + "/login");
    await page.getByRole("button", { name: "Essential only" }).first().click();
    await expect(page.locator(".auth-trust")).toBeInViewport();
    const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await expect.poll(overflow).toBe(0);
    await page.setViewportSize({ width: 320, height: 492 });
    await expect.poll(overflow).toBeGreaterThan(0);
    await page.locator(".auth-trust").scrollIntoViewIfNeeded();
    await expect(page.locator(".auth-trust")).toBeInViewport();
  } finally {
    await page.close();
  }
});

test("the frame review remembers the exact frame after a refresh", async ({ page }) => {
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=desk&night=1");
  const stage = page.frameLocator('iframe[title="Welcome to The Sales Progressor"]');
  const bar = stage.locator('input[type="range"]').first();
  await bar.evaluate((el: HTMLInputElement) => {
    el.value = "291";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page).toHaveURL(/[?&]f=291(&|$)/);
  await page.reload();
  await expect(bar).toHaveValue("291", { timeout: 25000 });
});

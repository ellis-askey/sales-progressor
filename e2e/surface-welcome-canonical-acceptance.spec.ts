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
  await stage.locator("#theme").click();
  await expect(stage.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(stage.locator('.choice[data-on="false"]')).toHaveCount(5);
  await expect(stage.locator("html")).not.toHaveAttribute("data-theme-reveal", "");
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
  await expect(stage.locator(".brief p, .commit .promise")).toHaveCount(0);
  const insets = await stage.locator(".choice .read").evaluateAll(buttons => buttons.map(button => {
    const row = button.getBoundingClientRect();
    const title = button.querySelector("strong")!.getBoundingClientRect();
    const text = button.querySelector("small")!.getBoundingClientRect();
    return Math.min(title.top - row.top, row.bottom - text.bottom);
  }));
  expect(Math.min(...insets)).toBeGreaterThanOrEqual(11);
  const later = await stage.getByRole("button", { name: "Finish later" }).boundingBox();
  const confirm = await stage.getByRole("button", { name: "Confirm my choices" }).boundingBox();
  expect(later!.x + later!.width).toBeLessThan(confirm!.x);
  expect(Math.abs(later!.y - confirm!.y)).toBeLessThan(2);
  await expect(stage.locator("#stage")).toHaveCSS("overflow", "visible");
  const last = stage.locator(".choice").last();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await last.getByRole("button", { name: "Preview chain updates" }).click();
  await expect(stage.locator("#reading")).toBeVisible();
  await expect(stage.locator('.choice[data-on="true"]')).toHaveCount(5);
});

test("the desktop reader keeps a single active eye, switches recipients and only simulates delivery", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=choices");
  const stage = page.frameLocator('iframe[title="Welcome to The Sales Progressor"]');
  const reader = stage.locator("#reading");
  const eyes = stage.locator(".choice .viewIcon");
  await expect(eyes.first()).toHaveCSS("opacity", "1", { timeout: 25000 });
  await expect(stage.locator(".choice[data-picked=false] .viewIcon").first()).toHaveCSS("opacity", "0");
  await expect(reader.locator(".eyeMark, .more-info")).toHaveCount(0);
  await expect(reader.locator(".testhint")).toBeEmpty();
  const seller = reader.getByRole("radio", { name: "Seller" });
  await seller.click();
  await expect(seller).toBeChecked();
  await expect(reader.locator(".recipient")).toContainText("Sam Morgan");
  await reader.getByRole("button", { name: "When is this sent?" }).click();
  await expect(reader.locator("#send-time")).toHaveAttribute("data-open", "true");
  const solicitor = stage.getByRole("button", { name: "Preview solicitor chases" });
  await solicitor.click();
  await expect(eyes.first()).toHaveCSS("opacity", "0");
  await expect(eyes.nth(1)).toHaveCSS("opacity", "1");
  await expect(reader.locator("#send-time")).toHaveAttribute("data-open", "false");
  await expect(reader.locator(".recipient")).toContainText("Example Legal");
  await reader.getByRole("button", { name: "Send me a test" }).click();
  await expect(reader.locator(".testhint")).toContainText("Simulated test");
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

test("the sender and law firm stay recognisable as the same file reaches the Hub", async ({ page }) => {
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=agency-email");
  const stage = page.frameLocator('iframe[title="Welcome to The Sales Progressor"]');
  const menu = page.getByLabel("Review a scene");
  const bar = stage.locator("#rv-range");
  const seek = async (frame: number) => bar.evaluate((el: HTMLInputElement, n) => {
    el.value = String(n);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, frame);
  for (const [chapter, mark] of [["agency-email", "rose-vale"], ["progression-email", "orchard-progression"]]) {
    if (chapter !== "agency-email") await menu.selectOption(chapter);
    const logo = stage.locator('#letter .firm-seal img[src="/welcome/' + mark + '.svg"]');
    await expect(logo).toBeVisible({ timeout: 25000 });
    await expect.poll(() => logo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
  await menu.selectOption("deadline");
  await expect(bar).toHaveValue("1632", { timeout: 25000 });
  await expect(stage.locator("#rv-controls")).toBeInViewport({ ratio: 0.99 });
  await expect(stage.locator("#wordmark, #again, #list-label svg")).toHaveCount(0);
  await expect(stage.locator("#response").getByText("Awaiting reply")).toBeVisible();
  const overdue = 1688, firstHub = 1738;
  await seek(overdue);
  await stage.locator("#theme").click();
  await expect(stage.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(stage.locator("html")).not.toHaveAttribute("data-theme-reveal", "");
  await expect(bar).toHaveValue(String(overdue));
  let previous: { x: number; y: number; width: number } | undefined;
  for (const frame of [overdue, firstHub - 1, firstHub, firstHub + 32, firstHub - 1]) {
    await seek(frame);
    const before = frame < firstHub;
    const card = stage.locator(before ? "#file1" : "#hub");
    await expect(card.locator(".address strong")).toHaveText("6 The Crescent");
    await expect(card.locator('.person img[src="/welcome/maple-law.svg"]')).toBeVisible();
    await expect(stage.locator(before ? "#hub" : "#file1")).toBeHidden();
    await expect(card.getByText("Overdue", { exact: true })).toBeVisible();
    // The pill must travel with the address, even on the frame the cards swap.
    const offset = await card.evaluate(el => {
      const address = el.querySelector(".address")!.getBoundingClientRect();
      const pill = el.querySelector(".badge")!.getBoundingClientRect();
      return { x: pill.right - address.right, y: pill.top - address.top, width: pill.width };
    });
    if (frame === firstHub && previous) {
      expect(Math.abs(offset.x - previous.x)).toBeLessThan(2);
      expect(Math.abs(offset.y - previous.y)).toBeLessThan(2);
      expect(Math.abs(offset.width - previous.width)).toBeLessThan(1);
    }
    previous = offset;
  }
});

test("the frame review remembers the exact frame after a refresh", async ({ page }) => {
  await page.goto(origin + "/dev/canonical?view=welcome&chapter=desk&night=1");
  const stage = page.frameLocator('iframe[title="Welcome to The Sales Progressor"]');
  // The slider exists while the film is still measuring its scenes. Only
  // interact once its range is populated and the review dock is shown.
  const bar = stage.locator("#review-dock.rv-ready #rv-range");
  await expect(bar).toBeVisible({ timeout: 25000 });
  await bar.evaluate((el: HTMLInputElement) => {
    el.value = "291";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page).toHaveURL(/[?&]f=291(&|$)/);
  await page.reload();
  await expect(bar).toHaveValue("291", { timeout: 25000 });
});

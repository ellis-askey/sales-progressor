import { expect, test, type Page } from "@playwright/test";

// Signed out, against a local server. No account, reset or email submissions.
const origin = process.env.AUTH_E2E_ORIGIN;
test.skip(!origin, "Set AUTH_E2E_ORIGIN for the local Auth layout check");
test.use({ viewport: { width: 393, height: 736 }, isMobile: true, hasTouch: true });
test.setTimeout(90_000);

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

async function open(page: Page, route: string) {
  const local = new URL(origin!);
  expect(["127.0.0.1", "localhost"]).toContain(local.hostname);
  await page.route("**/api/consent", r => r.fulfill({ status: 204 }));
  await page.goto(local.origin + route, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Essential only" }).first().click();
  await expect(page.getByRole("button", { name: "Cookie settings" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

for (const width of [390, 1280]) {
  test(`first cookie notice enters at its measured height at ${width}px`, async ({ page }) => {
    const local = new URL(origin!);
    expect(["127.0.0.1", "localhost"]).toContain(local.hostname);
    await page.setViewportSize({ width, height: 690 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    // Start before hydration. Checking the resting size misses the oversized first frame.
    await page.addInitScript(() => {
      let excess = 0;
      function measure() {
        const bar = document.querySelector<HTMLElement>('.cookie-settings-layer [data-face="bar"]');
        const surface = bar?.parentElement;
        if (bar && surface && Number(getComputedStyle(surface).opacity) > 0) {
          excess = Math.max(excess, surface.offsetHeight - bar.offsetHeight);
          if (Number(getComputedStyle(surface).opacity) === 1) {
            bar.dataset.maxExcess = String(excess);
            return;
          }
        }
        requestAnimationFrame(measure);
      }
      requestAnimationFrame(measure);
    });
    await page.goto(local.origin + "/login", { waitUntil: "domcontentloaded" });
    const bar = page.locator('.cookie-settings-layer [data-face="bar"]');
    await expect(bar).toHaveAttribute("data-max-excess", "0", { timeout: 30000 });
    await bar.getByRole("button", { name: "Manage" }).click();
    await expect(page.locator('[data-face="panel"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(bar.getByRole("button", { name: "Manage" })).toBeFocused();
  });
}

test("only the main Sign in button gets the one-off shine", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "/login");
  const signIn = page.locator("button[data-sign-in]");
  await expect(signIn).toBeDisabled();
  await expect.poll(() => signIn.evaluate(el => getComputedStyle(el, "::after").animationName)).toBe("auth-sheen");
  await page.goto(origin + "/register", { waitUntil: "domcontentloaded" });
  const proceed = page.getByRole("button", { name: "Continue", exact: true });
  await expect(proceed).toBeVisible();
  expect(await proceed.evaluate(el => getComputedStyle(el, "::after").animationName)).not.toContain("auth-sheen");
  await expect(signIn).toHaveCount(0);
});

test("registration fits with separate account help and cookie targets", async ({ page }) => {
  await open(page, "/register");
  const guide = page.locator(".auth-guide-slot button, .auth-foot:visible").first();
  for (const [width, height] of [[393, 736], [390, 690]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => overflow(page)).toBe(0);
    await expect(guide).toBeInViewport({ ratio: 1 });
    await expect.poll(() => guide.evaluate(el => {
      const cookie = document.querySelector('[aria-label="Cookie settings"]')!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(el);
      const box = el.tagName === "BUTTON" ? el.getBoundingClientRect() : text.getBoundingClientRect();
      return box.bottom <= cookie.top || box.right < cookie.left;
    })).toBe(true);
  }
});

test("a short phone scrolls the foreground and restores the brand on return", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await open(page, "/register");
  const brand = page.locator(".auth-brand");
  await expect.poll(() => overflow(page)).toBeGreaterThan(0);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(brand).toHaveCSS("opacity", "0");
  await expect(page.getByRole("button", { name: "Cookie settings" })).toBeInViewport();
  expect(await page.locator(".auth-live").evaluate(el => getComputedStyle(el, "::before").position)).toBe("fixed");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect(brand).toHaveCSS("opacity", "1");
});

test("focused field clears the edge after validation and a viewport reduction", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/register");
  await page.locator('input[name="email"]').fill("incomplete");
  const field = page.locator('input[type="password"]');
  await field.focus();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await page.setViewportSize({ width: 393, height: 315 });
  await expect.poll(() => field.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el === document.activeElement && r.top >= 24 && r.bottom < innerHeight;
  })).toBe(true);
  await page.locator('input[name="email"]').fill("review@example.invalid");
  await page.locator('input[name="name"]').focus();
  await expect(page.getByText("Enter a valid email address")).toBeHidden();
  await page.setViewportSize({ width: 393, height: 736 });
  await expect.poll(() => overflow(page)).toBe(0);
});

test("short sign-in, recovery and invitation pages can scroll to every action", async ({ page }) => {
  await open(page, "/login");
  await expect.poll(() => overflow(page)).toBe(0);
  await page.setViewportSize({ width: 320, height: 370 });
  for (const route of ["/login", "/forgot-password", "/reset-password", "/invite/expired", "/invite-negotiator/expired"]) {
    await page.goto(new URL(route, origin).href, { waitUntil: "domcontentloaded" });
    const last = page.locator(".auth-live").locator("a, button").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    if (route.startsWith("/invite")) {
      const logo = page.locator(".auth-invite-content img").first().locator("..");
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
      await expect.poll(() => logo.evaluate(el => {
        const box = el.getBoundingClientRect();
        return box.top >= 0 || getComputedStyle(el).opacity === "0";
      })).toBe(true);
    }
  }
});

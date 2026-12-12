import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";

let script: string;
let moduleCss = "";
const css = [
  "components/ui/collection-menus.css", "app/agent/styles/shell-futureglass.css",
  "app/globals.css", "app/agent/styles/themes.css", "app/agent/styles/agent-system.css",
  "app/dev/futureglass/futureglass.css", "app/dev/components/align/hub/hub.css",
  "app/dev/components/align/hub/lower/lower.css",
  "app/dev/components/align/hub/lower/clients.css",
  "components/ui/role-avatar.css",
  "app/dev/components/align/hub/weather-switcher.css",
].map((path) => readFileSync(path, "utf8")).join("\n");

test.beforeAll(async ({}, testInfo) => {
  testInfo.setTimeout(300_000);
  const bundled = await build({ entryPoints: ["e2e/canonical.fixture.tsx"], bundle: true, write: false, outfile: "canonical-fixture.js",
    platform: "browser", jsx: "automatic", loader: { ".css": "empty" },
    logLevel: "warning", plugins: [{ name: "fixture-client-only", setup(context) {
      // Next Link is a routing integration concern; the fixture runs with no Next router.
      context.onResolve({ filter: /^next\/link$/ }, () => ({ path: "next-link", namespace: "fixture" }));
      context.onLoad({ filter: /^next-link$/, namespace: "fixture" }, () => ({
        loader: "jsx", resolveDir: process.cwd(),
        contents: 'export default function Link({ children, prefetch, ...props }) { return <a {...props}>{children}</a>; }',
      }));
    } }],
    define: { "process.env.NODE_ENV": '"production"' } });
  script = bundled.outputFiles.find((file) => file.path.endsWith(".js"))!.text;
  moduleCss = bundled.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
});

async function render(page: Page, theme: "light" | "dark", width: number, composition: "diary" | "popover" | "attention" | "weather" | "forecast" | "clients" | "collection-menus" | "hub-tabs", empty = false, flags = "", reducedMotion: "reduce" | "no-preference" = "reduce") {
  await page.setViewportSize({ width, height: 720 });
  await page.emulateMedia({ reducedMotion });
  await page.setContent(`<!doctype html><html data-theme="${theme}" data-night="${theme === "dark"}" data-appearance="futureglass"><head><base href="https://fixture.invalid/"></head><body><main id="fixture" class="agent-shell-root" data-theme="custom" data-appearance="futureglass" data-composition="${composition}" data-empty="${empty}" ${flags}></main></body></html>`);
  await page.addStyleTag({ content: css + "\n" + moduleCss });
  await page.addScriptTag({ content: script });
}

test("Hub clients renders the owner and team variants, exact shares and responsive financial states", async ({ page }, info) => {
  await page.route("https://fixture.invalid/boardwalk/logo-wordmark.svg", (route) =>
    route.fulfill({ path: "public/boardwalk/logo-wordmark.svg", contentType: "image/svg+xml" }));
  await render(page, "light", 768, "clients");
  const card = page.getByRole("region", { name: "Your clients" });
  const boardwalk = card.getByRole("listitem").filter({ hasText: "Boardwalk Property Co" });
  await expect.poll(() => boardwalk.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(card.getByRole("link", { name: "View agencies" })).toHaveAttribute("href", "#hub-card-clients");
  await expect(card.getByRole("link", { name: "Set fee for Akeman Residential" })).toBeVisible();
  await expect(card.getByText("Known agreed property value")).toBeVisible();
  await expect(card.getByText(/£600 known fees/)).toBeVisible();
  await expect(card.getByText("Known expected progression fees")).toBeVisible();
  await expect(card.getByText("Connected client agencies")).toBeVisible();
  await expect(card.getByText("3 agencies with active sales")).toBeVisible();
  await expect(boardwalk.getByText(/active sales.*60%/)).toBeVisible();
  await expect(boardwalk.locator(".hub-client-share [style*=width]")).toHaveCSS("background-color", "rgb(66, 118, 104)");
  expect(await boardwalk.locator(".hub-client-share [style*=width]").evaluate((fill) =>
    fill.getBoundingClientRect().width / fill.parentElement!.getBoundingClientRect().width)).toBeCloseTo(0.6, 2);
  await card.screenshot({ path: info.outputPath("clients-light-owner.png") });

  await render(page, "dark", 320, "clients", false, 'data-member="true"');
  await expect(card.getByRole("listitem")).toHaveCount(3);
  await expect(card.getByText(/expected fees|known fees/)).toHaveCount(0);
  await expect(card.getByText(/expected progression fees/)).toHaveCount(0);
  await expect(card.getByRole("link", { name: /View agencies|Set fee/ })).toHaveCount(0);
  await expect(card.getByRole("link", { name: "View files for Boardwalk Property Co" })).toBeVisible();
  await expect(card.getByText("AR", { exact: true })).toHaveCSS("color", "rgb(235, 235, 239)");
  expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(320);
  await card.screenshot({ path: info.outputPath("clients-dark-member.png") });
  await render(page, "dark", 375, "clients", false, 'data-zero="true"');
  await expect(card.getByText(/£0 expected fees/)).toHaveCount(3);
  await expect(card.getByText("Expected progression fees", { exact: true })).toBeVisible();
  await render(page, "light", 375, "clients", true);
  await expect(card.getByText("No active client sales")).toBeVisible();
  await render(page, "dark", 375, "clients", false, 'data-loading="true"');
  await expect(card).toHaveAttribute("aria-busy", "true");
  await expect(card.getByRole("status", { name: "Loading client sales" })).toBeVisible();
  await expect(card.locator(".hub-client-row")).toHaveCount(3);
  await render(page, "dark", 375, "clients", false, 'data-fail="true"');
  await expect(card.getByRole("alert")).toBeVisible();
});

test("Hub clients retargets the proportion bar when portfolio totals change", async ({ page }) => {
  await render(page, "light", 768, "clients", false, 'data-edit="true"', "no-preference");
  const card = page.getByRole("region", { name: "Your clients" });
  const fill = card.getByRole("listitem").first().locator(".hub-client-share [style*=width]");
  const ratio = () => fill.evaluate((el) => el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width);
  await expect.poll(ratio).toBeCloseTo(0.6, 2);
  await page.getByRole("button", { name: "Change client data" }).click();
  await expect(card.getByRole("listitem")).toHaveCount(5);
  await card.getByRole("button", { name: "7 more" }).click();
  await expect(card.getByRole("listitem")).toHaveCount(12);
  await expect.poll(ratio).toBeCloseTo(12 / 29, 2);
  await expect(card.getByText("29", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Show fewer" }).click();
  await expect(card.getByRole("listitem")).toHaveCount(5);
});

test("Hub forecast opens week details by keyboard and touch and distinguishes empty from unavailable", async ({ browser, page }) => {
  await render(page, "light", 768, "forecast");
  const week = page.getByRole("button", { name: /^This week: .+ view details$/ });
  const details = page.getByRole("region", { name: "This week forecast details" });
  await week.focus();
  await week.press("Enter");
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(week).toBeFocused();

  const touch = await browser.newContext({ hasTouch: true });
  try {
    const mobile = await touch.newPage();
    await render(mobile, "dark", 375, "forecast");
    await mobile.getByRole("button", { name: /^This week: .+ view details$/ }).tap();
    await expect(mobile.getByRole("region", { name: "This week forecast details" })).toBeVisible();
    await mobile.getByRole("button", { name: "Close forecast details" }).tap();
    await expect(mobile.getByRole("region", { name: "This week forecast details" })).toHaveCount(0);
    await render(mobile, "dark", 375, "forecast", true);
    await expect(mobile.getByText("No exchanges forecast")).toBeVisible();
    await expect(mobile.getByText("Next 5 weeks")).toBeVisible();
    await render(mobile, "dark", 375, "forecast", false, 'data-fail="true"');
    await expect(mobile.getByText("No exchanges forecast")).toHaveCount(0);
    await expect(mobile.getByText(/couldn.t load/i)).toBeVisible();
  } finally {
    await touch.close();
  }
});

test("Hub survey count expands to every represented result", async ({ page }) => {
  await render(page, "light", 390, "attention");
  await expect(page.getByRole("link", { name: /Survey Lane/ })).toHaveCount(5);
  const more = page.getByRole("button", { name: "Show 2 more" });
  await more.press("Enter");
  await expect(page.getByRole("link", { name: /Survey Lane/ })).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Show fewer" })).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Show fewer" }).click();
  await expect(page.getByRole("link", { name: /Survey Lane/ })).toHaveCount(5);
});

test("Hub Diary snooze survives remount and can be revealed and restored", async ({ page }) => {
  await page.route("http://canonical.test/", (route) => route.fulfill({ body: "<html></html>", contentType: "text/html" }));
  await page.goto("http://canonical.test/");
  await render(page, "dark", 375, "diary", false, 'data-persist="true"');
  const main = page.getByRole("region", { name: "Today's diary" });
  const initial = await main.getByRole("link").count();
  expect(initial).toBeGreaterThan(0);
  await main.getByRole("button", { name: "More actions" }).first().press("Enter");
  const snooze = page.getByRole("menuitem", { name: /Snooze for today/ });
  await snooze.click();
  await expect(main.getByRole("link")).toHaveCount(initial - 1);
  await render(page, "dark", 375, "diary", false, 'data-persist="true"');
  await expect(main.getByRole("link")).toHaveCount(initial - 1);
  await main.getByRole("button", { name: /Show snoozed events/ }).click();
  await expect(main.getByRole("link")).toHaveCount(initial);
  await main.getByRole("button", { name: "Restore snoozed events" }).click();
  await expect(main.getByRole("button", { name: /Show snoozed events/ })).toHaveCount(0);
});

test("Hub Diary blocked confirmation keeps its input", async ({ page }) => {
  await render(page, "light", 768, "diary", false, 'data-fail="true"');
  const trigger = page.getByRole("button", { name: "Confirm exchange" }).first();
  await trigger.click();
  const date = page.locator('.hw-panel input[type="date"]');
  const future = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  await date.fill(future);
  await page.getByRole("button", { name: "Confirm exchange" }).last().click();
  await expect(page.getByRole("alert")).toContainText("Vendor contract signed");
  await expect(date).toHaveValue(future);
});

test("Weather postcode editing retains failed input and restores focus on cancel", async ({ page }) => {
  await render(page, "dark", 375, "weather");
  const add = page.getByRole("button", { name: "Add postcode" });
  await add.press("Enter");
  const postcode = page.getByRole("textbox");
  await expect(postcode).toBeFocused();
  await postcode.fill("TN9 1AB");
  await page.getByRole("button", { name: "Save" }).press("Enter");
  await expect(page.getByRole("alert")).toContainText("Postcode not found");
  await expect(postcode).toHaveValue("TN9 1AB");
  await postcode.press("Escape");
  await expect(add).toBeFocused();
  await render(page, "dark", 375, "weather", false, 'data-fail="true"');
  await expect(page.getByText("Weather unavailable")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry weather" })).toBeEnabled();
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`Hub diary renderer · ${theme} · ${width}px`, async ({ page }) => {
      await render(page, theme, width, "diary");
      const diary = page.getByRole("region", { name: "Today's diary" });
      await expect(diary).toBeVisible();
      await expect(diary.getByText(/exchanges?.*completion/i).first()).toBeVisible();
      expect(await page.locator("html").evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width);
      await render(page, theme, width, "diary", true);
      await expect(diary.getByText("Nothing in the diary today")).toBeVisible();
    });
  }

  test(`shared portal keyboard and material · ${theme}`, async ({ page }) => {
    await render(page, theme, 375, "popover");
    await page.getByRole("button", { name: "Open actions" }).press("Enter");
    const menu = page.getByRole("menu");
    const item = menu.getByRole("menuitem", { name: "Inspect fixture" });
    await expect(item).toBeFocused();
    await expect(menu).toHaveAttribute("data-appearance", "futureglass");
    expect(await menu.evaluate((element) => element.parentElement === document.body)).toBe(true);
    if (theme === "light") await expect(menu).toHaveCSS("background-color", "rgb(255, 255, 255)");
    else await expect(menu).toHaveCSS("background-image", /linear-gradient/);
    const box = await menu.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    expect(box!.y + box!.height).toBeLessThanOrEqual(720);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  });
}

test("collection menus support keyboard selection, focus return and clearing", async ({ page }) => {
  await render(page, "dark", 320, "collection-menus");
  const sort = page.getByRole("button", { name: /^Sort/ });
  await sort.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Recent" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Name" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(sort).toBeFocused();
  await expect(sort).toHaveAttribute("data-active", "true");
  const filters = page.getByRole("button", { name: /^Filters/ });
  await filters.click();
  const overdue = page.getByRole("checkbox", { name: "Overdue" });
  await overdue.click();
  await expect(overdue).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(overdue).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Escape");
  await expect(filters).toBeFocused();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
});

test("Hub status dots stay visible while selecting tabs", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await render(page, theme, 390, "hub-tabs", false, "", "no-preference");
    const tabs = page.locator("[data-glass-host]");
    const dots = tabs.locator("[data-glass-indicator]");
    await expect(dots).toHaveCount(2);
    for (const title of ["Surveys", "Enquiries", "Reminders", "Surveys"]) {
      const tab = tabs.getByText(title, { exact: false }).filter({ visible: true }).first();
      await tab.click();
      const frames = await tabs.evaluate(async root => {
        const results: boolean[] = [];
        for (let frame = 0; frame < 12; frame++) {
          await new Promise(requestAnimationFrame);
          const indicators = Array.from(root.querySelectorAll("[data-glass-indicator]"));
          results.push(indicators.length === 2 && indicators.every(indicator => {
            const rect = indicator.getBoundingClientRect();
            const style = getComputedStyle(indicator);
            const dot = indicator.firstElementChild;
            return rect.width > 0 && rect.height > 0 && style.visibility === "visible"
              && Number(style.zIndex) > 30 && !!dot && getComputedStyle(dot).opacity === "1";
          }));
        }
        return results;
      });
      expect(frames.every(Boolean), theme + " during " + title).toBe(true);
    }
  }
});

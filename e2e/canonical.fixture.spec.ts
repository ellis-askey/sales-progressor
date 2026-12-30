import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";

let script: string;
let moduleCss = "";
const css = [
  "components/focus/client-care/care.css", "components/hub/hub-client-care.css", "components/reminders/snooze-quick-choices.css",
  "components/ui/collection-menus.css", "app/agent/styles/shell-futureglass.css",
  "app/globals.css", "app/agent/styles/themes.css", "app/agent/styles/agent-system.css",
  // The fixture injects raw CSS, so read the sources behind the dev @import wrappers.
  "components/futureglass/futureglass.css", "components/futureglass/hub.css",
  "app/dev/components/align/hub/lower/lower.css", "components/hub/hub-operational.css", "components/hub/operational-checks.css", "components/analytics/pipeline-reports.css",
  "app/dev/components/align/hub/lower/clients.css",
  "components/reminders/fg/reminders-fg.css", "components/ui/role-avatar.css", "components/ui/blur-count.css", "components/ui/DateField.css",
  "app/dev/components/align/hub/weather-switcher.css",
].map((path) => readFileSync(path, "utf8")).join("\n");

test.beforeAll(async ({}, testInfo) => {
  testInfo.setTimeout(300_000);
  const bundled = await build({ entryPoints: ["e2e/canonical.fixture.tsx"], bundle: true, write: false, outfile: "canonical-fixture.js",
    platform: "browser", jsx: "automatic", loader: { ".css": "empty" },
    logLevel: "warning", plugins: [{ name: "fixture-client-only", setup(context) {
      // No authenticated server or router exists in this sample-only fixture.
      context.onResolve({filter:/^(next\/navigation|@\/app\/actions\/|.*\/app\/actions\/)/},args=>({path:args.path,namespace:"offline"}));
      context.onLoad({filter:/.*/,namespace:"offline"},args=>({contents:args.path==="next/navigation"?
        'const router={refresh(){},push(){},prefetch(){}};export const useRouter=()=>router,useSearchParams=()=>new URLSearchParams(),usePathname=()=>"/",useParams=()=>({})':
        'module.exports=new Proxy({},{get:()=>async()=>{throw Error("No server in fixture")}})'}));
      // Next Link is a routing integration concern; the fixture runs with no Next router.
      context.onResolve({ filter: /^next\/link$/ }, () => ({ path: "next-link", namespace: "fixture" }));
      context.onLoad({ filter: /^next-link$/, namespace: "fixture" }, () => ({
        loader: "jsx", resolveDir: process.cwd(),
        contents: 'export default function Link({ children, prefetch, ...props }) { return <a {...props}>{children}</a>; }',
      }));
    } }],
    define: { "process.env":"{}", "process.env.NODE_ENV": '"production"' } });
  script = bundled.outputFiles.find((file) => file.path.endsWith(".js"))!.text;
  moduleCss = bundled.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
});

async function render(page: Page, theme: "light" | "dark", width: number, composition: "intro-notes" | "care" | "diary" | "hub-spacing" | "popover" | "attention" | "compact-reminders" | "weather" | "pipeline" | "service-split" | "forecast" | "clients" | "collection-menus" | "hub-tabs" | "checks" | "confirm-reminder" | "date-field", empty = false, flags = "", reducedMotion: "reduce" | "no-preference" = "reduce") {
  await page.setViewportSize({ width, height: 720 });
  await page.emulateMedia({ reducedMotion });
  await page.setContent(`<!doctype html><html data-theme="${theme}" data-night="${theme === "dark"}" data-appearance="futureglass"><head><meta name="viewport" content="width=device-width, initial-scale=1"><base href="https://fixture.invalid/"></head><body><main id="fixture" class="agent-shell-root" data-theme="custom" data-appearance="futureglass" data-composition="${composition}" data-empty="${empty}" ${flags}></main></body></html>`);
  await page.addStyleTag({ content: css + "\n" + moduleCss });
  await page.addScriptTag({ content: script });
}

test("Introduction notes save against the current buyer and preserve rejected text", async ({page}, info) => {
  for (const theme of ["light", "dark"] as const) {
    await render(page, theme, theme === "light" ? 350 : 960, "intro-notes");
    const [current, previous] = [page.getByRole("region", { name: "Current introduction" }),
      page.getByRole("region", { name: "Previous introduction" })];
    await current.getByRole("textbox").fill("Current example");
    await current.getByRole("textbox").blur();
    await expect(current.getByRole("status")).toContainText("Last edited");
    await previous.getByRole("textbox").fill("Keep this text");
    await expect(previous.getByRole("alert")).toBeVisible();
    await expect(previous.getByRole("textbox")).toHaveValue("Keep this text");
    await expect(current.getByRole("textbox")).toHaveValue("Current example");
    await page.screenshot({ path: info.outputPath("intro-" + theme + ".png"), fullPage: true });
  }
});

test("Hub Client care expands the selected side, schedules inline and fits narrow cards",async({page})=>{
  for (const theme of ["light","dark"] as const) {
    await render(page,theme,1340,"care");
    const items=page.locator(".hcare-item");
    await expect(items).toHaveCount(3);
    await expect(items.nth(1)).toContainText("Tara Castle & Rupert Todd");
    await items.nth(1).click();
    await expect(page.locator(".hc-work")).toContainText("8 Harbour View");
    await expect(page.locator(".hcare-all")).toContainText("View all 6");
    for(const width of [1340,960,768,320]){
      await page.setViewportSize({width,height:720});
      expect(await page.locator(".hcare").evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      if(process.env.CARE_SHOTS)await page.locator(".hcare").screenshot({path:process.env.CARE_SHOTS+"/"+theme+width+".png"});
    }
  }
  await page.getByRole("button",{name:"Contact later",exact:true}).click();
  await page.getByRole("button",{name:"Set date"}).click();
  await expect(page.locator(".hc-work")).toContainText("Rose Cottage");
  await page.getByRole("button",{name:"Undo"}).click();
  await expect(page.locator(".hc-work")).toContainText("8 Harbour View");
  await page.getByRole("button",{name:"Next clients"}).click();
  await expect(page.locator(".hc-pages")).toContainText("4–6 of 6");
  for(const [state,text] of [["Missing details","Add details"],["Up to date","You’re up to date"],["All paused","Updates paused"],["Unavailable","Try again"]]){
    await render(page,"light",360,"care",false,'data-state="'+state+'"');
    await expect(page.locator(".hcare")).toContainText(text);
  }
});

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

test("Hub retains the queue layout and focus when resolving the third remaining row", async ({ page }) => {
  await render(page, "light", 1060, "attention", false, 'data-short="true"');
  const card = page.getByRole("region", { name: "Needs your attention" });
  const log = card.getByRole("button", { name: "Log it" }).first();
  await expect(log).toHaveCSS("border-radius", "50%");
  await log.focus();
  await expect(page.getByRole("tooltip")).toHaveText("Log it without sending an email");
  await log.press("Enter");
  await expect(card.getByRole("link", { name: /Survey Lane/ })).toHaveCount(2);
  await expect(card.getByRole("button", { name: "Log it" }).first()).toBeFocused();
  await expect(card).not.toHaveAttribute("data-short-queue");
  await page.evaluate(() => {
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
  });
  await expect(card).toHaveAttribute("data-short-queue", "");
});

test("Hub booking failure keeps the selected date and offers a retry", async ({ page }) => {
  await render(page, "dark", 390, "attention", false, 'data-fail="true"');
  const card = page.getByRole("region", { name: "Needs your attention" });
  await card.getByRole("button", { name: "Confirm", exact: true }).first().click();
  const booking = card.getByLabel("Booking date");
  await booking.fill("2027-02-14");
  await card.getByRole("button", { name: "Confirm booking" }).click();
  await expect(card.getByRole("alert")).toBeVisible();
  await expect(booking).toHaveValue("2027-02-14");
  await expect(card.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
});

test("Hub opens an affected operational queue directly and keeps Pipeline in view", async ({ page }) => {
  await render(page, "light", 1300, "checks");
  const checks = page.getByRole("region", { name: "Operational checks" });
  const chart = page.locator(".hop-pipeline-chart");
  const risk = checks.getByRole("button", { name: /^Files at risk/ });
  await risk.press("Enter");
  await expect(risk).toBeFocused();
  await expect(risk).toHaveAttribute("aria-pressed", "true");
  await expect(checks.getByRole("button", { name: "Try again" })).toBeVisible();
  await checks.getByRole("button", { name: /^Files to review/ }).click();
  await expect(checks.getByRole("group", { name: "Files to review" })).toContainText("1 Review Road");
  for (const width of [320, 390, 768, 1023, 1300, 1920, 2400]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(chart).toBeVisible();
    expect((await chart.boundingBox())!.y).toBeGreaterThanOrEqual(await checks.evaluate(el=>el.getBoundingClientRect().bottom));
    const control = width <= 768 ? checks.getByRole("combobox", {name:/Check category/}) : risk;
    await expect(control).toBeVisible();
    expect(await page.locator("html").evaluate(root => root.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await render(page, "dark", 390, "checks", true);
  await expect(checks.getByText("You’re all caught up")).toBeVisible();
  await expect(checks.getByRole("button", { name: "Show checks" })).toHaveCount(0);
});

test("Hub partial filing updates the summary and retries only the remaining email", async ({ page }) => {
  await render(page, "light", 1300, "checks", false, 'data-partial="true"');
  const checks = page.getByRole("region", { name: "Operational checks" });
  const filing = checks.getByRole("button", { name: /^Needs filing/ });
  await expect(filing.locator("span")).toHaveText("2");
  await filing.click();
  await expect(checks.getByRole("combobox", { name: /Suggested file/ })).toContainText("1 Review Road");
  await checks.getByRole("button", { name: "File 2 emails" }).click();
  await expect(page.getByRole("alert")).toContainText("1 filed", {timeout:10000});
  await expect(filing.locator("span")).toHaveText("1");
  await checks.getByRole("button", { name: "File email" }).click();
  await expect(filing.getByLabel("Cleared")).toBeVisible();
  await expect(checks.getByText("Linked emails")).toHaveCount(0);
});

test("Hub assignment preserves the selected person on failure", async ({ page }) => {
  await render(page, "dark", 390, "attention", false, 'data-assign="true" data-fail="true"');
  const card = page.getByRole("region", { name: "Needs your attention" });
  await card.getByRole("button", { name: "Assign", exact: true }).press("Enter");
  const picker = card.getByRole("button", { name: "Choose assignee" });
  await picker.press("Enter");
  await page.getByRole("menuitemradio", { name: /Alex Morgan/ }).press("Enter");
  await expect(card.getByRole("button", { name: "Assign to: Alex Morgan" })).toBeFocused();
  await card.getByRole("button", { name: "Save", exact: true }).press("Enter");
  await expect(card.getByRole("alert")).toBeVisible();
  await expect(card.getByRole("button", { name: "Assign to: Alex Morgan" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
});

test("Hub scroll fade clears at the last row and can reveal it with the keyboard", async ({ page }) => {
  await render(page, "light", 1280, "attention", false, 'data-long="true"', "no-preference");
  await page.getByRole("button", { name: "Show all (16)" }).press("Enter");
  const queue = page.getByRole("region", { name: "Surveys and valuations" });
  await expect(queue).toBeFocused();
  await expect.poll(() => queue.evaluate((el) => el.style.getPropertyValue("--hw-scroll-edge-alpha"))).toBe("0");
  await queue.press("End");
  await expect.poll(() => queue.evaluate((el) => el.style.getPropertyValue("--hw-scroll-edge-alpha"))).toBe("1");
  await expect(queue.getByRole("link", { name: /16 Survey Lane/ })).toBeInViewport({ ratio: 0.9 });
});

for (const theme of ["light", "dark"] as const) {
  test(`Date field swaps its placeholder for native editing on focus (${theme})`, async ({ page }) => {
    await render(page, theme, 409, "date-field");
    const date = page.getByLabel("Expected date");
    const placeholder = page.getByText("Choose a date");
    await expect(placeholder).toBeVisible();
    await expect(date).toHaveCSS("color", "rgba(0, 0, 0, 0)");
    await page.keyboard.press("Tab");
    await expect(date).toBeFocused();
    await expect(placeholder).toBeHidden();
    await expect(date).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
    await expect(date).toHaveValue("");
    // Native date fields have separate tab stops for day, month and year.
    for (let i = 0; i < 5 && await date.evaluate(el => document.activeElement === el); i++) await page.keyboard.press("Tab");
    await expect(page.getByRole("button", {name:"Outside field"})).toBeFocused();
    await expect(placeholder).toBeVisible();

    const pickerCalls = await date.evaluateHandle(node => {
      const calls = { count: 0 };
      (node as HTMLInputElement).showPicker = () => { calls.count++; };
      return calls;
    });
    await date.click({ position: { x: 12, y: 12 } });
    await expect(placeholder).toBeHidden();
    expect(await pickerCalls.jsonValue()).toEqual({ count: 1 });
    await date.fill("2026-12-15");
    await page.getByRole("button", { name: "Outside field" }).click();
    await expect(date).toHaveValue("2026-12-15");
    await expect(placeholder).toHaveCount(0);
  });
}

test("Reminders count retargets without resizing the badge", async ({ page }) => {
  await render(page, "light", 505, "confirm-reminder", false, "data-counter=true", "no-preference");
  const badge = page.locator(".rem-count");
  const digits = badge.locator(".blur-count-digit");
  const width = (await badge.boundingBox())!.width;
  for (const value of [316, 12, 1, 316]) {
    await page.getByRole("button", { name: "Set " + value, exact: true }).click();
    await expect(digits).toHaveText(String(value));
    expect((await badge.boundingBox())!.width).toBe(width);
  }
});

test("Reminders confirms inline, keeps the date on failure, then swaps the count", async ({ page }) => {
  await render(page, "light", 409, "confirm-reminder", false, "", "no-preference");
  const badge = page.locator(".rem-count");
  await expect(badge.locator(".blur-count-value")).toHaveText("10");
  await page.getByRole("button", { name: "Confirm step done" }).press("Enter");
  const panel = page.getByRole("form", { name: "Confirm step" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const date = panel.getByLabel("Confirmation date");
  await expect(date).toBeFocused();
  await date.fill("2026-08-27");
  const submit = panel.getByRole("button", { name: "Confirm step", exact: true });
  await submit.click();
  await expect(panel.getByRole("alert")).toHaveText("Confirm Searches ordered first.");
  await expect(date).toHaveValue("2026-08-27");
  await expect(badge.locator(".blur-count-value")).toHaveText("10");
  await submit.click();
  await expect(panel).toHaveCount(0);
  await expect(badge.locator(".blur-count-value")).toHaveText("9");
  await expect(badge.locator(".blur-count-digit")).toHaveText(["9"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(badge.locator(".blur-count-motion")).toBeHidden();
  await expect(badge.locator(".blur-count-value")).toHaveCSS("color", await badge.evaluate((el) => getComputedStyle(el).color));
});

test("Diary confirmation is explicit, submits once and keeps the property in place", async ({ page }) => {
  await render(page, "light", 440, "diary", false, 'data-count-confirm="true"');
  const row = page.locator(".hw-diary-row").first();
  const property = row.getByRole("link");
  const before = await property.boundingBox();
  await row.getByRole("button", { name: "Confirm completion" }).click();
  await expect(row.getByText(/buyer and seller/)).toBeVisible();
  await expect(row.getByRole("button", { name: "Confirm completion" })).toHaveCount(1);
  await row.getByRole("button", { name: "Cancel" }).click();
  const opener = row.locator(".hw-diary-confirm");
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(page.locator("#fixture")).not.toHaveAttribute("data-confirmations");
  const submit = row.getByRole("group").getByRole("button", { name: "Confirm completion" });
  await submit.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.locator("#fixture")).toHaveAttribute("data-confirmations", "1");
  await expect(row.getByText("Completed")).toBeVisible();
  await expect(row.getByRole("button")).toHaveCount(0);
  expect(await property.boundingBox()).toEqual(before);
  await expect(page.getByText("1 to confirm · 1 not ready")).toBeVisible();
});

test("Diary contextual actions preserve date requirements and local undo", async ({ page }) => {
  await render(page, "dark", 340, "diary");
  const rows = page.locator(".hw-diary-row");
  const ready = rows.nth(1);
  const blocked = rows.nth(2);
  const menu = (name: RegExp) => page.getByRole("menuitem", { name });
  const more = (i: number) => rows.nth(i).getByRole("button", { name: "More actions" });
  const future = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  await more(1).press("Enter");
  await expect(menu(/Ready to exchange/)).toBeDisabled();
  await menu(/Set a new date/).click();
  await ready.locator('input[type="date"]').fill(future);
  await expect(ready.getByRole("button", { name: "Save date" })).toBeDisabled();
  await ready.getByText("I've spoken to both parties").click();
  await ready.getByRole("button", { name: "Save date" }).click();
  await expect(ready.getByRole("group")).toHaveCount(0);
  await more(0).click();
  await menu(/Change the completion day/).click();
  await rows.first().locator('input[type="date"]').fill(future);
  await rows.first().getByRole("button", { name: "Set date" }).click();
  await expect(rows.first().getByRole("group")).toHaveCount(0);
  await expect(blocked.getByRole("button", { name: "Confirm exchange" })).toHaveCount(0);
  await more(2).click();
  await menu(/Recalculate the date/).click();
  await expect(more(2)).toBeEnabled();
  await more(2).click();
  await menu(/Confirm exchange/).click();
  const confirm = blocked.getByRole("button", { name: "Confirm exchange" });
  await expect(confirm).toBeDisabled();
  await blocked.locator('input[type="date"]').fill(future);
  await confirm.click();
  await expect(blocked.getByText("Exchanged")).toBeVisible();
  await more(0).click();
  await menu(/Snooze for today/).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(3);
});

test("Diary Canonical controls cover widths, motion, state and recovery", async ({ page }, info) => {
  await page.route("https://fixture.invalid/dev/workspace-lab/house-*.jpg", route =>
    route.fulfill({ path: "public" + new URL(route.request().url()).pathname, contentType: "image/jpeg" }));
  await render(page, "light", 800, "diary", false, 'data-gallery="true"', "no-preference");
  const card = page.getByRole("region", { name: "Today's diary" });
  const pick = async (name: string) => {
    const select = page.locator("select").filter({has:page.getByRole("option", {name, exact:true, includeHidden:true})});
    if (await select.count()) await select.selectOption({label:name});
    else await page.getByRole("button", { name, exact: true }).click();
  };
  for (const size of ["Typical column", "Wide column", "Narrow column"]) {
    await pick(size);
    await expect(card.getByText("Completed")).toBeVisible();
    await card.screenshot({ path: info.outputPath(size + ".png"), animations: "disabled" });
  }
  await pick("Long addresses");
  expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await card.screenshot({ path: info.outputPath("long.png"), animations: "disabled" });
  await pick("Missing photos");
  await expect(card.locator(".property-photo-fallback")).toHaveCount(4);
  await pick("All confirmed");
  await expect(card.getByText("All confirmed")).toBeVisible();
  await expect(card.getByRole("button")).toHaveCount(0);
  await pick("All not ready");
  await card.screenshot({ path: info.outputPath("waiting.png"), animations: "disabled" });
  await expect(card.getByText("4 not ready")).toBeVisible();
  await expect(card.getByRole("button", { name: "Confirm completion" })).toHaveCount(2);
  await expect(card.getByRole("button", { name: "Confirm exchange" })).toHaveCount(0);
  await pick("Single exchange");
  await pick("Reduced motion");
  await expect(card).toHaveAttribute("data-reduced", "true");
  await pick("Single completion");
  await card.screenshot({ path: info.outputPath("single.png"), animations: "disabled" });
  await pick("Fail");
  await pick("Confirm completion");
  const submit = card.getByRole("group").getByRole("button", { name: "Confirm completion" });
  await submit.click();
  await expect(card.getByRole("alert")).toContainText("Try again");
  await pick("Missing prerequisites");
  await submit.click();
  await expect(card.getByRole("alert")).toContainText("Confirm Exchange of contracts first");
  await card.screenshot({ path: info.outputPath("blocked.png"), animations: "disabled" });
  await pick("Slow");
  await submit.click();
  await expect(card.getByText("Confirming…")).toBeDisabled();
  await expect(card.getByText("Completed")).toBeVisible();
  await pick("Replay animation");
  await expect(card.getByText("Ready to complete")).toBeVisible();
  await pick("Loading");
  await expect(card.getByRole("status")).toBeVisible();
  await pick("Error");
  await card.getByRole("button").click();
  await expect(card.locator(".hw-diary-row")).toHaveCount(4);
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

// F4 (2026-12-21): close the pilot blind spot — the SUCCESSFULLY-LOADED weather card
// (WeatherDaySwitcher) was never mounted in the pilot, so its "Now" badge escaped
// enforced-type coverage. Assert Canonical type on the corrected badge, both themes.
test("Hub weather loaded state shows the current-day badge in Canonical type [F4]", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await render(page, theme, 375, "weather", false, 'data-ok="true"');
    const now = page.locator(".wxs-now");
    await expect(now).toHaveText("Now");
    await expect(now).toHaveCSS("text-transform", "none");
    const size = await now.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, `${theme} wxs-now font-size`).toBeGreaterThanOrEqual(11);
    const weight = await now.evaluate((el) => Number(getComputedStyle(el).fontWeight));
    expect(weight, `${theme} wxs-now font-weight`).toBeLessThanOrEqual(600);
  }
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`Hub diary renderer · ${theme} · ${width}px`, async ({ page }) => {
      await render(page, theme, width, "diary");
      const diary = page.getByRole("region", { name: "Today's diary" });
      await expect(diary).toBeVisible();
      await expect(diary.getByText("2 to confirm · 1 not ready")).toBeVisible();
      await expect(diary.locator(".hw-diary-status")).toHaveText(["Ready to complete", "Ready to exchange", "Exchange not ready"]);
      await expect(diary.locator(".hw-dot")).toHaveCount(0);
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
    await expect(dots).toHaveCount(3);
    for (const title of ["Surveys", "Enquiries", "Unassigned", "Reminders", "Surveys"]) {
      const tab = tabs.getByText(title, { exact: false }).filter({ visible: true }).first();
      await tab.click();
      const frames = await tabs.evaluate(async root => {
        const results: boolean[] = [];
        for (let frame = 0; frame < 12; frame++) {
          await new Promise(requestAnimationFrame);
          const indicators = Array.from(root.querySelectorAll("[data-glass-indicator]"));
          results.push(indicators.length === 3 && indicators.every(indicator => {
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

test("Hub tabs fit three-digit counts in a two-row grid and retain selection across resize", async ({ page }) => {
  await render(page, "light", 537, "hub-tabs", false, 'data-triple="true"', "no-preference");
  const tabs = page.getByRole("radiogroup", { name: "Section" });
  const reminders = tabs.getByRole("radio", { name: /Reminders/ });
  const surveys = tabs.getByRole("radio", { name: /Surveys/ });
  const enquiries = tabs.getByRole("radio", { name: /Enquiries/ });
  for (const width of [560, 537, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(tabs).toHaveCSS("display", "grid");
    expect((await reminders.boundingBox())!.y).toBe((await surveys.boundingBox())!.y);
    expect((await enquiries.boundingBox())!.y).toBeGreaterThan((await reminders.boundingBox())!.y);
    expect(await tabs.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThan(2);
    await expect(tabs.locator(".hw-tab-icon:visible")).toHaveCount(4);
    await expect(tabs.locator(".hw-tab-count:visible")).toHaveCount(4);
  }
  await enquiries.click();
  await expect(enquiries).toBeChecked();
  await expect(enquiries.locator("[data-glass-highlight]")).toHaveCount(1);
  await page.setViewportSize({ width: 650, height: 720 });
  await expect(tabs.locator(".hw-tab-icon:visible")).toHaveCount(0);
  expect((await enquiries.boundingBox())!.y).toBe((await reminders.boundingBox())!.y);
  await expect(enquiries).toBeChecked();
});

test("Snooze presets use white selected text and date fits narrow popovers", async ({ page }) => {
  await page.route("https://fixture.invalid/**", route => route.abort());
  await render(page, "light", 320, "compact-reminders");
  await page.getByRole("button", { name: "Snooze", exact: true }).first().click();
  const choices = page.getByRole("group", { name: "Quick snooze options" });
  const date = page.getByLabel("Snooze until date");
  for (const [width, label] of [[320, "Tomorrow"], [375, "In 2 days"], [390, "In 3 days"], [480, "Next week"]] as const) {
    await page.setViewportSize({ width, height: 720 });
    const preset = choices.getByRole("button", { name: label });
    await preset.click();
    await expect(preset).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(date).toHaveValue("");
    const empty = (await date.boundingBox())!;
    const row = (await choices.boundingBox())!;
    expect(Math.abs(empty.x - row.x)).toBeLessThan(1);
    expect(Math.abs(empty.width - row.width)).toBeLessThan(1);
    await date.fill("2099-05-14");
    await expect(preset).toHaveAttribute("aria-pressed", "false");
    const bounds = (await choices.boundingBox())!;
    const field = (await date.boundingBox())!;
    expect(Math.abs(field.width - bounds.width)).toBeLessThan(1);
    expect(field.x + field.width).toBeLessThanOrEqual(width);
    expect(await date.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test("Hub reminder rows show the compact photo, overflow and chase controls at mobile widths", async ({ page }) => {
  await page.route("https://fixture.invalid/future-glass-property-plan.svg", (route) =>
    route.fulfill({ path: "public/future-glass-property-plan.svg", contentType: "image/svg+xml" }));
  await page.route("https://fixture.invalid/dev/workspace-lab/house-a.jpg", (route) =>
    route.fulfill({ path: "public/dev/workspace-lab/house-a.jpg", contentType: "image/jpeg" }));
  for (const width of [577, 399, 320]) {
    await render(page, "light", width, "compact-reminders");
    const rows = page.locator(".hw-row-main[data-attention-row]");
    const first = rows.first();
    const photo = first.locator(".hw-prop-thumb img");
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 30000 }).toBeGreaterThan(0);
    await expect(rows.nth(1).locator(".property-photo-fallback")).toHaveCSS("background-image", /future-glass-property-plan/);
    await expect(first.locator(".hw-dots-vertical")).toBeVisible();
    const requirement = (await first.locator(".hw-req").boundingBox())!;
    const overflow = (await first.getByRole("button", { name: "More actions" }).boundingBox())!;
    await expect(first.getByRole("button", { name: "More actions" })).toHaveCSS("border-radius", "50%");
    expect(overflow.width).toBe(overflow.height);
    const snooze = (await first.getByRole("button", { name: "Snooze" }).boundingBox())!;
    const chase = first.getByRole("button", { name: "Chase", exact: true });
    for (const action of [first.getByRole("button", { name: "Snooze" }), chase]) {
      await expect(action).toHaveCSS("border-radius", "50%");
      await expect(action).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await action.hover();
      const label = (await action.getAttribute("aria-label"))!;
      await expect(page.getByRole("tooltip").filter({ hasText: label })).toBeVisible();
    }
    const address = (await first.locator(".hw-prop").boundingBox())!;
    expect(overflow.y).toBeLessThan(address.y + address.height);
    expect(overflow.y).toBeLessThan(requirement.y);
    expect(overflow.x).toBeGreaterThan(address.x);
    expect(snooze.y).toBeLessThan(requirement.y + requirement.height);
    expect(snooze.y + snooze.height).toBeGreaterThan(requirement.y);
    const chaseBox = (await chase.boundingBox())!;
    expect(chaseBox.x).toBeGreaterThan(snooze.x);
    expect(Math.abs(chaseBox.x + chaseBox.width - overflow.x - overflow.width)).toBeLessThan(2);
  }
  await page.locator(".hw-row-main[data-attention-row]").first().getByRole("button", { name: "More actions" }).click();
  await expect(page.getByRole("menuitem", { name: /confirm step complete/i })).toBeVisible();
  await page.setViewportSize({ width: 900, height: 720 });
  await expect(page.locator(".hw-prop-thumb").first()).toBeHidden();
  await expect(page.locator(".hw-dots-vertical").first()).toBeVisible();
});

for (const fail of [true, false]) {
  test(`Hub missing client keeps manual actions and handles ${fail ? "failure" : "success"} inline`, async ({ page }) => {
    await render(page, "light", 399, "compact-reminders", false, `data-extra-actions="true" data-fail="${fail}"`);
    const row = page.locator('[data-hub-row="r4"]');
    await expect(row.getByRole("button", { name: "Snooze" })).toBeVisible();
    await expect(row.getByRole("button", { name: "More actions" })).toBeVisible();
    await row.getByRole("button", { name: "Add client" }).click();
    await row.getByLabel("Buyer’s name").fill("JO EXAMPLE");
    await row.getByLabel("Email").fill("Jo@EXAMPLE.invalid");
    await row.getByLabel("Phone (optional)").fill("07700 900123");
    await row.getByLabel("Phone (optional)").blur();
    await expect(row.getByLabel("Buyer’s name")).toHaveValue("Jo Example");
    await expect(row.getByLabel("Email")).toHaveValue("jo@example.invalid");
    await expect(row.getByLabel("Phone (optional)")).toHaveValue("+44 7700 900123");
    await row.getByRole("button", { name: "Save buyer" }).click();
    if (fail) {
      await expect(row.getByRole("alert")).toContainText("Couldn’t save");
      await expect(row.getByLabel("Buyer’s name")).toHaveValue("Jo Example");
    } else {
      await expect(row.getByRole("button", { name: "Chase", exact: true })).toBeVisible();
      await expect(row.getByRole("button", { name: "Add client" })).toHaveCount(0);
    }
  });
}

test("Hub attention secondary actions have compact tooltips and distinct motion", async ({ page }) => {
  await render(page, "light", 399, "compact-reminders", false, 'data-extra-actions="true"', "no-preference");
  const motions = new Set<string>();
  for (const name of ["Add client", "Take off hold", "Extend", "Acknowledge", "Mark as done"]) {
    const action = page.getByRole("button", { name, exact: true });
    await expect(action).toHaveCSS("border-radius", "50%");
    await action.hover();
    const tip = page.getByRole("tooltip").filter({ hasText: name });
    await expect(tip).toHaveCSS("font-size", "12px");
    await expect(tip).toHaveCSS("font-weight", "500");
    await expect(tip).toHaveCSS("padding", "4px 8px");
    await expect(tip).toHaveCSS("pointer-events", "none");
    if (name === "Add client") {
      const plus = action.locator(".hw-user-plus");
      await expect.poll(() => plus.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(1.45, 2);
      motions.add("plus-scale");
    } else {
      motions.add(await action.locator("svg").evaluate(el => getComputedStyle(el).animationName));
    }
  }
  expect(motions.has("none")).toBe(false);
  expect(motions.size).toBe(5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const extend = page.getByRole("button", { name: "Extend", exact: true });
  await extend.hover();
  await expect(extend.locator("svg")).toHaveCSS("animation-name", "none");
  await extend.click();
  await expect(extend).toHaveAttribute("aria-expanded", "true");
});

test("All Hub attention tabs use the same compact property and action layout", async ({ page }) => {
  await render(page, "dark", 399, "compact-reminders");
  for (const [tab, action] of [["Surveys", "Confirm"], ["Enquiries", "Chase"], ["Unassigned", "Assign"]]) {
    await page.getByRole("radio", { name: new RegExp(tab) }).click();
    const row = page.locator(".hw-row-main[data-attention-row]").first();
    await expect(row.locator(".property-photo-fallback")).toBeVisible();
    const property = (await row.locator(".hw-prop").boundingBox())!;
    const requirement = (await row.locator(".hw-req").boundingBox())!;
    const trigger = row.getByRole("button", { name: action, exact: true });
    await expect(trigger).toHaveCSS("border-radius", "50%");
    await trigger.hover();
    await expect(page.getByRole("tooltip")).toContainText(action);
    const button = (await trigger.boundingBox())!;
    expect(button.x).toBeGreaterThan(requirement.x);
    expect(button.y).toBeLessThan(requirement.y + requirement.height);
    if (tab === "Surveys") {
      const dots = row.getByRole("button", { name: "More actions" });
      await expect(dots).toHaveCSS("border-radius", "50%");
      await expect(dots).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await dots.hover();
      await expect(dots).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(dots).toHaveCSS("border-radius", "50%");
      await expect(dots.locator(".hw-dots-vertical")).toBeVisible();
      expect((await dots.boundingBox())!.y).toBeLessThan(property.y + property.height);
      await dots.click();
      await expect(page.getByRole("menuitem", { name: /Log it/ })).toBeVisible();
      await page.mouse.move(1, 1);
      await expect(dots).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await page.keyboard.press("Escape");
      await trigger.click();
      await expect(row.getByRole("button", { name: "Close" })).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByRole("button", { name: "Confirm booking" })).toBeVisible();
    }
    if (tab === "Unassigned") {
      await trigger.click();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
    }
  }
});

test("Diary uses the shared photo and floorplan at the compact card boundary", async ({ page }) => {
  await page.route("https://fixture.invalid/dev/workspace-lab/house-a.jpg", (route) =>
    route.fulfill({ path: "public/dev/workspace-lab/house-a.jpg", contentType: "image/jpeg" }));
  await render(page, "light", 768, "diary");
  const card = page.getByRole("region", { name: "Today’s diary".replace("’", "'") });
  await card.evaluate((element: HTMLElement) => { element.style.boxSizing = "content-box"; element.style.width = "527px"; });
  const photo = card.locator(".hw-prop-thumb img");
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(card.locator(".hw-prop-thumb .property-photo-fallback").first()).toBeVisible();
  const row = card.locator(".hw-diary-row .hw-row-main").first();
  await expect(row).toHaveCSS("grid-template-areas", '"prop status act"');
  await expect(row.locator(".hw-dots-vertical")).toBeVisible();
  const overflow = row.locator(".hw-overflow-trigger");
  await expect(overflow).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await overflow.hover();
  await expect(overflow).toHaveCSS("border-radius", "50%");
  await expect(overflow).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.mouse.move(1, 1);
  await expect(overflow).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await card.evaluate((element: HTMLElement) => { element.style.width = "340px"; });
  await expect(row).toHaveCSS("grid-template-areas", '"prop act" "status act"');
  await expect(photo).toBeVisible();
});

test("Hub greeting and first card use compact vertical spacing on phones", async ({ page }) => {
  await render(page, "light", 399, "hub-spacing");
  const header = page.locator("[data-hub-page] > .agent-page-header");
  const firstSection = page.locator("[data-hub-page] > .hub-content-pad");
  await expect(header).toHaveCSS("padding-top", "4px");
  await expect(header).toHaveCSS("padding-bottom", "14px");
  await expect(firstSection).toHaveCSS("padding-top", "0px");
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(header).toHaveCSS("padding-top", "32px");
});

test("Pipeline dial fits compact cards and preserves selection, data updates and drill-down", async ({ page }, info) => {
  for (const [theme, width] of [["light", 320], ["dark", 399]] as const) {
    await render(page, theme, width, "pipeline", false, "", "no-preference");
    const card = page.getByRole("region", { name: "Pipeline" });
    const dial = card.locator(".lw-pipe-dial");
    await expect(dial).toBeVisible();
    await card.evaluate((element: HTMLElement) => { element.parentElement!.style.marginInline = "16px"; });
    const stages = dial.getByRole("group", { name: "Pipeline stages" }).getByRole("button");
    await expect(stages).toHaveCount(7);
    const targets = await Promise.all((await stages.all()).map(async (stage) => (await stage.boundingBox())!));
    for (const [index, rect] of targets.entries()) {
      for (const other of targets.slice(index + 1)) {
        const overlapX = Math.min(rect.x + rect.width, other.x + other.width) - Math.max(rect.x, other.x);
        const overlapY = Math.min(rect.y + rect.height, other.y + other.height) - Math.max(rect.y, other.y);
        expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(0);
      }
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    }
    const face = (await dial.locator(".lw-dial-face").boundingBox())!;
    const dialPoint = (stage: number) => {
      const angle = stage * 2 * Math.PI / 7;
      return { x: face.x + face.width * (0.5 + 0.35 * Math.sin(angle)), y: face.y + face.height * (0.5 - 0.35 * Math.cos(angle)) };
    };
    const start = dialPoint(0), middle = dialPoint(1), end = dialPoint(2);
    if (theme === "light") {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(middle.x, middle.y, { steps: 5 });
      await expect(dial.getByRole("button", { name: /Onboarding/ })).toHaveAttribute("aria-pressed", "true");
      await page.mouse.move(end.x, end.y, { steps: 5 });
      await page.mouse.up();
    } else {
      const touch = await page.context().newCDPSession(page);
      await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true });
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [middle] });
      await expect(dial.getByRole("button", { name: /Onboarding/ })).toHaveAttribute("aria-pressed", "true");
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [end] });
      await expect(dial.getByRole("button", { name: /Searches/ })).toHaveAttribute("aria-pressed", "true");
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await touch.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      await touch.detach();
    }
    await expect(dial.getByRole("button", { name: /Searches/ })).toHaveAttribute("aria-pressed", "true");
    const ready = dial.getByRole("button", { name: "0 Ready" });
    await ready.click();
    await expect(ready).toHaveAttribute("aria-pressed", "true");
    await expect(dial.locator(".lw-dial-value")).toHaveText("0");
    const desktopDestination = await card.locator(".lw-stage").filter({ hasText: "Ready" }).getAttribute("href");
    await expect(dial.getByRole("link", { name: "View Ready files" })).toHaveAttribute("href", desktopDestination!);
    await page.getByRole("button", { name: "Update stage counts" }).click();
    await expect(dial.locator(".lw-dial-value")).toHaveText("12");
    await expect(dial.getByRole("status")).toHaveText("Ready: 12, 2 overdue");
    await dial.getByRole("button", { name: "Next stage" }).click();
    const beforeCompleted = await dial.getByRole("link", { name: "View Exchanging files" }).boundingBox();
    await dial.getByRole("button", { name: "Next stage" }).click();
    await expect.poll(async () => Math.abs((await dial.getByRole("link", { name: "View Completed YTD files" }).boundingBox())!.y - beforeCompleted!.y)).toBeLessThan(1);
    await expect(dial.locator(".lw-dial-selection")).toHaveAttribute("data-completed", "true");
    await expect(dial.getByRole("button", { name: /Completed/ })).toHaveAttribute("aria-pressed", "true");
    await dial.getByRole("button", { name: "Previous stage" }).click();
    await expect(dial.getByRole("button", { name: /Exchanging/ })).toHaveAttribute("aria-pressed", "true");
    await expect(dial.locator(".lw-dial-value")).toHaveText("4");
    await expect.poll(() => dial.locator(".lw-dial-highlight").evaluate((node) => {
      const matrix = new DOMMatrix(getComputedStyle(node).transform);
      return Math.round(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI);
    })).toBe(-103);
    await card.screenshot({ path: info.outputPath("pipeline-" + theme + ".png") });
    await page.setViewportSize({ width: 850, height: 720 });
    await card.evaluate((el: HTMLElement) => { el.style.boxSizing = "content-box"; el.style.width = "600px"; });
    await expect(dial).toBeVisible();
    await card.evaluate((el: HTMLElement) => { el.style.width = "601px"; });
    await expect(dial).toBeHidden();
    await expect(card.getByRole("listitem")).toHaveCount(7);
    await card.screenshot({ path: info.outputPath("pipeline-desktop-" + theme + ".png"), animations: "disabled" });
    await card.evaluate((el: HTMLElement) => { el.style.width = "600px"; });
    await expect(dial.getByRole("button", { name: /Exchanging/ })).toHaveAttribute("aria-pressed", "true");
  }
  await page.route("https://fixture.invalid/agent/transactions?fixtureStage=exchanging", (route) => route.fulfill({ body: "Exchanging files" }));
  await page.getByRole("link", { name: "View Exchanging files" }).click();
  await expect(page).toHaveURL(/fixtureStage=exchanging$/);
  await render(page, "light", 375, "pipeline", true);
  await expect(page.getByText("No active sales")).toBeVisible();
  await page.getByRole("button", { name: "0 Completed" }).click();
  await expect(page.locator(".lw-dial-value")).toHaveText("0");
  await expect(page.getByRole("button", { name: "0 Completed" })).toHaveAttribute("aria-pressed", "true");
});

test("Service split reflows by card width and preserves financial visibility", async ({ page }, info) => {
  for (const [theme, width] of [["light", 399], ["dark", 320]] as const) {
    await render(page, theme, width, "service-split");
    const card = page.getByRole("region", { name: "Service split" });
    await expect(card.getByText("Who’s progressing your active sales")).toBeVisible();
    await card.evaluate((element: HTMLElement) => { element.parentElement!.style.marginInline = "16px"; });
    const breakdown = card.getByRole("group", { name: "Sales by service type" });
    await expect(breakdown).toBeVisible();
    await expect(breakdown.getByText("£0", { exact: true }).last()).toBeVisible();
    await expect(breakdown.getByText("2 without a price")).toBeVisible();
    await expect(card.getByRole("list", { name: "Top agencies" }).getByRole("listitem")).toHaveCount(2);
    const [chart, groups, support] = await Promise.all([".lw-split-chart", ".lw-split-compact", ".lw-split-support"].map((selector) => card.locator(selector).boundingBox()));
    expect(support!.y).toBeGreaterThan(Math.max(chart!.y + chart!.height, groups!.y + groups!.height));
    if (width === 399) expect(groups!.x).toBeGreaterThan(chart!.x + chart!.width);
    else expect(groups!.y).toBeGreaterThan(chart!.y + chart!.height);
    expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
    await card.screenshot({ path: info.outputPath("service-" + theme + ".png"), animations: "disabled" });
    await page.setViewportSize({ width: 850, height: 720 });
    await card.evaluate((el: HTMLElement) => { el.style.boxSizing = "content-box"; el.style.width = "520px"; });
    await expect(breakdown).toBeVisible();
    await card.evaluate((el: HTMLElement) => { el.style.width = "521px"; });
    await expect(breakdown).toBeHidden();
    await expect(card.locator(".lw-split-legend")).toBeVisible();
    await card.screenshot({ path: info.outputPath("service-desktop-" + theme + ".png"), animations: "disabled" });
  }
  await render(page, "light", 399, "service-split", false, "data-hidden=true");
  const card = page.getByRole("region", { name: "Service split" });
  const breakdown = card.getByRole("group", { name: "Sales by service type" });
  await expect(breakdown.getByText("Our team")).toBeVisible();
  await expect(breakdown.getByText(/£|without a price/)).toHaveCount(0);
  await expect(card.getByRole("list", { name: "Top agencies" })).toHaveCount(0);
});

test("Analytics shows weekly exchanges and Hub shows scoped upcoming files", async ({ page }, info) => {
  for (const [theme, width] of [["light", 399], ["dark", 320]] as const) {
    await render(page, theme, width, "pipeline", false, theme === "dark" ? "data-reports=true data-slower=true" : "data-reports=true", "no-preference");
    const card = page.getByRole("region", { name: "Pipeline" });
    await card.evaluate((el: HTMLElement) => { el.parentElement!.style.marginInline = "16px"; });
    const performance = page.getByRole("region", { name: "Exchange performance" });
    await expect(card.getByRole("region", {name:"Exchange performance"})).toHaveCount(0);
    await expect(performance).toBeVisible();
    expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
    await performance.screenshot({ path: info.outputPath("pace-" + theme + ".png"), animations: "disabled" });
    const weeks = performance.getByRole("group", { name: "Exchange trend weeks" }).getByRole("button");
    await expect(weeks).toHaveCount(8);
    await weeks.nth(3).hover();
    await expect(performance.getByRole("status")).toHaveText(/0 exchanges.*9 Nov to 16 Nov/);
    await weeks.nth(4).focus();
    await page.keyboard.press("Enter");
    await expect(weeks.nth(4)).toHaveAttribute("aria-pressed", "true");
    await expect(performance.getByRole("status")).toHaveText(/4 exchanges/);
    await performance.screenshot({ path: info.outputPath("trend-" + theme + ".png"), animations: "disabled" });
    const coming = card.getByRole("region", { name: "Coming up" });
    await coming.getByRole("button", { name: /Exchanges/ }).click();
    await expect(coming.getByRole("link", { name: /14 Maple Court/ })).toHaveAttribute("href", "/agent/transactions/tx-1");
    await expect(coming.getByRole("link")).toHaveCount(2);
    await coming.getByRole("button", { name: /Exchanging soon/ }).click();
    await expect(coming.getByRole("link", { name: "See all 6" })).toHaveAttribute("href", "/agent/transactions?filter=exchanging-next-30-days");
    await expect(coming.getByText(/Across 3 sales/)).toBeVisible();
    await coming.screenshot({ path: info.outputPath("upcoming-" + theme + ".png"), animations: "disabled" });
    await coming.getByRole("button", { name: /Exchanges/ }).click();
    await expect(coming.getByRole("button", { name: /Exchanging soon/ })).toHaveAttribute("aria-expanded", "false");
    await page.setViewportSize({ width: 850, height: 720 });
    await card.evaluate((el: HTMLElement) => { el.style.boxSizing = "content-box"; el.style.width = "600px"; });
    await expect(performance).toBeVisible();
    await card.evaluate((el: HTMLElement) => { el.style.width = "601px"; });
    await expect(performance).toBeVisible();
    await expect(card.locator(".lw-vitals")).toHaveCount(0);
    await card.screenshot({ path: info.outputPath("desktop-" + theme + ".png"), animations: "disabled" });
  }
  await render(page, "light", 375, "pipeline", false, "data-reports=true data-zero=true");
  await expect(page.getByRole("region", {name:"Pipeline"}).getByText("No sales need attention")).toHaveCount(0);
  await expect(page.getByText("No exchange history")).toBeVisible();
  await expect(page.getByText(/No exchanges expected/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Coming up" }).getByRole("button")).toHaveCount(1);
});

test("Forecast subtitle only names a busiest week when there is a clear comparison", async ({ page }) => {
  for (const [counts, summary] of [["1", "1 in the next 5 weeks"], ["2,2,1", "5 in the next 5 weeks"], ["3,1", "4 in the next 5 weeks, busiest this week"]]) {
    await render(page, "light", 399, "forecast", false, "data-counts=" + counts);
    await expect(page.getByRole("region", { name: "Exchange forecast" }).locator(".hw-attn-sub")).toHaveText(summary);
  }
});

for (const width of [320, 760]) {
  test("Hub shared upcoming inset and activity timeline at " + width, async ({ page }, info) => {
    await render(page, width === 320 ? "dark" : "light", width, "pipeline", false, 'data-lower="Populated"');
    const coming = page.getByRole("region", { name: "Coming up" });
    const soon = coming.getByRole("button", { name: /Exchanging soon/ });
    await soon.click();
    await expect(coming.getByText("Tomorrow")).toBeVisible();
    await expect(coming.getByRole("link", { name: /14 Maple Court/ })).toHaveAttribute("href", "/agent/transactions/tx-1");
    await expect(coming.getByRole("link", { name: "See all 6" })).toHaveAttribute("href", "/agent/transactions?filter=exchanging-next-30-days");
    await coming.getByRole("button", { name: "Next page" }).click();
    await expect(coming.getByText("The Old Granary")).toBeVisible();
    await expect(coming.getByText("14 Maple Court")).toHaveCount(0);
    await coming.getByRole("button", { name: /Completions/ }).click();
    await expect(soon).toHaveAttribute("aria-expanded", "false");
    await expect(coming.getByRole("link")).toHaveCount(1);
    await soon.focus();
    await page.keyboard.press("Enter");
    await expect(coming.getByText("14 Maple Court")).toBeVisible();
    const feed = page.getByRole("region", { name: "Recent activity" });
    await expect(feed.getByRole("link")).toHaveCount(6);
    await expect(feed.getByText("Automated")).toBeVisible();
    await expect(feed.getByText("Jo Patel").first()).toBeVisible();
    for (const area of [coming, feed]) expect(await area.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Pipeline value details" }).click();
    await expect(page.getByText("£14,625,000 pipeline value")).toBeVisible();
    await page.keyboard.press("Escape");
    await feed.screenshot({path: info.outputPath("feed.png"), animations: "disabled"});
    await coming.screenshot({path: info.outputPath("coming.png"), animations: "disabled"});
  });
}

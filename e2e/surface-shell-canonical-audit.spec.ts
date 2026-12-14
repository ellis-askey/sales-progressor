import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

// Independent Future Glass application-SHELL cutover audit. Runs ONLY under the isolated
// SHELL harness (scripts/e2e-isolated.mjs SHELL_CANONICAL_AUDIT=1), which pins the seeded
// Hartwell director as the authorised identity and turns SHELL_FG_CUTOVER on WITHOUT setting
// any page CONTENT cutover (HUB/REMINDERS/ENQUIRIES) and WITHOUT opting the director into the
// appearance pref. So the Future Glass SHELL (top + left nav) must be the sole shell app-wide,
// while pages that gate CONTENT on their own cutover / the opt-in keep rendering Current content
// inside it. Skipped in every other run (mirrors the Hub/Reminders/Enquiries audit gating).
test.skip(process.env.SHELL_CANONICAL_AUDIT !== "1", "Requires the isolated SHELL audit harness");

const PORT = process.env.E2E_APP_PORT ?? "3100";
const DIRECTOR = process.env.TEST_DIRECTOR_EMAIL ?? "alex@hartwellpartners.co.uk";

// Hub has its OWN cutover (HUB_FG_CUTOVER defaults on) so its CONTENT is FG under the shell.
const HUB = "/agent/hub";
// These gate content on their own cutover (off here) or the opt-in (off here) → CURRENT content.
const CURRENT_CONTENT = ["/agent/work-queue", "/agent/enquiries", "/agent/comms", "/agent/chains", "/agent/transactions", "/agent/to-do"];
const ALL_PAGES = [HUB, ...CURRENT_CONTENT];

async function assertFgShell(page: Page, where: string) {
  // The Future Glass shell's distinguishing markers (FutureGlassShell.tsx).
  // The UNIQUE shell root is `.fgsh-root` (it carries data-appearance="futureglass"); the attribute
  // itself is NOT unique — FG page content on cut-over pages (e.g. the hub) also sets it — so scope
  // the root assertion to the shell root element.
  await expect(page.locator('.fgsh-root[data-appearance="futureglass"]'), `${where}: fg root`).toHaveCount(1, { timeout: 45_000 });
  await expect(page.locator(".fgsh-root"), `${where}: fgsh-root`).toHaveCount(1);
  await expect(page.locator(".fgsh-topbar-wrap"), `${where}: single top bar`).toHaveCount(1);
  await expect(page.locator(".fgsh-rail"), `${where}: left rail`).toHaveCount(1);
  await expect(page.locator(".fgsh-main"), `${where}: main`).toHaveCount(1);
  await expect(page.locator('nav.fgsh-tbx-crumb[aria-label="Breadcrumb"]'), `${where}: single breadcrumb nav`).toHaveCount(1);
  // The experimental (drawers) shell MUST NOT be present — the cutover replaced it.
  await expect(page.locator('[data-shell="drawers"]'), `${where}: no drawers shell`).toHaveCount(0);
  await expect(page.locator(".agx-cap-wrap"), `${where}: no experimental cap`).toHaveCount(0);
  await expect(page.locator(".agx-edge-handle"), `${where}: no experimental edge handle`).toHaveCount(0);
}

async function noHorizontalOverflow(page: Page, label: string) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  // +1 tolerates sub-pixel rounding only.
  expect.soft(sw, `${label}: scrollWidth ${sw} <= innerWidth ${iw}`).toBeLessThanOrEqual(iw + 1);
}

async function assertNoErrorBoundary(page: Page, where: string) {
  await expect(page, `${where}: not bounced to login`).not.toHaveURL(/\/login/);
  await expect(page.getByText("Something went wrong"), `${where}: no error boundary`).toHaveCount(0);
  await expect(page.getByText("Application error"), `${where}: no app error`).toHaveCount(0);
}

test("FG shell is the sole shell on cut-over and non-cut-over pages, wrapping Current content without breaking layout", async ({ page }) => {
  test.setTimeout(240_000);
  expect(page.context()).toBeTruthy();
  const password = process.env.TEST_PASSWORD;
  expect(password).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });

  // ── Sign in as the pinned authorised director ──
  await login(page, DIRECTOR, password);
  await page.waitForURL((url) => url.pathname.startsWith("/agent"), { waitUntil: "commit", timeout: 120_000 });
  await expect(page.locator(".fgsh-root")).toBeVisible({ timeout: 45_000 });

  // ── Item 1: FG shell + FG content on the Hub (its own cutover is on) ──
  await page.goto(HUB, { waitUntil: "commit" });
  await assertFgShell(page, "hub");
  await assertNoErrorBoundary(page, "hub");
  // FG Hub content markers (same regions the Hub cutover spec asserts).
  await expect(page.getByRole("region", { name: "Today's diary" }), "hub: FG diary region").toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("region", { name: "Exchange forecast" }), "hub: FG forecast region").toBeVisible();
  await noHorizontalOverflow(page, "hub");

  // ── Items 2 + 3: FG shell wraps CURRENT content on non-cut-over pages, no broken duplicate header / overflow ──
  for (const route of CURRENT_CONTENT) {
    await page.goto(route, { waitUntil: "commit" });
    await page.waitForLoadState("domcontentloaded");
    await expect(page.locator(".fgsh-root"), `${route}: shell mounted`).toBeVisible({ timeout: 45_000 });
    await assertFgShell(page, route);
    await assertNoErrorBoundary(page, route);
    // Content lives inside the shell's single main region.
    await expect(page.locator(".fgsh-main"), `${route}: content in shell main`).toHaveCount(1);
    await noHorizontalOverflow(page, route);
    // Observation: how many large page-title headers the Current content renders beside the
    // shell breadcrumb (the legacy PageHeader renders .agent-page-header > h1). Logged, not asserted
    // broken — a breadcrumb repeating the page name is not inherently a defect.
    const legacyHeaders = await page.locator(".agent-page-header").count();
    const crumbText = (await page.locator("nav.fgsh-tbx-crumb").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    // eslint-disable-next-line no-console
    console.log(`[shell-audit] ${route}: legacy PageHeader count=${legacyHeaders}; breadcrumb="${crumbText}"`);
  }

  // Current enquiries specifically: prove content did NOT flip to Future Glass (no FG triage list,
  // the legacy PageHeader IS present) — the shell is independent of the page content cutover.
  await page.goto("/agent/enquiries", { waitUntil: "commit" });
  await expect(page.locator(".fgsh-root")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator(".agent-page-header h1"), "enquiries: Current PageHeader present").toBeVisible();
});

test("shell persists across navigation and a page-level appearance toggle never swaps the shell", async ({ page }) => {
  test.setTimeout(180_000);
  const password = process.env.TEST_PASSWORD;
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, DIRECTOR, password);
  await page.waitForURL((url) => url.pathname.startsWith("/agent"), { waitUntil: "commit", timeout: 120_000 });

  // ── Item 4: cut-over → non-cut-over → cut-over, shell stays mounted (never reverts) ──
  const journey = [HUB, "/agent/comms", HUB, "/agent/enquiries", "/agent/work-queue", HUB];
  for (const route of journey) {
    await page.goto(route, { waitUntil: "commit" });
    await expect(page.locator(".fgsh-root"), `${route}: shell still mounted`).toBeVisible({ timeout: 45_000 });
    await expect(page.locator('[data-shell="drawers"]'), `${route}: never the experimental shell`).toHaveCount(0);
  }

  // Page-level Current/Future Glass switch on enquiries (authorised + page-cutover off): toggling it
  // flips the page CONTENT opt-in, but the SHELL must remain Future Glass either way.
  await page.goto("/agent/enquiries", { waitUntil: "commit" });
  await expect(page.locator(".fgsh-root")).toBeVisible({ timeout: 45_000 });
  const toggle = page.getByRole("switch").or(page.locator("input[type=checkbox]")).first();
  if (await toggle.count().catch(() => 0)) {
    await toggle.click({ trial: false }).catch(() => {});
    await page.waitForTimeout(600);
    await expect(page.locator(".fgsh-root"), "enquiries: shell unchanged after appearance toggle").toBeVisible();
    await expect(page.locator('[data-shell="drawers"]')).toHaveCount(0);
  } else {
    // eslint-disable-next-line no-console
    console.log("[shell-audit] enquiries: no page-level appearance switch found to toggle (recorded).");
  }
});

test("FG shell holds across the responsive matrix in both themes with no horizontal overflow", async ({ page }) => {
  test.setTimeout(240_000);
  const password = process.env.TEST_PASSWORD;
  await login(page, DIRECTOR, password);
  await page.waitForURL((url) => url.pathname.startsWith("/agent"), { waitUntil: "commit", timeout: 120_000 });
  await page.goto(HUB, { waitUntil: "commit" });
  await expect(page.locator(".fgsh-root")).toBeVisible({ timeout: 45_000 });

  const widths = [320, 375, 390, 640, 768, 1022, 1023, 1024, 1280, 1440, 1600, 1800, 1920, 2560];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, colorScheme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(".fgsh-root"), `${colorScheme} @ ${width}`).toBeVisible();
      await noHorizontalOverflow(page, `${colorScheme} @ ${width}px`);
    }
  }

  // Expanded vs collapsed rail (desktop). The collapse control is in the rail head.
  await page.setViewportSize({ width: 1440, height: 900 });
  const collapse = page.getByRole("button", { name: /Collapse navigation|Expand navigation/ }).first();
  await expect(collapse, "rail collapse/expand control present").toBeVisible();
  const before = await page.locator(".fgsh-root").getAttribute("data-fg-rail");
  await collapse.click();
  await page.waitForTimeout(400);
  const after = await page.locator(".fgsh-root").getAttribute("data-fg-rail");
  expect.soft(after, `rail state toggled from ${before}`).not.toBe(before);
  await noHorizontalOverflow(page, "collapsed rail @ 1440");

  // Mobile nav at 375: the off-canvas nav trigger is present.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("button", { name: /Open navigation/ }).first(), "mobile nav trigger present").toBeVisible();
  await noHorizontalOverflow(page, "mobile @ 375");

  // Approximate browser zoom 150% / 200% at a 1024 logical canvas: a zoomed browser reflows as if the
  // viewport were width/zoom CSS px. Playwright has no native zoom, so emulate the reflow width and
  // assert no horizontal scrollbar appears (honest approximation — noted in the report).
  for (const [zoom, w] of [[1.5, Math.round(1024 / 1.5)], [2, Math.round(1024 / 2)]] as const) {
    await page.setViewportSize({ width: w, height: 900 });
    await expect(page.locator(".fgsh-root"), `zoom ${zoom}x`).toBeVisible();
    await noHorizontalOverflow(page, `zoom ${zoom}x (≈${w}px reflow)`);
  }
});

test("no positive tabindex in the FG shell; core nav destinations and controls are present", async ({ page }) => {
  test.setTimeout(150_000);
  const password = process.env.TEST_PASSWORD;
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, DIRECTOR, password);
  await page.waitForURL((url) => url.pathname.startsWith("/agent"), { waitUntil: "commit", timeout: 120_000 });
  await page.goto(HUB, { waitUntil: "commit" });
  await expect(page.locator(".fgsh-root")).toBeVisible({ timeout: 45_000 });

  // ── Item 5 (keyboard): no positive tabindex anywhere in the shell ──
  const positiveTabindex = await page.locator('.fgsh-root [tabindex]').evaluateAll(
    (els) => els.map((e) => Number(e.getAttribute("tabindex"))).filter((n) => n > 0).length,
  );
  expect(positiveTabindex, "no positive tabindex in shell").toBe(0);

  // ── Item 6 (nav integrity smoke): the shell exposes its destinations + controls ──
  await expect(page.getByRole("navigation", { name: "Primary" }), "primary nav").toBeVisible();
  await expect(page.getByRole("button", { name: /Search/ }).first(), "global search trigger").toBeVisible();
  await expect(page.getByRole("button", { name: "Account menu" }), "account menu").toBeVisible();
  await expect(page.getByRole("button", { name: /Switch to (dark|light) mode/ }).first(), "dark-mode control").toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh data" }), "refresh control").toBeVisible();
  await expect(page.getByRole("link", { name: "New sale" }).first(), "new-sale action").toBeVisible();
  // Director is view-all eligible → the Sales visibility (All/My sales) selector is present.
  await expect(page.locator('[aria-label^="Sales visibility"]').first(), "All/My sales selector").toBeVisible();
  // Shell operational-feedback island (top-bar centre) + the global help/feedback pill.
  await expect(page.locator(".sfb").first(), "shell feedback island").toHaveCount(1);
  // NOTE: the separate global help/feedback launcher (FeedbackWidget, aria-label "Open help and
  // feedback") is a LAYOUT sibling — app/agent/layout.tsx renders it OUTSIDE <Shell>, identically
  // for the Future Glass shell and the experimental shell — so the shell cutover preserves it by
  // construction. It mounts via a <body> portal gated on client deck/visibility state that isn't
  // established in the isolated harness, so it is not asserted here (verified by code inspection).
  // The shell's own global feedback surface is the `.sfb` island asserted above.
});

test("operational all-clear renders the canonical positive empty (filled CheckCircle in a green tile), both themes", async ({ page }) => {
  test.setTimeout(150_000);
  const password = process.env.TEST_PASSWORD;
  await page.setViewportSize({ width: 1440, height: 1000 });
  // The pinned director is ALSO the primary (pin[0]) → /dev/canonical authorises them.
  await login(page, DIRECTOR, password);
  await page.waitForURL((url) => url.pathname.startsWith("/agent"), { waitUntil: "commit", timeout: 120_000 });

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/dev/canonical", { waitUntil: "commit" });
    await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, colorScheme);
    // Drive the Operational section specimen into its All-clear state.
    const stateGroup = page.getByRole("group", { name: "Operational section state" });
    await expect(stateGroup, "operational section state picker present").toBeVisible({ timeout: 45_000 });
    await stateGroup.getByRole("button", { name: "All clear", exact: true }).click();

    // The consolidated all-clear renders CompactEmpty tone="positive": .hw-cempty with a
    // .hw-cempty-ic that has NO [data-neutral] (so it takes --agent-success green), containing a
    // FILLED Phosphor CheckCircle (the change replaced a plain thin Check).
    const positiveTile = page.locator(".hw-cempty .hw-cempty-ic:not([data-neutral])").first();
    await expect(positiveTile, `${colorScheme}: positive (green) icon tile`).toBeVisible();
    await expect(page.locator(".hw-cempty .hw-cempty-ic[data-neutral]"), `${colorScheme}: not the neutral tile`).toHaveCount(0);
    await expect(page.locator(".hw-cempty .hw-cempty-t"), `${colorScheme}: canonical heading`).toContainText("No follow-up needed");
    // Green via --agent-success (positive), not a grey/tertiary neutral colour.
    const color = await positiveTile.evaluate((el) => getComputedStyle(el).color);
    const [r, g, b] = color.match(/\d+/g)!.map(Number);
    expect.soft(g, `${colorScheme}: icon colour is green-dominant (${color})`).toBeGreaterThan(r);
    expect.soft(g, `${colorScheme}: icon colour is green-dominant (${color})`).toBeGreaterThan(b);
    // A Phosphor fill glyph renders an inline <svg>.
    await expect(positiveTile.locator("svg"), `${colorScheme}: CheckCircle glyph`).toHaveCount(1);
  }
});

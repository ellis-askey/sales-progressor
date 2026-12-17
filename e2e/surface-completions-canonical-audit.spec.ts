import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

// Signed-in BROWSER verification of the Future Glass Completions restricted cutover, run inside
// the isolated Playwright harness (scripts/e2e-isolated.mjs with COMPLETIONS_CANONICAL_AUDIT=1).
//
// The orchestrator seeds >= 1 EXCHANGED self-managed file (with a completionDate) on the Hartwell
// director's agency (scripts/e2e-completions-fixtures.ts), turns on COMPLETIONS_FG_CUTOVER (and
// SHELL_FG_CUTOVER, so the FG shell's operational-feedback island is present) and PINS
// FUTUREGLASS_AUTHORIZED_USER_ID to the director — WITHOUT opting them into the appearance pref.
// So the Future Glass Completions page must render for them PURELY from the cutover flag in THIS
// isolated env only; production stays on the Ellis-only allowlist with the cutover OFF. Skipped in
// every other run (mirrors the Shell/Enquiries audit gating).
test.skip(process.env.COMPLETIONS_CANONICAL_AUDIT !== "1", "Requires the isolated Completions audit harness");

const DIRECTOR = process.env.TEST_DIRECTOR_EMAIL ?? "alex@hartwellpartners.co.uk";

async function gotoCompletions(page: Page) {
  await login(page, DIRECTOR, process.env.TEST_PASSWORD!);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 120_000 });
  await page.goto("/agent/completions", { waitUntil: "networkidle", timeout: 60_000 });
  await expect(page).toHaveURL(/\/agent\/completions/);
  // The Future Glass Completions root is the proof the FG page (not the Current grouped layout)
  // rendered for the seeded, non-opted-in director — triggered by the cutover flag alone.
  await expect(page.locator('section.fgc-root[aria-label="Completions workspace"]')).toBeVisible({ timeout: 45_000 });
}

async function noHorizontalOverflow(page: Page, label: string) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  // +1 tolerates sub-pixel rounding only.
  expect.soft(sw, `${label}: scrollWidth ${sw} <= innerWidth ${iw}`).toBeLessThanOrEqual(iw + 1);
}

// ── Test 1: the cutover flag ALONE triggers Future Glass; the switch is gone; core surfaces render ──
test("Future Glass Completions: cutover renders FG (not Current), the appearance switch is removed, core surfaces render", async ({ page }) => {
  test.setTimeout(240_000);
  expect(process.env.TEST_PASSWORD).toBeTruthy();
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoCompletions(page);

  // ── Item 1: FG markers present, Current markers ABSENT ──
  // FG workspace root + overview (schedule + performance) + collection are the canonical
  // implementations (FutureGlassCompletions / CompletionsWorkspace), not the Current fork.
  await expect(page.locator(".fgc-root")).toHaveCount(1);
  await expect(page.locator(".fgc-overview"), "FG overview wrapper").toBeVisible();
  await expect(page.getByRole("region", { name: "Completion schedule" }), "FG schedule region").toBeVisible();
  await expect(page.getByRole("region", { name: "Completion performance" }), "FG performance region").toBeVisible();
  await expect(page.getByRole("region", { name: "Completion properties" }), "FG collection region").toBeVisible();
  // Current Completions renders the legacy PageHeader (.agent-page-header > h1) with StatPills.
  // Under the cutover that path is dead, so it must be absent (the FG shell uses a breadcrumb,
  // not .agent-page-header, so this is a clean negative marker for the Current CONTENT).
  await expect(page.locator(".agent-page-header"), "no Current PageHeader").toHaveCount(0);
  // The Current grouped list (CompletionsGroupList) and non-overview CompletionsWorkspace shell
  // (.cw-root) are also the Current path — absent under the cutover.
  await expect(page.locator(".cw-root"), "no Current grouped/non-overview workspace").toHaveCount(0);

  // ── Item 2: the appearance switch (FloatingDock dev dock) is REMOVED by the cutover ──
  // The dock is a FloatingDock labelled "Completions developer controls" hosting the
  // ExperimentalAppearanceSwitch (role="group" aria-label="Appearance"). Both must be gone.
  await expect(page.getByRole("region", { name: "Completions developer controls" }), "dev dock removed").toHaveCount(0);
  await expect(page.getByRole("group", { name: "Appearance" }), "no appearance switch").toHaveCount(0);

  // ── Item 3: core FG surfaces render populated (we seeded exchanged files with completion dates) ──
  // At least one property-collection row is present (the seeded exchanged files).
  const rows = page.locator(".fgc-properties .fgc-row");
  await expect(rows.first(), "FG collection has a seeded completion row").toBeVisible({ timeout: 20_000 });
  expect(await rows.count(), "seeded active completion rows").toBeGreaterThan(0);
  // Today section (same-day checks) renders because one file completes today. It lives in a
  // <details> inside the overview; assert if present (honest: it depends on the seeded data).
  const todayDetail = page.locator(".fgc-today-detail");
  if (await todayDetail.count()) {
    await expect(todayDetail.locator("summary").first(), "same-day section summary").toBeVisible();
  } else {
    // eslint-disable-next-line no-console
    console.log("[completions-audit] no same-day section rendered (no file dated today) — recorded.");
  }
});

// ── Test 2: detail drawer opens on row select (master/detail), the FG shell is present ──
test("Future Glass Completions: selecting a row opens the detail drawer; the FG shell wraps the page", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoCompletions(page);

  // The FG shell (SHELL_FG_CUTOVER on) is the sole shell — its root is present, the experimental
  // drawers shell is not. This confirms the operational-feedback island host is the FG shell.
  await expect(page.locator(".fgsh-root"), "FG shell mounted").toHaveCount(1);
  await expect(page.locator('[data-shell="drawers"]'), "no experimental drawers shell").toHaveCount(0);

  // ── Item 5: selecting a collection row opens the CompletionDetailPanel (FG GlassDrawer) ──
  const rowOpen = page.locator(".fgc-properties .fgc-row .fgc-row-open").first();
  await expect(rowOpen, "a selectable completion row").toBeVisible({ timeout: 20_000 });
  await rowOpen.click();
  const drawer = page.getByRole("dialog", { name: "Property details" });
  await expect(drawer, "FG completion detail drawer opened").toBeVisible({ timeout: 10_000 });
  // The drawer carries the canonical completion detail body (readiness / identity markers).
  await expect(drawer.locator(".fgc-identity, .fgc-readiness").first(), "detail body rendered").toBeVisible();
  // Close it again (keyboard Escape is the canonical dismiss).
  await page.keyboard.press("Escape");
  await expect(drawer, "drawer dismissed").toBeHidden({ timeout: 10_000 });
});

// ── Test 3: responsive matrix — no horizontal overflow at the representative widths, both themes ──
test("Future Glass Completions: no horizontal overflow across widths in both themes", async ({ page }) => {
  test.setTimeout(240_000);
  await gotoCompletions(page);

  const widths = [375, 768, 1024, 1440, 1920];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, colorScheme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(".fgc-root").first(), `${colorScheme} @ ${width}`).toBeVisible();
      await noHorizontalOverflow(page, `${colorScheme} @ ${width}px`);
    }
  }
});

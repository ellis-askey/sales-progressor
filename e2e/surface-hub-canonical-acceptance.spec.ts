import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { login } from "./helpers";

test.skip(process.env.HUB_CANONICAL_AUDIT !== "1", "Requires the isolated Hub audit harness");

test("shared Hub forecast reads same-day and overridden sales from disposable Postgres", async () => {
  test.setTimeout(60_000);
  const database = new URL(process.env.DATABASE_URL ?? "");
  expect(database.hostname).toBe("127.0.0.1");
  expect(database.pathname).toBe("/sp_e2e");

  // Load through Playwright's CommonJS TypeScript transform after the DB guard.
  const { prisma } = require("../lib/prisma") as typeof import("../lib/prisma");
  const { getHubWeeklyForecast } = require("../lib/services/hub") as typeof import("../lib/services/hub");
  const { toUKDateStr } = require("../lib/utils") as typeof import("../lib/utils");
  const viewer = await prisma.user.findFirstOrThrow({
    where: { email: "alex@hartwellpartners.co.uk", agencyId: { not: null } },
    select: { id: true, agencyId: true },
  });
  const today = new Date(`${toUKDateStr(new Date())}T00:00:00Z`);
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const nextMonday = new Date(today);
  nextMonday.setUTCDate(nextMonday.getUTCDate() + 7 - (today.getUTCDay() + 6) % 7);
  const scope = { userId: viewer.id, agencyId: viewer.agencyId!, seeAll: false, firmName: null };
  const base = { agencyId: scope.agencyId, agentUserId: viewer.id, expectedExchangeDate: today, agentFeeAmount: 25000 };
  const prefix = `Hub forecast audit fixture ${randomUUID()} · `;
  const address = (label: string) => `${prefix}${label}`;
  const exchange = await prisma.milestoneDefinition.findFirstOrThrow({ where: { code: "VM19" } });
  const rows = await prisma.$transaction([
    prisma.propertyTransaction.create({ data: { ...base, propertyAddress: address("same day") } }),
    prisma.propertyTransaction.create({ data: { ...base, propertyAddress: address("moved forward"), overridePredictedDate: nextMonday } }),
    prisma.propertyTransaction.create({ data: { ...base, propertyAddress: address("elapsed override"), overridePredictedDate: yesterday } }),
    prisma.propertyTransaction.create({ data: { ...base, propertyAddress: address("confirmed") } }),
    prisma.propertyTransaction.create({ data: { ...base, propertyAddress: address("outside own scope"), agentUserId: null } }),
  ]);
  const ids = rows.map((row) => row.id);
  try {
    await prisma.milestoneCompletion.create({
      data: { transactionId: rows[3].id, milestoneDefinitionId: exchange.id, state: "complete", completedAt: new Date() },
    });
    const weeks = await getHubWeeklyForecast(scope);
    expect(weeks.map(({ files }) => files.filter(({ address: name }) => name.startsWith(prefix)))).toEqual([
      [{ address: address("same day"), feePence: 25000 }],
      [{ address: address("moved forward"), feePence: 25000 }],
      [], [], [],
    ]);
  } finally {
    await prisma.$transaction([
      prisma.milestoneCompletion.deleteMany({ where: { transactionId: { in: ids } } }),
      prisma.propertyTransaction.deleteMany({ where: { id: { in: ids } } }),
    ]);
  }
});

test("restricted Hub cutover: Future Glass is the sole Hub appearance for the authorised account, Current for everyone else, across the 14-width matrix in both themes", async ({ page, baseURL, browser }) => {
  test.setTimeout(360_000);
  expect(baseURL).toBe(`http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`);
  const password = process.env.TEST_PASSWORD;
  expect(password).toBeTruthy();

  const diary = page.getByRole("region", { name: "Today's diary" });
  const forecast = page.getByRole("region", { name: "Exchange forecast" });
  const switchRegion = page.getByRole("region", { name: "Hub developer controls" });

  // ── Authorised identity: Future Glass is the SOLE Hub appearance on load ──
  await login(page, "ellis@thesalesprogressor.co.uk", password);
  await page.waitForURL((url) => url.pathname === "/agent/hub", { waitUntil: "commit", timeout: 120_000 });
  await expect(diary).toBeVisible({ timeout: 45_000 });
  await expect(forecast).toBeVisible();
  await expect(forecast.getByRole("heading", { name: "Exchange forecast" })).toBeVisible();
  // The Current/Future Glass switch is removed on Hub for the cutover account.
  await expect(switchRegion).toHaveCount(0);

  // Refresh + direct navigation keep Future Glass (pref-independent cutover).
  await page.reload();
  await expect(diary).toBeVisible({ timeout: 45_000 });
  await expect(switchRegion).toHaveCount(0);
  await page.goto("/agent/hub");
  await expect(diary).toBeVisible({ timeout: 45_000 });

  // ── 14-width responsive matrix, BOTH themes. The production Hub has no theme
  //    toggle button (that control is /dev-only); the app sets html[data-theme]
  //    from the saved mode via ThemeModeBoot, and the Hub's Future Glass dark
  //    tokens key off data-theme="dark" — so drive the theme the way the app does. ──
  const widths = [320, 375, 390, 640, 768, 1022, 1023, 1024, 1280, 1440, 1600, 1800, 1920, 2560];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, colorScheme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(diary).toBeVisible();
      await expect(forecast).toBeVisible();
      const documentWidth = await page.locator("html").evaluate((root) => root.scrollWidth);
      expect.soft(documentWidth, `${colorScheme} at ${width}px`).toBeLessThanOrEqual(width);
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  if (process.env.SHELL_FG_CUTOVER === "true") {
    const railToggle = page.getByRole("button", { name: /^(Expand|Collapse) navigation$/ });
    const shell = page.locator(".fgsh-root");
    const startingRail = await shell.getAttribute("data-fg-rail", { timeout: 8_000 });
    await railToggle.click();
    await expect(shell).not.toHaveAttribute("data-fg-rail", startingRail!);
    await expect(diary).toBeVisible();
    await railToggle.click();
    await expect(shell).toHaveAttribute("data-fg-rail", startingRail!);
  }

  await page.setViewportSize({ width: 1024, height: 900 });
  for (const zoom of ["150%", "200%"]) {
    await page.evaluate((value) => { document.documentElement.style.setProperty("zoom", value); }, zoom);
    const overflow = await page.locator("html").evaluate((root) => root.scrollWidth - root.clientWidth);
    expect.soft(overflow, `Hub at ${zoom} CSS zoom`).toBeLessThanOrEqual(1);
  }
  await page.evaluate(() => { document.documentElement.style.removeProperty("zoom"); });

  // ── Unauthorised identity (a seeded agency director, not on the allowlist):
  //    Current Hub, no Future Glass, no switch — Current is intact for everyone
  //    else. Reuse the pre-seeded cookie-consent storage so the banner never races. ──
  const ctx = await browser.newContext({ storageState: "e2e/.isolated-storage.json" });
  try {
    const other = await ctx.newPage();
    await login(other, process.env.TEST_DIRECTOR_EMAIL ?? "alex@hartwellpartners.co.uk", password);
    await other.waitForURL((url) => url.pathname === "/agent/hub", { waitUntil: "commit", timeout: 120_000 });
    await expect(other.getByRole("region", { name: "Today's diary" })).toHaveCount(0, { timeout: 45_000 });
    await expect(other.getByRole("region", { name: "Exchange forecast" })).toHaveCount(0);
    await expect(other.getByRole("region", { name: "Hub developer controls" })).toHaveCount(0);
  } finally {
    await ctx.close();
  }
});

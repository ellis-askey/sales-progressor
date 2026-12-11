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

test("signed-in Hub appearance round trip and responsive shell", async ({ page, baseURL }) => {
  test.setTimeout(360_000);
  expect(baseURL).toBe(`http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`);
  const password = process.env.TEST_PASSWORD;
  expect(password).toBeTruthy();
  await login(page, "ellis@thesalesprogressor.co.uk", password);
  await page.waitForURL((url) => url.pathname === "/agent/hub", { waitUntil: "commit", timeout: 120_000 });
  const appearance = page.getByRole("region", { name: "Hub developer controls" })
    .getByRole("group", { name: "Appearance", exact: true });
  const current = appearance.getByRole("button", { name: "Current", exact: true });
  const future = appearance.getByRole("button", { name: "Future Glass", exact: true });
  const diary = page.getByRole("region", { name: "Today's diary" });
  const forecast = page.getByRole("region", { name: "Exchange forecast" });
  await expect(current).toHaveAttribute("aria-pressed", "true", { timeout: 45_000 });
  await expect(diary).toHaveCount(0);
  await future.click();
  await expect(diary).toBeVisible({ timeout: 40_000 });
  await expect(forecast).toBeVisible();
  await expect(forecast.getByRole("heading", { name: "Exchange forecast" })).toBeVisible();
  const widths = [320, 375, 390, 640, 768, 1022, 1023, 1024, 1280, 1440, 1600, 1800, 1920, 2560];
  for (const colorScheme of ["light", "dark"] as const) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const themeToggle = page.getByRole("button", { name: `Switch to ${colorScheme} mode` });
    if (await themeToggle.count()) await themeToggle.first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(diary).toBeVisible();
      await expect(forecast).toBeVisible();
      const documentWidth = await page.locator("html").evaluate((root) => root.scrollWidth);
      expect.soft(documentWidth, `${colorScheme} at ${width}px`).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/canonical?view=acceptance", { timeout: 120_000 });
  await expect(page.getByRole("heading", { name: "Acceptance", exact: true })).toBeVisible();
  await page.goto("/agent/hub");
  await expect(diary).toBeVisible();
  await current.click();
  await expect(diary).toHaveCount(0, { timeout: 40_000 });
  await expect(forecast).toHaveCount(0);
  await expect(current).toHaveAttribute("aria-pressed", "true");
});

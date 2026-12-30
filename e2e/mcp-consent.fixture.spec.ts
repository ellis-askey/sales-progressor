import { expect, test } from "@playwright/test";
import { connectionReviewPage } from "../lib/mcp/http/approval-shell";

for (const write of [false, true]) for (const width of [320, 390, 1280]) {
  test(`MCP consent ${write ? "write" : "read"} at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 800 });
    await page.emulateMedia({ colorScheme: write ? "dark" : "light", reducedMotion: "reduce" });
    const data = { name: "Example Professional", destination: "https://assistant.example.invalid", write, staging: write };
    const render = connectionReviewPage(data, { grantId: "fixture", csrf: "fixture" });
    await page.route("**/*", route => {
      if (route.request().resourceType() === "document") return route.fulfill({ contentType: "text/html", body: render });
      const path = new URL(route.request().url()).pathname;
      if (/^\/auth-bg-(mobile|tablet|desktop)\.png$/.test(path)) return route.fulfill({ path: "public" + path });
      return route.abort();
    });
    await page.goto("https://consent.example.invalid/");
    await expect(page.getByRole("heading")).toContainText(write ? "change sales" : "read-only");
    await expect(page.getByText(data.destination)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.getByText(data.destination).evaluate(node => node.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Allow access" })).toBeFocused();
    await page.screenshot({ path: info.outputPath("consent.png"), fullPage: true });
    await page.setContent(connectionReviewPage(data));
    await expect(page.locator("form, input")).toHaveCount(0);
  });
}

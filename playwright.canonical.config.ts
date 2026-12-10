import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["canonical.fixture.spec.ts", "canonical.navigation-visibility.spec.ts"],
  timeout: 120_000,
  expect: { timeout: 8000 },
  outputDir: "test-results/canonical",
  use: {
    browserName: "chromium",
    launchOptions: { executablePath: process.env.CANONICAL_CHROMIUM },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});

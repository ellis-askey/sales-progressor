import { defineConfig, devices } from "@playwright/test";

// Isolated ordinary-app browser regression (Phases 2 + 3). The APP + its disposable embedded
// Postgres are stood up by scripts/e2e-isolated.mjs (separate port 3100, separate build output
// .next-e2e, seeded disposable DB) BEFORE this config runs — so there is NO webServer/globalSetup
// here; Playwright just drives the already-running isolated app. Fully isolated from staging,
// production and the dev server (different DB, port, build dir; external keys blanked at runtime).
//
// Run via:  npm run test:e2e-isolated   (which runs the orchestrator, which runs this config)
const PORT = process.env.E2E_APP_PORT ?? "3100";

export default defineConfig({
  testDir: "./e2e",
  // The Phase 2/3 ordinary-app BEHAVIOURAL regression: per-surface happy-paths + smoke. Excludes
  // the gallery-*.spec.ts VISUAL specs (toHaveScreenshot — they need committed baseline snapshots
  // that match this exact render; run those separately with `--update-snapshots` when intended, not
  // in a behavioural pass). Also excludes MCP/OAuth, perf, portal-token and proposal specs (covered
  // elsewhere), keeping this the ordinary-app agent/admin behavioural regression.
  testMatch: [
    "surface-*.spec.ts",
    "smoke-agent.spec.ts",
    "smoke-admin.spec.ts",
    "chain-tab.spec.ts",
    "new-v2-cutover.spec.ts",
    "polish-*.spec.ts",
    // CC Monitoring + Research (Business OS): sign in as the seeded hybrid-
    // superadmin (TOTP/step-up bypassed for hybrid by design), so the old "no
    // superadmin session" assumption below does not apply to these specs.
    "isolated-cc-monitoring.spec.ts",
    "isolated-cc-research.spec.ts",
    "isolated-cc-growth-inbox.spec.ts",
    "isolated-support.spec.ts",
    // Business OS Batch 7: Support M3 background drafts + Daily Ops band.
    "isolated-support-drafts.spec.ts",
    "isolated-daily-ops.spec.ts",
    // Business OS Batch 7 §2.2: Growth inbox reply corrections (real content + state machine).
    "isolated-growth-replies.spec.ts",
    // Business OS Batch 7B: Support M4 (kind picker/filter, attachments'
    // honest-failure path, suggestion→feedback link, mobile pass).
    "isolated-support-m4.spec.ts",
    // Business OS Batch 8D: persistent operational exception lifecycle
    // (reconcile cron, recurrence-reopen, ack/note/resolve with audit).
    "isolated-exceptions.spec.ts",
    // Business OS Batch 8E: outreach Outlook connection card (Growth → Inbox):
    // honest status + next action, Entra scope message, identities, mobile.
    "isolated-outreach-connect.spec.ts",
    // Business OS Batch 8B: administrative customer account creation (prospect
    // drawer + agencies workspace, set-own-password activation, lifecycle).
    "isolated-customer-creation.spec.ts",
    // Business OS Batch 8C: Customer health card on the agency/business
    // workspaces (explainable state + onboarding from authoritative records,
    // honest draft action, mobile 390px).
    "isolated-customer-health.spec.ts",
  ],
  // Structurally incompatible with THIS harness (not app regressions):
  //  - surface-new-sale-wizard-isolated self-serves on its own port (local-acceptance-serve), so it
  //    can't run against this harness's app.
  //  - surface-command-* are Command Centre (superadmin-only), not the ordinary agent/admin app, and
  //    need a superadmin session this seed doesn't provide.
  testIgnore: [
    "surface-new-sale-wizard-isolated.spec.ts",
    "surface-command-*.spec.ts",
  ],
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "e2e/.isolated-results.json" }]],
  use: {
    launchOptions: { executablePath: process.env.CANONICAL_CHROMIUM },
    baseURL: `http://localhost:${PORT}`,
    // Pre-seeded cookie-consent (written by scripts/e2e-isolated.mjs) so the consent banner never
    // renders — otherwise its SSR→hydration unmount races dismissCookieBanner's click and hangs.
    storageState: "e2e/.isolated-storage.json",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});

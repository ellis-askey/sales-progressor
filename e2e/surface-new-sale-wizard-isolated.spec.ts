/**
 * Phase 3 Batch 3E — BROWSER new-sale wizard regression against the ISOLATED env.
 *
 * The founder clarification (doc 46 §phase-end): driving createSaleFlow directly is integration
 * coverage but does NOT replace browser-level verification. This spec drives the REAL NewSaleFlow
 * wizard in a browser against the isolated embedded DB stood up by `npm run local:acceptance:serve`
 * (external side-effects hard-disabled), so the extraction is proven to behave identically through
 * the actual UI the agent uses.
 *
 * Prereq: `npm run local:acceptance:serve` is running (prints the app URL + the seeded director).
 * Run:    npx playwright test e2e/surface-new-sale-wizard-isolated.spec.ts --reporter=list
 *
 * It logs in as the seeded agency-A director, completes the manual new-sale wizard (address + tenure
 * + purchase type), submits, and asserts it lands on a real file-detail page showing the address and
 * the seeded milestone checklist — the browser-observable evidence that the wizard drove
 * createSaleFlow → the isolated DB → redirect → detail render, exactly as before the extraction.
 */

import { test, expect } from "@playwright/test";

const PORT = Number(process.env.LOCAL_ACCEPTANCE_SERVE_APP_PORT ?? 3457);
const BASE = `http://localhost:${PORT}`;
const DIRECTOR_EMAIL = "dana@fic.example";
const DIRECTOR_PASSWORD = "devpassword123";
// A fresh address each run so re-runs never trip the duplicate guard.
const STREET = `${1 + (Date.now() % 900)} Wizard Regression Row`;
const CITY = "Alderford";
const POSTCODE = "AL1 2WZ";

test("new-sale wizard (isolated) creates a self-managed file end-to-end", async ({ page }) => {
  test.setTimeout(120_000);

  // 1. Sign in as the seeded fictitious director.
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  const essentialOnly = page.getByRole("button", { name: /Essential only/i });
  if (await essentialOnly.isVisible({ timeout: 3000 }).catch(() => false)) await essentialOnly.click();
  await page.fill('input[type="email"]', DIRECTOR_EMAIL);
  await page.fill('input[type="password"]', DIRECTOR_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/agent\/(hub|transactions)/, { timeout: 30_000 });

  // 2. Open the new-sale wizard.
  await page.goto(`${BASE}/agent/transactions/new`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).not.toContainText(/Something went wrong|Application error/i, { timeout: 10_000 });

  // 3. Hero → "Fill in manually".
  const fillManually = page.getByRole("button", { name: /Fill in manually/i });
  await fillManually.waitFor({ state: "visible", timeout: 20_000 });
  await fillManually.click();

  // 4. Address fields (LabelInput renders accessible labels).
  await page.getByLabel(/Street address/i).fill(STREET);
  await page.getByLabel(/City \/ Town/i).fill(CITY);
  await page.getByLabel(/Postcode/i).fill(POSTCODE);

  // 5. Tenure + purchase type pills (visible labels).
  await page.getByRole("button", { name: /^Freehold/i }).first().click();
  await page.getByRole("button", { name: /^Mortgage/i }).first().click();

  // 6. Continue to stage 2 (if the gate is shown), then Create file.
  const continueBtn = page.getByRole("button", { name: /Continue .* add contacts/i });
  if (await continueBtn.isVisible({ timeout: 5000 }).catch(() => false)) await continueBtn.click();

  const createBtn = page.getByRole("button", { name: /^Create file$/i });
  await createBtn.waitFor({ state: "visible", timeout: 10_000 });
  await expect(createBtn).toBeEnabled({ timeout: 10_000 });
  await createBtn.click();

  // 7. Lands on a real file-detail page (not login, not an error boundary).
  await page.waitForURL(/\/agent\/transactions\/[^/]+$/, { timeout: 45_000 });
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.locator("body")).not.toContainText(/Something went wrong|Application error/i);

  // 8. Browser-observable canonical outcome: the new file shows the address and a milestone checklist
  //    (proof that createSaleFlow ran: file persisted + initializeMilestoneCompletions seeded).
  await expect(page.getByText(new RegExp(STREET.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")).first()).toBeVisible({ timeout: 15_000 });
  const milestoneHint = page.getByText(/Instruct your solicitor|milestone|Memorandum of sale|checklist/i).first();
  await expect(milestoneHint).toBeVisible({ timeout: 15_000 });
});

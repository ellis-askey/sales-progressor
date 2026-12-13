// Business OS Batch 3A — authenticated Research intake UI verification.
// Isolated harness only (disposable DB, :3100, external keys blanked). Signs in
// as the seeded hybrid-superadmin and exercises the REAL import experience:
// template download, file selection, validation preview, explicit confirm,
// import history — desktop and mobile. No emails, no campaigns, no production.
import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

const SUPERADMIN = "ellis@thesalesprogressor.co.uk";
const PASSWORD = process.env.TEST_PASSWORD ?? "Hartwell2024!";

const CSV = [
  "agency_name,branch,legal_name,entity_type,website,email,contact_name,contact_role,phone,address,town,postcode,source_name,source_url,research_date,eligibility_evidence,verification_status",
  "E2E Research Ltd,Central,,ltd,,e2e-research-1@example.com,Jane Doe,Director,,,Leicester,LE1 1AA,dot-e2e,,2026-12-01,Companies House,verified",
  "E2E Sole Trader,,,sole trader,,e2e-research-2@example.com,,,,,,,dot-e2e,,,,verified",
  ",,,ltd,,broken-row@example.com,,,,,,,,,,,", // invalid: no agency_name
].join("\n");

async function openResearch(page: Page) {
  test.setTimeout(150_000);
  await login(page, SUPERADMIN, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.goto("/command/prospects?view=research", { timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /research universe/i })).toBeVisible({ timeout: 20000 });
}

test("desktop: template, preview, explicit confirm, history — no pipeline effect", async ({ page }) => {
  await openResearch(page);

  // Template is downloadable (link present with the template href).
  await expect(page.getByRole("link", { name: /download csv template/i })).toHaveAttribute(
    "href",
    "/api/command/research-import?template=1",
  );

  // The empty/first-use state reads honestly.
  await expect(page.getByText(/no research imported yet/i)).toBeVisible();

  // Capture the live pipeline total BEFORE import (stat row "Total").
  const totalBefore = await page.locator("text=Total").locator("..").textContent();

  // Upload the synthetic file → validation preview appears, nothing imported yet.
  await page.setInputFiles('input[type="file"]', {
    name: "e2e-research.csv", mimeType: "text/csv", buffer: Buffer.from(CSV, "utf8"),
  });
  await expect(page.getByText(/^Valid$/).first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/row 3/)).toBeVisible(); // row-level error surfaced
  await expect(page.getByText(/no prospects created, no campaigns, no emails/i)).toBeVisible();

  // Explicit confirmation imports; success + history row appear.
  await page.getByRole("button", { name: /confirm import/i }).click();
  await expect(page.getByText(/imported 2 rows/i)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("e2e-research.csv")).toBeVisible();

  // Research never touches the active pipeline count.
  const totalAfter = await page.locator("text=Total").locator("..").textContent();
  expect(totalAfter).toBe(totalBefore);

  // Research rows are NOT in the active prospect list.
  await page.goto("/command/prospects");
  await expect(page.getByRole("heading", { name: "Prospects" })).toBeVisible();
  await expect(page.getByText("E2E Research Ltd")).toHaveCount(0);
});

test("repeat import is safe (idempotent) and says so", async ({ page }) => {
  await openResearch(page);
  await page.setInputFiles('input[type="file"]', {
    name: "e2e-research.csv", mimeType: "text/csv", buffer: Buffer.from(CSV, "utf8"),
  });
  await expect(page.getByText(/this exact file was imported before/i)).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: /confirm import/i }).click();
  await expect(page.getByText(/already fully imported|imported 0 rows/i)).toBeVisible({ timeout: 20000 });
});

test("mobile: the research view renders and operates without horizontal body scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openResearch(page);
  await expect(page.getByRole("link", { name: /download csv template/i })).toBeVisible();
  const bodyOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(bodyOverflow).toBeLessThanOrEqual(1);
});

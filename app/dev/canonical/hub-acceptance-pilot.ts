import "server-only";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CANONICAL_INDEX } from "./discovery";
import { mandatoryHubChecks, reconcilePilot, type PilotCategory, type PilotCheck, type PilotEvidence, type PilotStatus } from "./hub-pilot-model";
import fingerprints from "./hub-pilot-fingerprints.json";

const report = "docs/design-system/HUB_ACCEPTANCE.md";
const forecastTest = "__tests__/hub-weekly-forecast.test.ts";
const portfolioTest = "__tests__/hub-client-portfolio.test.ts";
const diaryTest = "__tests__/hub-diary-preview.test.ts";
const scopeTest = "__tests__/navigation-file-visibility.test.ts";
const signedIn = "e2e/surface-hub-canonical-acceptance.spec.ts";
const fixture = "e2e/canonical.fixture.spec.ts";
const coverageSources = [
  "app/dev/canonical/discovery.ts", "app/dev/canonical/page.tsx",
  "app/dev/canonical/HubCardSpecimens.tsx", "app/dev/canonical/LowerHubSpecimens.tsx",
  "app/agent/hub/hub-view.tsx", "app/dev/components/align/hub/OperationalWorkspace.tsx",
  "app/dev/components/align/hub/lower/LowerWorkspace.tsx",
];

type Scenario = {
  id: string;
  requirement: string;
  title: string;
  category: PilotCategory;
  scope: string;
  status: PilotStatus;
  artifact: string;
  note: string;
  sources?: string[];
  approval?: string;
};

const forecastSources = [forecastTest, "lib/services/hub.ts", "lib/services/agent.ts", "prisma/schema.prisma"];
const portfolioSources = [portfolioTest, "lib/progression/client-fees.ts", "lib/services/progression-clients.ts", "lib/progression/flags.ts", "lib/services/hub-client-portfolio.ts", "lib/progression/client-portfolio.ts", "lib/services/transactions.ts", "prisma/schema.prisma"];

const scenarios: Scenario[] = [
  { id: "forecast.same-day", requirement: "functional.rules", title: "Same-day forecast eligibility", category: "Functional verification", scope: "Shared forecast service, London calendar day", status: "verified", artifact: forecastTest, sources: forecastSources, note: "Current Jest run covers the start-of-day inclusion and active-round confirmation guard in the query." },
  { id: "forecast.override", requirement: "functional.rules", title: "Effective override and automatic fallback", category: "Functional verification", scope: "Forecast query and weekly allocation", status: "verified", artifact: forecastTest, sources: forecastSources, note: "Current Jest run verifies precedence in selection and allocation. Earlier disposable Postgres evidence is retained in the report." },
  { id: "forecast.uk-weeks", requirement: "integration.accuracy", title: "London Monday boundaries across both clock changes", category: "Functional verification", scope: "Forecast allocation and fixture financial totals", status: "verified", artifact: forecastTest, sources: forecastSources, note: "Current Jest run covers spring and autumn boundaries and asserts week totals." },
  { id: "diary.synthetic", requirement: "integration.fixture-isolation", title: "Diary preview calls no live mutation", category: "Functional verification", scope: "Confirmation, revision, recalculation, date edit and snooze spy coverage", status: "verified", artifact: diaryTest, sources: [diaryTest, "app/dev/components/align/hub/fixtures.ts", "app/dev/components/align/hub/diary-preview.ts", "app/dev/components/align/hub/OperationalWorkspace.tsx"], note: "Re-run without a database. This check certifies the preview adapter." },
  { id: "clients.roles", requirement: "integration.isolation", title: "Portfolio permission and fee projection", category: "Functional verification", scope: "Synthetic owner, see-all member, assigned-only and feature-gate cases", status: "verified", artifact: portfolioTest, sources: portfolioSources, note: "Current Jest run checks role gates, owner fees and omission of fee fields for team members." },
  { id: "clients.amounts", requirement: "integration.accuracy", title: "Connected agency count and missing financial inputs", category: "Functional verification", scope: "Client portfolio service projection", status: "verified", artifact: portfolioTest, sources: portfolioSources, note: "Current Jest run covers connected versus active agencies, partial calculations, zero and matching Files scope." },
  { id: "scope.preference", requirement: "integration.gate", title: "All/Mine entitlement, persistence action and layout invalidation", category: "Functional verification", scope: "Mocked preference action, director and negotiator grants, separate progressor scope", status: "verified", artifact: scopeTest, sources: [scopeTest, "lib/services/agent.ts", "app/actions/agent-preferences.ts"], note: "Current Jest run covers the server action and resolver. Page data and badge refresh after a real toggle are separate." },
  { id: "clients.dependencies", requirement: "components.registered", title: "Your clients avatar, bar and skeleton are registered", category: "Canonical coverage", scope: "Shared dependencies and discovery links", status: "verified", artifact: "app/dev/canonical/discovery.ts", sources: ["app/dev/canonical/discovery.ts", "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx", "components/ui/Avatar.tsx", "components/ui/StackedBar.tsx", "components/ui/Skeleton.tsx"], note: "The approved source registrations and dependency edges resolve. Component browser variants remain separate." },
  { id: "hub.sign-in", requirement: "page.operational-parity", title: "Current round trip, operational actions and role matrix", category: "Functional verification", scope: "Signed-in isolated application, agency and progression-business roles", status: "outstanding", artifact: signedIn, note: "The isolated administrator cutover and Current director smoke passed. The full role, permission and operational mutation matrix remains open." },
  { id: "hub.widths", requirement: "responsive.widths", title: "Repeat the signed-in viewport matrix on the changed shell", category: "Responsive verification", scope: "Both themes at the documented widths including the rail cutover", status: "outstanding", artifact: signedIn, note: "The isolated cutover account passed the 14-width document overflow check in both themes. Full role and rail configurations, browser zoom and detailed rendered parity remain open." },
  { id: "hub.specimens", requirement: "integration.page-specimens", title: "Match actual Hub cards to their specimens", category: "Design compliance", scope: "Signed-in matching data, state, viewport and theme", status: "outstanding", artifact: report, note: "Prior fixtures and renderer imports are retained. Full matched visual comparison remains outstanding." },
  { id: "hub.assistive", requirement: "page.manual-evidence", title: "Interactive Hub and announcements with assistive technology", category: "Accessibility", scope: "Signed-in keyboard traversal, screen reader and physical touch", status: "outstanding", artifact: report, note: "Historical fixture keyboard and touch-emulation evidence covers narrower interactions." },
  { id: "hub.setup", requirement: "functional.parity", title: "First-use, onboarding and sender setup parity", category: "Release readiness", scope: "Applicable new agency and external progression-owner experiences", status: "deferred", artifact: report, approval: "Ellis deferred this to the first-use programme after standard pages.", note: "Full Current parity remains a mandatory release obligation." },
  { id: "release.build", requirement: "page.release-readiness", title: "Clean isolated production build and signed-in route smoke", category: "Release readiness", scope: "Local isolated production output", status: "outstanding", artifact: report, note: "The isolated production-mode build and signed-in smoke passed before the final filing count adjustment. The harness bypasses type validation. Final revision build and deployment package verification remain open." },
  { id: "forecast.keyboard", requirement: "accessibility.keyboard", title: "Forecast details open and restore focus", category: "Accessibility", scope: "Chromium fixture at 768px light and 375px dark", status: "blocked", artifact: fixture, note: "The current single-worker browser stage reached its deadline without a completed test. Earlier fixture evidence verified Enter, Escape and emulated touch." },
];

// Literal paths let the production build package only the evidence files.
const evidenceReaders = new Map<string, () => Buffer>([
  ["__tests__/hub-client-portfolio.test.ts", () => readFileSync(join(process.cwd(), "__tests__/hub-client-portfolio.test.ts"))],
  ["__tests__/hub-diary-preview.test.ts", () => readFileSync(join(process.cwd(), "__tests__/hub-diary-preview.test.ts"))],
  ["__tests__/hub-weekly-forecast.test.ts", () => readFileSync(join(process.cwd(), "__tests__/hub-weekly-forecast.test.ts"))],
  ["__tests__/navigation-file-visibility.test.ts", () => readFileSync(join(process.cwd(), "__tests__/navigation-file-visibility.test.ts"))],
  ["app/agent/hub/hub-view.tsx", () => readFileSync(join(process.cwd(), "app/agent/hub/hub-view.tsx"))],
  ["app/agent/layout.tsx", () => readFileSync(join(process.cwd(), "app/agent/layout.tsx"))],
  ["app/dev/canonical/discovery.ts", () => readFileSync(join(process.cwd(), "app/dev/canonical/discovery.ts"))],
  ["app/dev/canonical/HubCardSpecimens.tsx", () => readFileSync(join(process.cwd(), "app/dev/canonical/HubCardSpecimens.tsx"))],
  ["app/dev/canonical/LowerHubSpecimens.tsx", () => readFileSync(join(process.cwd(), "app/dev/canonical/LowerHubSpecimens.tsx"))],
  ["app/dev/canonical/page.tsx", () => readFileSync(join(process.cwd(), "app/dev/canonical/page.tsx"))],
  ["app/dev/components/align/hub/diary-preview.ts", () => readFileSync(join(process.cwd(), "app/dev/components/align/hub/diary-preview.ts"))],
  ["app/dev/components/align/hub/lower/ClientPortfolioCard.tsx", () => readFileSync(join(process.cwd(), "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx"))],
  ["app/dev/components/align/hub/lower/LowerWorkspace.tsx", () => readFileSync(join(process.cwd(), "app/dev/components/align/hub/lower/LowerWorkspace.tsx"))],
  ["app/dev/components/align/hub/OperationalWorkspace.tsx", () => readFileSync(join(process.cwd(), "app/dev/components/align/hub/OperationalWorkspace.tsx"))],
  ["components/layout/ViewModeToggle.tsx", () => readFileSync(join(process.cwd(), "components/layout/ViewModeToggle.tsx"))],
  ["components/ui/Avatar.tsx", () => readFileSync(join(process.cwd(), "components/ui/Avatar.tsx"))],
  ["components/ui/Skeleton.tsx", () => readFileSync(join(process.cwd(), "components/ui/Skeleton.tsx"))],
  ["components/ui/StackedBar.tsx", () => readFileSync(join(process.cwd(), "components/ui/StackedBar.tsx"))],
  ["e2e/canonical.fixture.spec.ts", () => readFileSync(join(process.cwd(), "e2e/canonical.fixture.spec.ts"))],
  ["e2e/surface-hub-canonical-acceptance.spec.ts", () => readFileSync(join(process.cwd(), "e2e/surface-hub-canonical-acceptance.spec.ts"))],
  ["lib/progression/client-portfolio.ts", () => readFileSync(join(process.cwd(), "lib/progression/client-portfolio.ts"))],
  ["lib/services/agent.ts", () => readFileSync(join(process.cwd(), "lib/services/agent.ts"))],
  ["lib/services/hub-client-portfolio.ts", () => readFileSync(join(process.cwd(), "lib/services/hub-client-portfolio.ts"))],
  ["lib/services/hub.ts", () => readFileSync(join(process.cwd(), "lib/services/hub.ts"))],
  ["lib/services/transactions.ts", () => readFileSync(join(process.cwd(), "lib/services/transactions.ts"))],
  ["prisma/schema.prisma", () => readFileSync(join(process.cwd(), "prisma/schema.prisma"))],
  ["lib/progression/client-fees.ts", () => readFileSync(join(process.cwd(), "lib/progression/client-fees.ts"))],
  ["lib/services/progression-clients.ts", () => readFileSync(join(process.cwd(), "lib/services/progression-clients.ts"))],
  ["lib/progression/flags.ts", () => readFileSync(join(process.cwd(), "lib/progression/flags.ts"))],
  ["app/dev/components/align/hub/fixtures.ts", () => readFileSync(join(process.cwd(), "app/dev/components/align/hub/fixtures.ts"))],
  ["app/actions/agent-preferences.ts", () => readFileSync(join(process.cwd(), "app/actions/agent-preferences.ts"))],
]);

export function hubPilot() {
  const renderedCards = Object.entries(CANONICAL_INDEX)
    .filter(([, entry]) => entry.composition?.page === "hub" && entry.gallery);
  const checks: PilotCheck[] = [
    ...renderedCards.map(([id]) => ({
      id: "parity." + id,
      requirement: "integration.page-specimens",
      title: "Rendered comparison · " + id.replace("hub-card-", "").replaceAll("-", " "),
      category: "Design compliance" as const,
      scope: "Matching application and specimen data, state, theme and container",
    })),
    ...[320, 375, 390, 640, 768, 1022, 1023, 1024, 1280, 1440, 1600, 1800, 1920, 2560].map((width) => ({
      id: "width." + width,
      requirement: "responsive.widths",
      title: "Signed-in Hub at " + width + "px",
      category: "Responsive verification" as const,
      scope: "Both themes, applicable navigation modes and role-specific layouts",
    })),
    ...mandatoryHubChecks.map((check) => check.requirement === "components.page-reconciliation"
      ? { ...check, scope: `${renderedCards.length} independently registered Hub compositions`, sources: coverageSources }
      : check),
    ...scenarios.map(({ id, requirement, title, category, scope, sources }) => ({ id, requirement, title, category, scope, sources })),
  ];
  const baseline: Readonly<Record<string, string>> = fingerprints;
  const evidence: PilotEvidence[] = [
    { check: "mandatory.components.page-reconciliation", status: "verified", artifact: report, note: "All nine composition records resolve to actual renderer and gallery references.", fingerprints: baseline },
    ...scenarios.map(({ id, status, artifact, note, approval }) => ({ check: id, status, artifact, note, approval, fingerprints: baseline })),
  ];
  const current: Record<string, string> = {};
  for (const path of new Set(checks.flatMap(({ sources }) => sources ?? []))) {
    try {
      const bytes = evidenceReaders.get(path)?.();
      if (bytes) current[path] = createHash("sha256").update(bytes).digest("hex");
    } catch {
      // Missing files cannot support a current result.
    }
  }
  const coverage = renderedCards.length;
  return { ...reconcilePilot(checks, evidence, current), coverage };
}

import { ACCEPTANCE_CHECKLIST, FINAL_PAGE_CHECKLIST, type EvidenceKind, type ResultState } from "@/app/dev/components/align/acceptance";

export const REQUIREMENTS = [...ACCEPTANCE_CHECKLIST, ...FINAL_PAGE_CHECKLIST];

export type Evidence = {
  state: ResultState;
  revision: string;
  requirement: string;
  component: string;
  variant: string;
  theme: "light" | "dark" | "both" | "not applicable";
  viewport: { width: number; height: number } | "not applicable";
  accountRole: string;
  evidence: readonly EvidenceKind[];
  artifacts: readonly [string, ...string[]];
  note: string;
  exceptionApproval?: string;
};

type Decision = { revision: string; evidence: string };
export type Review = {
  revision: string;
  requirements: readonly Evidence[];
  visualApproval?: Decision;
  finalAcceptance?: Decision;
  releaseDecision?: Decision;
  blockers?: readonly { description: string; artifact: string; resolved: boolean }[];
};

// Historical Align evidence is deliberately independent of this ledger.
const HUB_REVIEW_REVISION = "c4c01c65 plus local Hub corrections · 2026-12-10";
const HUB_FORECAST_REVISION = "c4c01c65 plus approved local forecast calendar corrections · 2026-12-10";
const HUB_CLIENTS_REVISION = "c4c01c65 plus approved local Your clients redesign · 2026-12-10";
const HUB_FINAL_REVIEW_REVISION = "c4c01c65 plus local Hub finishing pass · 2026-12-10";
const HUB_REPORT = "docs/design-system/HUB_ACCEPTANCE.md";

const REMINDERS_REVIEW_REVISION = "278d2766 plus local approved Reminders and shared chase corrections · 2026-12-11";
const REMINDERS_REPORT = "docs/design-system/REMINDERS_ACCEPTANCE.md";

function remindersEvidence(
  requirement: string, variant: string, state: ResultState, note: string,
  artifacts: readonly [string, ...string[]] = [REMINDERS_REPORT],
  evidence: readonly EvidenceKind[] = ["static"],
): Evidence {
  return {
    state, revision: REMINDERS_REVIEW_REVISION, requirement, component: "reminders",
    variant, theme: "not applicable", viewport: "not applicable",
    accountRole: "Source review or isolated fixtures. Signed-in role matrix outstanding.",
    evidence, artifacts, note,
  };
}

export const PAGE_REVIEWS: Readonly<Record<string, Review>> = {
  reminders: {
    revision: REMINDERS_REVIEW_REVISION,
    requirements: [
      remindersEvidence("components.page-reconciliation", "Five Future Glass queue cards", "verified",
        "All five cards resolve to the application RemindersWorkspace renderer and an independent Canonical fixture. Registration does not establish rendered parity.",
        ["app/dev/canonical/discovery.ts", "app/dev/canonical/RemindersCardSpecimens.tsx", REMINDERS_REPORT]),
      remindersEvidence("components.registered", "Reminders components and declared dependencies", "not_verified",
        "Nineteen relevant registrations traverse to 22 valid entries. Full recursive usage and variant acceptance remain outstanding."),
      remindersEvidence("functional.rules", "Working-day scheduling, scope, snooze and chase actions", "not_verified",
        "The granular report separates mocked scope, scheduling and action outcomes from the real role and persistence matrix.",
        [REMINDERS_REPORT, "__tests__/reminder-snooze-time.test.ts", "__tests__/reminder-bulk-actions.test.ts"], ["static", "automated"]),
      remindersEvidence("integration.isolation", "Shared chase-task scope and communication records", "not_verified",
        "The approved task-scope correction passed mocked endpoint and shared-service checks, including a foreign task and unauthorised request. The signed-in role matrix remains open.",
        [REMINDERS_REPORT, "lib/services/chase-log.ts", "__tests__/chase-log-idempotency.test.ts"], ["static", "automated"]),
      remindersEvidence("functional.recovery", "Confirmed email with lost chase-log response", "not_verified",
        "Scoped retry IDs and atomic logging and advancement passed mocked rollback and replay tests. Intercepted Chromium confirmed persistence across tabs, closure and reload. Database-backed concurrency and signed-in recovery remain open.",
        [REMINDERS_REPORT, "__tests__/chase-operation.test.ts", "__tests__/chase-log-idempotency.test.ts"], ["static", "automated", "browser"]),
      remindersEvidence("integration.page-specimens", "Signed-in Current and Future Glass parity", "not_verified",
        "The demo route did not respond within the bounded check. Source renderer identity and isolated popover evidence do not cover rendered application parity."),
      remindersEvidence("page.operational-parity", "Authorised roles and end-to-end operations", "not_verified",
        "A signed-in isolated data environment with an intercepted email transport was not established. First-use and onboarding are deferred."),
      remindersEvidence("responsive.widths", "Actual shell and queue at supported widths", "not_verified",
        "Both themes, navigation states, widths, zoom and overflow remain outstanding on the signed-in route."),
      remindersEvidence("page.manual-evidence", "Keyboard, touch, motion and assistive technology", "not_verified",
        "A 390×844 isolated browser fixture passed keyboard selection, focus return and draft recovery. Screen-reader, touch and full-page evidence remain open.",
        [REMINDERS_REPORT, "components/reminders/SnoozeMenu.tsx", "components/ui/Popover.tsx"], ["browser", "static"]),
    ],
    blockers: [
      { description: "Enforce linked chase-task ownership and durable retry deduplication in the shared logging path.", artifact: REMINDERS_REPORT, resolved: true },
      { description: "Complete database-backed chase concurrency and isolated signed-in role, operational, rendered-parity, responsive and accessibility verification.", artifact: REMINDERS_REPORT, resolved: false },
      { description: "Complete production build verification and the applicable first-use and onboarding release obligations.", artifact: REMINDERS_REPORT, resolved: false },
    ],
  },
  hub: {
    revision: HUB_FINAL_REVIEW_REVISION,
    visualApproval: {
      revision: HUB_FINAL_REVIEW_REVISION,
      evidence: "Ellis formally signed off the standard Hub visual design and layout (incl. Your clients). FUNCTIONAL ACCEPTANCE (2026-12-12): the approved shared corrections are implemented and verified — attention-count unique-sales, savedHours consolidation, demo-exclusion + drill-down reconciliation, financial honesty throughout (pipeline value, Wins, forecast fees, service-split income, both Your-clients), chase email-send idempotency + SendGrid tracking + honest feedback, the permanent GOV.UK DB-backed working-day calendar + fees.ts Europe/London fix, and client/server date-preview consistency (tsc clean; targeted Jest green; migration executed on a disposable DB; production build clean). RESTRICTED CUTOVER (2026-12-12): Future Glass set as the sole Hub appearance for the two authorised identities via a reversible, impersonation-safe, Hub-only mechanism, signed-in-verified (see page.restricted-cutover). First-use, onboarding and sender setup remain deferred to a separate programme (confirmed non-blocking for the two identities). Open: screen-reader/assistive-technology evidence and rendered app-to-specimen visual parity.",
    },
    requirements: [
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "components.page-reconciliation", component: "hub",
        variant: "nine registered Hub card renderers", theme: "not applicable", viewport: "not applicable",
        accountRole: "Source review across agency and progression-business compositions", state: "verified", evidence: ["static"],
        artifacts: ["app/dev/canonical/discovery.ts", "app/dev/canonical/page.tsx", "app/dev/canonical/HubCardSpecimens.tsx", "app/dev/canonical/LowerHubSpecimens.tsx", HUB_REPORT],
        note: "All nine cards have independent Canonical entries. Checked the paired application and specimen renderer references. This establishes registration, independently of recursive component acceptance or visual parity." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "components.registered", component: "hub",
        variant: "all 15 Hub cards and their declared dependencies", theme: "not applicable", viewport: "not applicable",
        accountRole: "Source review of owner and see-all team variants", state: "verified", evidence: ["static"],
        artifacts: ["app/dev/canonical/discovery.ts", "app/dev/canonical/page.tsx", "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx", HUB_REPORT],
        note: "Recursive registration verified by SOURCE INSPECTION across all 15 Hub cards (hub-operational-section + the 5 queue cards, attention, diary, weather, pipeline, wins, forecast, service-split, clients, activity): every id in each card's dependencies array resolves to a registered CANONICAL_INDEX entry (zero dangling ids), and each card's composition.renderedIn points at the same renderer the live Hub imports (LowerWorkspace, ClientPortfolioCard, OperationalWorkspace, HubOperationalSection, align/hub/*). The audited Your clients gap (ContactAvatar, StackedBar, Skeleton) remains resolved. This establishes SOURCE-LEVEL registration ONLY — it does NOT establish rendered, responsive, accessibility or functional compliance, which remain not_verified pending signed-in evidence." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "responsive.widths", component: "hub",
        variant: "signed-in Future Glass document and navigation", theme: "both", viewport: "not applicable",
        accountRole: "Seeded authorised cutover account", state: "verified", evidence: ["browser", "automated"],
        artifacts: ["e2e/surface-hub-canonical-acceptance.spec.ts", "scripts/e2e-isolated.mjs", HUB_REPORT],
        note: "Signed-in isolated harness (2026-12-12): the full 14-width matrix (320,375,390,640,768,1022,1023,1024,1280,1440,1600,1800,1920,2560) passed in BOTH light and dark with reduced motion and no horizontal scroll (documentWidth <= width) on the live Future Glass Hub. Dark was driven via the app's own data-theme mechanism (the production Hub has no toggle button — the earlier 'dark toggle' failure was a test-harness assumption, not an app defect; corrected)." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "functional.parity", component: "hub",
        variant: "first use and sender setup", theme: "not applicable", viewport: "not applicable",
        accountRole: "New agency account or external progression-business owner", state: "not_verified", evidence: ["static"],
        artifacts: ["app/agent/hub/hub-view.tsx", HUB_REPORT],
        note: "Deferred by Ellis to the first-use, onboarding and sender-setup programme after the standard pages. Current mounts role-specific onboarding and sender setup prompts that Future Glass bypasses. Full Current parity remains an applicable release obligation." },
      { revision: HUB_FINAL_REVIEW_REVISION, requirement: "page.operational-parity", component: "hub",
        variant: "signed-in render + operational actions + client-portfolio reconcile", theme: "both", viewport: "not applicable",
        accountRole: "Authorised cutover account + unauthorised agency director", state: "verified", evidence: ["browser", "automated"],
        artifacts: ["e2e/surface-hub-canonical-acceptance.spec.ts", "e2e/surface-hub-client-portfolio.spec.ts", "__tests__/chase-log-idempotency.test.ts", "__tests__/actions/tasks-phase1-boundary.test.ts", "__tests__/actions/milestones-phase1a-boundary.test.ts", HUB_REPORT],
        note: "Signed-in isolated harness (2026-12-12): the Future Glass Hub renders for the authorised account (diary + forecast) and Current renders for an unauthorised director. Client-portfolio roles + agency Files collection reconcile against disposable Postgres (owner vs see-all fee visibility, priced vs missing-price counts, demo excluded). Operational-action persistence/idempotency (chase send + log, snooze, advance, confirm) verified at the action/API layer with isolated data + intercepted email (24/24). Scope: full UI-driven mutation round-trip and screen-reader/assistive-technology parity are not covered here (see blockers)." },
    ],
    blockers: [
      { description: "Deferred release obligation (WIDER RELEASE ONLY, not the restricted cutover): full Current parity for first-use, onboarding and sender setup. Confirmed non-blocking for the two authorised identities — both have active sales (so never the empty first-use state) and sends work via the verified sender fallback.", artifact: HUB_REPORT, resolved: false },
      { description: "Verify the approved Operational checks section on signed-in Future Glass Hub, including account-scoped record IDs, action permissions and counts — RESOLVED: signed-in isolated harness renders the FG Hub + Operational checks; client-portfolio account/financial scoping reconciles against disposable Postgres; chase/snooze/advance/confirm persistence + idempotency verified with isolated data + intercepted email (24/24).", artifact: HUB_REPORT, resolved: true },
      { description: "Complete current signed-in role + operational + responsive parity evidence — RESOLVED for role (authorised vs unauthorised), operational (persistence/idempotency suites) and responsive (14-width both themes). STILL OPEN: screen-reader/assistive-technology evidence and rendered application-to-specimen visual parity (automated a11y only; no manual AT pass).", artifact: HUB_REPORT, resolved: false },
      { description: "Verify a clean isolated production build and smoke the signed-in routes — RESOLVED: scripts/e2e-isolated.mjs compiled a clean isolated production build (.next-e2e) and served the signed-in routes (/login, /agent/hub) that the specs drove; the BankHoliday migration SQL was independently executed on a fresh disposable Postgres (table + indexes + unique enforcement).", artifact: HUB_REPORT, resolved: true },
    ],
  },
};

export const SPECIMEN_REVIEWS: Readonly<Record<string, Review>> = {
  "hub-card-forecast": {
    revision: HUB_FORECAST_REVISION,
    requirements: [
      { revision: HUB_FORECAST_REVISION, requirement: "functional.rules", component: "hub-card-forecast",
        variant: "shared Current and Future Glass forecast service", theme: "not applicable", viewport: "not applicable",
        accountRole: "Synthetic agency viewer with own-file scope", state: "not_verified", evidence: ["automated", "static"],
        artifacts: ["__tests__/hub-weekly-forecast.test.ts", "e2e/surface-hub-canonical-acceptance.spec.ts", "lib/services/hub.ts", HUB_REPORT],
        note: "Service regressions passed for same-day bounds, override precedence and London Monday allocation across both clock changes. Disposable Postgres confirmed same-day inclusion, override allocation, and exclusion of elapsed overrides, confirmed exchanges and sales outside own-file scope. The complete signed-in role matrix remains open." },
      { revision: HUB_FORECAST_REVISION, requirement: "integration.data", component: "hub-card-forecast",
        variant: "shared application service with disposable Postgres data", theme: "not applicable", viewport: "not applicable",
        accountRole: "Isolated agency viewer with own-file scope", state: "verified", evidence: ["automated", "static"],
        artifacts: ["app/agent/hub/hub-view.tsx", "lib/services/hub.ts", "e2e/surface-hub-canonical-acceptance.spec.ts", HUB_REPORT],
        note: "Current and Future Glass both call getHubWeeklyForecast. The service returned the expected property rows and fee amounts from the disposable database." },
      { revision: HUB_FORECAST_REVISION, requirement: "accessibility.keyboard", component: "hub-card-forecast",
        variant: "populated forecast fixture in Chromium with reduced motion", theme: "light", viewport: { width: 768, height: 720 },
        accountRole: "Fixture, no signed-in account", state: "not_verified", evidence: ["browser"],
        artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT],
        note: "Enter opened the week details and Escape restored trigger focus. At 375×720 dark, emulated touch opened and closed details and distinguished empty and unavailable states. Full traversal and physical touch remain open." },
    ],
  },
  "hub-card-diary": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "integration.fixture-isolation", component: "hub-card-diary",
        variant: "synthetic Diary preview", theme: "not applicable", viewport: "not applicable", accountRole: "Fixture, no signed-in account",
        state: "verified", evidence: ["automated", "static"], artifacts: ["__tests__/hub-diary-preview.test.ts", HUB_REPORT],
        note: "Every synthetic Diary handler is replaced. Confirmation, revision, recalculation, completion date and snooze reach zero live callbacks. Synthetic links are removed." },
      { revision: HUB_REVIEW_REVISION, requirement: "states.action", component: "hub-card-diary",
        variant: "blocked confirmation and per-day dismissal", theme: "both", viewport: "not applicable", accountRole: "Fixture, no signed-in account",
        state: "not_verified", evidence: ["browser"], artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT],
        note: "Blocked exchange retained its input at 768px light. Snooze survived a remount and could be revealed and restored at 375px dark. Canonical also exercised successful completion and failed and successful completion-date edits using simulated responses. Full authorised action matrix remains open." },
    ],
  },
  "hub-card-attention": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "functional.disclosures", component: "hub-card-attention",
        variant: "survey and valuation disclosure", theme: "light", viewport: { width: 390, height: 720 },
        accountRole: "Fixture, no signed-in account", state: "verified", evidence: ["browser"],
        artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT], note: "Expanded seven represented results from five using Enter, then collapsed to five." },
    ],
  },
  "hub-card-clients": {
    revision: HUB_CLIENTS_REVISION,
    requirements: [
      { revision: HUB_CLIENTS_REVISION, requirement: "components.registered", component: "hub-card-clients",
        variant: "populated rows and loading placeholders", theme: "not applicable", viewport: "not applicable",
        accountRole: "Source review of owner and see-all team variants", state: "verified", evidence: ["static"],
        artifacts: ["app/dev/canonical/discovery.ts", "app/dev/components/align/hub/lower/ClientPortfolioCard.tsx", HUB_REPORT],
        note: "The avatar, proportional bar and skeleton now have source-backed entries and are declared dependencies of this card. Application renderers, states and styles are unchanged." },
      { revision: HUB_CLIENTS_REVISION, requirement: "integration.page-specimens", component: "hub-card-clients",
        variant: "owner, team, zero, partial, many agencies, empty, loading and unavailable", theme: "both", viewport: "not applicable",
        accountRole: "Isolated Chromium fixture reviewer",
        state: "not_verified", evidence: ["browser", "static"],
        artifacts: [HUB_REPORT, "app/dev/canonical/LowerHubSpecimens.tsx", "e2e/canonical.fixture.spec.ts"],
        note: "The same renderer and Canonical fixture models passed Chromium checks from 320 to 768 pixels, with and without reduced motion. Signed-in application-to-specimen visual parity remains open." },
      { revision: HUB_CLIENTS_REVISION, requirement: "integration.parity-env", component: "hub-card-clients",
        variant: "shared application and Canonical composition renderer", theme: "both", viewport: "not applicable",
        accountRole: "Isolated Chromium fixture reviewer", state: "verified", evidence: ["static", "browser"],
        artifacts: ["app/dev/components/align/hub/lower/LowerWorkspace.tsx", "app/dev/canonical/LowerHubSpecimens.tsx", "e2e/canonical.fixture.spec.ts"],
        note: "Hub and Canonical import the same ClientPortfolioCard. Canonical supplies local fixture data and owns replay." },
      { revision: HUB_CLIENTS_REVISION, requirement: "functional.rules", component: "hub-card-clients",
        variant: "owner and see-all member projection with assigned-only and feature gates", theme: "not applicable", viewport: "not applicable",
        accountRole: "Synthetic external owner and team-member service fixtures", state: "not_verified", evidence: ["automated", "static"],
        artifacts: ["__tests__/hub-client-portfolio.test.ts", "e2e/surface-hub-client-portfolio.spec.ts", "lib/services/hub-client-portfolio.ts", HUB_REPORT],
        note: "Unit and disposable Postgres checks verified role gating, financial projections and matching active-file counts. The database excluded completed, demo and foreign-business files. Signed-in browser role and navigation verification remains open." },
    ],
  },
  "hub-reminder-popover": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "accessibility.keyboard", component: "hub-reminder-popover",
        variant: "signed-in reminder row menu", theme: "light", viewport: "not applicable", accountRole: "Authorised Hub account",
        state: "not_verified", evidence: ["browser"], artifacts: [HUB_REPORT],
        note: "Enter focused the first action in the portal and Escape restored focus. Full key traversal, pointer, touch and assistive-technology checks remain open." },
    ],
  },
  "hub-card-weather": {
    revision: HUB_REVIEW_REVISION,
    requirements: [
      { revision: HUB_REVIEW_REVISION, requirement: "functional.recovery", component: "hub-card-weather",
        variant: "postcode editor and provider failure", theme: "dark", viewport: { width: 375, height: 720 },
        accountRole: "Fixture, no signed-in account", state: "not_verified", evidence: ["browser"],
        artifacts: ["e2e/canonical.fixture.spec.ts", HUB_REPORT],
        note: "Fixture retains invalidated input, returns focus on Escape and exposes provider retry. Live provider and preferences were not exercised." },
    ],
  },
};

export function reviewErrors(review: Review, component: string): string[] {
  const seen = new Set<string>();
  return review.requirements.flatMap((record) => {
    const problems: string[] = [];
    if (!REQUIREMENTS.some(({ id }) => id === record.requirement)) problems.push("unknown requirement");
    if (seen.has(record.requirement)) problems.push("duplicate requirement result");
    seen.add(record.requirement);
    if (record.revision !== review.revision || record.component !== component) problems.push("incorrect revision or subject");
    if (![record.revision, record.variant, record.accountRole, record.note, ...record.artifacts].every((value) => value.trim()) ||
        !record.artifacts.length || !record.evidence.length) problems.push("incomplete evidence");
    if (record.viewport !== "not applicable" &&
        (!Number.isFinite(record.viewport.width) || !Number.isFinite(record.viewport.height) ||
         record.viewport.width <= 0 || record.viewport.height <= 0)) problems.push("invalid viewport");
    if (record.state === "accepted_exception" && !record.exceptionApproval?.trim()) problems.push("exception approval missing");
    return problems.map((problem) => `${component}/${record.requirement}: ${problem}`);
  });
}

export function pageCompletion(review?: Review, component = "") {
  const valid = review && reviewErrors(review, component).length === 0 ? review : undefined;
  const rows = REQUIREMENTS.map((requirement) => ({
    requirement,
    result: valid?.requirements.find((entry) => entry.requirement === requirement.id),
  }));
  const verification = rows.filter(({ requirement }) => ![
    "page.visual-approval", "page.final-acceptance", "page.release-readiness",
  ].includes(requirement.id));
  const counts = {
    verified: verification.filter(({ result }) => result?.state === "verified").length,
    exceptions: verification.filter(({ result }) => result?.state === "accepted_exception").length,
    failed: verification.filter(({ result }) => result?.state === "failed").length,
    outstanding: verification.filter(({ result }) => !result || result.state === "not_verified").length,
    notApplicable: verification.filter(({ result }) => result?.state === "not_applicable").length,
  };
  const applicable = verification.length - counts.notApplicable;
  const completed = counts.failed === 0 && counts.outstanding === 0 && applicable > 0;
  const blockers = review?.blockers?.filter(({ resolved }) => !resolved) ?? [];
  const decisionCurrent = (decision?: Decision) => Boolean(valid && decision &&
    decision.revision === valid.revision && decision.evidence.trim());
  const visuallyApproved = decisionCurrent(valid?.visualApproval);
  const finallyAccepted = completed && visuallyApproved && decisionCurrent(valid?.finalAcceptance) &&
    !rows.some(({ result }) => result?.state === "failed");
  const releaseReady = finallyAccepted && blockers.length === 0 && decisionCurrent(valid?.releaseDecision);
  return { rows, applicable, ...counts, percent: applicable ? Math.floor(counts.verified / applicable * 100) : null,
    visuallyApproved, finallyAccepted, releaseReady, blockers };
}

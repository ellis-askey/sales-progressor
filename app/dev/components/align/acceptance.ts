// acceptance.ts — the Component Acceptance Standard: TSP's permanent, enforceable
// definition of done for every component, composition and page.
//
// This REFERENCES the authoritative rules (standards.ts) rather than duplicating
// their values. The "foundations" requirements are DERIVED from the agreed
// disciplines + their ENFORCED/MANUAL rules, so when a governing rule changes the
// applicable acceptance requirements change with it. The other groups encode the
// brief's recursive-canonical, states, interaction, responsive, accessibility,
// functional and integration requirements.
//
// Nothing here fabricates a result. Each component's results live in the registry
// below and record genuine status + honest limitations.

import { DISCIPLINES, FOUNDATIONAL_IDS, ENFORCED_RULES, MANUAL_RULES } from "./standards";

// ── lifecycle ──────────────────────────────────────────────────────────────
export type Lifecycle = "in_refinement" | "ready_for_review" | "visually_approved" | "integrated" | "signed_off";
export const LIFECYCLE: { id: Lifecycle; label: string; desc: string }[] = [
  { id: "in_refinement", label: "In refinement", desc: "Actively being designed or improved." },
  { id: "ready_for_review", label: "Ready for visual review", desc: "Available to inspect, states accessible, open issues identified." },
  { id: "visually_approved", label: "Visually approved", desc: "Founder approved the appearance. NOT yet fully verified or integrated." },
  { id: "integrated", label: "Integrated", desc: "The actual reusable implementation is connected to the application." },
  { id: "signed_off", label: "Signed off", desc: "All applicable requirements verified + founder-approved. No unresolved mandatory failures." },
];
export const lifecycleLabel = (l: Lifecycle) => LIFECYCLE.find((x) => x.id === l)?.label ?? l;

// ── per-requirement result + evidence ───────────────────────────────────────
export type ResultState = "verified" | "failed" | "not_verified" | "not_applicable" | "accepted_exception";
export const RESULT_LABEL: Record<ResultState, string> = {
  verified: "Verified", failed: "Failed", not_verified: "Not verified", not_applicable: "N/A", accepted_exception: "Accepted exception",
};
export type EvidenceKind = "static" | "automated" | "browser" | "responsive" | "functional" | "accessibility" | "visual" | "user_approval";
export const EVIDENCE_LABEL: Record<EvidenceKind, string> = {
  static: "Static source", automated: "Automated check", browser: "Browser", responsive: "Responsive", functional: "Functional test", accessibility: "A11y test", visual: "Manual visual", user_approval: "Founder approval",
};

// ── the single authoritative checklist ───────────────────────────────────────
export type ReqGroup = "foundations" | "components" | "states" | "interaction" | "responsive" | "accessibility" | "functional" | "integration";
export const GROUP_LABEL: Record<ReqGroup, string> = {
  foundations: "Design foundations (8 disciplines)", components: "Recursive canonical components", states: "Visual state coverage",
  interaction: "Interaction & motion", responsive: "Responsive behaviour", accessibility: "Accessibility", functional: "Functional completeness", integration: "Application integration",
};
export type Enforcement = "auto" | "manual" | "mixed";
export type Requirement = { id: string; group: ReqGroup; title: string; enforcement: Enforcement; refs: string[] };

// Disciplines that have at least one AUTO check today (the ENFORCED_RULES + the two
// element-measuring scans in checkCompliance). Computed, so adding an enforced rule
// upgrades that discipline's requirement from manual → mixed automatically.
const AUTO_DISCIPLINES = new Set<string>([...ENFORCED_RULES.map((r) => r.discipline), "iconography", "interaction"]);
const hasManual = (id: string) => MANUAL_RULES.some((m) => m.discipline === id);

// Foundations group — one requirement per foundational discipline, derived + referencing.
const FOUNDATION_REQS: Requirement[] = FOUNDATIONAL_IDS.map((id) => {
  const d = DISCIPLINES.find((x) => x.id === id);
  const auto = AUTO_DISCIPLINES.has(id);
  const enforcement: Enforcement = auto ? (hasManual(id) ? "mixed" : "auto") : "manual";
  const ruleRefs = [
    ...ENFORCED_RULES.filter((r) => r.discipline === id).map((r) => `rule:${r.id}`),
    ...MANUAL_RULES.filter((m) => m.discipline === id).map((m) => `manual:${m.rule}`),
  ];
  return { id: `foundations.${id}`, group: "foundations", title: d?.name ?? id, enforcement, refs: [`discipline:${id}`, ...ruleRefs] };
});

// The authored groups (reference the disciplines; enforcement honest).
const AUTHORED: Requirement[] = [
  // Recursive canonical components (§3)
  { id: "components.canonical", group: "components", title: "Every reusable element uses its actual canonical implementation", enforcement: "manual", refs: ["discipline:content"] },
  { id: "components.registered", group: "components", title: "Each canonical dependency is registered in the approved library", enforcement: "manual", refs: ["registry"] },
  { id: "components.no-override", group: "components", title: "No local override undermines a dependency's approved look/behaviour", enforcement: "manual", refs: ["discipline:content"] },
  { id: "components.variants-states", group: "components", title: "Dependencies' applicable variants + states verified", enforcement: "manual", refs: ["registry"] },
  { id: "components.page-reconciliation", group: "components", title: "Redesigned pages register their actual cards and panels in Canonical, with full-page previews in dedicated review routes", enforcement: "manual", refs: ["registry", "discipline:content"] },
  { id: "components.recursive", group: "components", title: "No parent signed off while a dependency is unapproved/unverified (unless accepted exception)", enforcement: "manual", refs: ["registry"] },
  // Visual state coverage (§4)
  { id: "states.populated", group: "states", title: "Default / minimal / maximum content", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "states.loading", group: "states", title: "Loading — anatomy-matched skeleton + approved reveal (blur cascade)", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "states.empty", group: "states", title: "Correct empty variant (standard / positive / filtered) — never positive on failure", enforcement: "manual", refs: ["discipline:content"] },
  { id: "states.error", group: "states", title: "Error / partial error / stale data / retry", enforcement: "manual", refs: ["discipline:content"] },
  { id: "states.action", group: "states", title: "Pending / success / failed action; validation; disabled; read-only", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "states.conditional", group: "states", title: "Selected / active / expanded / collapsed / permission-restricted / missing info", enforcement: "manual", refs: ["discipline:content"] },
  { id: "states.content-edge", group: "states", title: "Long addresses / names / descriptions, large numbers, unusual combinations", enforcement: "manual", refs: ["discipline:dimensions"] },
  // Interaction & motion (§5)
  { id: "interaction.hover", group: "interaction", title: "Hover / press / release for rows + every control (canonical)", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "interaction.focus", group: "interaction", title: "Keyboard focus + visible focus-visible on every interactive element", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "interaction.field-material", group: "interaction", title: "Compare computed field fill at rest, hover and focus in both themes and in portals. The focus border and approved elevation provide feedback while field material stays stable.", enforcement: "manual", refs: ["discipline:colour", "discipline:surfaces", "discipline:interaction", "discipline:components", "discipline:motion"] },
  { id: "interaction.motion", group: "interaction", title: "Approved motion (travelling glass, drawers, inline success, blur cascade) — not generic", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "interaction.integrity", group: "interaction", title: "No layout shift; non-interactive not clickable; touch doesn't stick hover; interruptible", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "interaction.reduced-motion", group: "interaction", title: "Reduced-motion alternative", enforcement: "manual", refs: ["discipline:interaction"] },
  // Responsive (§6)
  { id: "responsive.widths", group: "responsive", title: "Verified at 320/375/390/640/768/1024/1280/1440/1600/1800/1920/2560px", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "responsive.container", group: "responsive", title: "Container-aware adaptation at actual card width (not viewport-only)", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "responsive.reflow", group: "responsive", title: "Reflow not shrink; no overflow / clipping / excessive truncation; readable long content", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "responsive.recomposition", group: "responsive", title: "Test sizing, stacking, workspace recomposition and contextual disclosure at actual available content widths. Check whether wider layouts improve the work while retaining readable measures, selection and proportionate empty states.", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "responsive.transitions", group: "responsive", title: "Tested just above + below each layout transition point", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "foundations.renderedColours", group: "foundations", title: "Compare computed and composited colours with the approved palette and specimen in both themes, including inherited values, placeholder, hover, focus, selected and disabled states. Record browser evidence.", enforcement: "manual", refs: ["discipline:colour"] },
  { id: "responsive.topbar", group: "responsive", title: "Verify every intended navigation item and feedback state in the real top bar. Measure containment, balanced padding, control clearance and full message access during transitions, at zoom and either side of rail breakpoints.", enforcement: "manual", refs: ["discipline:navigation","discipline:dimensions"] },
  { id: "responsive.effect-clipping", group: "responsive", title: "Inspect all edges and corners of shadows, glows and keyboard focus rings in both themes across breakpoints and zoom. Check resting, hover, focus and animated states inside cards and scroll containers. Reject unintended hard cutoffs from overflow, masks or clip paths.", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "responsive.gutters", group: "responsive", title: "Compare the content start, headings, loading and both outer edges against Reminders at every supported width and immediately either side of layout transitions, with rail hidden, collapsed and expanded where applicable. Measure equal gaps from the viewport or visible rail edge, 24px below 768px and 32px otherwise. Require zero additional page inset beyond shell gutters. At 1022px verify the menu opens the drawer. At 1023px and above verify the persistent rail replaces the menu in both rail states. Verify balanced insets with navigation hidden and no horizontal overflow.", enforcement: "manual", refs: ["discipline:dimensions"] },
  { id: "responsive.overlays", group: "responsive", title: "Open every menu, picker, tooltip and popover inside its real container. Verify first and last rows, all viewport edges, narrow widths, zoom, scrolling and resizing. Check visibility above cards, reachable final options, keyboard dismissal and focus return. Record browser evidence.", enforcement: "manual", refs: ["discipline:dimensions", "discipline:interaction"] },
  { id: "responsive.zoom", group: "responsive", title: "Browser zoom + increased text size + touch targets", enforcement: "manual", refs: ["discipline:dimensions", "discipline:interaction"] },
  // Accessibility (§7)
  { id: "accessibility.contrast", group: "accessibility", title: "Text + non-text contrast, incl. over translucent surfaces, both themes", enforcement: "mixed", refs: ["rule:contrast-aa", "discipline:colour"] },
  { id: "accessibility.keyboard", group: "accessibility", title: "Keyboard nav, logical focus order, trap + restore, Escape", enforcement: "manual", refs: ["discipline:interaction"] },
  { id: "accessibility.names", group: "accessibility", title: "Accessible names, semantic HTML, form labels, status/validation announcements", enforcement: "mixed", refs: ["rule:icon-a11y", "discipline:interaction"] },
  { id: "accessibility.not-colour-alone", group: "accessibility", title: "Meaning not by colour alone; function not by hover alone", enforcement: "manual", refs: ["discipline:colour", "discipline:interaction"] },
  { id: "accessibility.targets", group: "accessibility", title: "Accessible interaction target sizes", enforcement: "mixed", refs: ["rule:target-size", "discipline:interaction"] },
  // Functional completeness (§8)
  { id: "functional.parity", group: "functional", title: "Functional parity register — every original capability has an equivalent", enforcement: "manual", refs: ["registry"] },
  { id: "functional.actions", group: "functional", title: "All actions / secondary actions / menu options / navigation present", enforcement: "manual", refs: ["registry"] },
  { id: "functional.rules", group: "functional", title: "Permissions, conditional behaviour, confirmations, validation, business logic, safeguards", enforcement: "manual", refs: ["discipline:content"] },
  { id: "functional.recovery", group: "functional", title: "Independent compositions recover independently where practical. Failed actions preserve recoverable input and partial success names the completed and remaining work.", enforcement: "manual", refs: ["states.error", "states.action"] },
  { id: "functional.disclosures", group: "functional", title: "Disclosures give genuine access to represented information and reconcile all visible and total counts. Estimates are identified as estimates.", enforcement: "manual", refs: ["integration.accuracy"] },
  { id: "functional.feedback", group: "functional", title: "Loading, refresh, errors and retry are handled. Applicable Future Glass operations use shared top-navigation pending and confirmed feedback, including from nested overlays, with one accessible announcement and reduced-motion support.", enforcement: "manual", refs: ["discipline:interaction"] },
  // Application integration (§9)
  { id: "integration.data", group: "integration", title: "Connected to genuine data + authoritative services/handlers (no parallel logic)", enforcement: "manual", refs: ["registry"] },
  { id: "integration.fixture-isolation", group: "integration", title: "Preview fixtures use safe navigation and callbacks. Verify synthetic interactions cannot reach real operational handlers.", enforcement: "mixed", refs: ["integration.parity-env"] },
  { id: "integration.no-fixtures", group: "integration", title: "No fixtures / simulated callbacks in the actual application", enforcement: "manual", refs: ["registry"] },
  { id: "integration.isolation", group: "integration", title: "Permissions + tenant isolation intact; no duplicate side-effects", enforcement: "manual", refs: ["discipline:content"] },
  { id: "integration.accuracy", group: "integration", title: "Counts accurate; errors reflect real failures; success never premature", enforcement: "manual", refs: ["discipline:content"] },
  { id: "integration.page-specimens", group: "integration", title: "Compare each application composition with the identical Canonical renderer at matching widths, themes and states. Use safe fixtures and record unresolved verification separately.", enforcement: "manual", refs: ["registry"] },
  { id: "integration.parity-env", group: "integration", title: "Dev review + app consume the EXACT same reusable implementation (only data/callbacks differ)", enforcement: "manual", refs: ["registry"] },
  { id: "integration.gate", group: "integration", title: "Current mode unchanged and Future Glass access restriction intact. For shell visibility changes, verify entitlement, persisted scope, page data and badges, expanded and mobile controls, collapsed popover, focus return, zoom and reduced motion.", enforcement: "manual", refs: ["registry"] },
];

export const ACCEPTANCE_CHECKLIST: Requirement[] = [...FOUNDATION_REQS, ...AUTHORED];
export const CHECKLIST_BY_GROUP = (g: ReqGroup) => ACCEPTANCE_CHECKLIST.filter((r) => r.group === g);
export const GROUPS: ReqGroup[] = ["foundations", "components", "states", "interaction", "responsive", "accessibility", "functional", "integration"];

export const autoEnforceableCount = () => ACCEPTANCE_CHECKLIST.filter((r) => r.enforcement !== "manual").length;
export const ACCEPTANCE_VERSION = "1.2 · 2026-12";

export const FINAL_PAGE_CHECKLIST: Requirement[] = [
  { id: "page.inventory", group: "components", title: "Inventory the page and reconcile every applicable dependency and complete card", enforcement: "manual", refs: ["registry", "components.page-reconciliation"] },
  { id: "page.visual-approval", group: "states", title: "Record explicit founder visual approval of the current page revision", enforcement: "manual", refs: ["integration.page-specimens"] },
  { id: "page.manual-evidence", group: "accessibility", title: "Record rendered, responsive, keyboard and assistive-technology evidence with outstanding gaps", enforcement: "manual", refs: ["accessibility.keyboard", "responsive.widths"] },
  { id: "page.operational-parity", group: "functional", title: "Validate authorised operations, Current round trip and safeguards using appropriate fixtures or authorised test data", enforcement: "manual", refs: ["functional.parity", "integration.gate"] },
  { id: "page.final-acceptance", group: "integration", title: "Obtain final sign-off after every applicable check and dependency is resolved", enforcement: "manual", refs: ["components.recursive"] },
  { id: "page.release-readiness", group: "integration", title: "Record an explicit release-readiness decision for the accepted revision and rollout scope", enforcement: "manual", refs: ["integration.gate"] },
];

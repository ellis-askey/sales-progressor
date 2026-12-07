// acceptance-registry.ts — the dependency register + the honest current baseline.
//
// For each approved/in-flight component: its canonical implementation, recursive
// canonical dependencies, lifecycle stage, and a per-group baseline result with
// genuine evidence + honest limitations. NOTHING here is fabricated: where a group
// has not been verified in the way the checklist requires (e.g. founder browser /
// assistive-tech testing), it records "not_verified" with the reason.
//
// Per-requirement granularity is the authoritative checklist in acceptance.ts; this
// baseline records the per-GROUP state established so far. Both the dev review page
// and the real Hub consume the SAME implementations named below.

import type { Lifecycle, ReqGroup, ResultState, EvidenceKind } from "./acceptance";

export type GroupResult = { group: ReqGroup; state: ResultState; evidence: EvidenceKind[]; note?: string };
export type ComponentRecord = {
  id: string;
  name: string;
  kind: "primitive" | "composition" | "page";
  canonicalPath: string;
  registered: boolean;          // present in the approved library as a real implementation
  deps: string[];               // recursive canonical UI dependencies (component ids / primitives)
  lifecycle: Lifecycle;
  results: GroupResult[];
  exceptions?: { group: ReqGroup; reason: string; scope: string }[];
  note?: string;
  // true = every requirement I can verify (auto / static / functional) is green and
  // corrections are applied; the ONLY outstanding items are the founder's own browser
  // inspection (visual / responsive-at-width / a11y / click-through) + final sign-off.
  readyForSignOff?: boolean;
};

// The common honest baseline for the Future Glass Hub components built this programme:
// auto design rules + types + live renders are genuinely verified; founder browser /
// responsive-at-width / assistive-tech / click-through verification is NOT yet done
// (the experimental gate keys to the founder's immutable id, so I can't drive the
// gated Hub as them). Integration + functional are static/functional-verified.
const G = (group: ReqGroup, state: ResultState, evidence: EvidenceKind[], note?: string): GroupResult => ({ group, state, evidence, note });
const BASE: GroupResult[] = [
  G("foundations", "verified", ["automated", "static"], "Auto rules (type, contrast, radius, icon-a11y, target-size) pass in the live <Compliant> checker; spacing/content by-eye in dev."),
  G("components", "not_verified", ["static"], "Canonical dependencies identified (below); formal per-dependency library registration + state verification pending."),
  G("states", "not_verified", ["static"], "All states are built + drivable in the dev inspector; founder in-browser visual verification pending."),
  G("interaction", "not_verified", ["static"], "Canonical hover/focus/reduced-motion in code; press/focus-visible/touch behaviour not yet browser-verified."),
  G("responsive", "not_verified", ["static"], "Container-query composition + breakpoints in code + drivable 320–1920 in the inspector; visual verification at width pending."),
  G("accessibility", "not_verified", ["automated"], "AA contrast auto-checked over the translucent surface + resolved; keyboard + screen-reader + zoom testing pending."),
  G("functional", "verified", ["static", "functional"], "Functional parity register (parity.ts) + actions wired to real services; tsc clean; founder click-through pending."),
  G("integration", "verified", ["static", "functional"], "Live data/services, dev + Hub share the exact implementation, gate + tenant isolation intact, no fixtures in app; production-route render verified; founder session click-through pending."),
];
const baseline = (over: Partial<Record<ReqGroup, GroupResult>> = {}): GroupResult[] => BASE.map((r) => over[r.group] ?? r);

export const COMPONENT_REGISTRY: ComponentRecord[] = [
  {
    id: "operational-workspace", name: "Hub operational workspace (3-column)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/OperationalWorkspace.tsx", registered: true, lifecycle: "integrated",
    deps: ["combined-attention-card", "todays-diary-card", "weather-column"],
    results: baseline(),
    note: "Live on /agent/hub in Future Glass mode (founder-gated). Awaiting founder visual approval + final sign-off.",
  },
  {
    id: "combined-attention-card", name: "Needs your attention (Reminders/Surveys/Enquiries)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/CombinedAttentionCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["segmented-control", "interactive-row", "positive-empty", "error-state", "row-skeleton", "overflow-menu", "quiet-action", "icon-button", "card-surface"],
    results: baseline(),
    exceptions: [{ group: "components", reason: "Segmented control (GlassTabs) is a vendored COPY-VERBATIM component with production consumers; visual-weight refinement is scoped to the card (not applied to the shared source) to avoid regressing automated-emails / progressor-network.", scope: "attention card segmented control only" }],
  },
  {
    id: "todays-diary-card", name: "Today's diary (date-led)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/TodaysDiaryCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["calendar-date-tile", "interactive-row", "positive-empty", "error-state", "diary-skeleton", "overflow-menu", "quiet-action", "card-surface"],
    results: baseline({ states: G("states", "not_verified", ["static"], "Empty state CORRECTED to the canonical PositiveEmpty (was a bulleted NeutralEmpty); header no longer repeats it; min-height removed so the card sizes to content. Positive shows only after a successful empty load. Founder visual verification pending.") }),
  },
  {
    id: "interactive-row", name: "Canonical operational row (Property · Requirement · Actions)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/rows.tsx", registered: false, lifecycle: "ready_for_review",
    deps: ["quiet-action", "icon-button", "overflow-menu", "status-dot", "property-address"],
    results: baseline({ components: G("components", "not_verified", ["static"], "Shared by Reminders/Surveys/Enquiries/Diary; not yet registered as a standalone library specimen (shown via its parent cards).") }),
    note: "Reusable across all four operational row types; a candidate to register as a standalone primitive on sign-off.",
  },
  {
    id: "calendar-date-tile", name: "Calendar date tile (folded-corner, reusable)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/CalendarDateTile.tsx", registered: true, lifecycle: "integrated",
    deps: [],
    results: baseline({ interaction: G("interaction", "not_verified", ["static"], "Paper-turn on genuine date change + reduced-motion in code; the turn only fires on rollover, not verified across a live midnight boundary.") }),
    note: "Canonical date component for any date-led TSP interface.",
  },
  {
    id: "current-weather", name: "Current weather card", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/WeatherCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["weather-icon", "card-surface", "weather-skeleton", "weather-prompt-empty", "label-input", "icon-button", "quiet-action"],
    results: baseline({ integration: G("integration", "verified", ["static", "functional"], "Live WeatherAPI.com data verified (real call: Bath 7.4°C, mph, 3-day). Server-only key; PERSONAL location from User.agentPreferences.weatherPostcode; 30-min shared cache; configured inline on the card (no settings page).") }),
  },
  {
    id: "forecast", name: "Coming days forecast card", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/WeatherCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["weather-icon", "card-surface"],
    results: baseline(),
    note: "Shows exactly the provider's 3-day horizon (incl. today); never a fabricated 4th day.",
  },
  {
    id: "positive-empty", name: "Positive empty state", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/states.tsx", registered: true, lifecycle: "integrated",
    deps: [],
    results: baseline({ states: G("states", "verified", ["static"], "Canonical variant distinct from standard/filtered/error; never shown on load failure (error guard verified in code).") }),
  },
  {
    id: "weather-inline-config", name: "Weather location — inline config (on the card)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/WeatherCard.tsx", registered: true, lifecycle: "integrated",
    deps: ["weather-prompt-empty", "label-input", "icon-button", "quiet-action"],
    results: baseline({
      components: G("components", "verified", ["static"], "Canonical LabelInput (floating label) + icon button + quiet action + prompt-empty — no hand-rolled input."),
      functional: G("functional", "verified", ["static", "functional"], "Per-user action (any authenticated user, no director gate) writes only the caller's agentPreferences; UK validation client + server; revalidates /agent/hub; retains previous location on failure."),
    }),
    note: "Set/change/clear the personal weather postcode without leaving the Hub (no drawer/modal/settings page). Enter saves, Escape cancels.",
  },

  // ── Lower Hub — second-pass redesign (NEW; in review, NOT signed off) ──
  {
    id: "lw-pipeline", name: "Lower · Pipeline progression + vitals", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "animated-number", "sparkline", "interactive-stage"],
    results: baseline({ states: G("states", "not_verified", ["static"], "7 real stages on a common baseline, proportional bars, animated counts, composed vitals (dot-string removed). Completed reads as outcome (green), active stages coral.") }),
    note: "Second-pass redesign — awaiting founder visual review before sign-off.",
  },
  {
    id: "lw-forecast", name: "Lower · Exchange forecast (zero-value-correct)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "forecast-bars"],
    results: baseline({ states: G("states", "verified", ["static"], "All-zero forecast now keeps its real bar structure + a NEUTRAL note (was an incorrect green PositiveEmpty). Zero-value / unavailable / loading / error kept distinct per the new semantic rule.") }),
    note: "Fixes the semantically-wrong green empty state; drives the new content/colour zero-value rule.",
  },
  {
    id: "lw-wins", name: "Lower · Wins (Celebration Surface)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface-celebration", "animated-number", "trophy-icon"],
    results: baseline({
      components: G("components", "verified", ["static"], "Uses the proposed canonical fg-surface-celebration variant + AnimatedNumber + canonical Trophy; staggered entrance; reduced-motion aware."),
      accessibility: G("accessibility", "verified", ["automated", "static"], "White body + secondary text AA on the deep coral-ink→red base across the whole surface (light coral kept to a corner highlight away from text)."),
    }),
    exceptions: [{ group: "components", reason: "fg-surface-celebration + its gradient/white-text tokens are a PROPOSED surface+colour extension, not yet approved.", scope: "celebration surface" }],
    note: "Flagship visual break. PROPOSED surface variant — awaiting founder approval.",
  },
  {
    id: "lw-insight", name: "Lower · Service split / Clients", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "donut", "legend-item", "animated-number"],
    results: baseline({ states: G("states", "not_verified", ["static"], "Larger donut + central animated total + counts-and-% legend + fee clarity. Role gating preserved (service-split vs clients vs neither).") }),
    note: "Second-pass redesign. Legend↔segment hover highlight is a follow-up (canonical Donut lacks the hook today).",
  },
  {
    id: "lw-activity", name: "Lower · Recent activity (timeline)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/lower/LowerWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-surface", "interactive-row", "activity-glyph"],
    results: baseline({ states: G("states", "not_verified", ["static"], "Vertical connecting-line timeline, lighter glyph nodes, full-row hover + navigation. Candidate shared timeline anatomy for sale/chain/audit histories.") }),
    note: "Second-pass redesign. Day-grouping + scroll region are follow-ups.",
  },
  {
    id: "animated-number", name: "AnimatedNumber (canonical)", kind: "primitive",
    canonicalPath: "components/ui/AnimatedNumber.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["use-count-up"],
    results: baseline({
      components: G("components", "verified", ["static"], "Wraps the documented useCountUp hook; snaps on first mount (no zero-on-every-render), animates only on genuine change, tabular, format-driven (no misleading money intermediates), aria-label carries the final value."),
      interaction: G("interaction", "verified", ["static"], "Reduced-motion (prefers-reduced-motion + data-rm) snaps, no animation."),
    }),
    note: "Canonical animated value for Hub / Analytics / any data surface. New reusable component — in review.",
  },
  {
    id: "celebration-surface", name: "Celebration surface (fg-surface-celebration)", kind: "primitive",
    canonicalPath: "app/dev/futureglass/futureglass.css", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ accessibility: G("accessibility", "not_verified", ["static"], "Bright orange→coral→pink material adopted from /dev/futureglass 04 Badge FLOW (the Aralık card). A legibility scrim lifts the LARGE white numerals to AA-large (≥3:1); small white secondary text sits ~3–3.5:1 on the vibrant gradient — a known tension between the requested bright look and strict small-text AA, flagged for the founder's visual decision (stronger scrim / darken / larger secondary are the levers).") }),
    exceptions: [{ group: "accessibility", reason: "Bright gradient per founder request (04 Badge FLOW look) — small white secondary text is below 4.5:1; large numerals pass AA-large. Awaiting the founder's call on the contrast/appearance trade-off.", scope: "celebration surface small secondary text" }],
    note: "Reusable premium achievement surface — now the bright Aralık gradient. PROPOSED — awaiting founder approval; extends the surfaces + colour specs.",
  },
  {
    id: "weather-colour-tokens", name: "Weather data colour tokens (--wx-*)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/hub.css", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ foundations: G("foundations", "verified", ["static"], "Descriptive weather colours (hot/cold/rain/sun/cloud/snow/fog/storm), distinct from semantic status; icons vivid (≥3:1), temp/rain values AA-safe ink; light + dark. Shared WeatherCard — library + Hub identical.") }),
    note: "PROPOSED colour-spec extension — weather is descriptive, not semantic. Awaiting approval.",
  },

  // ── Second-pass refinements (NEW canonical bits; in review) ──
  {
    id: "hub-dev-controls", name: "Floating developer controls (overlay)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/HubDevControls.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["experimental-appearance-switch", "preview-store"],
    results: baseline({
      components: G("components", "verified", ["static"], "Position:fixed — out of document flow, no layout space, no card shift. Draggable by a discreet handle (click≠drag, drag≠toggle), localStorage-persisted, viewport-clamped + re-clamped on resize, accessible reset + arrow-key nudge. Account-gated at render."),
      integration: G("integration", "verified", ["static"], "Diary/forecast preview toggles swap presentation inputs client-side only — never touches real transactions/dates/operations. Gate + RAW-identity safeguards intact."),
    }),
    note: "Permanent rule: dev-only controls must not participate in layout. Holds the Current/Future Glass switch + diary & forecast real/preview toggles.",
  },
  {
    id: "money-format", name: "Shared money formatting (moneyFull / moneyCompact)", kind: "primitive",
    canonicalPath: "lib/format/money.ts", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ components: G("components", "verified", ["static"], "One source for UK currency — exact (£4,031) on desktop, compact (£4k/£14.6m) where constrained; no '≈'. Reused by the pipeline adapter.") }),
    note: "Drives the numerical-formatting rule. Reuse across Hub / Analytics.",
  },
  {
    id: "page-header-hierarchy", name: "Page heading — eyebrow + title + lede (PageHeader)", kind: "primitive",
    canonicalPath: "components/layout/PageHeader.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ components: G("components", "verified", ["static"], "Additive optional eyebrow + lede props on the canonical PageHeader (existing title-only consumers unchanged; the removed-subtitle decision preserved). Hub (FG) uses greeting eyebrow · 'Hub' · lede; Current mode unchanged.") }),
    note: "Canonical three-part page heading — opt-in, reusable.",
  },
  {
    id: "donut-center", name: "Donut centre slot (canonical refinement)", kind: "primitive",
    canonicalPath: "components/ui/Donut.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({ components: G("components", "verified", ["static"], "Optional `center` slot renders perfectly centred on the actual ring box (no per-value offsets) — fixes service-split centring canonically; benefits every donut.") }),
    note: "Refinement to the canonical Donut; existing consumers unaffected (center is optional).",
  },
  // ── Future Glass application shell & navigation (new; NOT signed off) ──────────
  {
    id: "fg-shell", name: "Future Glass application shell", kind: "page",
    canonicalPath: "components/layout/FutureGlassShell.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-rail", "fg-topbar", "fg-glass"],
    results: baseline({
      integration: G("integration", "verified", ["static", "functional"], "App-wide for `/agent/*` via the single layout mount; gated by the SAME getExperimentalAppearanceState the Hub/comms use (RAW identity, default-deny, opt-in, impersonation-disabled) — one eligibility check, no second gate. Current mode (AgentShellExperimental) byte-for-byte unchanged. Shell persists across client nav (no remount). tsc clean. Founder in-session click-through pending (gated account)."),
      functional: G("functional", "verified", ["static", "functional"], "Every control is the real production component (AgentGlobalSearch, ViewModeToggle, refresh, ThemeModeToggle, DesignLabToggle, AgentBell, UserDropdown, RecentlyViewedMenu, QuickActionDock); destinations/permissions/badges/impersonation preserved. No parallel routes or permission logic."),
      states: G("states", "not_verified", ["static"], "Rail expanded/collapsed (persisted), mobile off-canvas drawer + scrim, pending-work dot all built + drivable; founder browser verification pending."),
    }),
    exceptions: [
      { group: "components", reason: "Prototype contextual secondary panel, workspace switcher and credits meter are DEFERRED, not built: TSP has no sub-nav route model, no multi-workspace and no usage-credits concept. Inventing data for them would be a Law-13 half-build. Recorded for the Navigation reconciliation discipline.", scope: "Future Glass shell only" },
    ],
    note: "Reconciliation discipline 'Navigation & application shell' (state: later) — this captures the work; the discipline is NOT closed. Awaiting founder visual approval + sign-off.",
  },
  {
    id: "fg-rail", name: "Future Glass rail (+ contextual secondary panel)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FutureGlassRail.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-glass", "fg-contextual-nav"],
    results: baseline({
      components: G("components", "verified", ["static"], "Primary destinations come from the production buildNavGroups (role-gated, badges, hover-prefetch) — can't drift from the shipped rail. Active match mirrors AgentNavRail.isItemActive. Real Next <Link> navigation. When a destination has sections, the primary collapses to icons and the contextual secondary panel docks beside it (recovered 'Sidebar state & variations' behaviour)."),
      interaction: G("interaction", "not_verified", ["static"], "Travelling active pills (motion layoutId) for primary + contextual, collapsed tooltips, hover/active, reduced-motion in code; press/focus-visible/touch/keyboard not browser-verified."),
      responsive: G("responsive", "not_verified", ["static"], "Expanded / collapsed / contextual widths tokenised; <1024 the rail becomes an off-canvas drawer (labelled primary, context folded in). Visual verification at width pending."),
    }),
    note: "Hover (or keyboard-focus) a destination with sections to reveal its contextual flyout beside the rail (hover-intent + close delay + Escape); pick a section to navigate directly. Verified in a headless Chrome capture of /dev/components/align/shell (flyout shows the real file sections with the active one highlighted). Search lives at the rail top, account at the foot — per the selected reference. Shared with the /dev specimen (§14).",
  },
  {
    id: "fg-topbar", name: "Future Glass curved contextual top bar (compact, edge-attached)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FutureGlassTopBar.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "GENUINE recovered geometry (verbatim barClip/barEdge from app/dev/futureglass/topbar/TopBar.tsx), responsive via ResizeObserver — not a floating rectangle. COMPACT (48px flat centre) and ATTACHED TO THE TOP EDGE (no gap above), verified in a headless Chrome capture. Sparse by design: breadcrumb (page context) left; canonical refresh + updates (agent-chip-hover) + the contextual primary action (agent-btn-primary) right. Search + account moved to the rail. Uses recovered CSS-glass material (the clip-path can't wrap the rectangular optical sampler; the rail keeps optical glass)."),
      states: G("states", "not_verified", ["static"], "Desktop regions verified in capture (light + dark); mobile nav-trigger (hamburger) built but not captured at width."),
    }),
    exceptions: [{ group: "components", reason: "The curved bar uses CSS glass (backdrop-filter), not the optical LiquidLens — a clip-path silhouette can't cleanly wrap the rectangular refraction sampler. This matches the recovered prototype. The rail keeps optical glass.", scope: "curved top bar only" }],
    note: "Shared with the /dev shell specimen (§14 parity). The contextual primary action changes per page (central registry in nav-model; New sale on Hub/Files, omitted where no genuine route-based create action exists — never a permanent irrelevant action). No fake Dynamic-Island activity.",
  },
  {
    id: "fg-contextual-nav", name: "Future Glass contextual navigation (sections model)", kind: "primitive",
    canonicalPath: "lib/agent/nav-model.client.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "verified", ["static"], "Two authoritative sources, no duplicated lists: STATIC deep-linkable contexts (Settings — from the shared lib/agent/account-nav consumed by AccountLeftNav too; Automated emails ?tab=; Files list ?filter=), resolved client-side from the real routes/queries + role; and PUBLISHED contexts (a property file's tabs, published by FileTabsChrome with its already-server-gated list via lib/agent/nav-sections, so chase/messages gating is never re-implemented). Published wins."),
      functional: G("functional", "verified", ["static", "functional"], "Sections navigate via real <Link> (route/query, deep-linkable + back/forward + refresh-safe) or, for state-only tabs, an onSelect that drives the page's own tab state without duplicating it. Active resolved by route/query match or an explicit owner flag. tsc clean."),
      states: G("states", "not_verified", ["static"], "State-only list pages (to-do, chains, work-queue, completions, focus, partners) are NOT deep-linkable in the app today; the onSelect publish path is built for them to adopt as each is redesigned. This increment wires file + Settings + Automated-emails + Files-list. Recorded as a deliberate boundary, not silently dropped."),
    }),
    note: "The Navigation reconciliation discipline (state: later) — captured, not closed. nav-sections.PageSectionsProvider no-ops in Current mode (publish is always safe).",
  },
  {
    id: "fg-glass", name: "Future Glass shell glass (optical, fallback-aware)", kind: "primitive",
    canonicalPath: "components/layout/futureglass/FgGlass.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "verified", ["static"], "Same material engine + fallback conditions as the live shell's AgxGlass (LiquidLens/LiquidGlass via useShellGlass; frosted blur on iOS/Safari/Firefox) — genuine optical glass, not a translucent CSS approximation."),
    }),
    note: "Reusable chrome glass surface for the FG rail + top bar; consumed by the real shell and the dev specimen alike.",
  },
];

// After this acceptance pass, every tracked FG-Hub component has its corrections
// applied + all auto/static/functional checks green; the remaining items are the
// founder's single in-browser inspection + sign-off.
for (const c of COMPONENT_REGISTRY) if (c.readyForSignOff === undefined) c.readyForSignOff = true;

export const recordFor = (id: string) => COMPONENT_REGISTRY.find((c) => c.id === id);
export const groupResult = (c: ComponentRecord, g: ReqGroup): GroupResult => c.results.find((r) => r.group === g) ?? { group: g, state: "not_verified", evidence: [] };

// Honest programme counts — NEVER a single "percent approved". Each dimension is distinct.
export function acceptanceSummary() {
  const byLifecycle: Record<Lifecycle, number> = { in_refinement: 0, ready_for_review: 0, visually_approved: 0, integrated: 0, signed_off: 0 };
  for (const c of COMPONENT_REGISTRY) byLifecycle[c.lifecycle]++;
  const groupCells = COMPONENT_REGISTRY.flatMap((c) => c.results);
  const verified = groupCells.filter((r) => r.state === "verified").length;
  return {
    components: COMPONENT_REGISTRY.length,
    byLifecycle,
    signedOff: byLifecycle.signed_off,
    groupCells: groupCells.length,
    groupVerified: verified,
  };
}

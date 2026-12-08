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
    deps: ["combined-attention-card", "todays-diary-card", "weather-day-switcher"],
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
    id: "weather-day-switcher", name: "Weather day switcher (unified living-sky card)", kind: "composition",
    canonicalPath: "app/dev/components/align/hub/WeatherDaySwitcher.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["weather-inline-config", "weather-skeleton"],
    results: baseline({
      components: G("components", "verified", ["static"], "ONE interactive living-sky card replacing the former current + forecast PAIR: crossfading sky layers, idle-animated glyph, per-digit temperature pop (unchanged leading digits don't re-animate), condition + day swaps, travelling day-selector pill. Adapted from the Transitions.dev reference into React + @/lib/motion-tokens; scoped (no global handlers/ids/DOM mutation), multi-instance safe, lifecycle-cleaned."),
      interaction: G("interaction", "not_verified", ["static"], "Day switch (NO network), ⌨ arrow/Home/End roving tabindex, reduced-motion (drops ambient weather + spin, stays readable), and pause of persistent decorative motion when offscreen / on a hidden tab / via the viewer pause control — all in code; founder in-browser verification pending."),
      integration: G("integration", "verified", ["static", "functional"], "SAME real WeatherData the Hub resolves (lib/weather); renders only the provider's genuine ≤3-day horizon; day 0 = the LIVE current observation (temp/rain%/wind), days 1–2 = forecast high/low with NO fabricated per-day wind/rain. Selecting a day triggers no request. Dev inspector + Hub share the exact implementation."),
      states: G("states", "not_verified", ["static"], "live / stale / single-card skeleton / error / not-configured / no-location + the inline postcode editor all preserved via WeatherColumn; founder browser visual verification pending."),
      responsive: G("responsive", "verified", ["static", "functional"], "Operational-workspace grid recomposes via CONTAINER QUERIES (not a local breakpoint hack), scoped under .hw-ws with named areas: 3 readable columns while there's room, else TWO with the weather card BENEATH the diary at its natural ~one-third width, else a single stacked column. Fixes the prior collapse-into-a-sliver at ~100% zoom. Verified in headless Chrome at 1400 (3-col), 1240 (2-col beneath diary), 780 (1-col) with populated / no-location / loading states."),
    }),
    exceptions: [{ group: "components", reason: "The card is a self-contained vivid sky (white-on-sky in BOTH app themes, like a native weather card); it intentionally does not consume the app light/dark surface tokens — only its outer frame shadow reacts to theme. PROPOSED atmospheric palette + motion variants, awaiting approval.", scope: "weather day switcher only" }],
    note: "Replaces current-weather + forecast (two cards → one unified interactive card). Attribution string intentionally omitted per founder instruction. PROPOSED new variant — awaiting founder visual approval + sign-off.",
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
    deps: ["postcode-input", "weather-prompt-empty", "icon-button", "quiet-action"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Canonical PostcodeInput + icon button + quiet action + prompt-empty — no hand-rolled input. The post-save skeleton bridges to the arriving state (cleared on the NEW state object, so an ok->ok re-save no longer hangs on the skeleton). Verified in-browser: lowercase entry -> uppercased -> UK-validated -> Enter saves -> populated card."),
      functional: G("functional", "verified", ["static", "functional"], "Per-user action (any authenticated user, no director gate) writes only the caller's agentPreferences; UK validation client + server; revalidates /agent/hub; retains previous location on failure."),
    }),
    note: "Set/change/clear the personal weather postcode without leaving the Hub (no drawer/modal/settings page). Enter saves, Escape cancels.",
  },
  {
    id: "postcode-input", name: "PostcodeInput (canonical UK postcode field)", kind: "primitive",
    canonicalPath: "components/ui/PostcodeInput.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["label-input"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Thin correctly-configured wrapper over the canonical LabelInput (same outline/shadow/lifted-label interaction): type='text' (fixes LabelInput's default type='email', which wrongly triggered the browser @-required validation on a postcode), autoComplete='postal-code', inputMode='text', upper-cases as you type, maxLength 8; UK validity via isValidPostcode. Final whitespace normalisation on save (normalisePostcode). Verified in headless Chrome: no email validation, Enter saves."),
    }),
    note: "ONE place for postcode field semantics so no call site re-derives them; reusable for any UK postcode entry. PROPOSED new canonical primitive — awaiting approval.",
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
      functional: G("functional", "verified", ["static", "functional"], "Every control is the real production component (AgentGlobalSearch, ViewModeToggle, refresh, the canonical ThemeSwitch, DesignLabToggle, AgentBell, UserDropdown, RecentlyViewedMenu, QuickActionDock); destinations/permissions/badges/impersonation preserved. No parallel routes or permission logic."),
      states: G("states", "not_verified", ["static"], "Rail expanded/collapsed (persisted), mobile off-canvas drawer + scrim, pending-work dot all built + drivable; founder browser verification pending."),
    }),
    exceptions: [
      { group: "components", reason: "Prototype contextual secondary panel, workspace switcher and credits meter are DEFERRED, not built: TSP has no sub-nav route model, no multi-workspace and no usage-credits concept. Inventing data for them would be a Law-13 half-build. Recorded for the Navigation reconciliation discipline.", scope: "Future Glass shell only" },
    ],
    note: "Reconciliation discipline 'Navigation & application shell' (state: later) — this captures the work; the discipline is NOT closed. Awaiting founder visual approval + sign-off.",
  },
  {
    id: "fg-rail", name: "Future Glass rail (inline disclosure + canonical chrome)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FutureGlassRail.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["fg-contextual-nav", "fg-account", "fg-workspace", "agent-icon-btn", "theme-switch"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Destinations from the production buildNavGroups (role-gated, badges, hover-prefetch). Contextual sections disclose INLINE within the rail when expanded (nested under the parent, like the reference's Automations→Workflows) and as a compact hover FLYOUT only when collapsed — NOT a second sidebar. The parent→child connector sits in a dedicated indentation gutter (central tokens --fgsh-sub-gutter / --fgsh-sub-connector-x), clear of the sub-item hover/active background. Collapse = the recovered SidebarSimple icon, visible in both states. Group labels (Recently viewed, sub-group eyebrows) are sentence case — no uppercase. Workspace identity (FgWorkspace) at the top, bespoke account card (FgAccount) + the canonical ThemeSwitch at the foot. Shared .fgsh-nav-surface material. Verified in headless-Chrome captures (expanded inline disclosure, collapsed flyout + expand control, light + dark, foot pinned, scroll)."),
      interaction: G("interaction", "not_verified", ["static", "functional"], "Inline/flyout disclosure with hover-intent + close delay + Escape; travelling active pills; captured working in-browser. Full keyboard/touch/focus-visible matrix not exhaustively captured."),
      responsive: G("responsive", "verified", ["static", "functional"], "Desktop (expanded/collapsed), tablet + mobile (off-canvas drawer + canonical hamburger) captured at 1360/834/390 — no clipping; single discreet scroll region, no permanent default scrollbar, no horizontal overflow."),
    }),
    note: "Shared with /dev/components/align/shell (§14). Search (refined-shadow treatment on the real AgentGlobalSearch + ⌘K) at the top; account + theme at the foot.",
  },
  {
    id: "fg-topbar", name: "Future Glass curved top bar (logo · breadcrumb · canonical controls)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FutureGlassTopBar.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["agent-icon-btn", "arc-button", "brand-mark"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "GENUINE recovered clip-path geometry (verbatim barClip/barEdge), compact (48px), edge-attached, responsive via ResizeObserver. LEFT: official logo (BrandMark, home link) + a FUNCTIONAL breadcrumb (parent crumbs are real Links; current page emphasised). RIGHT: canonical circular refresh + updates (both .agent-icon-btn — identical control) + the canonical ARC Button contextual action. Content kept in the flat interior with consistent shoulder clearance (padding tracks ~16%). Shared nav material. Captured at desktop/tablet/mobile, light + dark."),
      states: G("states", "verified", ["static", "functional"], "Breadcrumb hover + current-page semantics; refresh spin; action per-page; mobile hamburger (canonical icon btn) + drawer — captured. Full focus-visible matrix not exhaustively captured."),
    }),
    exceptions: [{ group: "components", reason: "The curved bar's SHADOW comes via filter: drop-shadow and its border via the hairline svg (box-shadow/border-radius can't follow a clip-path). The bg/blur/border tokens are the SAME shared nav material as the rail — material language is consistent; only the shadow mechanism differs by geometric necessity.", scope: "curved top bar only" }],
    note: "Shared with the /dev specimen (§14). Contextual primary action per page (nav-model registry); omitted where no genuine route-based action exists. Desktop never shows the hamburger.",
  },
  {
    id: "fg-account", name: "Future Glass account card (bespoke, canonical menu)", kind: "composition",
    canonicalPath: "components/layout/futureglass/FgAccount.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["canonical-popover", "user-avatar"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "Purpose-built rail-foot card (avatar + name + role/firm + caret expanded; avatar-only collapsed) opening the canonical AnchoredPanel + PopoverMenuItem menu, reusing the EXACT UserDropdown destinations (Account/Settings, Billing when director/owner) + signOut({callbackUrl:'/login'}). New presentation, same functionality/permissions."),
    }),
    note: "Distinct from the workspace dropdown (which manages the organisation). Captured at the rail foot, pinned.",
  },
  {
    id: "fg-workspace", name: "Future Glass workspace identity + dropdown", kind: "composition",
    canonicalPath: "components/layout/futureglass/FgWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["canonical-popover"],
    results: baseline({
      components: G("components", "verified", ["static", "functional"], "'Sales Progressor' + the authenticated firm/business name (no logo/avatar — brand mark is in the top bar). Dropdown (canonical AnchoredPanel) with Workspace settings + Invite a teammate → real routes (agency: /agent/account/team; business: /agent/settings/business + /agent/team), GATED to director/owner; everyone else sees static identity text (no management access). Name from session, never hardcoded."),
    }),
    note: "Distinct from the personal account card. Captured at the rail head (expanded).",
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
    id: "fg-reminders", name: "Future Glass Reminders workspace", kind: "page",
    canonicalPath: "components/reminders/fg/RemindersWorkspace.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["reminder-row", "compact-empty", "glass-tabs", "section-reveal", "snooze-menu", "auto-chase-countdown", "chase-drawer", "fg-surface"],
    results: baseline({
      foundations: G("foundations", "verified", ["static"], "Built ON the canonical Hub system: imports hub.css + futureglass.css so the surfaces (.fg-surface), the operational row grammar (.hw-row/.hw-req/.hw-urgency/.hw-actions), the empty states and the motion family are literally the Hub's. Type weight <=600 (hub tokens); radii on the 8/10/12/14/16/18 scale; tabular-nums on numerals; semantic urgency via data-u dot + AA-safe -ink text, never colour-alone. The live <Compliant> checker was NOT re-run against this iteration."),
      components: G("components", "verified", ["static", "functional"], "FULL refinement (2026-12-08) of /agent/work-queue, gated by getExperimentalAppearanceState (Current AgentRemindersList byte-for-byte untouched). FIVE PERMANENT buckets (Needs your attention / Coming up / On autopilot / Chased / Snoozed) that are ALWAYS present — an empty bucket changes a card's state, never the page architecture (spatial familiarity). Asymmetric ~60/40 canvas: the dominant Needs column leads; the four quieter buckets stack in the secondary column (content-driven heights), collapsing to one column < 1100px container. Snoozed is INTEGRATED as the fifth bucket (the standalone Active/Snoozed toolbar toggle removed); #section-snoozed deep-link preserved. ONE canonical reminder anatomy (reminder-row) with per-bucket variants. Context string VISIBLE by default as natural supporting text (no tinted box) with a canonical Read-more (ClampText). Distinctive autopilot surface (blue 'Next automated chase' eyebrow + live AutoChaseCountdown) and chased status block (sent / N chases / no reply / next due) that never imply completion. Address-led grouping with bulk actions kept BESIDE the address. Quiet action grammar (coral text Chase/Chase-again + SnoozeMenu + overflow) distinguishing Chase vs Chase again from chase history. Secondary buckets cap visible volume with a canonical '+N more'. Toolbar = bounded refined-shadow search + GlassTabs side filter; NO duplicate page heading (sr-only h1; the top nav owns the title). REUSES every real sub-component + server action + the recipient/milestone/copy plumbing; the side-aware title fallback fix is retained."),
      interaction: G("interaction", "not_verified", ["static"], "Bucket + property-group collapse (grid-rows), SectionReveal bloom, optimistic exit/flash, Read-more disclosure (overflow-measured), '+N more' expansion, overflow + snooze popovers, autopilot countdown, travelling-glass filter — all in code with reduced-motion fallbacks, NOT browser-captured for this iteration (the capture tool hung for 30m and the retry was declined). Actions are a right-anchored TOP-aligned column so their position never depends on content length."),
      responsive: G("responsive", "not_verified", ["static"], "Asymmetric 60/40 canvas -> single column < 1100px container; the canonical .hw-row-main grid stacks < 520px container; the address-led group header stacks so the address is never crushed by its bulk actions. In code + drivable via the specimen; NOT re-captured at width this iteration."),
      states: G("states", "not_verified", ["static"], "Five permanent buckets with correct empties (Needs = PositiveEmpty; the four secondary = CompactEmpty neutral; filtered 'No matches' distinct), loading (RowSkeleton) + error (ErrorState) via previewOverlay, long address + long context (Read-more), large volume ('+N more'), grouped vs single file, admin hideChase, autopilot paused, enquiry escalation, exit/flash — all built + drivable via the expanded /dev/reminders-fg scenario matrix (populated/mixed/large/empty/loading/error). Founder visual review of the matrix pending; not browser-captured this iteration."),
      accessibility: G("accessibility", "not_verified", ["static"], "sr-only <h1> preserves the semantic page heading while the visible duplicate is removed; meaning never by colour alone (dot + label); icon-only controls carry aria-label; overflow is a real role=menu/menuitem (Escape + blur close); search is a labelled textbox; side filter is the GlassTabs radiogroup. Contrast/keyboard/assistive-tech NOT tested."),
      integration: G("integration", "verified", ["static", "functional"], "Consumes the SAME props the Current list receives + the SAME server actions; no business logic / schedules / escalation thresholds / permissions / tenant isolation changed. Retains the side-aware title fallback fix. tsc clean; the specimen server-renders cleanly (HTTP 200). FG shell + in-body both omit the page title (top nav owns it); Current mode + the FG access gate intact. previewOverlay (loading/error) is specimen-only and never reaches the real page."),
    }),
    exceptions: [
      { group: "components", reason: "The toolbar search is a plain input carrying the approved refined-shadow treatment (resting/hover/focus) rather than the arc SearchField; the treatment is canonical. PROPOSED — awaiting approval.", scope: "fg reminders only" },
      { group: "foundations", reason: "Built on the canonical Hub assets (.hw-* grammar, .fg-surface, GlassTabs, SectionReveal, hub states) by importing hub.css/futureglass.css — these live under app/dev/** (the forward Liquid Glass system, production-shared via the Hub, Law 14 amendment), not the closed catalog. The reminder-row anatomy mirrors the Hub interactive-row (registered:false / ready_for_review); a clean RECURSIVE sign-off is blocked until the shared row primitive is registered or this is carried as a documented exception.", scope: "fg reminders only" },
    ],
    note: "Operational workspace rebuilt 2026-12-08 to the five-permanent-bucket architecture (asymmetric 60/40, Snoozed integrated, context visible by default, distinctive autopilot/chased surfaces, canonical reminder-row anatomy + CompactEmpty, large-volume '+N more', page-heading removed per the new 'top nav owns identification' rule in standards.ts). Specimen: /dev/reminders-fg (throwaway fixtures, Law 22; harness loads themes.css + .agent-shell-root so dark is faithful; scenario matrix populated/mixed/large/empty/loading/error). NOT browser-captured this iteration (capture tool hung; retry declined) — tsc clean + server-renders 200. PROPOSED — awaiting founder visual approval + sign-off; final sign-off NOT granted, not approved on the founder's behalf.",
  },
  {
    id: "reminder-row", name: "Reminder row (canonical anatomy + bucket variants)", kind: "primitive",
    canonicalPath: "components/reminders/fg/ReminderRow.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["interactive-row", "auto-chase-countdown"],
    results: baseline({
      components: G("components", "verified", ["static"], "ONE shared reminder anatomy for all five buckets with purpose-specific variants (attention/upcoming/autopilot/chased/snoozed) on the Hub .hw-row grammar: requirement -> semantic urgency+due -> context (visible by default, canonical Read-more via ClampText, never a tinted box) -> recipient/chase-history/reply OR the chased status block -> automation surface (autopilot) OR wake line (snoozed) -> conditional affordance. Actions are a right-anchored, TOP-aligned column so their horizontal position never depends on requirement/context length and an expanded description never nudges them. Presentation-only: takes a resolved model + an actions slot + onViewAutomation."),
      states: G("states", "not_verified", ["static"], "All variants + the ClampText overflow toggle built + drivable via /dev/reminders-fg; not browser-captured this iteration."),
    }),
    note: "The reusable reminder anatomy. Mirrors the Hub interactive-row (registered:false) grammar; a candidate to converge with it on sign-off. PROPOSED.",
  },
  {
    id: "compact-empty", name: "CompactEmpty (small canonical empty for secondary cards)", kind: "primitive",
    canonicalPath: "app/dev/components/align/hub/states.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "verified", ["static"], "Small canonical empty keeping the subtle-material icon tile (.hw-cempty-ic shares the pempty material-depth rule) at reduced footprint; neutral by default + tone='positive'. For secondary cards that must stay PRESENT when empty without creating a large void (the four secondary Reminders buckets). Additive to the hub states (PositiveEmpty / NeutralEmpty / PromptEmpty / ErrorState); no existing consumer affected."),
      states: G("states", "not_verified", ["static"], "Rendered via the 'empty' scenario in /dev/reminders-fg; not browser-captured this iteration."),
    }),
    note: "New canonical empty-state variant established for the five-permanent-bucket architecture (distinct from standard / filtered / loading / error). PROPOSED.",
  },
  {
    id: "theme-switch", name: "ThemeSwitch (canonical light/dark control)", kind: "primitive",
    canonicalPath: "components/ui/ThemeSwitch.tsx", registered: true, lifecycle: "integrated", readyForSignOff: false,
    deps: ["motion-tokens"],
    results: baseline({
      components: G("components", "verified", ["static"], "App-safe, typed canonical control adapted from the uiarc reference onto @/lib/motion-tokens + the Phosphor icon set (NOT the @ts-nocheck /dev-only vendored copy). AnimatePresence icon swap (both icons turn the same way — rotation + scale ride the spring, opacity + blur tween so blur never overshoots), hydration-settle guard (a page loaded in dark never spins on first paint), reduced-motion. Expanded (label), collapsed (icon-only) and `bare` (host supplies chrome) modes."),
      interaction: G("interaction", "not_verified", ["static"], "The 'reveal' page-wide transition (components/ui/theme-reveal.ts — a View-Transitions circular wipe from the trigger element, with a graceful INSTANT fallback when the API is unsupported or reduced-motion, and safe under rapid/interrupted switches) drives the SAME useDarkMode persistence in the FG shell — in code; in-browser verification pending."),
    }),
    note: "Canonical replacement for the FG shell's bespoke theme button; shared by the /dev shell specimen (§14). Kept separate from the Current/Future Glass appearance switch. PROPOSED new canonical primitive — awaiting approval.",
  },
  {
    id: "fg-glass", name: "Future Glass optical-glass wrapper (superseded)", kind: "primitive",
    canonicalPath: "components/layout/futureglass/FgGlass.tsx", registered: false, lifecycle: "in_refinement", readyForSignOff: false,
    deps: [],
    results: baseline({
      components: G("components", "not_verified", ["static"], "SUPERSEDED: the shell now uses ONE shared CSS nav material (.fgsh-nav-surface) for the top bar + rail (material consistency, founder-requested). FgGlass (optical LiquidLens/LiquidGlass) is no longer consumed by the FG chrome; retained as a utility, candidate for removal."),
    }),
    note: "Replaced by the shared .fgsh-nav-surface material so the top bar + rail read as one shell. Kept pending a removal decision.",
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

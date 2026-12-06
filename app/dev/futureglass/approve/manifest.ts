// manifest.ts — the version-controlled Future Glass design-system manifest.
//
// This is the SOURCE OF TRUTH for formal review. Every design-system family and
// composition pattern is one item with: its honest current status, a concise
// design CONTRACT, a pointer to the REAL implementation (so an approval attaches
// to actual code, never a screenshot), any genuinely unresolved decision, and a
// `version`. Approvals (stored per-account in agentPreferences) record which
// `version` was approved; bumping an item's `version` after a meaningful change
// invalidates the prior approval and forces re-review.
//
// Consolidated from the /dev/futureglass studio decision register + the existing
// labs. It introduces NO new exploration: it names the strongest existing
// direction per area and records what remains to be decided.

export type FgStatus = "Provisional" | "Retain" | "Reconcile" | "Further work";

export type FgDecision = { question: string; options: string; lean: string };

export type FgItem = {
  id: string;
  category: FgCategory;
  name: string;
  status: FgStatus;
  /** Bump on any meaningful change to invalidate prior approvals. */
  version: string;
  /** What it is + the recommendation, in a sentence or two. */
  summary: string;
  /** The concise design contract — the binding specification. */
  contract: string[];
  /** The real implementation this approval attaches to (file + export). */
  impl?: { path: string; export?: string };
  /** A genuinely unresolved decision for this item (only where one exists). */
  decision?: FgDecision;
  /** A specimen renderer key (mapped in ApproveWorkspace). Absent = not yet implementation-ready. */
  specimen?: string;
};

export type FgCategory =
  | "Foundations"
  | "Controls"
  | "Surfaces & data"
  | "Overlays & feedback"
  | "System"
  | "Composition";

export const FG_CATEGORIES: FgCategory[] = [
  "Foundations", "Controls", "Surfaces & data", "Overlays & feedback", "System", "Composition",
];

/** Manifest-wide version. Shown in the workspace; part of the approval record. */
export const FG_MANIFEST_VERSION = "2026-12-06";

export const FG_ITEMS: FgItem[] = [
  // ───────────────────────── Foundations ─────────────────────────
  {
    id: "typography", category: "Foundations", name: "Typography", status: "Provisional", version: "1",
    summary: "Geist, direction E with B's restraint. Semantic type roles, deliberate hierarchy, lighter numerals, strong secondary contrast.",
    contract: [
      "Family: Geist (sans) + Geist Mono for codes/tokens. ss01 + tnum on.",
      "Roles: display / page / section / card-title / body / secondary / meta / numeric — each a fixed size + weight, used by role not by eye.",
      "Weight ceiling 600; numerals lighter (500) and tabular where aligned.",
      "Tight tracking on titles; comfortable body line-height (1.5).",
      "No arbitrary sizes or weights outside the role scale.",
    ],
    impl: { path: "app/dev/futureglass/studio/studio.css", export: ".sx type roles" },
    specimen: "typography",
  },
  {
    id: "spacing", category: "Foundations", name: "Spacing & density", status: "Provisional", version: "1",
    summary: "Semantic spacing relationships (text / tight / related / group / section), whitespace-first grouping, balanced default with a compact variant.",
    contract: [
      "Named steps: --sp-text, --sp-tight, --sp-related, --sp-group, --sp-section, --sp-card, --sp-row, --sp-gutter.",
      "Group by proximity + alignment, not by drawing a container around everything.",
      "Density presets (compact / balanced / comfortable) rescale one multiplier.",
      "No arbitrary pixel spacing outside the scale.",
    ],
    impl: { path: "app/dev/futureglass/studio/studio.css", export: "--sp-* + density" },
    specimen: "spacing",
  },
  {
    id: "colour", category: "Foundations", name: "Colour & semantic roles", status: "Provisional", version: "1",
    summary: "Refined warm neutrals; neutral ink as the primary action by default; coral kept as the TSP signature; a coordinated semantic set for genuine states.",
    contract: [
      "Primary action: neutral ink by default; accessible coral (dark text, AA) for brand moments. White-on-original-coral is prohibited (fails AA).",
      "Semantic roles (ok / warn / err / info / prog / hold / pend) each have fg + bg + border tokens; reserved for meaningful operational state.",
      "Accent colour used sparingly; coral is ~ink/signature, not a fill wash.",
      "Every interactive state meets WCAG 2.2 AA in both themes.",
    ],
    impl: { path: "app/dev/futureglass/colour/colour.css", export: "philosophy E (.cxc)" },
    decision: { question: "Primary action: neutral ink, accessible coral, or deeper coral?", options: "Ink slab · accessible coral (dark text) · deeper coral (white text)", lean: "Neutral ink by default; accessible coral for signature moments" },
    specimen: "colour",
  },
  {
    id: "materials", category: "Foundations", name: "Materials, surfaces & elevation", status: "Retain", version: "1",
    summary: "The real Future Glass liquid-glass material for floating chrome and transient surfaces; stable, legible surfaces for dense content. Controlled opacity, delicate edges, coherent elevation.",
    contract: [
      "Expressive glass (the WebGL material engine) for nav, floating controls, transient overlays — never for dense reading surfaces.",
      "Stable surfaces (surface / raised / sunken) with hairline borders + a 3-step shadow scale for forms, tables, feeds.",
      "One shared WebGL2 runtime; offscreen/collapsed culling; idles at rest; reduced-effects fallback to a frosted/solid surface.",
      "Iridescent application background is the foundation; glass bends it.",
    ],
    impl: { path: "app/dev/futureglass/liquid-glass/controls/glass/runtime.ts", export: "shared glass engine" },
    specimen: "materials",
  },
  {
    id: "iconography", category: "Foundations", name: "Iconography", status: "Reconcile", version: "1",
    summary: "Phosphor for the agent/Future Glass surfaces, with a default size + weight context and consistent optical alignment.",
    contract: [
      "Phosphor as the single agent-surface icon set; one default size (per role) + weight via context.",
      "Consistent optical sizing and baseline alignment with adjacent text.",
      "Server components import from the SSR entry (prod turbopack rule).",
      "Do not mix icon libraries within a surface.",
    ],
    impl: { path: "app/dev/futureglass/liquid-glass/controls/Icon.tsx", export: "Icon (glass) + Phosphor" },
    decision: { question: "Icon library for Future Glass surfaces?", options: "Phosphor · lucide · both", lean: "Phosphor with an IconContext default; leave command as a separate surface" },
    specimen: "iconography",
  },
  {
    id: "motion", category: "Foundations", name: "Motion & micro-interactions", status: "Provisional", version: "1",
    summary: "One role-named motion vocabulary built on the existing motion tokens: interruptible springs, defined timings, reduced-motion fallbacks. Pick a role, not a duration.",
    contract: [
      "Named primitives: press / active-indicator / surface-from-trigger / overlay / height-reveal / stagger / success-morph / layout-reorder / crossfade.",
      "Every primitive: a defined timing, interruptible (retargets, never restarts), and a reduced-motion fallback.",
      "No decorative or gratuitous animation; motion earns its place by clarifying a change.",
      "Adopt ONE source app-wide; components consume it rather than hand-rolling.",
    ],
    impl: { path: "app/dev/futureglass/studio/motion.ts", export: "MOTION_CATALOGUE, SPRING, DUR, EASE" },
    specimen: "motion",
  },

  // ───────────────────────── Controls ─────────────────────────
  {
    id: "buttons", category: "Controls", name: "Buttons & actions", status: "Provisional", version: "1",
    summary: "One button, every treatment + the full lifecycle. Width-stable press; loading morphs in place; success goes green; the error state is the retry.",
    contract: [
      "Variants: primary / secondary / tertiary / text / danger / glass. Sizes sm / md / lg. Icon + icon-only + split.",
      "Hover stays in identity (solid tones subtly, outline keeps its outline, text stays text) — never a universal dark hover.",
      "Press: width-aware inward scale, spring-settled. Focus-visible: canonical ring.",
      "Run lifecycle: idle → loading (width held) → success (green morph) / error (actionable retry). Duplicate submits swallowed while pending.",
      "Disabled: sunken, non-interactive, no shadow.",
    ],
    impl: { path: "app/dev/futureglass/studio/primitives.tsx", export: "SxButton" },
    decision: { question: "Primary button treatment?", options: "Ink · accessible coral · glass", lean: "Ink default; accessible coral for brand; glass for floating chrome" },
    specimen: "buttons",
  },
  {
    id: "inputs", category: "Controls", name: "Inputs & fields", status: "Retain", version: "1",
    summary: "The approved floating-label behaviour: the label sits in the field and lifts onto the border on focus/value. Crisp single-colour focus, no halo.",
    contract: [
      "Floating label (reuses the LabelInput behaviour). Search is the one exception (a bordered search field).",
      "Focus: a single crisp border-colour change + the lifting label. No blurred halo, no translucent 2–3px ring.",
      "Required = quiet neutral mark; optional = muted suffix. Error colour reserved for real validation failures.",
      "Message row reserves its line (no layout shift). Password reveal, prefix, textarea supported.",
    ],
    impl: { path: "app/dev/futureglass/studio/primitives.tsx", export: "SxFloatField / SxInput / SxField" },
    specimen: "inputs",
  },
  {
    id: "selection", category: "Controls", name: "Selection & toggles", status: "Retain", version: "1",
    summary: "The REAL Future Glass controls — the travelling glass lens (tabs/segmented), the glass switch and glass checkbox — not approximations. Chips + radios.",
    contract: [
      "Segmented / tabs: the travelling glass lens (shared WebGL material) that retargets mid-flight; object constancy.",
      "Switch + checkbox: the authentic glass material; coral checked fill + tick drawn through the lens; indeterminate = accessible variant.",
      "Reduced-effects / no-WebGL: a consistent production-control fallback.",
      "Chips for filters; radios for exclusive choices. Full keyboard + focus-visible.",
    ],
    impl: { path: "app/dev/futureglass/liquid-glass/controls/Checkbox.tsx", export: "Checkbox / Switch / GlassTabs" },
    specimen: "selection",
  },
  {
    id: "status-pills", category: "Controls", name: "Status indicators & pills", status: "Provisional", version: "1",
    summary: "Semantic pills + status dots reserved for meaningful operational state. Restrained, never a collection of brightly coloured badges.",
    contract: [
      "One pill primitive; tone = semantic role (ok/warn/risk/attn/info/neutral) with fg + bg + border from tokens.",
      "A status dot for compact inline state; a pill when a label is needed.",
      "Reserve for genuine state; do not label every attribute with a pill.",
      "Both themes legible; no faded colour wash as the only signal.",
    ],
    impl: { path: "app/dev/futureglass/studio/studio.css", export: ".sx-status / semantic tokens" },
    specimen: "statuspills",
  },
  {
    id: "progress", category: "Controls", name: "Progress indicators", status: "Provisional", version: "1",
    summary: "A restrained progress bar + a stage/journey indicator for transaction progress, with tabular percent.",
    contract: [
      "Linear bar: coral fill on a sunken track, width-transitioned; percent in tabular numerals.",
      "Journey/stage: segmented, current segment emphasised; no decorative embellishment.",
      "Reduced-motion: no width animation.",
    ],
    impl: { path: "app/dev/futureglass/preview/kit/PageKit.tsx", export: "PkJourney (+ ProgressBar)" },
    specimen: "progress",
  },

  // ───────────────────────── Surfaces & data ─────────────────────────
  {
    id: "cards-rows", category: "Surfaces & data", name: "Cards & rows", status: "Provisional", version: "1",
    summary: "The static-vs-interactive-vs-selectable distinction; restrained selection (tonal + clear mark, not a heavy wash); row actions legible at rest and keyboard-reachable.",
    contract: [
      "Static rows acquire no interactive affordance; interactive rows show a quiet hover wash + pointer.",
      "Selectable: a subtle tonal state + a clear check — not a heavy colour fill.",
      "Row actions readable at rest (never disabled-looking) and reachable by keyboard.",
      "Delicate card edges + coherent elevation over the iridescent background; hairline dividers inside.",
    ],
    impl: { path: "app/dev/futureglass/studio/Surfaces.tsx", export: "SurfacesSection" },
    specimen: "cardsrows",
  },
  {
    id: "accordions", category: "Surfaces & data", name: "Accordions / disclosure", status: "Provisional", version: "1",
    summary: "One disclosure primitive: spring height that makes room for content, reversible and interrupt-safe, with a rotating caret.",
    contract: [
      "Height reveal on a spring; interrupting mid-open reverses smoothly from the current height.",
      "Content blooms in on expand (stagger), not an abrupt swap; stable under rapid open/close.",
      "Caret rotates; header is a button (Enter/Space); reduced-motion disables the height transition.",
    ],
    impl: { path: "app/dev/futureglass/studio/Surfaces.tsx", export: "AccordionSection" },
    specimen: "accordions",
  },
  {
    id: "tables", category: "Surfaces & data", name: "Tables & lists", status: "Provisional", version: "1",
    summary: "One data-table/list primitive: sort, select, toolbar, sticky header, truncation, skeleton. Tabular numerals; distinct stage / health / action columns.",
    contract: [
      "Grid-based rows (responsive to cards on narrow); sticky header; right-aligned tabular numerics.",
      "Sort affordance on headers; selection with an inline bulk toolbar; scroll overflow fades.",
      "Loading skeleton mirrors the row shape; empty state in-place.",
    ],
    impl: { path: "app/dev/futureglass/studio/Surfaces.tsx", export: "TableSection" },
    specimen: "tables",
  },

  // ───────────────────────── Overlays & feedback ─────────────────────────
  {
    id: "menus-tooltips", category: "Overlays & feedback", name: "Menus & tooltips", status: "Retain", version: "1",
    summary: "Menus emerge from their trigger; tooltips are singleton + frequency-damped (one open, re-points, no replay). Converge on the production Popover/AnchoredPanel floating layer.",
    contract: [
      "Menu: scales from the trigger corner; Escape + outside-click + roving focus + focus-return.",
      "Tooltip: short intent delay, no exit delay; one open at a time; re-points between adjacent controls without replaying.",
      "Floating layer: flip/shift to stay on screen; portal; one unified anchored-position system.",
    ],
    impl: { path: "app/dev/futureglass/studio/primitives.tsx", export: "SxMenu / SxTooltip (→ Popover)" },
    specimen: "menustooltips",
  },
  {
    id: "drawers", category: "Overlays & feedback", name: "Drawers & dialogs", status: "Reconcile", version: "1",
    summary: "GlassDrawer is the migration-canonical overlay surface; reconcile the spec to it and lock one entrance/exit timing + the frosted header.",
    contract: [
      "One overlay surface (side / sheet / modal) with the frosted header; coral-band header retired.",
      "Lock a single spring timing (retire the 240ms outlier); focus trap + restore; Escape; scroll fades.",
      "Reduced-motion: instant/eased without the spring overshoot.",
    ],
    impl: { path: "components/ui/GlassDrawer.tsx", export: "GlassDrawer" },
    decision: { question: "Drawer lineage + header + timing?", options: "GlassDrawer vs the Modal/Drawer spec; frosted vs coral-band header; 240 / 280 / ~300ms", lean: "GlassDrawer, frosted header, one locked spring; update the spec to match rather than rebuild" },
    specimen: undefined,
  },
  {
    id: "feedback", category: "Overlays & feedback", name: "Feedback & notifications", status: "Retain", version: "1",
    summary: "Concurrent toasts with placement rules and undo; the AgentToaster is solid. Formalise where feedback belongs (in-button vs toast vs top bar) to avoid duplication.",
    contract: [
      "Toasts: stack, concurrent, auto-dismiss, optional undo; bordered (not washed).",
      "Placement rule: a result belongs in ONE place — the originating control (button morph), a toast, or the contextual top bar — never duplicated.",
      "Inline alerts: bordered, four kinds, semantic tokens.",
    ],
    impl: { path: "app/dev/futureglass/studio/Feedback.tsx", export: "FeedbackSection / SxToast" },
    specimen: "feedback",
  },
  {
    id: "loading", category: "Overlays & feedback", name: "Loading & skeletons", status: "Retain", version: "1",
    summary: "Skeletons mirror the content shape; settled content never shimmers; refreshes never blank. Blur-cascade entrance for first load.",
    contract: [
      "Skeleton mirrors the eventual layout; shimmer ONLY while loading (settled ghosts are static).",
      "Background refresh keeps the current content (no blank flash).",
      "Content entrance: the blur-and-cascade bloom, reduced-motion aware.",
    ],
    impl: { path: "app/dev/futureglass/studio/Feedback.tsx", export: "Skeleton / agent-bloom" },
    specimen: "loading",
  },
  {
    id: "empty-error", category: "Overlays & feedback", name: "Empty & error states", status: "Provisional", version: "1",
    summary: "Considered empty/first-time/error states — an icon, a clear title, a calm line, and the one action that moves forward. Never a dashed box.",
    contract: [
      "Empty: quiet icon tile + title + one-line explanation + a single primary action where one exists.",
      "First-time differs from filtered-empty (different copy + action).",
      "Error: states what failed + a retry; no technical codes surfaced.",
    ],
    impl: { path: "app/dev/futureglass/preview/kit/PageKit.tsx", export: "PkEmpty" },
    specimen: "emptyerror",
  },

  // ───────────────────────── System ─────────────────────────
  {
    id: "navigation", category: "System", name: "Navigation & application chrome", status: "Retain", version: "1",
    summary: "The existing Future Glass left-navigation + curved contextual top bar prototypes — one architecture across compact/expanded/contextual/collapsed, calm-until-active top bar. Reviewed in the labs + the combined preview.",
    contract: [
      "Nav: one state machine (preferred base vs temporary overlay); search morph; contextual secondary; travelling active indicator; spatially continuous across pages.",
      "Top bar: curved organic surface, breadcrumb + primary action, a Dynamic-Island that stays quiet until there's something to say; no duplicate feedback.",
      "Both share tokens, motion and focus with the rest of the system.",
    ],
    impl: { path: "app/dev/futureglass/nav/SidebarNav.tsx", export: "SidebarNav + TopBar" },
    specimen: "navlink",
  },
  {
    id: "specialist", category: "System", name: "Specialist controls", status: "Further work", version: "1",
    summary: "Date picker, combobox, searchable/multi-select, file upload, FAB, contact & property selectors. Build on Popover/AnchoredPanel; some need real data wiring.",
    contract: [
      "Build on the unified floating layer (AnchoredPanel) + the approved field/selection primitives.",
      "Each gets its own contract when implemented; flagged here as not yet implementation-ready.",
    ],
    specimen: undefined,
  },

  // ───────────────────────── Composition ─────────────────────────
  {
    id: "comp-property-card", category: "Composition", name: "Property card & summary header", status: "Provisional", version: "1",
    summary: "The property identity (thumb + address) and transaction context (status, progress, stage, exchange, next) as one balanced, optically-aligned unit — not two unrelated groups. Right-aligned tabular figures, no middle-dot.",
    contract: [
      "Identity left, context right; balanced weight; baselines aligned.",
      "Tabular numerics; stage and exchange on their own quiet lines (no · separator).",
      "Retain every field; group by alignment + whitespace, not extra containers.",
    ],
    impl: { path: "app/dev/futureglass/preview/pages/FilePage.tsx", export: "Hero / FgTxHeader pattern" },
    specimen: "comp_property",
  },
  {
    id: "comp-feed", category: "Composition", name: "Activity entry & chronological feed", status: "Provisional", version: "1",
    summary: "Quiet, legible activity rows — a leading marker, a single clear sentence at medium weight, a quiet right-aligned tabular timestamp, a quiet meta tag. Day-grouped disclosure.",
    contract: [
      "Leading avatar/icon aligned to the first line; sentence not bold-everything; timestamp quiet + tabular, right-aligned.",
      "Meta reads as a quiet tag, never an uppercase eyebrow; semantic colour sparing.",
      "Grouped by day with the disclosure primitive; long content wraps gracefully.",
    ],
    impl: { path: "components/comms/CommsActivityFeed.tsx", export: "FgActivityRow (gated)" },
    specimen: "comp_feed",
  },
  {
    id: "comp-list-toolbar", category: "Composition", name: "Operational list, filter panel & search toolbar", status: "Provisional", version: "1",
    summary: "A dense operational list with a filter rail (glass checkboxes), a search field, counts and bulk selection — professional information density without stacked white boxes.",
    contract: [
      "Filter rail: grouped facets, glass checkboxes, count badges, OR-within / AND-across, clear.",
      "Search: the bordered search field; immediate, clearable.",
      "List: responsive rows, selection + bulk toolbar, scroll fades; retain all columns/fields.",
    ],
    impl: { path: "app/dev/futureglass/preview/pages/FilesPage.tsx", export: "list + filter pattern" },
    specimen: "comp_list",
  },
  {
    id: "comp-stats", category: "Composition", name: "Statistics", status: "Provisional", version: "1",
    summary: "Calm numeric tiles — large lighter numerals, tabular, a quiet delta, a one-line label. Restrained, not a dashboard of coloured cards.",
    contract: [
      "Big lighter numeral (tabular) + quiet label + optional delta pill; minimal chrome.",
      "Group related stats; reserve colour for meaningful deltas.",
    ],
    impl: { path: "app/dev/futureglass/preview/kit/PageKit.tsx", export: "PkStat" },
    specimen: "comp_stats",
  },
  {
    id: "comp-form", category: "Composition", name: "Forms & settings groups", status: "Provisional", version: "1",
    summary: "Floating-label fields in a considered rhythm; settings as clean hairline rows (label + description + control), minimal nesting; a single clear save with success feedback.",
    contract: [
      "Fields: floating labels, FieldStack rhythm, grouped by section not by box.",
      "Settings rows: label + description + control on a hairline; no heavy nested containers.",
      "Save: one primary action with the in-place success morph.",
    ],
    impl: { path: "app/dev/futureglass/preview/pages/NewSalePage.tsx", export: "form + settings pattern" },
    specimen: "comp_form",
  },
  {
    id: "comp-heading", category: "Composition", name: "Page & section headings + action placement", status: "Provisional", version: "1",
    summary: "A calm page header (optional sentence-case eyebrow, title, one supporting line), the primary action placed consistently, section headings with quiet notes.",
    contract: [
      "Page header: eyebrow (sentence case, optional) + title + one supporting line; no marketing copy.",
      "Primary action placed consistently (top-right / contextual top bar) — not duplicated.",
      "Section headings: clear hierarchy, quiet note, purposeful spacing above.",
    ],
    impl: { path: "app/dev/futureglass/preview/kit/PageKit.tsx", export: "PkPageHead / PkSection" },
    specimen: "comp_heading",
  },
];

export type FgApprovalStatus = "approved" | "refine" | "deferred" | "reopened";
export type FgApprovalRecord = { status: FgApprovalStatus; version: string; note?: string; at: string };
export type FgApprovals = Record<string, FgApprovalRecord>;

export const FG_APPROVAL_PREF_KEY = "futureglassApprovals";

// manifest.ts — Design Alignment · Typography. The version-controlled proposal
// for the REAL agent app's typography. Built from an audit of what ships today
// (app/agent/styles/themes.css + the live surfaces), NOT from Future Glass (whose
// values are not approved). Each token carries its CURRENT value and a PROPOSED
// value; the workspace applies the proposed values to real token-driven components
// by overriding the --agent-* custom properties, and persists the (possibly tuned)
// approved values per section as the eventual source of truth.
//
// Scope: typography only (family/size/weight/line-height/tracking/numeric
// features + usage rules). Colour, spacing, components, motion are out of scope
// for this phase. Nothing here changes the live application.

export type TypoTokenKind = "size" | "weight" | "line" | "tracking";
export type TypoToken = {
  /** The real CSS custom property the app reads. */
  var: string;
  label: string;
  kind: TypoTokenKind;
  current: string;
  /** My recommended starting value (adjustable + approvable in the workspace). */
  proposed: string;
  /** One-line reason the proposal differs (empty when unchanged). */
  why?: string;
};

// The real scale, from the audit (themes.css:215-238), + proposed refinements.
// Refinements are deliberately subtle: this is elevation + consolidation, not a
// redesign. The big wins are the RULES + role consolidation below, not new sizes.
export const TYPO_TOKENS: TypoToken[] = [
  // sizes (px) — the scale is kept; it is sound and already responsive-stable.
  { var: "--agent-text-display", label: "Display", kind: "size", current: "32px", proposed: "32px" },
  { var: "--agent-text-h1", label: "H1 / page title", kind: "size", current: "28px", proposed: "28px" },
  { var: "--agent-text-h2", label: "H2 / page header", kind: "size", current: "22px", proposed: "22px" },
  { var: "--agent-text-h3", label: "H3 / section", kind: "size", current: "17px", proposed: "17px" },
  { var: "--agent-text-h4", label: "H4 / card title", kind: "size", current: "15px", proposed: "15px" },
  { var: "--agent-text-body", label: "Body", kind: "size", current: "14px", proposed: "14px" },
  { var: "--agent-text-body-sm", label: "Body small", kind: "size", current: "13px", proposed: "13px" },
  { var: "--agent-text-caption", label: "Caption", kind: "size", current: "12px", proposed: "12px" },
  { var: "--agent-text-micro", label: "Micro", kind: "size", current: "11px", proposed: "11px" },
  { var: "--agent-text-eyebrow", label: "Eyebrow / overline", kind: "size", current: "10px", proposed: "11px", why: "Retire the 10px orphan; one 11px label role (the 10px token has a single live consumer)." },
  // weights — ramp stays 400/500/600; off-ramp weights (440/450/550/650) are retired to the ramp.
  { var: "--agent-weight-regular", label: "Regular", kind: "weight", current: "400", proposed: "400" },
  { var: "--agent-weight-medium", label: "Medium", kind: "weight", current: "500", proposed: "500" },
  { var: "--agent-weight-semibold", label: "Semibold (ceiling)", kind: "weight", current: "600", proposed: "600" },
  // line-heights
  { var: "--agent-line-tight", label: "Tight (headings)", kind: "line", current: "1.25", proposed: "1.2", why: "A touch tighter on large headings reads more deliberate." },
  { var: "--agent-line-base", label: "Base (body)", kind: "line", current: "1.5", proposed: "1.5" },
  { var: "--agent-line-relaxed", label: "Relaxed", kind: "line", current: "1.7", proposed: "1.6", why: "1.7 drifts loose for UI prose; 1.6 keeps air without sprawl." },
  // tracking — optical tracking by size: tighter on large, neutral on small.
  { var: "--agent-tracking-tight", label: "Tight (headings)", kind: "tracking", current: "-0.01em", proposed: "-0.02em", why: "Large type wants tighter optical tracking (Apple-grade headings)." },
  { var: "--agent-tracking-normal", label: "Normal (body)", kind: "tracking", current: "0em", proposed: "-0.006em", why: "A hair of negative tracking calms body copy without hurting legibility." },
  { var: "--agent-tracking-wide", label: "Wide", kind: "tracking", current: "0.02em", proposed: "0.01em" },
  { var: "--agent-tracking-eyebrow", label: "Eyebrow tracking", kind: "tracking", current: "0.05em", proposed: "0em", why: "Uppercase eyebrows are retired; the label role is sentence-case with neutral tracking." },
];

export type TypoRole = {
  name: string;
  /** The size token this role is built on. */
  size: string;
  weight: string;
  line: string;
  tracking: string;
  numeric?: boolean;
  use: string;
  avoid: string;
};

export type TypoSection = {
  id: string;
  title: string;
  blurb: string;
  version: string;
  /** Token vars this section exposes for adjustment. */
  tokens: string[];
  roles: TypoRole[];
  /** A real-component demo key (mapped in the workspace), if any. */
  demo?: string;
  /** Honest note on what a token override can and cannot reach in real components. */
  reach?: string;
};

export const TYPO_SECTIONS: TypoSection[] = [
  {
    id: "font",
    title: "Font family & features",
    blurb: "Geist Sans (UI) + Geist Mono (codes). One family, calm optical tracking, and consistent numerals. No new family is proposed — Geist is the right voice; we refine its settings.",
    version: "1",
    tokens: ["--agent-tracking-normal"],
    roles: [
      { name: "UI text", size: "--agent-text-body", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "All interface text.", avoid: "Decorative display faces; second families." },
      { name: "Numeric / mono", size: "--agent-text-body", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", numeric: true, use: "Codes, tokens, aligned figures (tabular).", avoid: "Running prose." },
    ],
    reach: "Family + global tracking are set once on <body>; a token override reaches every surface. OpenType features (ss01/tnum) are not used in production today — proposed: adopt tabular-nums on figures (see Numerical).",
    demo: "font",
  },
  {
    id: "headings",
    title: "Heading hierarchy",
    blurb: "Five distinct roles with a clear step between each. Weight tops out at 600; large headings get tighter optical tracking. One shared page-title role (today PageHeader hardcodes weight/tracking off-role).",
    version: "1",
    tokens: ["--agent-text-display", "--agent-text-h1", "--agent-text-h2", "--agent-text-h3", "--agent-text-h4", "--agent-line-tight", "--agent-tracking-tight"],
    roles: [
      { name: "Display", size: "--agent-text-display", weight: "--agent-weight-semibold", line: "--agent-line-tight", tracking: "--agent-tracking-tight", use: "Rare hero/empty-state moments.", avoid: "Routine page tops." },
      { name: "Page title", size: "--agent-text-h2", weight: "--agent-weight-semibold", line: "--agent-line-tight", tracking: "--agent-tracking-tight", use: "The PageHeader h1 on every page.", avoid: "Inside cards." },
      { name: "Section heading", size: "--agent-text-h3", weight: "--agent-weight-semibold", line: "--agent-line-tight", tracking: "--agent-tracking-tight", use: "Grouping blocks within a page.", avoid: "Row-level labels." },
      { name: "Card title", size: "--agent-text-h4", weight: "--agent-weight-medium", line: "--agent-line-tight", tracking: "--agent-tracking-tight", use: "The heading of a card/panel.", avoid: "Page-level titles." },
      { name: "Group heading", size: "--agent-text-body-sm", weight: "--agent-weight-semibold", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "A quiet label over a small group.", avoid: "Uppercase; wide tracking." },
    ],
    reach: "Reaches PageHeader (size is tokenised). Does NOT reach PropertyHero / All-Files headings — they hardcode sizes (audit). Those are migration targets, not demo failures.",
    demo: "headings",
  },
  {
    id: "body",
    title: "Body & supporting text",
    blurb: "A readable ladder from primary body down to timestamps. Hierarchy comes from weight and role, not from shrinking everything or fading it out. Minimum readable size is 11px.",
    version: "1",
    tokens: ["--agent-text-body", "--agent-text-body-sm", "--agent-text-caption", "--agent-text-micro", "--agent-line-base", "--agent-tracking-normal"],
    roles: [
      { name: "Primary body", size: "--agent-text-body", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "The main sentence of a row/card.", avoid: "Making it bold by default." },
      { name: "Emphasised body", size: "--agent-text-body", weight: "--agent-weight-medium", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "A name or key phrase within body.", avoid: "Whole paragraphs." },
      { name: "Secondary", size: "--agent-text-body-sm", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "Supporting detail under the primary line.", avoid: "Critical information buried faint." },
      { name: "Caption", size: "--agent-text-caption", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "Supplementary context.", avoid: "Primary content." },
      { name: "Meta / timestamp", size: "--agent-text-micro", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", numeric: true, use: "Quiet times, refs, counts beside content.", avoid: "Below 11px." },
    ],
    reach: "Reaches the Updates feed (ActivityRow is tokenised) — the faithful in-context demo below. Flagged where other surfaces hardcode body sizes.",
    demo: "body",
  },
  {
    id: "numerical",
    title: "Numerical typography",
    blurb: "Figures are tabular-aligned everywhere, lining, with a lighter weight when a number is large and leading (pipeline value, price). Dates and counts align in columns. Today tabular-nums is applied ad-hoc and some date columns don't align.",
    version: "1",
    tokens: [],
    roles: [
      { name: "Hero figure", size: "--agent-text-display", weight: "--agent-weight-medium", line: "--agent-line-tight", tracking: "--agent-tracking-tight", numeric: true, use: "A single dominant number (pipeline value).", avoid: "Heavy 600 weight — large numerals read better lighter." },
      { name: "Metric value", size: "--agent-text-h3", weight: "--agent-weight-semibold", line: "--agent-line-tight", tracking: "--agent-tracking-tight", numeric: true, use: "Stat tiles, fees, percentages.", avoid: "Non-tabular rendering." },
      { name: "Inline figure", size: "--agent-text-body-sm", weight: "--agent-weight-medium", line: "--agent-line-base", tracking: "--agent-tracking-normal", numeric: true, use: "A price/percent inside a row.", avoid: "Mixing proportional + tabular in one column." },
      { name: "Date / reference", size: "--agent-text-micro", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", numeric: true, use: "Dates, refs, timestamps in lists.", avoid: "Non-tabular dates in aligned columns." },
    ],
    reach: "Rule: every figure uses font-variant-numeric: tabular-nums lining-nums. This is per-element in code; the proposal records the rule for implementation + the Design Mode audit.",
    demo: "numerical",
  },
  {
    id: "functional",
    title: "Functional typography",
    blurb: "Type inside the real controls: buttons, inputs, floating labels, validation, nav, tabs, pills, table headers, menus, tooltips, drawers. Consolidate the four eyebrow treatments and the two pill weights; retire uppercase.",
    version: "1",
    tokens: ["--agent-text-body", "--agent-text-body-sm", "--agent-text-caption", "--agent-text-micro", "--agent-text-eyebrow", "--agent-tracking-eyebrow"],
    roles: [
      { name: "Button label", size: "--agent-text-body", weight: "--agent-weight-medium", line: "--agent-line-tight", tracking: "--agent-tracking-normal", use: "All button/control labels.", avoid: "Uppercase; 600+." },
      { name: "Input value", size: "--agent-text-body", weight: "--agent-weight-regular", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "Field values (16px floor on mobile).", avoid: "Below 16px on mobile (iOS zoom)." },
      { name: "Field / floating label", size: "--agent-text-caption", weight: "--agent-weight-medium", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "The lifting label + field labels.", avoid: "Uppercase; tiny." },
      { name: "Label / overline", size: "--agent-text-eyebrow", weight: "--agent-weight-semibold", line: "--agent-line-base", tracking: "--agent-tracking-eyebrow", use: "ONE quiet label role over a group (sentence case).", avoid: "Uppercase; wide tracking; four variants." },
      { name: "Table header", size: "--agent-text-eyebrow", weight: "--agent-weight-medium", line: "--agent-line-base", tracking: "--agent-tracking-eyebrow", use: "Column headers (sentence case).", avoid: "UPPERCASE (current .agent-th)." },
      { name: "Pill / status", size: "--agent-text-micro", weight: "--agent-weight-medium", line: "--agent-line-tight", tracking: "--agent-tracking-normal", use: "Status pills — ONE weight (500).", avoid: "600 in some pills, 500 in others." },
      { name: "Menu / tooltip", size: "--agent-text-body-sm", weight: "--agent-weight-medium", line: "--agent-line-base", tracking: "--agent-tracking-normal", use: "Menu items, tooltips.", avoid: "Off-ramp 550 weight." },
    ],
    reach: "Reaches .agent-btn, .agent-th, .agent-pill, .agent-input (tokenised) — faithful. Pill.tsx / LabelInput / GlassDrawer hardcode sizes/weights and are flagged as migration targets.",
    demo: "functional",
  },
];

export const TYPO_RULES: [string, string][] = [
  ["No uppercase", "No text-transform:uppercase anywhere (retire .agent-th / .agent-section-label / .enq-* uppercase). Labels are sentence case."],
  ["Capitalisation", "Sentence case for headings, labels and buttons. Preserve proper nouns + addresses verbatim; never title-case rendered names."],
  ["Emphasis", "Emphasise within a sentence with the medium (500) weight, not colour or size. Never bold a whole paragraph."],
  ["One eyebrow role", "Consolidate the four current eyebrow/label treatments into the single Label/overline role (11px / 600 / sentence case / neutral tracking)."],
  ["Weight ramp", "Only 400 / 500 / 600. Retire off-ramp weights (440, 450, 550, 650) and anything >600 to the ramp."],
  ["Numerals", "font-variant-numeric: tabular-nums lining-nums on every figure; large leading numbers use the medium (500) weight, not 600."],
  ["Minimum size", "11px is the readable floor for content; 10px only for non-essential overline chrome; inputs keep the 16px mobile floor."],
  ["Truncation & wrapping", "Single-line identifiers (addresses, names) ellipsise with a title; multi-line content (notes, messages) wraps and clamps to 2 lines where space-bound."],
  ["Hierarchy", "Build hierarchy from role + weight + spacing — not from shrinking text below the floor or fading it to low-contrast muted."],
  ["Exceptions", "The mobile input 16px floor and OpenDyslexic override are permitted exceptions; record any new exception here."],
];

export const TYPO_MANIFEST_VERSION = "2026-12-06";

export type TypoDecisionStatus = "proposed" | "refine" | "approved";
export type TypoDecisionRecord = { status: TypoDecisionStatus; values: Record<string, string | number>; note?: string; version: string; at: string };

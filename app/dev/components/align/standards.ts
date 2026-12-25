// standards.ts — the single source of truth for the AGREED design standards and the
// compliance rules enforced against them. The read-only discipline specs, the
// component library, and the compliance checker ALL read from here, so a value is
// never duplicated between a rule, a specimen and an implementation.
//
// A discipline's rules only become enforceable once it is AGREED. The EIGHT
// foundational disciplines are agreed and active: Typography, Colour, Spacing,
// Surfaces, Iconography, Dimensions & responsiveness, Interaction & accessibility,
// Content & component governance. Components & controls, Motion, and Navigation &
// application shell remain the three FINAL reconciliation disciplines ("later") —
// completed after the approved component library is established. They are NOT
// foundational and are deliberately retained, not deleted (founder-agreed).

import { TYPO_TOKENS, TYPO_SECTIONS, TYPO_RULES, TYPO_MANIFEST_VERSION } from "./typography/manifest";
import { COLOUR_TOKENS } from "./colour/manifest";

export type DisciplineState = "agreed" | "review" | "later";
export type Discipline = { id: string; name: string; desc: string; href?: string; state: DisciplineState };

export const DISCIPLINES: Discipline[] = [
  { id: "typography", name: "Typography & hierarchy", desc: "Font, roles, numerals and functional type.", href: "/dev/components/align/typography", state: "agreed" },
  { id: "colour", name: "Colour & semantic states", desc: "Brand, neutrals and semantic roles across every interaction state.", href: "/dev/components/align/colour", state: "agreed" },
  { id: "spacing", name: "Spacing & alignment", desc: "A semantic spacing scale, optical alignment and vertical rhythm.", href: "/dev/components/align/spacing", state: "agreed" },
  { id: "surfaces", name: "Surfaces, borders & elevation", desc: "Surface depths, hairlines, radii and coherent shadow.", href: "/dev/components/align/surfaces", state: "agreed" },
  { id: "iconography", name: "Iconography", desc: "One icon set, sizes, weights and optical alignment.", href: "/dev/components/align/iconography", state: "agreed" },
  { id: "dimensions", name: "Dimensions & responsiveness", desc: "Breakpoints, container-aware layout, reflow and equal-height composition.", href: "/dev/components/align/dimensions", state: "agreed" },
  { id: "interaction", name: "Interaction & accessibility", desc: "Hover, press, focus-visible, target size, keyboard and reduced motion.", state: "agreed" },
  { id: "content", name: "Content & component governance", desc: "Voice, canonical reuse and no dead or half-built controls.", state: "agreed" },
  // The three FINAL reconciliation disciplines — retained, not foundational, done last.
  { id: "components", name: "Components & controls", desc: "Buttons, inputs, selection, pills, tables, menus, drawers.", state: "later" },
  { id: "motion", name: "Motion & micro-interactions", desc: "Role-named, interruptible motion with reduced-motion fallbacks.", state: "later" },
  { id: "navigation", name: "Navigation & application shell", desc: "The rail, top bar and chrome that frame every page.", state: "later" },
];

/** The eight foundational disciplines, in canonical order (excludes the three
 *  reconciliation disciplines). The compliance mechanism reports against these. */
export const FOUNDATIONAL_IDS = ["typography", "colour", "spacing", "surfaces", "iconography", "dimensions", "interaction", "content"] as const;

export const isAgreed = (id: string) => DISCIPLINES.find((d) => d.id === id)?.state === "agreed";

// ─────────────── agreed TYPOGRAPHY (from the manifest) ───────────────
export const AGREED_TYPE = Object.fromEntries(TYPO_TOKENS.map((t) => [t.var, t.proposed])) as Record<string, string>;
export { TYPO_TOKENS, TYPO_SECTIONS, TYPO_RULES, TYPO_MANIFEST_VERSION };

export function agreedAgentTypeVars(): Record<string, string> {
  const s: Record<string, string> = {};
  for (const t of TYPO_TOKENS) s[t.var] = t.proposed;
  return s;
}
export function agreedSxTypeVars(): Record<string, string> {
  const V = (name: string, fb: string) => AGREED_TYPE[name] ?? fb;
  return {
    "--sx-sz-display": V("--agent-text-display", "32px"), "--sx-sz-page": V("--agent-text-h2", "22px"),
    "--sx-sz-section": V("--agent-text-h3", "17px"), "--sx-sz-card": V("--agent-text-h4", "15px"),
    "--sx-sz-body": V("--agent-text-body", "14px"), "--sx-sz-secondary": V("--agent-text-body-sm", "13px"),
    "--sx-sz-meta": V("--agent-text-micro", "11px"),
    "--sx-w-display": V("--agent-weight-semibold", "600"), "--sx-w-page": V("--agent-weight-semibold", "600"),
    "--sx-w-section": V("--agent-weight-semibold", "600"), "--sx-w-card": V("--agent-weight-medium", "500"),
    "--sx-w-body": V("--agent-weight-regular", "400"), "--sx-w-secondary": V("--agent-weight-regular", "400"),
    "--sx-w-meta": V("--agent-weight-regular", "400"), "--sx-w-num": V("--agent-weight-medium", "500"),
    "--sx-lh-tight": V("--agent-line-tight", "1.2"), "--sx-lh-title": V("--agent-line-tight", "1.2"),
    "--sx-lh-body": V("--agent-line-base", "1.5"),
    "--sx-track-title": V("--agent-tracking-tight", "-0.02em"), "--sx-track-body": V("--agent-tracking-normal", "-0.006em"),
  };
}

// ─────────────── agreed COLOUR (from the colour manifest; theme-aware) ───────────────
export type Theme = "sunset" | "dark";
const CBY = Object.fromEntries(COLOUR_TOKENS.map((t) => [t.var, t])) as Record<string, (typeof COLOUR_TOKENS)[number]>;
export const cval = (v: string, theme: Theme): string | undefined => {
  const t = CBY[v]; if (!t) return undefined;
  const val = theme === "dark" ? t.propDark : t.propLight;
  return val && val !== "—" ? val : undefined;
};

/** Agreed colour mapped onto the real --agent-* tokens, plus the agreed ink-primary
 *  action treatment (the approved brand decision). */
export function agreedAgentColourVars(theme: Theme): Record<string, string> {
  const s: Record<string, string> = {};
  for (const t of COLOUR_TOKENS) {
    // F2 (2026-12-21): do NOT pin the user-configurable brand/accent family or the
    // brand-derived attention colour. These must resolve through the account brand
    // engine (lib/agent/brand-theme.ts) so the Hub — and any surface that applies
    // these agreed tokens — respects the configured accent instead of a fixed coral.
    // Fixed neutrals, semantics (success/warning/danger/info) and the ink primary
    // button below stay pinned; approved decisions are preserved.
    if (t.kind === "brand" || t.var === "--agent-attention") continue;
    const v = theme === "dark" ? t.propDark : t.propLight;
    if (v && v !== "—") s[t.var] = v;
  }
  s["--agent-btn-bg"] = "var(--agent-text-primary)";
  s["--agent-btn-text"] = theme === "dark" ? "#15140F" : "#FFFBF5";
  s["--agent-btn-shadow"] = "0 1px 2px rgba(var(--agent-shadow-rgb),0.18)";
  return s;
}
/** Agreed colour mapped onto the futureglass --sx-* tokens so the .sx components
 *  render in the agreed palette too (text, semantic, brand). Surfaces/glass keep
 *  their own material tokens. */
export function agreedSxColourVars(theme: Theme): Record<string, string> {
  const c = (v: string, fb: string) => cval(v, theme) ?? fb;
  return {
    "--coral": c("--agent-coral-deep", "#FF6B4A"),
    "--coral-ink": c("--agent-coral-ink", "#C0371B"),
    "--sx-text": c("--agent-text-primary", "#1b1a18"),
    "--sx-text-2": c("--agent-text-secondary", "#413d38"),
    "--sx-text-3": c("--agent-text-tertiary", "#6c665f"),
    "--sx-meta": c("--agent-text-muted", "#6c665f"),
    "--sx-ok": c("--agent-success", "#0f7a4f"), "--sx-ok-bg": c("--agent-success-bg", "rgba(31,138,74,0.12)"), "--sx-ok-bd": c("--agent-success-border", "rgba(31,138,74,0.38)"),
    "--sx-warn": c("--agent-warning", "#9a6414"), "--sx-warn-bg": c("--agent-warning-bg", "rgba(201,125,26,0.12)"), "--sx-warn-bd": c("--agent-warning-border", "rgba(201,125,26,0.38)"),
    "--sx-err": c("--agent-danger", "#c0392f"), "--sx-err-bg": c("--agent-danger-bg", "rgba(199,62,62,0.12)"), "--sx-err-bd": c("--agent-danger-border", "rgba(199,62,62,0.38)"),
    "--sx-info": c("--agent-info", "#2f6cae"), "--sx-info-bg": c("--agent-info-bg", "rgba(61,122,184,0.10)"), "--sx-info-bd": c("--agent-info-border", "rgba(61,122,184,0.30)"),
  };
}

/** All agreed-discipline token overrides for a theme. Grows as disciplines agree. */
export function applyAgreedTokens(theme: Theme = "sunset"): Record<string, string> {
  return {
    ...agreedAgentTypeVars(), ...agreedSxTypeVars(),
    ...agreedAgentColourVars(theme), ...agreedSxColourVars(theme),
  };
}

// ─────────────── agreed SPACING ───────────────
export const SPACING_STEPS: { name: string; px: number; use: string }[] = [
  { name: "Text", px: 3, use: "Within a line — a label and its value." },
  { name: "Tight", px: 6, use: "Tightly related items." },
  { name: "Related", px: 11, use: "A label and the thing it describes." },
  { name: "Row", px: 13, use: "Vertical rhythm between list rows." },
  { name: "Group", px: 22, use: "Between distinct groups in a block." },
  { name: "Card", px: 22, use: "Padding inside a card or panel." },
  { name: "Gutter", px: 28, use: "The column gutter in a grid." },
  { name: "Section", px: 36, use: "Between major sections of a page." },
];

// Chart display rules for shared dashboard visualisations.
export const CHART_PRESENTATION_RULES = [
  "Compare values on a common zero baseline and linear scale. Labels, fees and notes sit outside the plot, and a zero marker carries no magnitude.",
  "Coordinate bar and number timing. Animate once on entry, retarget from the displayed values when data changes, and snap when reduced motion is requested. Replay is a development control.",
  "Keep zero categories visible within a populated series. Use one neutral empty state for a loaded, empty collection, preserve relevant history and show errors for unavailable data.",
  "Make supplementary details available through a labelled control and the shared popover on mouse, keyboard and touch.",
] as const;

// ─────────────── compliance: colour maths ───────────────
function parseColor(s: string): [number, number, number, number] | null {
  s = (s || "").trim();
  if (s.startsWith("#")) {
    let h = s.slice(1);
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    if (h.length < 6) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (!m) return null;
  const p = m[1].split(/[,/]/).map((x) => x.trim()).filter(Boolean);
  if (p.length < 3) return null;
  const a = p[3] != null ? (p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3])) : 1;
  return [parseFloat(p[0]), parseFloat(p[1]), parseFloat(p[2]), a];
}
function compose(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
  const a = fg[3]; return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
}
function lin(c: number) { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }
function lum([r, g, b]: [number, number, number]) { return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
function ratio(fg: [number, number, number], bg: [number, number, number]) { const a = lum(fg) + 0.05, b = lum(bg) + 0.05; return a > b ? a / b : b / a; }

/** The nearest opaque background behind an element (walking ancestors), or null if
 *  it can't be determined (e.g. over a gradient/image) — in which case contrast is
 *  NOT verified rather than assumed. */
function effectiveBg(el: Element): [number, number, number] | null {
  let node: Element | null = el;
  const stack: [number, number, number, number][] = [];
  while (node) {
    const bg = parseColor(getComputedStyle(node).backgroundColor);
    if (bg && bg[3] > 0) { stack.push(bg); if (bg[3] >= 0.999) break; }
    node = node.parentElement;
  }
  if (!stack.length) return null;
  // composite from the back forward over white as the ultimate base
  let base: [number, number, number] = [255, 255, 255];
  for (let i = stack.length - 1; i >= 0; i--) base = compose(stack[i], base);
  return base;
}
function isLarge(cs: CSSStyleDeclaration): boolean {
  const px = parseFloat(cs.fontSize); const w = cs.fontWeight === "bold" ? 700 : parseInt(cs.fontWeight, 10) || 400;
  return px >= 24 || (px >= 18.66 && w >= 700);
}

// ─────────────── compliance: ENFORCED rules ───────────────
export type Violation = { ruleId: string; rule: string; discipline: string; expected: string; actual: string; origin: string; exception?: string };

function weightNum(w: string): number { if (w === "normal") return 400; if (w === "bold") return 700; const n = parseInt(w, 10); return Number.isFinite(n) ? n : 400; }

export type EnforcedRule = {
  id: string; label: string; discipline: string; expected: string;
  check: (el: Element, cs: CSSStyleDeclaration) => { actual: string; exception?: string } | null;
};

export const ENFORCED_RULES: EnforcedRule[] = [
  { id: "no-uppercase", label: "No uppercase", discipline: "typography", expected: "text-transform: none",
    check: (_e, cs) => (cs.textTransform === "uppercase" ? { actual: "text-transform: uppercase" } : null) },
  { id: "weight-ceiling", label: "Weight ceiling 600", discipline: "typography", expected: "font-weight ≤ 600",
    check: (_e, cs) => { const w = weightNum(cs.fontWeight); return w > 600 ? { actual: `font-weight: ${w}` } : null; } },
  { id: "min-size", label: "Minimum size", discipline: "typography", expected: "font-size ≥ 11px (10px only for overline chrome)",
    check: (_e, cs) => { const px = parseFloat(cs.fontSize); if (!Number.isFinite(px)) return null;
      if (px < 10) return { actual: `font-size: ${px.toFixed(1)}px` };
      if (px < 11) return { actual: `font-size: ${px.toFixed(1)}px`, exception: "10px is permitted only for non-essential overline chrome — verify this is chrome, not content." };
      return null; } },
  { id: "contrast-aa", label: "Text contrast (AA)", discipline: "colour", expected: "≥ 4.5:1 (3:1 for large text)",
    check: (el, cs) => {
      const fg = parseColor(cs.color); if (!fg) return null;
      const bg = effectiveBg(el); if (!bg) return null; // can't determine bg → not verified
      const fgc = compose(fg, bg); const r = ratio(fgc, bg); const large = isLarge(cs); const min = large ? 3 : 4.5;
      return r < min ? { actual: `${r.toFixed(1)}:1 (needs ${min}:1)` } : null;
    } },
  { id: "surface-radius", label: "Radius on the scale", discipline: "surfaces", expected: "∈ {6,8,10,12,14,16,18,20} px, or pill/none",
    check: (_el, cs) => {
      const hasSurface = (cs.borderStyle !== "none" && parseFloat(cs.borderTopWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
      if (!hasSurface) return null;
      const br = cs.borderTopLeftRadius; if (!br || br.endsWith("%")) return null;
      const px = parseFloat(br);
      if (!Number.isFinite(px) || px <= 0 || px >= 100) return null; // 0 or pill-scale are fine
      const ALLOWED = [6, 8, 10, 12, 14, 16, 18, 20];
      return ALLOWED.some((a) => Math.abs(a - px) < 0.6) ? null : { actual: `border-radius: ${px}px` };
    } },
];

/** Agreed-discipline rules that cannot be verified automatically (reviewed by eye). */
export const MANUAL_RULES: { discipline: string; rule: string; why: string }[] = [
  { discipline: "interaction", rule: "First look actions", why: "Give the hero one clear primary action when needed. Put secondary actions in the hero as text links with a chevron, in the interactive example or in related navigation. Avoid separate promotional cards and obvious instructions. Keep genuine setup, permission and operational messages." },
  { discipline: "interaction", rule: "No automatic zoom on mobile", why: "Keep text sizes stable on focus. Use the shared mobile focus guard in the app and standalone previews. Check typing, selecting and repeated taps on iPhone, including drawers and examples. Preserve manual pinch zoom. Never set a permanent zoom limit." },
  { discipline: "typography", rule: "Capitalisation (sentence case)", why: "Proper nouns/addresses are legitimate capitals — not inferable from style." },
  { discipline: "typography", rule: "Emphasis via weight not colour", why: "Intent isn't inferable from a single element." },
  { discipline: "typography", rule: "Tabular numerals on figures", why: "Requires knowing which text is a figure." },
  { discipline: "colour", rule: "Tokens, not hardcoded hex", why: "Computed styles resolve tokens and hex identically — the source can't be read back from the DOM." },
  { discipline: "colour", rule: "Semantic consistency (one meaning)", why: "Whether a colour carries the right meaning needs the element's role, not just its value." },
  { discipline: "colour", rule: "Destructive ≠ brand · attention ≠ danger", why: "Requires intent; checked by eye." },
  { discipline: "spacing", rule: "Spacing scale adherence", why: "Gaps vary with layout; not reliably attributable to a named step yet." },
  { discipline: "surfaces", rule: "Border is a token, not raw hex", why: "Computed styles resolve tokens and hex identically." },
  { discipline: "surfaces", rule: "Material choice (glass warranted?)", why: "Whether expressive glass fits a surface needs its role + context." },
  { discipline: "surfaces", rule: "Nesting (no boxes-in-boxes)", why: "Card-within-card is a composition judgement, not a static style." },
  { discipline: "surfaces", rule: "Elevation matches a named step", why: "Multi-layer shadow strings are brittle to compare automatically; reviewed by eye." },
  { discipline: "dimensions", rule: "Reflow, don't shrink", why: "At a smaller width, recompose the layout rather than reduce type or truncate — a layout judgement, not a static style." },
  { discipline: "dimensions", rule: "Container-aware, not viewport-only", why: "A component in a narrow column must adopt its narrow layout regardless of viewport; verified by driving the card width, not a single declaration." },
  { discipline: "dimensions", rule: "No unnecessary horizontal overflow", why: "Overflow depends on content + available width together; reviewed across the breakpoint range." },
  { discipline: "dimensions", rule: "Use additional width when it improves the workspace", why: "Distinguish fluid sizing, stacking, deliberate recomposition and contextual disclosure. Judge against actual content width with navigation expanded and collapsed. Keep readable measures, independent supporting surfaces and stable selection. A no-overflow check alone cannot establish responsive acceptance." },
  { discipline: "dimensions", rule: "Equal-height composition, balanced bottoms", why: "Column balance is judged across real content quantities, not one snapshot." },
  { discipline: "interaction", rule: "Visible focus on every interactive element", why: "focus-visible styling only appears under keyboard focus — not present in a static snapshot." },
  { discipline: "interaction", rule: "Distinct hover / press / selected states", why: "Transient states aren't captured by a single computed style." },
  { discipline: "interaction", rule: "Reduced-motion honoured", why: "Requires toggling the OS/preference and observing; checked by eye." },
  { discipline: "content", rule: "Voice: no system self-reference, no hedging, sentence case", why: "Reads intent, not style — checked against VOICE.md by eye." },
  { discipline: "content", rule: "Canonical reuse, no local approximations", why: "Whether a primitive is the canonical one is a provenance judgement." },
  { discipline: "content", rule: "No dead or half-built controls (Law 13)", why: "A control's wiring can't be read from its rendered styles." },
  { discipline: "content", rule: "Distinguish six data conditions (never conflate)", why: "Zero is real data. Keep zero categories on the shared baseline within populated charts. Show one neutral empty state for an entirely empty collection and retain useful context or history, including the five-week forecast window. Keep POSITIVE-EMPTY (nothing needs attention), NEUTRAL-EMPTY (no items), UNAVAILABLE (can't load / not configured), LOADING and ERROR visibly distinct. A green success tick must never imply an outcome the data doesn't support." },
  { discipline: "colour", rule: "Zero-value is neutral, not success", why: "Semantic success colour (green) is reserved for a genuine positive outcome; a zero/neutral dataset uses the neutral ramp." },
  { discipline: "content", rule: "Exact financial figures where known + space allows", why: "Show the real figure with thousands separators (£4,031), not a shorthand/approximation (≈£4k), on desktop; compact (£4k / £14.6m) only where genuinely space-constrained (mobile, chart axes), with the full value still accessible. Label expected vs earned money accurately. Use the shared lib/format/money helpers, not per-component formatting." },
  { discipline: "content", rule: "Natural wording where space allows", why: "Spell out '60 hours', '2 days ago', 'This week' on desktop; reserve abbreviations for genuinely constrained mobile/compact/chart-axis contexts. Keep recognised units (mph, °C) and established technical terms as-is. Use an established responsive-wording approach, not ad-hoc truncation." },
  { discipline: "interaction", rule: "Standalone text actions: colour-hover, not underline", why: "A standalone text action ('+N more →', 'View all') transitions colour on hover (no underline) with press + focus-visible feedback; contextual inline hyperlinks keep their underline for accessibility. One canonical treatment." },
  { discipline: "content", rule: "Dev-only controls never participate in layout", why: "Experimental switches, inspectors and preview selectors live in a floating overlay outside the document flow — they must not occupy space or shift the composition being inspected/approved, and stay behind the account gate." },
  { discipline: "surfaces", rule: "Operational milestone timelines", why: "Keep achieved, scheduled, overdue and missing dates explicit. Connect actual milestones, show named intervals when a duration is known and never imply percentage progress from elapsed time. Completions uses the shared overlay and presents this timeline within the property details." },
  { discipline: "surfaces", rule: "Timeline connector anatomy", why: "A connecting line sits behind the indicator column, inset to begin/end at the first/last indicator centre, with OPAQUE indicators on top so it reads as clean segments between them — never through an icon; variable-height-safe (no fixed row heights)." },
  { discipline: "content", rule: "Reconcile each redesigned page in Canonical before final acceptance", why: "Audit reusable dependencies recursively and reuse their existing register entries. Register missing variants and render each complete card in its page-specific Canonical composition section using the live component tree, safe fixture data and non-operational callbacks. Record rendered parity and outstanding verification independently of visual approval." },
  { discipline: "content", rule: "Rendered library ↔ application parity", why: "The approved library specimen and the live app must consume the EXACT same reusable implementation + canonical variant + tokens + treatments + interactions. Same-named import is not enough. Differences may arise ONLY from genuine data, a supported variant, or container width. Unexplained visual drift (e.g. a richer showroom vs a basic app render) is an acceptance FAILURE — fix centrally; never keep a superior showroom beside an inferior app." },
  { discipline: "colour", rule: "Weather colours are descriptive, not semantic", why: "Temperature (warm/cool), precipitation, sun, cloud etc. use dedicated weather DATA tokens (--wx-*), never the operational success/warning/danger/info tokens — a hot day is not a 'warning'. Icons carry the vivid hue (non-text ≥3:1); temperature/rain values use AA-safe inks." },
  { discipline: "content", rule: "Future Glass and Current may coexist during gated review", why: "Keep separate presentation strings, components and feedback where needed, with a single source for operational rules and access. Record the legacy counterpart and retire it only through an approved rollout with rollback." },
  { discipline: "surfaces", rule: "Use the shared Future Glass popup material", why: "Menus and popovers share solid white in light mode and the agreed graphite-to-slate surface in dark mode. Read the shared popup tokens, preserve legibility, and verify anchored and portalled states in both themes." },
  { discipline: "navigation", rule: "Coordinate operational feedback through the Future Glass shell", why: "Use the shared shell publisher for action progress and outcomes, inline feedback for local changes, inline validation for field errors, and notifications for items requiring later attention. Keep actionable failures available until dismissed. Never duplicate a handled result in a toast. Compact placement follows available space without covering navigation." },

  { discipline: "colour", rule: "Verify rendered colours in both themes", why: "Check inherited tokens and composited surfaces against approved specimens in each interactive state. Future Glass search controls share a neutral shell material. Preserve semantic accents and reject legacy navy control fills." },
  { discipline: "navigation", rule: "Keep shell feedback inside the top bar", why: "Inventory all shell actions and feedback. Fit them within the flat interior, with balanced internal padding and clearance from navigation controls. Adapt to measured space, including during transitions. Never spill into the workspace." },
  { discipline: "interaction", rule: "Preserve shadows, glows and focus rings", why: "Keep decorative clipping on the inner shape. Render outward effects on an unclipped wrapper where needed and check every ancestor for accidental clipping." },
  { discipline: "interaction", rule: "Keep floating controls visible and reachable", why: "Use the canonical portal and collision-aware positioning. Escape clipping cards and stacking contexts, flip or shift at every viewport edge, preserve a gutter and allow internal scrolling when space is limited. Verify real consumers at narrow widths and zoom, including after scrolling and resizing." },
  { discipline: "content", rule: "Property summaries identify the file once", why: "Keep the street in the address link and reserve the supporting line for locality and postcode. Show count and highest priority in words. Keep bulk controls on the trailing edge, allowing the summary and controls to wrap independently. Only state a reply outcome when supported by the record." },
  // ── Navigation & application shell (reconciliation discipline — captured, not closed) ──
  { discipline: "navigation", rule: "One canonical shell-layout token set", why: "Content area, nav offsets, gutters and nav-expansion widths are CSS tokens on the shell root (--fgsh-*), so every page inherits the correct usable area with no per-page padding and nothing obscured by the floating chrome. Match Reminders in every state including loading. Inherit --fgsh-content-gutter on both sides, measured from the visible rail edge or viewport. Use 24px below 768px and 32px from 768px. Align headings and outer cards to these edges once. Internal card padding and grid gaps are separate. A page must not hand-tune padding to dodge the nav." },
  { discipline: "navigation", rule: "One navigation source of truth", why: "Destinations + role-gating + badge counts come from the production buildNavGroups; a redesigned rail re-skins and re-behaves it but never forks routes or permission logic. Nav visibility is never a server authorization substitute." },
  { discipline: "navigation", rule: "Shell chrome is genuine optical glass", why: "The rail + top bar use the real material engine (LiquidLens/LiquidGlass via useShellGlass) with the documented frosted fallback — never a translucent CSS approximation standing in for the glass." },
  { discipline: "navigation", rule: "Redesigned shell is additive + gated, Current preserved", why: "A new application shell is selected behind the existing account/appearance gate (one eligibility check, impersonation-safe); the shipped shell stays byte-for-byte unchanged for everyone else, and the shell persists across client navigation without remounting." },
  { discipline: "navigation", rule: "Shell presentation is shared dev↔app (no divergence)", why: "The rail + top bar presentation components are consumed by BOTH the real shell and the /dev specimen; only injected data/controls differ. A richer prototype beside a thinner app shell is an acceptance failure." },
  { discipline: "navigation", rule: "Top bar follows the selected curved geometry, not a floating rectangle", why: "The Future Glass top bar is the recovered organic silhouette (clip-path shoulders pulled from the top edge, flat command centre), integrated with the content area — re-skinning the existing rectangular bar is a rejected substitute. The clip-path dictates CSS glass for the bar (optical sampling can't wrap it); the rail stays optical glass." },
  { discipline: "navigation", rule: "Contextual sections have ONE authoritative source", why: "A page's navigable sections come from the shared route definition (Settings via account-nav; Automated emails/Files via the nav model) OR are published by the page itself with its already-gated list (per-file tabs). The nav never maintains a second copy of a page's tabs, and never re-implements server-side gating client-side." },
  { discipline: "navigation", rule: "Deep-link where the page supports it; drive the page's state where it doesn't", why: "Route/query sections navigate via real <Link> (deep-linkable, back/forward + refresh safe); client-state tabs are offered via an onSelect that drives the page's existing tab state, so behaviour is preserved and app state isn't duplicated. Which mechanism applies is a property of the page, surfaced honestly — not hidden behind a uniform look." },
  { discipline: "navigation", rule: "Contextual sections are hover-revealed, not a permanent sidebar", why: "On desktop, hovering (or keyboard-focusing) a destination that has sections reveals a flyout beside the rail — a dynamic extension, not a permanently expanded tree. Hover-intent delay + close delay (gap-crossing tolerance) + Escape dismissal + touch fallback (the drawer). Hovering a destination with no sections closes any open preview. In the collapsed desktop rail, sections stay hidden until hover or keyboard focus. Where contextual nav covers a page's own tab bar (e.g. a property file), hide the in-page bar on desktop to avoid duplication; keep it on mobile." },
  { discipline: "navigation", rule: "Compact top bar, edge-attached; search + account live in the rail", why: "The curved top bar meets the viewport top edge (no gap), stays short, and carries a functional breadcrumb + canonical icon controls + a per-page contextual primary action. Global search and the account menu belong in the left rail (search at top, account at foot), not duplicated in the bar." },
  { discipline: "navigation", rule: "Top-bar controls are the actual canonical primitives", why: "Refresh AND notifications use the same canonical circular icon control (.agent-icon-btn — quiet default, neutral-grey circular hover, 40px hit area, focus ring, active scale), never a bespoke circle or a rounded-square chip. The contextual primary action is the canonical ARC Button (components/arc/button) with its approved material/press-spring/label-morph — not a look-alike. Content stays in the flat interior with consistent clearance from the curved shoulders (padding tracks the ~16% shoulder zone)." },
  { discipline: "navigation", rule: "One shared navigation material", why: "The top bar and the rail consume ONE canonical nav surface (.fgsh-nav-surface: shared bg/blur/border/edge-highlight tokens); geometry differs (the top bar's clip-path dictates drop-shadow + a hairline svg instead of box-shadow/radius) but the material language is identical. No separate hardcoded surfaces." },
  { discipline: "navigation", rule: "Collapse control is the recovered SidebarSimple, visible in both states", why: "The expand/collapse control uses the SidebarSimple icon from the selected /dev/futureglass/preview direction and remains visible + reachable when collapsed (never trap the user). Persisted preference; smooth transition." },
  { discipline: "navigation", rule: "Workspace identity ≠ personal account", why: "The rail top shows the workspace identity — 'Sales Progressor' + the authenticated agency/business name with the linked brand mark to the left of the product name in the labelled rail — as a dropdown (canonical AnchoredPanel) with Workspace settings + Invite a teammate, gated to director/owner and pointing at the real routes. The account card at the foot manages the individual user. The two are distinct and never merged; neither hardcodes a name." },
  { discipline: "navigation", rule: "Workspace content starts at the shell edges", why: "Compare top clearance and both outer gutters at the same viewport, zoom and rail width. The shared expanded and collapsed rail dimensions drive both the rail and workspace inset with matched transitions. Begin at the shell content origin. Constrain internal reading measures and change internal column gaps as needed without adding a second outer gutter or centred page frame." },
  { discipline: "components", rule: "Inputs retain their material through interaction", why: "Future Glass text, search, date and multiline fields retain the same surface while resting, hovering and focused, including in portals. The canonical focus border and shadow communicate focus without a second contour. Preserve validation, disabled and read-only semantics and the approved motion timing." },
  { discipline: "navigation", rule: "Search adopts the canonical refined-shadow treatment, keeps real behaviour", why: "The rail search reuses the real global search (AgentGlobalSearch handlers + ⌘K + modal) but adopts the approved refined-shadow input treatment (resting subtle / hover lift / clear focus, library values); field when expanded, icon when collapsed (dispatches ⌘K). Immediately below Search, eligible accounts use the neutral travelling All sales and My sales control in the expanded rail and mobile drawer. The collapsed rail shows the selected icon and short label and opens the shared popover. Preserve the existing account gate, persisted preference and refresh." },
  { discipline: "navigation", rule: "Intelligent rail height, no permanent default scrollbar", why: "Head (workspace + collapse), search and foot (theme + account) are pinned and always reachable; only the primary-nav region scrolls, as ONE intentional region with a discreet thin scroll treatment that appears only when content overflows — never the chunky browser default, and never horizontal overflow. Essential controls stay accessible at every height/zoom." },
  { discipline: "navigation", rule: "Contextual connector lives in its own indentation gutter", why: "The parent→child connector line is positioned by central tokens (--fgsh-sub-gutter / --fgsh-sub-connector-x) within a dedicated indentation gutter to the LEFT of the sub-item hover/active background, so it never touches or intersects that background. The geometry is defined once on the shell root, never as an arbitrary per-item offset, and holds in both themes." },
  { discipline: "navigation", rule: "Navigation group labels are sentence case — no uppercase eyebrows", why: "Group headings in the rail (Recently viewed, sub-group labels) use the approved group-heading typography in sentence case; the governing CSS carries no text-transform: uppercase or wide tracking. An uppercase eyebrow is not introduced for navigation labels." },
  { discipline: "navigation", rule: "Theme control is the canonical ThemeSwitch, separate from the appearance switch", why: "The light/dark control is the canonical ThemeSwitch (components/ui/ThemeSwitch) — animated icon swap on the shared motion tokens, hydration-settle guard (no first-paint spin), reduced-motion, expanded + icon-only modes — driving the single useDarkMode persistence. Its 'reveal' page-wide transition (View Transitions circular wipe from the trigger) degrades gracefully to an instant apply when unsupported or reduced-motion. It is kept DISTINCT from the Current/Future Glass appearance switch; Current mode's own theme control is unchanged." },
  { discipline: "motion", rule: "Living-sky weather card: adapted reference motion, scoped + pausable", why: "The unified weather day switcher preserves the reference's motion language (sky crossfade, idle glyph spin/float/flicker, per-digit temperature pop with staggering, condition/day swaps, a travelling selector pill) on our tokens. Everything is scoped to the component (no global handlers, hardcoded ids or unmanaged DOM mutation), multi-instance safe and lifecycle-cleaned, honours prefers-reduced-motion (drops ambient weather + spin but stays readable), and pauses persistent decorative motion when offscreen, on a hidden tab, or via the viewer pause control." },
  { discipline: "content", rule: "Weather shows only genuine provider data, current ≠ forecast", why: "The weather card renders ONE unified card fed the same real WeatherData the Hub resolves — only the provider's genuine horizon (≤3 days), with day 0 as the LIVE current observation (temp, rain%, wind) and future days as the day's high/low with NO fabricated per-day wind/rain. Selecting a day re-surfaces already-loaded data and triggers no network request. The atmospheric card is self-contained (white-on-sky in both app themes); only its outer frame reacts to the app theme." },
  { discipline: "content", rule: "Enquiry ownership names the current solicitor and preserves handover confirmation", why: "SolicitorOwnership identifies both parties, calls out the current holder, and labels days since last movement. A travelling surface marks the current holder. Drag the active side across or use the move button to open the same handover confirmation. Chase and escalation remain separate semantic statuses. Show assigned handler and firm only from the authorised file projection, using ContactAvatar initials when no image exists. Disclose only available contact details in the canonical popover. For missing information, link to the existing scoped solicitor picker. Its contact editor saves only the agency’s override and keeps its existing safeguards. Status, elapsed time, and ownership stay separately legible at narrow widths. Use the live component in the Enquiries specimen." },
  { discipline: "interaction", rule: "Selectable lists move a single neutral surface", why: "SelectableList uses the measured offset/height and shared morph spring from Arc RadioGroup. Keep native action buttons and their pressed state. Arrow, Home and End keys navigate; filtering, reflow and reduced motion place the surface immediately. The opaque neutral surface, border and depth indicate selection. Reserve the coral outline for keyboard focus and keep semantic row status ink readable." },
  { discipline: "components", rule: "Future Glass secondary controls share neutral materials", why: "Arc secondary buttons and the secondary icon variant use the shell palette in dark mode. Use the same resting, hover, pressed, focus and disabled treatments for contact triggers and drawer actions. Pending icon actions retain visible ink and use the disabled material. Keep primary and semantic variants distinct." },
  { discipline: "components", rule: "Contact disclosure uses the canonical contact popover", why: "ContactInfoPopover combines the canonical avatar, popover, and quiet actions. Show only available telephone and email values, wrap email naturally, and keep copying separate from editing or communications. The caller retains access and edit workflow safeguards." },
  { discipline: "interaction", rule: "Make actionable missing information explicit", why: "Use the existing authorised correction workflow where available. Describe absent historical data clearly and distinguish review dates from state changes. Confirm real saves through application navigation feedback." },
  { discipline: "interaction", rule: "Identity disclosure follows available width", why: "When the identity cell can show names and roles, render each person directly with their role avatar. Use the canonical identity disclosure for avatar-only layouts. Keep additional information and independent actions accessible." },
  { discipline: "colour", rule: "Dark disclosure and selection controls use the graphite ramp", why: "Disclosure bars and unchecked checkbox marks share the secondary control palette. Coral signals active selection and keyboard focus. Blue is reserved for semantic information." },
  { discipline: "components", rule: "Property photo slots use the shared architectural-plan fallback", why: "Future Glass property identity prefers a real photograph. If it is absent or cannot load, use PropertyThumb or the shared property-photo-fallback surface for custom photo slots. Keep the plan decorative and use the address as the identity." },
  { discipline: "surfaces", rule: "Dark operational disclosures use opaque neutral material", why: "Use the shared graphite rest, hover and press materials with an inset-free hairline. Expanded state uses the border and chevron, with the existing accordion motion." },
  { discipline: "components", rule: "Selection controls expose the canonical interaction states", why: "Verify checked, unchecked, mixed, disabled, hover and keyboard focus in both themes. Applied filters use removable neutral pills and the standalone Clear filters action." },
  { discipline: "surfaces", rule: "Future Glass workspaces explicitly own their text and control palette", why: "Apply the shared workspace content palette when moving a page from Current. Use the shared neutral Popover variant for checklist filters and their identity or action overlays. A portal must reapply the appearance and palette because it sits outside the workspace DOM. Keep customer document and email rendering inside its own preview frame." },
  { discipline: "colour", rule: "Future Glass dark buttons use neutral graphite", why: "Canonical Arc buttons use the shell’s graphite resting, hovered, pressed and disabled tokens in Future Glass, including correctly scoped portal controls. The primary keeps the light inverted treatment. Coral and danger retain semantic roles. Future Glass search fields use one contrasting focus border and the shared graduated shadow." },
  { discipline: "interaction", rule: "Operational segmented controls use the neutral travelling material", why: "The neutral GlassTabs variant gives the track and selection distinct surfaces in both themes. The motion engine samples the same opaque highlight that rests beneath the selected radio. Keep the focus cue and radio semantics intact." },
  { discipline: "colour", rule: "Sale-role avatar colours identify relationships", why: "Use coral for estate agents, violet for progressors, slate blue for solicitors, green for buyers, ochre for sellers, teal for brokers and a neutral fallback. Prefer authentic photos and initials. These colours identify people independently of operational status." },
  { discipline: "typography", rule: "Actor-led activity uses two text roles", why: "Use medium primary text for the actor, regular supporting text for what happened, and a quiet aligned timestamp. Keep long identities and descriptions readable." },
  { discipline: "content", rule: "Historical activity preserves event attribution", why: "Build the description from structured milestone data without repeating the actor. Attribute firms and people using evidence tied to the event. Use a role label when that evidence is unavailable." },
  { discipline: "components", rule: "Canonical separates controls, compositions and workspace previews", why: "Register shared controls and their variants by library category. Register meaningful application cards and panels by page with production implementations and safe fixtures. Open full workspaces in dedicated review routes. Record any composition that needs an extraction before it can be demonstrated independently." },
  { discipline: "components", rule: "Grouped content places shared actions in the group header", why: "Show an action once when it performs the same operation on the same destination throughout a group. Keep actions for individual updates on their rows. Use canonical coral text actions and allow header links to wrap below the group identity." },
  { discipline: "components", rule: "Actor-led updates share the activity row anatomy", why: "Use ActivityEventContent for the avatar or event icon, actor, description, timestamp and contextual actions. Host lists own grouping and motion. Place canonical coral text actions beside the supporting description, aligned with the timestamp’s trailing edge. When the row’s available width is too narrow, stack the action after the description so the copy can wrap at full width." },
  { discipline: "components", rule: "Standalone operational actions use quiet controls", why: "Use the canonical quiet control with colour, press and keyboard focus feedback. Underlines belong to contextual links in prose. Secondary icon controls share the neutral Future Glass button material." },
  { discipline: "components", rule: "Task rows use the canonical completion and identity controls", why: "Use the shared checkbox for completion and reopening, a separately focusable title for task details, and a direct property link when authorised. Show assignment from the task record and show dates only where they add context. Group upcoming work under each recorded date. Carry mutations through the existing task service and report the confirmed result through the shell." },
  { discipline: "interaction", rule: "Due dates use the shared scheduling popover", why: "Expose a calendar action with visible hover, pressed and keyboard focus states. Keep quick choices and the editable date in sync. Use the same authoritative date writer for quick and custom dates." },
  { discipline: "components", rule: "Daily task progress uses the scheduled workload", why: "Count outstanding due and overdue work with the tasks completed today that were due by today. Global task filters do not affect that total. Use AnimatedNumber and ProgressBar. A confirmed zero remaining count can use a restrained completed state." },
  { discipline: "navigation", rule: "Operational saves use shared shell feedback", why: "Confirm only authoritative success. Use one shell feedback provider and render its pill in the canonical overlay feedback slot when a drawer covers the navigation. Keep inline recovery available for errors and preserve Current feedback." },
  { discipline: "interaction", rule: "Interactive summary counts are a single-choice filter", why: "Use SummaryFilters for count-based queue navigation. It composes AnimatedNumber with the canonical GlassTabs radiogroup and travelling selection. Counts describe the complete scoped collection and use the same classifier as the filters. Keep zero-count options selectable, provide an unfiltered option, retain a visible selection when it still matches, and compose with the queue’s existing filters and sort." },
  { discipline: "interaction", rule: "Future Glass workspace search uses the shared search shadow states", why: "Use the Future Glass variant of the canonical SearchField for workspace and queue search. It shares the shell’s progressively lifted rest, hover and focus shadows and removes the transition for reduced motion." },
  { discipline: "navigation", rule: "Top nav owns page identification; the page body owns context", why: "The application shell's top bar names the current page (breadcrumb/title), so a page must NOT repeat that title as an in-body heading. Operational workspaces (Reminders, Enquiries, Updates, To-Do) begin directly with their toolbar or first composition and keep an sr-only <h1> for semantics; removing the visible heading also removes its reserved layout space. Personalised landing pages (Hub) may keep a contextual greeting + a genuinely useful supporting line (never the bare page title). Entity pages (a property/chain/agency) keep their record-specific heading — an address is not a generic page title. Supporting subtext is optional: only where it communicates real context or state, never generic filler or a restatement of counts already shown in the surrounding cards." },
];

export function originOf(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const cls = (el.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 2).join(".");
  const inline = el.getAttribute("style") ? " [inline style]" : "";
  return cls ? `${tag}.${cls}${inline}` : `${tag}${inline}`;
}

/** Walk a subtree, collect violations of the ENFORCED rules of AGREED disciplines. */
export function checkCompliance(root: HTMLElement): Violation[] {
  const out: Violation[] = [];
  const seen = new Set<string>();
  const enforced = ENFORCED_RULES.filter((r) => isAgreed(r.discipline));
  root.querySelectorAll<HTMLElement>("*").forEach((el) => {
    let hasText = false;
    el.childNodes.forEach((n) => { if (n.nodeType === 3 && (n.textContent || "").trim()) hasText = true; });
    if (!hasText) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || parseFloat(cs.opacity) === 0) return;
    for (const r of enforced) {
      const hit = r.check(el, cs);
      if (hit) {
        const origin = originOf(el);
        const key = `${r.id}|${origin}|${hit.actual}`;
        if (seen.has(key)) continue; seen.add(key);
        out.push({ ruleId: r.id, rule: r.label, discipline: r.discipline, expected: r.expected, actual: hit.actual, origin, exception: hit.exception });
      }
    }
  });
  // Iconography (agreed): an icon-only control must have an accessible name.
  if (isAgreed("iconography")) {
    root.querySelectorAll<HTMLElement>('button, a, [role="button"]').forEach((el) => {
      if (!el.querySelector("svg")) return;
      const text = (el.textContent || "").trim();
      const named = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.getAttribute("title");
      if (text || named) return;
      const origin = originOf(el);
      const key = `icon-a11y|${origin}`;
      if (seen.has(key)) return; seen.add(key);
      out.push({ ruleId: "icon-a11y", rule: "Icon-only control has an accessible name", discipline: "iconography", expected: "aria-label / visually-hidden text / title", actual: "no accessible name", origin });
    });
  }
  // Interaction (agreed): an icon-only control must present a ≥24px target (WCAG 2.2
  // Target Size minimum). Text-bearing controls get their hit area from their text,
  // so we only measure icon-only ones — the same set the iconography rule covers.
  if (isAgreed("interaction")) {
    root.querySelectorAll<HTMLElement>('button, a, [role="button"]').forEach((el) => {
      if (!el.querySelector("svg")) return;
      if ((el.textContent || "").trim()) return; // text controls are exempt
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return; // not laid out (hidden) → skip
      const min = Math.min(r.width, r.height);
      if (min >= 24 - 0.6) return;
      const origin = originOf(el);
      const key = `target-size|${origin}`;
      if (seen.has(key)) return; seen.add(key);
      out.push({ ruleId: "target-size", rule: "Icon-only control target size", discipline: "interaction", expected: "≥ 24×24px (WCAG 2.2)", actual: `${Math.round(r.width)}×${Math.round(r.height)}px`, origin });
    });
  }
  return out;
}

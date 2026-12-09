// manifest.ts — Design Alignment · Surfaces, Borders & Elevation. ONE recommended,
// cohesive surface family, built around the materials already chosen: the Future
// Glass containers 20 (FRAME → Card), 21 (HERO → Hero), 22 (INSET → Inset), the
// colour-on-glass translucent material, and the genuine WebGL optical glass. The
// remaining members (Flat, Floating, Interactive card, Semantic surface) are DERIVED
// from these so everything feels related — not independent new card styles.
//
// This is a recommendation to review and approve, with focused decisions only where
// one is genuinely unresolved (borders, exact radius/elevation values). Everything
// respects the agreed typography, spacing and colour.

export type FamilyRole = "hero" | "card" | "inset" | "flat" | "glass" | "floating" | "interactive" | "semantic";
export type RenderKind = "fg" | "flat" | "webgl" | "frosted" | "floating";

export type FamilyMember = {
  id: string;
  role: FamilyRole;
  name: string;
  /** What it's built from (traceability). */
  basis: string;
  blurb: string;
  render: RenderKind;
  /** The real class (fg materials). */
  className?: string;
  /** Recommended radius for this role. */
  radius: number;
  interactive?: boolean;
};

export const FAMILY: FamilyMember[] = [
  { id: "hero", role: "hero", name: "Hero", basis: "21 — Container HERO (.fg-surface-hero)", render: "fg", className: "fg-surface-hero", radius: 18,
    blurb: "The one focal surface of a page: brighter, a crisp inset top sheen, the deepest lift. Charcoal gradient in dark. Rare — one per page." },
  { id: "card", role: "card", name: "Card", basis: "20 — Container FRAME (.fg-surface)", render: "fg", className: "fg-surface", radius: 16,
    blurb: "The workhorse container. A genuinely translucent frosted frame in light; a neutral charcoal gradient with a faint top sheen in dark. The most-used surface." },
  { id: "inset", role: "inset", name: "Inset", basis: "22 — Container INSET (.fg-surface-inset)", render: "fg", className: "fg-surface-inset", radius: 12,
    blurb: "A recessed well inside a card: a faint tint with a soft inner shadow, no outward lift. For nested content and input areas." },
  { id: "flat", role: "flat", name: "Flat", basis: "No container — content on the background", render: "flat", radius: 0,
    blurb: "Uncontained content. Grouped by typography, spacing and alignment — not a box. The default when content doesn't need a surface." },
  { id: "glass", role: "glass", name: "Glass (optical)", basis: "WebGL optical glass + colour-on-glass frosted", render: "webgl", radius: 16, interactive: true,
    blurb: "The genuine expressive glass: a WebGL2 material that bends, disperses and lights the real content behind it. For floating chrome and transient/focal surfaces — never dense reading." },
  { id: "glass-frosted", role: "glass", name: "Glass (frosted)", basis: "colour-on-glass .cc-glass", render: "frosted", radius: 16,
    blurb: "The stable translucent material from the colour-on-glass study: blur + saturate over a white gradient, a white rim. The fallback when expressive glass isn't warranted or WebGL2 is unavailable." },
  { id: "floating", role: "floating", name: "Floating", basis: "Derived from Card — opaque + floating shadow", render: "floating", radius: 12,
    blurb: "Menus, popovers and floating controls. The card's edge + radius made opaque so it stays legible over anything, lifted by the floating shadow. Derived from Card." },
  { id: "interactive", role: "interactive", name: "Interactive card", basis: "Card + hover lift + selected", render: "fg", className: "fg-surface", radius: 16, interactive: true,
    blurb: "A functional Card: a quiet hover lift, a pointer, and a selected state (coral tint + border). Same material as Card — behaviour added, not a new style." },
  { id: "semantic", role: "semantic", name: "Semantic surface", basis: "Card/Inset + semantic tint", render: "fg", className: "fg-surface", radius: 16,
    blurb: "A Card tinted with a semantic role (success / warning / danger / info) for a surface that carries meaning. The tint + border come from the agreed colour tokens." },
];

/** The recommended system (exact values), consumed by the specs + library + checks. */
export const RECOMMENDED = {
  radius: { hero: 18, card: 16, interactive: 16, inset: 12, compact: 14, control: 10, pill: 999, floating: 12, drawer: 18, image: 10 },
  border: { default: "--agent-border-subtle", strong: "--agent-border-default", focus: "--agent-border-focus", glassTop: "--agent-glass-border-bright" },
  elevationByRole: { inset: "recessed", flat: "none", card: "resting", interactiveHover: "glass-lifted", hero: "hero", floating: "menu", drawer: "drawer" },
};

// ── Border decision (the genuinely unresolved one) ──
export type BorderOption = { id: string; name: string; blurb: string; light: string; dark: string; recommended?: boolean };
export const BORDER_OPTIONS: BorderOption[] = [
  { id: "hairline", name: "Subtle neutral hairline", blurb: "A black-based hairline in light, white-based in dark. Defines the surface without drawing attention. The recommended default.", light: "1px solid rgba(45,24,16,0.06)", dark: "1px solid rgba(255,255,255,0.05)", recommended: true },
  { id: "brand", name: "Brand-coloured border", blurb: "A coral border. Reserved for selection/active — as a resting surface border it over-signals and competes with the brand.", light: "1px solid var(--agent-coral-deep)", dark: "1px solid var(--agent-coral)" },
  { id: "borderless", name: "Borderless (tonal only)", blurb: "No border; the surface is defined by its tonal step + shadow alone. Clean, but needs enough tonal contrast to read on the app background.", light: "none", dark: "none" },
];
export const BORDER_RULES: [string, string][] = [
  ["Ordinary surface", "Subtle neutral hairline (--agent-border-subtle). Glass adds a bright top edge (--agent-glass-border-bright)."],
  ["Future Glass dark disclosure", "Use the graphite control ramp and a subtle neutral hairline. The open state strengthens the hairline and rotates the caret."],
  ["Divider", "The same subtle hairline, used as a single line between groups — prefer a divider or spacing over a new surface."],
  ["Hover", "No border change; a tonal hover wash + the hover-lift shadow (rows), or a tonal fill (controls)."],
  ["Focus", "The crisp coral focus — a single border-colour change to --agent-border-focus, no diffuse glow. Keyboard focus stays clearly visible."],
  ["Selected", "A subtle coral tint + a coral border (or the 3px coral left-bar on rows). Distinct from focus."],
  ["Validation error", "A danger border (--agent-danger); reserved for real validation failures."],
  ["Semantic", "A tint + border from the semantic role tokens; never a bare coloured border with no tint/icon."],
  ["Glass edge", "A translucent white rim (--agent-glass-border) with a brighter lit top edge; the material's own edge, not a hairline."],
];

// ── Radius (recommended hierarchy) ──
export type RadiusRow = { role: string; value: string; note?: string };
export const RADIUS_SCALE: RadiusRow[] = [
  { role: "Hero", value: "18px" },
  { role: "Card / interactive card", value: "16px" },
  { role: "Compact card / chip", value: "14px" },
  { role: "Inset", value: "12px", note: "Nested inside a 16px card with 16px padding → inner 12px keeps curves concentric." },
  { role: "Floating (menu/popover)", value: "12px" },
  { role: "Control (button/input)", value: "10px", note: "One control radius — reconciles the 8 vs 10 split." },
  { role: "Image / thumbnail", value: "10px" },
  { role: "Drawer / dialog", value: "18px", note: "Bottom sheet keeps 20px top corners." },
  { role: "Pill / toggle", value: "999px" },
];
/** Nested rule: inner radius = outer radius − padding. */
export const NESTED_RADIUS_RULE = "inner = outer − padding";

// ── Elevation (recommended, from the fg materials) ──
export type ElevationRow = { role: string; light: string; dark: string };
export const ELEVATION: ElevationRow[] = [
  { role: "Recessed (inset)", light: "inset 0 2px 6px rgba(17,20,24,0.06), inset 0 1px 1px rgba(17,20,24,0.05)", dark: "inset 0 2px 8px rgba(0,0,0,0.55), inset 0 1px 0 rgba(0,0,0,0.3)" },
  { role: "Flat", light: "none", dark: "none" },
  { role: "Card (resting)", light: "0 1px 3px rgba(17,20,24,0.05)", dark: "0 1px 2px rgba(0,0,0,0.5), 0 12px 32px rgba(0,0,0,0.3)" },
  { role: "Interactive hover", light: "0 8px 32px rgba(255,138,101,0.10), 0 2px 8px rgba(45,24,16,0.06)", dark: "0 8px 32px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.20)" },
  { role: "Hero", light: "0 1px 1px rgba(17,20,24,0.04), 0 12px 28px rgba(17,20,24,0.1), 0 34px 60px rgba(17,20,24,0.07), inset 0 1px 0 rgba(255,255,255,0.9)", dark: "0 2px 4px rgba(0,0,0,0.5), 0 20px 48px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)" },
  { role: "Floating (menu)", light: "0 12px 30px rgba(20,12,6,0.16)", dark: "0 12px 30px rgba(0,0,0,0.5)" },
  { role: "Drawer / dialog", light: "0 26px 70px rgba(45,24,16,0.26), 0 2px 10px rgba(45,24,16,0.10)", dark: "0 30px 80px rgba(0,0,0,0.60)" },
];
export const INPUT_SHADOWS = {
  hover: "0 1px 2px rgba(0,0,0,0.03), 0 3px 8px rgba(0,0,0,0.05)",
  focus: "0 2px 4px rgba(0,0,0,0.04), 0 5px 12px rgba(0,0,0,0.07)",
  transition: "box-shadow 180ms cubic-bezier(0.2,0.8,0.2,1), border-color 150ms ease",
  darkHover: "0 1px 2px rgba(0,0,0,0.30), 0 3px 8px rgba(0,0,0,0.40)",
  darkFocus: "0 2px 4px rgba(0,0,0,0.35), 0 5px 12px rgba(0,0,0,0.5)",
};

// ── Material & nesting rules ──
export const MATERIAL_RULES: [string, string][] = [
  ["Surface hierarchy", "Three primitives: Hero (focal, one per page), Card (the container), Inset (recessed). Flat/Glass/Floating/Interactive/Semantic are variations of these, not new families."],
  ["Material usage", "Expressive WebGL glass only for floating chrome and transient/focal surfaces, never dense reading. Frosted glass is the stable translucent fallback. Cards are the frame material."],
  ["Opacity & translucency", "The frame is translucent (blur 4) in light and opaque charcoal in dark; glass raises blur/saturation. Keep enough contrast for text; reduced-transparency falls back to solid."],
  ["Glass usage", "Glass is intentional and distinctive, not applied to everything. If it isn't floating, transient or focal, use a Card."],
  ["Light & dark", "Light separates by translucency + soft shadow; dark separates by tone + a subtle top highlight, not by heavy dark shadows."],
  ["Padding from spacing", "Internal padding uses the agreed spacing scale (card 22, row 13); nested inner radius = outer − padding."],
];
export const NESTING_RULES: [string, string][] = [
  ["Use a container", "When content is a genuine unit of work that needs containing and lifting off the page."],
  ["Do NOT use a container", "Not for every heading, stat, row or group. A card inside a card (boxes-in-boxes) is the main thing to avoid."],
  ["Spacing or divider instead", "Separate adjacent groups with the spacing scale + a quiet label, or a single hairline divider, before reaching for a new surface."],
  ["Nest an inset, not a card", "For nested content/inputs inside a card, use an Inset (recedes) — never a second lifted card."],
  ["Adjacent surfaces", "Multiple cards sit at the same elevation with a consistent gutter; one hero leads, cards follow."],
];

export const SURFACE_CHECKABLE = [
  "Corner radius matches the recommended role value.",
  "Surface border uses an --agent-border token (not raw hex).",
  "Elevation matches a named step (no ad-hoc shadow).",
];
export const SURFACE_JUDGEMENT = [
  "Hero vs card appropriateness (is this surface focal?).",
  "Card-within-card / boxes-in-boxes.",
  "Material choice (is expressive glass warranted here?).",
  "Grouping without containers.",
];

export const SURFACE_MANIFEST_VERSION = "2026-12-07";
export type SurfaceDecisionStatus = "proposed" | "refine" | "approved";
export type SurfaceDecisionRecord = { status: SurfaceDecisionStatus; values: Record<string, string | number>; note?: string; version: string; at: string };

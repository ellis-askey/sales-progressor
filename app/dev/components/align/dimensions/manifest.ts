// manifest.ts — the agreed Dimensions & Responsiveness standard, as data. The spec
// page renders this; the Hub composition + components implement it. One scale, three
// levels (application / composition / component), container-aware by default.

export const DIMENSIONS_MANIFEST_VERSION = "1.0 · 2026-12";

// ── Application-level viewport breakpoints (shell chrome only) ──
// These match Tailwind's defaults (sm/md/lg/xl/2xl) + the added 3xl, so there is
// ONE breakpoint system, not two. Viewport queries decide shell chrome (rail,
// top bar); everything inside a column responds to its own width (container query).
export type Breakpoint = { id: string; range: string; min: number; intent: string };
export const BREAKPOINTS: Breakpoint[] = [
  { id: "base", range: "320–639", min: 320, intent: "Mobile. Deliberately composed, predominantly single-column, touch-first." },
  { id: "sm/md", range: "640–1023", min: 640, intent: "Tablet. Adaptive — two-up only where the content genuinely reads well." },
  { id: "lg", range: "1024–1279", min: 1024, intent: "Compact desktop. Intelligent column arrangements; three columns only if each stays usable." },
  { id: "xl", range: "1280–1535", min: 1280, intent: "Standard desktop. Three-column compositions where appropriate." },
  { id: "2xl", range: "1536–1919", min: 1536, intent: "Expanded desktop. Considered distribution of the extra space — wider gutters, not stretched components." },
  { id: "3xl", range: "1920+", min: 1920, intent: "Controlled expansion. Max content widths hold; space goes to the frame, components never stretch past their useful width." },
];

// ── Component-level container tiers (a card responds to ITS width, not the viewport) ──
export type ContainerTier = { id: string; range: string; behaviour: string };
export const CONTAINER_TIERS: ContainerTier[] = [
  { id: "narrow", range: "< 360px", behaviour: "Single stacked rows; actions wrap under content; larger touch targets." },
  { id: "compact", range: "360–559px", behaviour: "Address over meta; action aligned right where it fits, else wraps." },
  { id: "full", range: "≥ 560px", behaviour: "Full horizontal row: address · reason · status · action on one line." },
];

export const DIMENSIONS_RULES: { title: string; body: string }[] = [
  { title: "Three levels, one system", body: "Application breakpoints size the shell. Composition breakpoints change the column arrangement. Component breakpoints reflow a card's internals — driven by the card's own width, not the viewport." },
  { title: "Container-aware by default", body: "A 380px card on an 1800px screen uses a 380px layout. Components use container queries; viewport queries are reserved for shell chrome." },
  { title: "Reflow, don't shrink", body: "When width runs short, recompose the layout — never reduce type below the 11px floor or truncate operational information to keep a wide arrangement." },
  { title: "Compact property thumbnails", body: "When a property row uses compact-only thumbnails, show the shared 36px PropertyThumb beside the address at a card content width of 527px or less. Use the property photo when available and the appearance’s fallback otherwise. This is approximately a 577px viewport in the mobile Hub. Apply the threshold to the card content width so narrow columns also get the thumbnail." },
  { title: "Minimum viable card width", body: "Below a component's minimum useful width it reflows to a stacked tier rather than overflowing or clipping." },
  { title: "Maximum useful content width", body: "Content has a maximum readable width; beyond it, extra space becomes gutter and margin, not wider text or stretched cards." },
  { title: "No unnecessary horizontal overflow", body: "An intelligent reflow is always preferred to a horizontal scrollbar; wide content that must scroll does so inside its own container." },
  { title: "Equal-height compositions", body: "Columns in a row align their top edges and aim for balanced bottoms without artificial stretching or internal dead space." },
  { title: "Large numbers & long content", body: "Big figures and long addresses are planned for: tabular numerals, graceful wrapping or a single-level truncation with the full value available." },
  { title: "Zoom & text scale", body: "Layouts survive 200% browser zoom and larger text sizes by reflowing, not by clipping." },
  { title: "Touch & target size", body: "Interactive controls keep a comfortable touch target (44px preferred, 24px absolute minimum per WCAG 2.2); pointer and touch are both first-class." },
];

// The Hub composition transition points, determined by the WORKSPACE container width.
export const HUB_COMPOSITION = [
  { at: "≥ 981px (container)", layout: "Stage and rail. Needs your attention leads at about two thirds. Today's diary and weather stack in the remaining rail, each with its own material." },
  { at: "681–980px", layout: "Attention full width, then diary and weather side by side beneath it." },
  { at: "≤ 680px", layout: "Single column — attention, diary, then weather. Phone rows and the section control are composed for the hand." },
];

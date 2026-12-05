// type-directions.ts — the typographic directions + the token compiler.
//
// Each Direction is a complete typographic PHILOSOPHY, not just a font swap:
// family, base size, weight strategy, tracking, leading, colour contrast and
// numeral style. `dirToVars()` compiles a direction (+ live control overrides +
// theme) into the --tl-* CSS variables that every semantic .tl-* class reads,
// so switching a direction or nudging a control restyles the whole lab at once.
// Everything is scoped under .typelab — production typography is untouched.

export type ThemeMode = "light" | "dark";

export type Direction = {
  id: string;
  name: string;
  blurb: string;
  /** font-family stack (uses the loaded --font-* vars where relevant). */
  font: string;
  /** base body size in px; the scale is derived from it. */
  base: number;
  /** weight strategy. Variable fonts, so these are real (not synthetic). */
  wBody: number;
  wMedium: number;
  wSemi: number;
  wDisplay: number;
  /** tracking (em) by context. */
  trackDisplay: number;
  trackTitle: number;
  trackBody: number;
  trackCaps: number;
  /** leading (unitless). */
  lhTight: number;
  lhTitle: number;
  lhBody: number;
  lhRelaxed: number;
  /** three contrast levels, per theme. */
  light: { fg: string; fg2: string; fg3: string };
  dark: { fg: string; fg2: string; fg3: string };
  /** numerals. */
  numeric: "tabular" | "proportional";
  features: string;
  /** vertical-rhythm unit (px) — density. */
  density: number;
};

// Shared modular size scale (multipliers of base). Directions differ by BASE +
// weight/tracking/colour/font, keeping the size RELATIONSHIPS coherent.
export const SIZES = {
  display: 2.85,
  pageTitle: 2.0,
  pageSub: 1.18,
  section: 1.42,
  subsection: 1.2,
  cardTitle: 1.08,
  cardTitleSm: 0.96,
  dialogTitle: 1.34,
  panel: 1.0,
  intro: 1.16,
  body: 1.0,
  secondary: 0.92,
  support: 0.88,
  compact: 0.84,
  label: 0.85,
  helper: 0.82,
  caption: 0.8,
  meta: 0.76,
  eyebrow: 0.74,
  numDisplay: 2.5,
  numCompact: 1.28,
  numInline: 1.0,
};

export const DIRECTIONS: Direction[] = [
  {
    id: "current",
    name: "A · Current TSP",
    blurb: "Our real Geist baseline: the design-token values (14px body, 400/500/600, warm ink, -0.01em). Accurate to compare against.",
    font: "var(--font-geist-sans), system-ui, sans-serif",
    base: 14,
    wBody: 420, wMedium: 500, wSemi: 600, wDisplay: 600,
    trackDisplay: -0.01, trackTitle: -0.01, trackBody: -0.01, trackCaps: 0.05,
    lhTight: 1.25, lhTitle: 1.25, lhBody: 1.5, lhRelaxed: 1.7,
    light: { fg: "#211d18", fg2: "#4e483f", fg3: "#6b6459" },
    dark: { fg: "#eff6ff", fg2: "#94a3b8", fg3: "#64748b" },
    numeric: "proportional",
    features: "normal",
    density: 1,
  },
  {
    id: "apple",
    name: "B · Apple-inspired precision",
    blurb: "Restraint. Hierarchy from size, not weight; tight display tracking; secondary as true opacity, not grey.",
    font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif',
    base: 15,
    wBody: 400, wMedium: 510, wSemi: 590, wDisplay: 600,
    trackDisplay: -0.022, trackTitle: -0.013, trackBody: -0.006, trackCaps: 0.006,
    lhTight: 1.07, lhTitle: 1.18, lhBody: 1.47, lhRelaxed: 1.6,
    light: { fg: "#1d1d1f", fg2: "rgba(29,29,31,0.58)", fg3: "rgba(29,29,31,0.4)" },
    dark: { fg: "#f5f5f7", fg2: "rgba(245,245,247,0.6)", fg3: "rgba(245,245,247,0.42)" },
    numeric: "tabular",
    features: '"ss01" 1',
    density: 1.04,
  },
  {
    id: "modern",
    name: "C · Modern professional",
    blurb: "Enterprise authority: Inter, crisp medium weights, tabular numerals, dense and aligned.",
    font: "var(--font-inter), system-ui, sans-serif",
    base: 14,
    wBody: 440, wMedium: 530, wSemi: 600, wDisplay: 640,
    trackDisplay: -0.018, trackTitle: -0.008, trackBody: -0.002, trackCaps: 0.04,
    lhTight: 1.12, lhTitle: 1.22, lhBody: 1.45, lhRelaxed: 1.52,
    light: { fg: "#18181b", fg2: "#52525b", fg3: "#a1a1aa" },
    dark: { fg: "#fafafa", fg2: "#a1a1aa", fg3: "#71717a" },
    numeric: "tabular",
    features: '"cv05" 1, "ss03" 1, "tnum" 1',
    density: 0.94,
  },
  {
    id: "warm",
    name: "D · Warm & refined",
    blurb: "Softer and human: generous leading, warm-neutral ink, lighter headings, more air.",
    font: "var(--font-geist-sans), system-ui, sans-serif",
    base: 15,
    wBody: 420, wMedium: 500, wSemi: 580, wDisplay: 580,
    trackDisplay: -0.013, trackTitle: -0.004, trackBody: 0.001, trackCaps: 0.02,
    lhTight: 1.18, lhTitle: 1.3, lhBody: 1.6, lhRelaxed: 1.72,
    light: { fg: "#241f1b", fg2: "#6f655b", fg3: "#9c938a" },
    dark: { fg: "#f3efe9", fg2: "#b4aca2", fg3: "#847c72" },
    numeric: "proportional",
    features: '"ss01" 1',
    density: 1.12,
  },
  {
    id: "recommended",
    name: "E · Recommended",
    blurb: "My pick: Apple restraint + professional tabular numerals + a slightly warm neutral, on the Geist we already ship.",
    font: "var(--font-geist-sans), system-ui, sans-serif",
    base: 15,
    wBody: 430, wMedium: 520, wSemi: 590, wDisplay: 600,
    trackDisplay: -0.021, trackTitle: -0.011, trackBody: -0.003, trackCaps: 0.018,
    lhTight: 1.1, lhTitle: 1.2, lhBody: 1.5, lhRelaxed: 1.62,
    light: { fg: "#191c1f", fg2: "#5c636b", fg3: "#8b929a" },
    dark: { fg: "#f1f3f5", fg2: "#a7adb4", fg3: "#767c84" },
    numeric: "tabular",
    features: '"ss01" 1, "tnum" 1',
    density: 1,
  },
];

export const DIR_BY_ID = Object.fromEntries(DIRECTIONS.map((d) => [d.id, d])) as Record<string, Direction>;

export type Overrides = {
  base?: number;
  headingWeight?: number;
  bodyWeight?: number;
  supportWeight?: number;
  headingTrack?: number;
  bodyTrack?: number;
  lineHeight?: number; // multiplier applied to body/relaxed leading
  secondaryContrast?: number; // 0.4–1 scales fg2/fg3 toward fg
  density?: number; // multiplier
  font?: string; // explicit font override
};

export type TypeVars = Record<string, string>;

export function dirToVars(dir: Direction, theme: ThemeMode, o: Overrides = {}): TypeVars {
  const base = o.base ?? dir.base;
  const c = theme === "dark" ? dir.dark : dir.light;
  const wBody = o.bodyWeight ?? dir.wBody;
  const wDisplay = o.headingWeight ?? dir.wDisplay;
  const wSemi = o.headingWeight ?? dir.wSemi;
  const lhMul = o.lineHeight ?? 1;
  const density = (o.density ?? 1) * dir.density;
  const trackDisplay = o.headingTrack ?? dir.trackDisplay;
  const trackBody = o.bodyTrack ?? dir.trackBody;

  const v: TypeVars = {
    "--tl-font": o.font ?? dir.font,
    "--tl-features": dir.features,
    "--tl-num": dir.numeric === "tabular" ? "tabular-nums" : "proportional-nums",
    "--tl-w-body": String(wBody),
    "--tl-w-medium": String(o.supportWeight ?? dir.wMedium),
    "--tl-w-semi": String(wSemi),
    "--tl-w-display": String(wDisplay),
    "--tl-track-display": `${trackDisplay}em`,
    "--tl-track-title": `${o.headingTrack ?? dir.trackTitle}em`,
    "--tl-track-body": `${trackBody}em`,
    "--tl-track-caps": `${dir.trackCaps}em`,
    "--tl-lh-tight": String(dir.lhTight),
    "--tl-lh-title": String(dir.lhTitle),
    "--tl-lh-body": String(dir.lhBody * lhMul),
    "--tl-lh-relaxed": String(dir.lhRelaxed * lhMul),
    "--tl-fg": c.fg,
    "--tl-fg2": c.fg2,
    "--tl-fg3": c.fg3,
    "--tl-accent": "var(--fg-accent, #ff6b4a)",
    "--tl-unit": `${8 * density}px`,
  };
  // size steps
  (Object.keys(SIZES) as (keyof typeof SIZES)[]).forEach((k) => {
    v[`--tl-sz-${k}`] = `${(base * SIZES[k]).toFixed(2)}px`;
  });
  // secondary contrast nudge: when >1, pull fg2/fg3 closer to fg (more contrast)
  if (o.secondaryContrast && o.secondaryContrast !== 1) {
    v["--tl-fg2"] = mixToward(c.fg2, c.fg, o.secondaryContrast - 1);
    v["--tl-fg3"] = mixToward(c.fg3, c.fg, (o.secondaryContrast - 1) * 0.8);
  }
  return v;
}

// crude colour mix via color-mix() so overrides stay token-driven
function mixToward(from: string, to: string, amount: number): string {
  const pct = Math.round(Math.max(0, Math.min(1, amount)) * 60);
  return `color-mix(in srgb, ${from}, ${to} ${pct}%)`;
}

// Named control presets (so the user isn't tuning every value).
export const PRESETS: { id: string; name: string; o: Overrides }[] = [
  { id: "default", name: "Direction default", o: {} },
  { id: "comfortable", name: "Comfortable", o: { lineHeight: 1.06, density: 1.12 } },
  { id: "compact", name: "Compact", o: { lineHeight: 0.94, density: 0.86 } },
  { id: "editorial", name: "Editorial", o: { base: 16, lineHeight: 1.1, density: 1.14 } },
  { id: "dense-data", name: "Dense data", o: { base: 13.5, lineHeight: 0.92, density: 0.84, bodyWeight: 450 } },
  { id: "high-contrast", name: "High contrast", o: { secondaryContrast: 1.5 } },
];

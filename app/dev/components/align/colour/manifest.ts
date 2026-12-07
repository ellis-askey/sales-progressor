// manifest.ts — Design Alignment · Colour & Semantic States. The version-controlled
// proposal for the REAL agent app's colour system. Built from an audit of what
// ships today (app/agent/styles/themes.css + every status→colour helper across the
// app) reconciled with the ALREADY-APPROVED Future Glass colour direction
// (philosophy E — neutral ink does the work, coral is the signature, a coordinated
// semantic set). This COMPLETES the system and makes it enforceable; it does not
// redesign the approved core palette and reopens no approved decision.
//
// Mechanics mirror Typography: each section is individually approvable, tuned
// values persist per-account against a version, and nothing here changes the live
// application. "current" = the real --agent-* value shipping now; "proposed" = the
// completed/reconciled value. Colour is theme-aware, so every value carries a light
// and a dark reading.

export type ColourTokenKind = "brand" | "text" | "surface" | "border" | "semantic" | "categorical";

export type ColourToken = {
  /** The real CSS custom property the app reads (or a proposed NEW role token). */
  var: string;
  label: string;
  group: string;
  kind: ColourTokenKind;
  /** Shipping value today (from the themes.css audit). */
  curLight: string;
  curDark: string;
  /** Proposed value (equal to current where nothing changes). */
  propLight: string;
  propDark: string;
  /** One line on why the proposal differs (empty when unchanged). */
  why?: string;
  /** Carried forward from an approved decision — shown locked with provenance. */
  approved?: boolean;
  /** A genuinely outstanding value → adjustable in the workspace. */
  adjustable?: boolean;
  /** NEW role not present in production today. */
  isNew?: boolean;
};

// ─────────────────────────── the tokens ───────────────────────────
// Grouped as the workspace renders them. Most neutrals + brand are carried
// forward unchanged (they ship and already match philosophy E's warm-neutral
// intent). The work is in COMPLETING the semantic set, fixing dark-mode tints
// that currently never change, and adding the missing roles.

export const COLOUR_TOKENS: ColourToken[] = [
  // ── Brand ──
  { var: "--agent-coral", label: "Coral", group: "Brand", kind: "brand", curLight: "#FF8A65", curDark: "#FF7A5E", propLight: "#FF8A65", propDark: "#FF7A5E", approved: true },
  { var: "--agent-coral-deep", label: "Coral deep", group: "Brand", kind: "brand", curLight: "#FF6B4A", curDark: "#FF6B4A", propLight: "#FF6B4A", propDark: "#FF6B4A", approved: true },
  { var: "--agent-coral-darker", label: "Coral darker", group: "Brand", kind: "brand", curLight: "#E55B3D", curDark: "#E05535", propLight: "#E55B3D", propDark: "#E05535", approved: true },
  { var: "--agent-coral-ink", label: "Coral ink (accessible text)", group: "Brand", kind: "brand", curLight: "—", curDark: "—", propLight: "#C0371B", propDark: "#FF9276", why: "No AA-safe coral-as-text token exists today; coral text/links currently fail AA. Adds the darkened coral-ink that passes (light) + a lightened coral for dark.", isNew: true, adjustable: true },
  { var: "--agent-coral-bg-tint", label: "Coral tint (bg)", group: "Brand", kind: "brand", curLight: "rgba(255,138,101,0.08)", curDark: "rgba(255,107,74,0.10)", propLight: "rgba(255,138,101,0.08)", propDark: "rgba(255,107,74,0.10)", approved: true },

  // ── Neutral text ──
  { var: "--agent-text-primary", label: "Primary text", group: "Neutral · text", kind: "text", curLight: "#2D1810", curDark: "#EFF6FF", propLight: "#2D1810", propDark: "#EFF6FF", approved: true },
  { var: "--agent-text-secondary", label: "Secondary text", group: "Neutral · text", kind: "text", curLight: "#5A3A28", curDark: "#94A3B8", propLight: "#5A3A28", propDark: "#94A3B8", approved: true },
  { var: "--agent-text-tertiary", label: "Tertiary text", group: "Neutral · text", kind: "text", curLight: "#7A4A2E", curDark: "#475569", propLight: "#7A4A2E", propDark: "#64748B", why: "Dark tertiary #475569 is too dim on dark surfaces (fails AA for content); lift to #64748B for the content floor, keep #475569 for chrome only.", adjustable: true },
  { var: "--agent-text-muted", label: "Muted text", group: "Neutral · text", kind: "text", curLight: "rgba(45,24,16,0.55)", curDark: "#64748B", propLight: "rgba(45,24,16,0.55)", propDark: "#64748B", approved: true },
  { var: "--agent-text-disabled", label: "Disabled text", group: "Neutral · text", kind: "text", curLight: "rgba(45,24,16,0.35)", curDark: "rgba(239,246,255,0.35)", propLight: "rgba(45,24,16,0.35)", propDark: "rgba(239,246,255,0.35)", approved: true },
  { var: "--agent-placeholder", label: "Placeholder", group: "Neutral · text", kind: "text", curLight: "rgba(45,24,16,0.45)", curDark: "rgba(239,246,255,0.40)", propLight: "rgba(45,24,16,0.45)", propDark: "rgba(239,246,255,0.40)", why: "Inputs hardcode placeholder colour today (no token). Add one role so placeholder vs disabled are distinguishable and consistent.", isNew: true, adjustable: true },
  { var: "--agent-text-on-coral", label: "Text on coral", group: "Neutral · text", kind: "text", curLight: "#FFFFFF", curDark: "#FFFFFF", propLight: "#FFFFFF", propDark: "#FFFFFF", approved: true },

  // ── Neutral surface ──
  { var: "--agent-bg-base", label: "App background", group: "Neutral · surface", kind: "surface", curLight: "#FFF5EC", curDark: "#111827", propLight: "#FFF5EC", propDark: "#111827", approved: true },
  { var: "--agent-bg-paper", label: "Paper", group: "Neutral · surface", kind: "surface", curLight: "#FFFBF5", curDark: "#1C2637", propLight: "#FFFBF5", propDark: "#1C2637", approved: true },
  { var: "--agent-surface-elevated", label: "Elevated surface", group: "Neutral · surface", kind: "surface", curLight: "#FFFFFF", curDark: "rgba(30,41,59,0.95)", propLight: "#FFFFFF", propDark: "rgba(30,41,59,0.95)", approved: true },
  { var: "--agent-surface-glass", label: "Glass surface", group: "Neutral · surface", kind: "surface", curLight: "rgba(255,255,255,0.62)", curDark: "rgba(15,23,42,0.85)", propLight: "rgba(255,255,255,0.62)", propDark: "rgba(15,23,42,0.85)", approved: true },

  // ── Neutral border ──
  { var: "--agent-border-subtle", label: "Subtle border", group: "Neutral · border", kind: "border", curLight: "rgba(45,24,16,0.06)", curDark: "rgba(255,255,255,0.05)", propLight: "rgba(45,24,16,0.06)", propDark: "rgba(255,255,255,0.05)", approved: true },
  { var: "--agent-border-default", label: "Default border", group: "Neutral · border", kind: "border", curLight: "rgba(45,24,16,0.10)", curDark: "rgba(255,255,255,0.08)", propLight: "rgba(45,24,16,0.10)", propDark: "rgba(255,255,255,0.08)", approved: true },
  { var: "--agent-border-strong", label: "Strong border", group: "Neutral · border", kind: "border", curLight: "rgba(45,24,16,0.18)", curDark: "rgba(255,255,255,0.16)", propLight: "rgba(45,24,16,0.18)", propDark: "rgba(255,255,255,0.16)", approved: true },
  { var: "--agent-border-focus", label: "Focus border", group: "Neutral · border", kind: "border", curLight: "rgba(255,138,101,0.45)", curDark: "rgba(255,107,74,0.50)", propLight: "rgba(255,138,101,0.45)", propDark: "rgba(255,107,74,0.50)", approved: true },

  // ── Semantic: success ──
  { var: "--agent-success", label: "Success fg", group: "Semantic · success", kind: "semantic", curLight: "#1F8A4A", curDark: "#34D399", propLight: "#1F8A4A", propDark: "#34D399", approved: true },
  { var: "--agent-success-bg", label: "Success tint", group: "Semantic · success", kind: "semantic", curLight: "rgba(31,138,74,0.14)", curDark: "rgba(31,138,74,0.14)", propLight: "rgba(31,138,74,0.12)", propDark: "rgba(52,211,153,0.15)", why: "Dark tint never changes today (inherits light) — too dark to read on navy. Give it a real dark reading." , adjustable: true },
  { var: "--agent-success-border", label: "Success border", group: "Semantic · success", kind: "semantic", curLight: "rgba(31,138,74,0.38)", curDark: "rgba(31,138,74,0.38)", propLight: "rgba(31,138,74,0.38)", propDark: "rgba(52,211,153,0.40)", why: "Add the missing dark border reading.", adjustable: true },

  // ── Semantic: warning ──
  { var: "--agent-warning", label: "Warning fg", group: "Semantic · warning", kind: "semantic", curLight: "#C97D1A", curDark: "#FBBF24", propLight: "#C97D1A", propDark: "#FBBF24", approved: true },
  { var: "--agent-warning-ink", label: "Warning ink (accessible text)", group: "Semantic · warning", kind: "semantic", curLight: "—", curDark: "—", propLight: "#8A5A14", propDark: "#FBBF24", why: "warning-fg #C97D1A ≈ 3.9:1 fails AA as small text; add a darkened amber for warning-as-text (dark fg is already AA on navy). Dot keeps the fg hue.", isNew: true, adjustable: true },
  { var: "--agent-warning-bg", label: "Warning tint", group: "Semantic · warning", kind: "semantic", curLight: "rgba(201,125,26,0.14)", curDark: "rgba(201,125,26,0.14)", propLight: "rgba(201,125,26,0.12)", propDark: "rgba(251,191,36,0.15)", why: "Add the missing dark reading.", adjustable: true },
  { var: "--agent-warning-border", label: "Warning border", group: "Semantic · warning", kind: "semantic", curLight: "rgba(201,125,26,0.38)", curDark: "rgba(201,125,26,0.38)", propLight: "rgba(201,125,26,0.38)", propDark: "rgba(251,191,36,0.40)", why: "Add the missing dark reading.", adjustable: true },

  // ── Semantic: danger ──
  { var: "--agent-danger", label: "Danger fg", group: "Semantic · danger", kind: "semantic", curLight: "#C73E3E", curDark: "#F87171", propLight: "#C73E3E", propDark: "#F87171", approved: true },
  { var: "--agent-danger-bg", label: "Danger tint", group: "Semantic · danger", kind: "semantic", curLight: "rgba(199,62,62,0.12)", curDark: "rgba(199,62,62,0.12)", propLight: "rgba(199,62,62,0.12)", propDark: "rgba(248,113,113,0.15)", why: "Add the missing dark reading.", adjustable: true },
  { var: "--agent-danger-border", label: "Danger border", group: "Semantic · danger", kind: "semantic", curLight: "rgba(199,62,62,0.38)", curDark: "rgba(199,62,62,0.38)", propLight: "rgba(199,62,62,0.38)", propDark: "rgba(248,113,113,0.40)", why: "Add the missing dark reading.", adjustable: true },

  // ── Semantic: info ──
  { var: "--agent-info", label: "Info fg", group: "Semantic · info", kind: "semantic", curLight: "#3D7AB8", curDark: "#60A5FA", propLight: "#3D7AB8", propDark: "#60A5FA", approved: true },
  { var: "--agent-info-ink", label: "Info ink (accessible text)", group: "Semantic · info", kind: "semantic", curLight: "—", curDark: "—", propLight: "#2D6399", propDark: "#60A5FA", why: "info-fg #3D7AB8 ≈ 4.1:1 on the translucent surface fails AA as small text; add a darkened blue for info-as-text (dark fg is AA on navy). Dot keeps the fg hue.", isNew: true, adjustable: true },
  { var: "--agent-info-bg", label: "Info tint", group: "Semantic · info", kind: "semantic", curLight: "rgba(61,122,184,0.08)", curDark: "rgba(96,165,250,0.12)", propLight: "rgba(61,122,184,0.10)", propDark: "rgba(96,165,250,0.12)", approved: true },
  { var: "--agent-info-border", label: "Info border", group: "Semantic · info", kind: "semantic", curLight: "rgba(61,122,184,0.30)", curDark: "rgba(96,165,250,0.30)", propLight: "rgba(61,122,184,0.30)", propDark: "rgba(96,165,250,0.30)", approved: true },

  // ── Semantic: NEW families (complete the set) ──
  { var: "--agent-progress", label: "In progress fg", group: "Semantic · progress", kind: "semantic", curLight: "—", curDark: "—", propLight: "#0E8A8A", propDark: "#35C9C9", why: "Work actively moving (syncing, searches ordered, ready-to-exchange). Today this borrows info-blue; a distinct teal separates 'moving' from 'FYI'.", isNew: true, adjustable: true },
  { var: "--agent-hold", label: "On hold fg", group: "Semantic · hold", kind: "semantic", curLight: "—", curDark: "—", propLight: "#8A6D3B", propDark: "#C9A978", why: "Deliberately paused — not a warning. Today 'on hold' borrows warning-amber, reading as a problem. A muted brown-gold says 'parked, fine'.", isNew: true, adjustable: true },
  { var: "--agent-hold-ink", label: "On hold ink (accessible text)", group: "Semantic · hold", kind: "semantic", curLight: "—", curDark: "—", propLight: "#6E5323", propDark: "#C9A978", why: "AA-safe brown-gold for hold-as-text on the translucent surface (hold-fg is borderline); dot keeps the fg hue.", isNew: true, adjustable: true },
  { var: "--agent-pending", label: "Pending fg", group: "Semantic · pending", kind: "semantic", curLight: "—", curDark: "—", propLight: "#6B7280", propDark: "#9AA0A8", why: "Waiting on someone else (awaiting replies, not sent). A calm slate, distinct from neutral/disabled.", isNew: true, adjustable: true },
  { var: "--agent-pending-ink", label: "Pending ink (accessible text)", group: "Semantic · pending", kind: "semantic", curLight: "—", curDark: "—", propLight: "#565C66", propDark: "#9AA0A8", why: "AA-safe slate for pending-as-text on the translucent surface; dot keeps the fg hue.", isNew: true, adjustable: true },
  { var: "--agent-attention", label: "Attention fg", group: "Semantic · attention", kind: "semantic", curLight: "—", curDark: "—", propLight: "#C0371B", propDark: "#FF9276", why: "'This needs you now' — the brand's attention colour (coral-ink), DELIBERATELY distinct from danger-red so urgency ≠ failure. Reserved, not routine.", isNew: true, adjustable: true },

  // ── Categorical (NOT semantic) ──
  { var: "--agent-vendor-accent", label: "Vendor / seller", group: "Categorical", kind: "categorical", curLight: "#4F46E5", curDark: "#818CF8", propLight: "#4F46E5", propDark: "#818CF8", why: "Party identity is categorical, not a state. Reassign seller OFF warning-amber (which collides with warnings) onto the existing indigo vendor accent.", adjustable: true },
  { var: "--agent-purchaser-accent", label: "Buyer / purchaser", group: "Categorical", kind: "categorical", curLight: "#BE185D", curDark: "#F472B6", propLight: "#BE185D", propDark: "#F472B6", why: "Reassign buyer OFF info-blue (which collides with info states) onto the existing pink purchaser accent.", adjustable: true },
  { var: "--agent-cat-1", label: "Category 1 (onboarding)", group: "Categorical", kind: "categorical", curLight: "—", curDark: "—", propLight: "#3D7AB8", propDark: "#60A5FA", why: "A coordinated categorical sequence for charts/stage-bands, chosen so no category reads as success/warning/risk.", isNew: true, adjustable: true },
  { var: "--agent-cat-2", label: "Category 2 (finances)", group: "Categorical", kind: "categorical", curLight: "—", curDark: "—", propLight: "#7C5CD6", propDark: "#A78BFA", isNew: true, adjustable: true },
  { var: "--agent-cat-3", label: "Category 3 (surveys)", group: "Categorical", kind: "categorical", curLight: "—", curDark: "—", propLight: "#0E8A8A", propDark: "#35C9C9", isNew: true, adjustable: true },
  { var: "--agent-cat-4", label: "Category 4 (conveyancing)", group: "Categorical", kind: "categorical", curLight: "—", curDark: "—", propLight: "#B8781F", propDark: "#D9A441", isNew: true, adjustable: true },
  { var: "--agent-cat-5", label: "Category 5 (exchange)", group: "Categorical", kind: "categorical", curLight: "—", curDark: "—", propLight: "#1F8A4A", propDark: "#34D399", isNew: true, adjustable: true },
];

export const TOKEN_BY_VAR: Record<string, ColourToken> = Object.fromEntries(COLOUR_TOKENS.map((t) => [t.var, t]));

// ─────────────────────────── sections ───────────────────────────

export type ColourRole = {
  name: string;
  /** communicates / use / avoid for the role contract. */
  communicates: string;
  use: string;
  avoid: string;
  /** the token(s) this role is built on. */
  tokens: string[];
};

export type ColourSection = {
  id: string;
  title: string;
  blurb: string;
  version: string;
  /** Token vars this section exposes for adjustment (outstanding decisions). */
  tokens: string[];
  /** Whether the section's CORE decisions are already approved (carried forward). */
  carried?: string;
  roles: ColourRole[];
  /** A real-component demo key (mapped in the workspace). */
  demo?: string;
  /** Honest note on reach / what a token override can and cannot reach. */
  reach?: string;
};

export const COLOUR_SECTIONS: ColourSection[] = [
  {
    id: "brand",
    title: "Brand colours",
    blurb: "Coral is the signature, not the workload. Primary coral for identity and the active-nav indicator; an accessible coral-ink for coral-as-text (today's coral text fails AA); neutral ink carries primary actions so their labels clear AA. Coral is intentional — a short, disciplined list — never a fill wash.",
    version: "1",
    tokens: ["--agent-coral", "--agent-coral-deep", "--agent-coral-ink", "--agent-coral-bg-tint"],
    carried: "Philosophy E (Future Glass colour, approved): neutral-ink primary action, coral as the signature on a short list. Core coral hues carried forward unchanged.",
    roles: [
      { name: "Brand coral", communicates: "TSP identity.", use: "The active-nav indicator, the brand mark, focus accents, the one coral moment on a screen.", avoid: "Painting every primary button, link and icon (today ~90% of coral is text/icons, not actions).", tokens: ["--agent-coral-deep"] },
      { name: "Coral ink", communicates: "An accessible coral for text.", use: "Links and inline coral text that must pass AA on light/dark.", avoid: "White-on-coral fills (≈2.8:1, fails AA) — use ink for the button, coral-ink only for text.", tokens: ["--agent-coral-ink"] },
      { name: "Neutral primary action", communicates: "The one action a screen is for.", use: "Primary buttons as neutral ink so the label clears AA; coral reserved for the brand moment.", avoid: "A second coral primary competing with the brand accent.", tokens: ["--agent-text-primary"] },
    ],
    reach: "Reaches .agent-btn (via --agent-btn-bg), links, nav indicator, focus ring. The primary-action-as-ink decision is the one real change here and is the key thing to approve.",
    demo: "brand",
  },
  {
    id: "neutral",
    title: "Neutral hierarchy",
    blurb: "The warm-neutral ink ramp does most of the work: primary / secondary / tertiary / muted / disabled / placeholder for text, a coherent surface + border ladder, and icon tones. Hierarchy comes from this ramp, not from colour.",
    version: "1",
    tokens: ["--agent-text-tertiary", "--agent-placeholder"],
    carried: "The warm-neutral foundation (cream surfaces + warm-brown ink in light, slate-navy in dark) ships today and matches E's intent — carried forward.",
    roles: [
      { name: "Primary text", communicates: "The sentence that carries meaning.", use: "Headings and the one thing a row is about.", avoid: "Using it for everything — flatten hierarchy.", tokens: ["--agent-text-primary"] },
      { name: "Secondary text", communicates: "Supporting detail.", use: "The second line of a card, descriptions.", avoid: "Burying critical information at secondary.", tokens: ["--agent-text-secondary"] },
      { name: "Tertiary / muted", communicates: "Quiet context + metadata.", use: "Timestamps, counts, rarely-read context.", avoid: "Primary content; dropping below AA on content.", tokens: ["--agent-text-tertiary", "--agent-text-muted"] },
      { name: "Disabled vs placeholder", communicates: "Unavailable vs hint.", use: "Disabled for dead controls; placeholder for empty-field hints — distinct roles.", avoid: "Using disabled grey as ordinary low-priority text.", tokens: ["--agent-text-disabled", "--agent-placeholder"] },
      { name: "Surfaces & borders", communicates: "Elevation + separation.", use: "Base / paper / elevated / glass surfaces; subtle / default / strong hairlines.", avoid: "Hardcoded white/slate surfaces that don't invert in dark (e.g. .agent-input bg).", tokens: ["--agent-surface-elevated", "--agent-border-default"] },
    ],
    reach: "Reaches tokenised text/surface/border on real components. Flagged: .agent-input hardcodes rgba(255,255,255,0.52) backgrounds that won't invert in dark — a migration target.",
    demo: "neutral",
  },
  {
    id: "semantic",
    title: "Semantic colour families",
    blurb: "A complete, coordinated set — success, warning, danger, info, plus the missing progress / hold / pending / attention / neutral — each with foreground, icon, solid fill, subtle tint, border and interactive variants, in both themes. Meaning is consistent and never carried by colour alone.",
    version: "1",
    tokens: ["--agent-progress", "--agent-hold", "--agent-pending", "--agent-attention", "--agent-success-bg", "--agent-warning-bg", "--agent-danger-bg"],
    carried: "success / warning / danger / info hues ship today and are carried forward. New: progress, hold, pending, attention — and real dark-mode tints (today the *-bg/*-border tints never change in dark).",
    roles: [
      { name: "Success", communicates: "Completed, confirmed, on track.", use: "A done step, a confirmed milestone, delivered mail.", avoid: "Decorative green; as a chart category.", tokens: ["--agent-success"] },
      { name: "Warning", communicates: "Caution worth noticing.", use: "A slipping date, replies overdue, gone quiet.", avoid: "Marking a deliberate pause (use hold) or a party (use categorical).", tokens: ["--agent-warning"] },
      { name: "Danger", communicates: "Failed or genuinely wrong.", use: "A bounce, an escalation, a withdrawal.", avoid: "Brand coral moments; must stay distinct from coral.", tokens: ["--agent-danger"] },
      { name: "Information", communicates: "Neutral news.", use: "A new reply, an update received, opened mail.", avoid: "Overusing as a default; as a party colour.", tokens: ["--agent-info"] },
      { name: "Progress", communicates: "Actively moving.", use: "Syncing, searches ordered, ready-to-exchange.", avoid: "Conflating with info (FYI) or success (done).", tokens: ["--agent-progress"] },
      { name: "Hold", communicates: "Deliberately paused — not a problem.", use: "On-hold sales, snoozed items.", avoid: "Warning-amber (reads as a problem).", tokens: ["--agent-hold"] },
      { name: "Pending", communicates: "Waiting on someone else.", use: "Awaiting replies, not yet sent.", avoid: "Looking disabled.", tokens: ["--agent-pending"] },
      { name: "Attention", communicates: "This needs you now.", use: "The one escalated item that needs action.", avoid: "Routine use; confusing with danger-red.", tokens: ["--agent-attention"] },
    ],
    reach: "Reaches the canonical Pill, StatusDot, InlineAlert, toasts, .agent-input states, .agent-pill. The new families need their tokens added before components can consume them (flagged).",
    demo: "semantic",
  },
  {
    id: "states",
    title: "Interactive states",
    blurb: "Colour behaviour across our real controls for every state — default, hover, pressed, focused, selected, active, disabled, read-only, loading, success, error, destructive. Selected, focused and successful stay meaningfully distinct (not three variants of the same wash).",
    version: "1",
    tokens: [],
    carried: "Hover is the neutral lift-bubble (brand-tinted hover was deliberately removed); focus is the coral ring. Carried forward.",
    roles: [
      { name: "Default → hover → pressed", communicates: "Affordance + feedback.", use: "Neutral hover wash; a brief darker pressed; no universal dark hover.", avoid: "A tinted hover that bleeds on glass.", tokens: ["--agent-border-default"] },
      { name: "Focused", communicates: "Keyboard position.", use: "The coral focus ring on every focusable control.", avoid: "Replacing the ring with a colour fill.", tokens: ["--agent-border-focus"] },
      { name: "Selected vs active", communicates: "Chosen vs current.", use: "Selected = subtle coral tint + mark; active-nav = the coral indicator.", avoid: "Making selected look like focus or success.", tokens: ["--agent-coral-bg-tint"] },
      { name: "Disabled / read-only / loading", communicates: "Unavailable / view-only / working.", use: "Disabled sunken + muted; read-only quiet; loading in-place.", avoid: "Disabled that looks like an error.", tokens: ["--agent-text-disabled"] },
      { name: "Success / error / destructive", communicates: "Result + intent.", use: "Success green morph; error danger; destructive danger-tinted, reserved.", avoid: "Destructive sharing resting coral.", tokens: ["--agent-success", "--agent-danger"] },
    ],
    reach: "Reaches .agent-btn (all variants + states), .agent-input (focus/error/success/warning), rows (hover/selected). Faithful — these consume tokens.",
    demo: "states",
  },
  {
    id: "operational",
    title: "TSP operational semantics",
    blurb: "Every operational status in the product mapped to one semantic role, resolving today's contradictions (three greens for 'complete'; stalled as purple/red/amber; completed as grey vs green; seller-amber colliding with warning; withdrawn grey vs red in one card). Categorical distinctions (party, stage band) are preserved as categorical, not forced into success/warning/error.",
    version: "1",
    tokens: [],
    carried: "The operational-state model from the Future Glass colour lab (drawn from risk.ts, sale-pill, chain status, enquiry triage, reminders) — extended to the full audit and made definitive.",
    roles: [
      { name: "One role per status", communicates: "Consistent meaning.", use: "Equivalent states get equivalent colour everywhere (see the mapping table).", avoid: "The same concept rendered three different colours in three places.", tokens: [] },
      { name: "Categorical ≠ semantic", communicates: "Identity, not state.", use: "Party (buyer/seller) and stage-band use categorical accents.", avoid: "Seller on warning-amber; a stage band reading as success/risk.", tokens: ["--agent-vendor-accent", "--agent-purchaser-accent"] },
    ],
    reach: "This section is the definitive status→role table + the inconsistencies it resolves. Implementation = pointing each helper (Pill tones, lib/utils STATUS_COLORS, chain maps, portal hardcodes) at the mapped token.",
    demo: "operational",
  },
  {
    id: "feedback",
    title: "Feedback & notifications",
    blurb: "The agreed colours in status pills, inline validation, error messages, warning banners, information notices, success confirmations, toasts, notification indicators and destructive confirmations — bordered, never a wash, meaning always backed by an icon + label.",
    version: "1",
    tokens: [],
    roles: [
      { name: "Pills & dots", communicates: "Compact state.", use: "One Pill primitive, tone = semantic role; a dot where no label fits.", avoid: "Pill default/muted hardcoding slate instead of neutral tokens.", tokens: ["--agent-pending"] },
      { name: "Inline validation & alerts", communicates: "Field + block feedback.", use: "Bordered InlineAlert, four kinds, semantic tokens.", avoid: "InlineAlert inventing #2F9E6B / #2563EB instead of the tokens.", tokens: ["--agent-danger", "--agent-warning"] },
      { name: "Toasts & notifications", communicates: "Transient result + attention.", use: "Token icon + accent; attention indicator = attention role.", avoid: "Unread/attention borrowing coral/danger/warning interchangeably.", tokens: ["--agent-attention"] },
    ],
    reach: "Reaches Pill, InlineAlert, AgentToaster, StatusDot. Reconciles the invented hexes back to tokens (flagged in the inconsistencies).",
    demo: "feedback",
  },
  {
    id: "dataviz",
    title: "Data visualisation",
    blurb: "Charts, pipeline stages, progress bars, financial stats and trends. A categorical palette distinct from the semantic set so a chart category never accidentally says success, failure or risk; positive/negative trends use success/danger deliberately; selected/highlighted data is unambiguous.",
    version: "1",
    tokens: ["--agent-cat-1", "--agent-cat-2", "--agent-cat-3", "--agent-cat-4", "--agent-cat-5"],
    roles: [
      { name: "Categorical series", communicates: "Distinct categories.", use: "Stage bands, chart series — the 5 categorical accents.", avoid: "Reusing success-green / danger-red as a category colour.", tokens: ["--agent-cat-1", "--agent-cat-2", "--agent-cat-3"] },
      { name: "Trend / delta", communicates: "Up vs down.", use: "Positive = success, negative = danger, deliberately.", avoid: "Colouring a neutral figure.", tokens: ["--agent-success", "--agent-danger"] },
      { name: "Progress bars", communicates: "Completion.", use: "Coral fill on a sunken track; percent tabular.", avoid: "Semantic colour unless the bar means a state.", tokens: ["--agent-coral-deep"] },
    ],
    reach: "Today stage bands are encoded twice (Tailwind *-400 and raw hex) and don't match; the categorical set gives one source. Implementation target: MilestonePanel / OnwardPurchaseCard / pipeline.",
    demo: "dataviz",
  },
  {
    id: "darkmode",
    title: "Dark mode",
    blurb: "Intentional dark equivalents for every role — not an inversion. Semantic foregrounds are lifted + gently desaturated for comfort on navy; the tints and borders (which today never change in dark) get real dark readings; neutrals keep hierarchy against the slate surfaces.",
    version: "1",
    tokens: [],
    carried: "Dark semantic foregrounds (success #34D399, warning #FBBF24, danger #F87171, info #60A5FA) ship today. The gap is the tints/borders.",
    roles: [
      { name: "Lifted semantic fg", communicates: "Legible state on dark.", use: "The lifted, desaturated dark hues.", avoid: "Reusing the light fg (too dark on navy).", tokens: ["--agent-success", "--agent-danger"] },
      { name: "Real dark tints", communicates: "State surfaces on dark.", use: "Dark-specific *-bg / *-border readings.", avoid: "Inheriting the light tint (invisible/too dark).", tokens: ["--agent-success-bg", "--agent-warning-bg"] },
    ],
    reach: "Reaches the semantic tint tokens once the dark readings are added. The .agent-toast re-declares text colours inline because it portals outside the shell — a known exception.",
    demo: "semantic",
  },
  {
    id: "accessibility",
    title: "Accessibility",
    blurb: "Calculated contrast ratios for the real foreground/background pairs, graded against WCAG 2.2 AA (4.5:1 text, 3:1 large/non-text). Compliance is the floor, not the target. Meaning is never colour-only — always a label, usually an icon.",
    version: "1",
    tokens: [],
    roles: [
      { name: "Text contrast", communicates: "Readability.", use: "Every text role ≥ AA on its surface, both themes.", avoid: "Faint-but-passing muted text as the target.", tokens: ["--agent-text-primary", "--agent-text-secondary"] },
      { name: "Non-text contrast", communicates: "Perceivable controls.", use: "Focus rings, borders, dots ≥ 3:1.", avoid: "Hairline-only state with no second cue.", tokens: ["--agent-border-focus"] },
      { name: "Not colour alone", communicates: "Meaning for everyone.", use: "Icon + label alongside every semantic colour.", avoid: "A bare coloured dot as the only signal.", tokens: [] },
    ],
    reach: "The live contrast report below measures the RENDERED colours (translucent tints composited over their surface). Known failure carried from the audit: white-on-coral ≈2.8:1 → the ink-primary decision fixes it.",
    demo: "accessibility",
  },
];

// ─────────────── the definitive status → semantic mapping ───────────────
// Each row: the real status (and where it lives), its CURRENT colour (from the
// audit), the PROPOSED semantic role, and the note (what it resolves). This is
// the enforceable table a future Design Mode checks real elements against.

export type StatusMapRow = {
  family: string;
  status: string;
  current: string;
  role: string; // semantic role token: ok/warn/err/info/progress/hold/pending/attention/neutral/categorical
  note?: string;
};

export const STATUS_MAP: StatusMapRow[] = [
  // Sale / transaction
  { family: "Sale status", status: "active", current: "green (Tailwind green-500)", role: "ok" },
  { family: "Sale status", status: "on_hold", current: "amber (warning)", role: "hold", note: "Move off warning-amber — a deliberate pause is not a problem." },
  { family: "Sale status", status: "completed", current: "slate/grey (STATUS_COLORS)", role: "ok", note: "Resolve: completed is a success outcome, not grey. Unify with 'exchanged'→success." },
  { family: "Sale status", status: "withdrawn", current: "red (danger)", role: "neutral", note: "A closed outcome, not an error — calm neutral, reason colours the detail." },
  { family: "Sale status", status: "draft", current: "slate/grey", role: "neutral" },
  { family: "Sale outcome", status: "exchanged", current: "success (Handshake)", role: "ok" },
  // Stage status
  { family: "Stage", status: "complete", current: "3 greens (#047857 / #10b981 / token)", role: "ok", note: "Unify the three 'complete' greens onto --agent-success." },
  { family: "Stage", status: "in_progress", current: "coral", role: "progress", note: "Use the progress role; reserve coral for the brand/nav." },
  { family: "Stage", status: "up_next", current: "border-strong + coral date", role: "neutral" },
  { family: "Stage", status: "pending / skipped", current: "muted / border", role: "neutral" },
  // Milestone
  { family: "Milestone", status: "complete", current: "#10b981 (off-token)", role: "ok", note: "Point ms-dot-done at --agent-success." },
  { family: "Milestone", status: "available", current: "#3b82f6 (off-token)", role: "info" },
  { family: "Milestone", status: "locked / not_required", current: "grey / dashed", role: "neutral" },
  { family: "Milestone", status: "ready to exchange", current: "—", role: "progress" },
  // Chain
  { family: "Chain link", status: "claimed_own / your_transaction", current: "brand coral", role: "categorical", note: "Identity, not state — brand accent is fine here." },
  { family: "Chain link", status: "claimed_other", current: "success/emerald", role: "ok" },
  { family: "Chain link", status: "invited", current: "amber OR blue (two maps disagree)", role: "pending", note: "Resolve the amber-vs-blue conflict: invited = pending (awaiting a claim)." },
  { family: "Chain link", status: "bounced / declined", current: "red OR orange (disagree)", role: "err", note: "Both → danger; retire the orange variant." },
  { family: "Chain link", status: "unclaimed", current: "slate", role: "neutral" },
  { family: "Chain withdrawal", status: "WITHDRAWN", current: "grey #525252 AND danger (same card)", role: "neutral", note: "Pick one: withdrawn = neutral (closed), not red, consistently." },
  { family: "Chain withdrawal", status: "REMARKETING / WAITING / BREAK_CHAIN", current: "raw hex (#7c3aed/#0369a1/#b45309)", role: "categorical", note: "Distinct sub-states → categorical accents via tokens, not raw hex." },
  // Tasks / reminders
  { family: "Reminder", status: "escalated", current: "danger", role: "attention", note: "Escalation that needs you = attention (coral-ink), distinct from a failure." },
  { family: "Reminder", status: "overdue", current: "danger/warning", role: "warn" },
  { family: "Reminder", status: "due_today", current: "warning", role: "info" },
  { family: "Reminder", status: "upcoming", current: "muted", role: "neutral" },
  { family: "Task", status: "pending / done / cancelled", current: "no map (urgency-inferred)", role: "neutral", note: "Give the enum an explicit mapping: pending=neutral, done=ok, cancelled=neutral." },
  // Health / risk
  { family: "Health", status: "on_track / low risk", current: "success/info", role: "ok" },
  { family: "Health", status: "at_risk / high", current: "danger", role: "attention", note: "At-risk needs you → attention; reserve danger for actual failure." },
  { family: "Health", status: "watch / medium / slightly_behind", current: "warning", role: "warn" },
  { family: "Health", status: "gone quiet", current: "warning", role: "warn" },
  { family: "Health", status: "stalled", current: "purple #7E22CE / red / amber (3 ways)", role: "warn", note: "Resolve the three colours → one (warn), with an icon to distinguish from 'watch'." },
  { family: "Health", status: "on_hold", current: "warning / suppressed", role: "hold" },
  // Comms / delivery
  { family: "Delivery", status: "delivered", current: "success", role: "ok" },
  { family: "Delivery", status: "sent / queued", current: "info / muted", role: "info" },
  { family: "Delivery", status: "opened / clicked", current: "no colour", role: "info", note: "Engagement states are currently uncoloured — give them the info role." },
  { family: "Delivery", status: "deferred / pending", current: "warning / muted", role: "pending" },
  { family: "Delivery", status: "bounced / blocked / failed / errored", current: "danger", role: "err" },
  // Party
  { family: "Party", status: "buyer / purchaser", current: "info-blue (collides with info)", role: "categorical", note: "Move to the purchaser (pink) categorical accent." },
  { family: "Party", status: "seller / vendor", current: "warning-amber (collides with warning)", role: "categorical", note: "Move to the vendor (indigo) categorical accent." },
  // Attention
  { family: "Attention", status: "needs attention / urgent", current: "coral / danger / warning (mixed)", role: "attention", note: "One canonical attention role (coral-ink), icon-backed." },
  { family: "Attention", status: "unread", current: "no canonical token", role: "info", note: "No distinct 'unread' colour exists — use an info dot + weight, not a new hue." },
];

// ─────────────────────────── rules ───────────────────────────

export const COLOUR_RULES: [string, string][] = [
  ["Ink does the work", "Neutral ink carries primary actions, text and most icons. Colour is the exception that earns attention, not the default."],
  ["Coral is intentional", "Coral is the signature on a short list: the active-nav indicator, focus, the brand mark, and coral-ink links. Never a fill wash, never on every button/link/icon."],
  ["Semantic = consistent meaning", "ok/warn/err/info/progress/hold/pending/attention each mean ONE thing everywhere. Equivalent states get equivalent colour across the whole app."],
  ["Destructive ≠ brand", "Destructive red (--agent-danger) must stay visibly distinct from brand coral; a destructive action is danger-tinted and reserved, never resting coral."],
  ["Attention ≠ danger", "'Needs you' (attention, coral-ink) is distinct from 'failed' (danger, red). Escalations and at-risk use attention; bounces and errors use danger."],
  ["Hold ≠ warning", "A deliberate pause (hold) is calm brown-gold, not warning-amber; it is not a problem to be fixed."],
  ["Categorical ≠ semantic", "Party (buyer/seller) and chart/stage categories use categorical accents, chosen so no category reads as success/warning/risk. Seller is not warning-amber; buyer is not info-blue."],
  ["Colour supports hierarchy", "Hierarchy comes from the neutral ramp + weight + spacing; colour supports it, never compensates for weak composition."],
  ["Never colour alone", "Every semantic colour is backed by a label and usually an icon. A bare coloured dot is never the only signal (WCAG 1.4.1)."],
  ["AA is the floor", "Every text pair ≥ 4.5:1 (3:1 large/non-text), both themes. White-on-coral is prohibited (fails AA) — ink the button, coral-ink the text."],
  ["One source, no raw hex", "Use the tokens. No locally-invented hex (InlineAlert #2F9E6B, Badge #B07A1A), no Tailwind semantic classes (StatusBadge slate/green), no theme-blind raw hex (chain badges, portal confirms)."],
  ["Dark is designed", "Every role has an intentional dark reading — lifted/desaturated fg AND a real dark tint/border — not an inherited light value."],
];

// The audited contradictions this system resolves (surfaced in the workspace).
export const INCONSISTENCIES: [string, string][] = [
  ["Three greens for 'complete'", "--agent-success #1F8A4A vs milestone dot #10b981 vs stage icon #047857 vs Tailwind green-500 → one success token."],
  ["'Completed' is grey", "STATUS_COLORS renders completed slate/grey, but completed/exchanged is success everywhere else → unify on success."],
  ["'Stalled/at-risk' has three colours", "Files filter purple (#7E22CE snoozed) vs FilesAtRisk red vs signals amber → one role (warn/attention) + an icon."],
  ["Chain contradicts itself", "invited = amber vs blue across two maps; declined = red vs orange; withdrawn = grey #525252 vs danger-red in the SAME card."],
  ["Party collides with state", "Seller = warning-amber, buyer = info-blue — identical to warning/info states → move party to categorical accents."],
  ["Raw hex bypasses tokens", "LinkCard badges, portal RespondList/ThingsToConfirm (#0060DF/#065f46/#92400e), milestone dots, map legend — none theme-aware."],
  ["Invented semantic hex", "InlineAlert (#2F9E6B, #2563EB) and Badge (#B07A1A, #2F9E6B) invent hues that don't match the tokens."],
  ["Dark tints never change", "All semantic *-bg/*-border inherit their light value in dark → unreadable; need real dark readings."],
  ["Uncoloured enum values", "OutboundStatus opened/clicked/scheduled, all ChaseTaskStatus values, BuyerRoundStatus have no colour → colour is inferred, not mapped."],
  ["Command Centre is separate", "A disconnected dark Tailwind palette (emerald-300/red-950) — out of scope here, but flagged as a parallel system."],
];

export const COLOUR_MANIFEST_VERSION = "2026-12-07";

export type ColourDecisionStatus = "proposed" | "refine" | "approved";
export type ColourDecisionRecord = { status: ColourDecisionStatus; values: Record<string, string | number>; note?: string; version: string; at: string };

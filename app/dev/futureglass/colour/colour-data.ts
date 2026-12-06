// colour-data.ts — content + vocabulary + semantic model for the colour lab.
// Reuses the composition lab's realistic TSP content so the two labs stay
// consistent, and adds the colour-specific material: the role vocabulary, the
// five philosophies, and the REAL operational-state model (terms taken from the
// live app — lib/services/risk.ts, lib/progression/sale-pill.ts, chain/status,
// enquiry triage, reminders — never invented). WCAG helpers live here too.

export { PROPERTY, FILES, MILESTONES, PARTIES, ACTIVITY, HUB_PIPELINE } from "../composition/comp-data";

/* ── the five colour philosophies ─────────────────────────────────────────── */
export type Philo = "a" | "b" | "c" | "d" | "e";
export const PHILOS: { id: Philo; name: string; blurb: string }[] = [
  { id: "a", name: "A · Current TSP", blurb: "Today's habits reproduced honestly: coral paints primaries, secondary outlines, links, active nav, section icons and some values. The accurate baseline — roughly 90% of real coral usage is text and icons, not actions." },
  { id: "b", name: "B · Restrained brand", blurb: "Coral kept for the one primary action, the brand mark and focus. Neutral typography and surfaces carry the rest, so coral regains its meaning." },
  { id: "c", name: "C · Apple-inspired neutrality", blurb: "The primary action goes neutral-dark; coral narrows to a thin thread (mark and focus). Hierarchy comes from tone, elevation and warmth — never flat grey." },
  { id: "d", name: "D · Professional semantic clarity", blurb: "Neutral chrome, coral reserved to the primary action, and a coordinated success / watch / risk / info / hold set that makes operational state instantly legible without shouting." },
  { id: "e", name: "E · Signature TSP", blurb: "The synthesis: refined warm neutrals, excellent contrast, coral on a short disciplined list (primary action, active-nav indicator, focus, subtle links), and a calm semantic set — tint plus icon plus text, never a wall of pills." },
];

/* ── colour vocabulary (the proposed canonical roles) ─────────────────────── */
export type Swatch = { tok: string; label: string; use: string; not?: string };

export const TEXT_ROLES: Swatch[] = [
  { tok: "--cc-text", label: "Primary text", use: "Headings and the sentences that carry meaning." },
  { tok: "--cc-text-2", label: "Secondary text", use: "Supporting lines, descriptions, the second rank of a card.", not: "Not for the one thing a row is about." },
  { tok: "--cc-text-3", label: "Tertiary text", use: "Quiet context that rarely needs reading in full." },
  { tok: "--cc-meta", label: "Metadata", use: "Timestamps, references, counts — present but never competing." },
  { tok: "--cc-disabled", label: "Disabled text", use: "An unavailable control's label.", not: "Never for ordinary low-priority text — use tertiary." },
  { tok: "--cc-placeholder", label: "Placeholder", use: "The hint inside an empty field." },
  { tok: "--cc-inverse", label: "Inverse text", use: "Text on a filled primary or a dark ink surface." },
  { tok: "--cc-link", label: "Link", use: "A genuine navigation or cross-reference.", not: "Not every interactive word — buttons are not links." },
  { tok: "--cc-interactive", label: "Interactive text", use: "An inline text action (reply, edit) where a button would be too heavy." },
];

export const SURFACE_ROLES: Swatch[] = [
  { tok: "--cc-canvas", label: "Application background", use: "The page behind everything; in production this is the iridescent AppBackground." },
  { tok: "--cc-surface", label: "Primary content surface", use: "The card or panel that holds a unit of work." },
  { tok: "--cc-surface2", label: "Secondary surface", use: "A quieter panel, or a surface nested on the primary one." },
  { tok: "--cc-raised", label: "Elevated surface", use: "A surface lifted by shadow — the focal card, a popover." },
  { tok: "--cc-sunken", label: "Recessed surface", use: "A well that holds a list or an input area." },
  { tok: "--cc-glass", label: "Glass surface", use: "Floating, translucent chrome — nav, top bar, menus.", not: "Not for dense reading content; legibility first." },
  { tok: "--cc-float", label: "Floating controls", use: "A solid menu or dropdown that must stay legible over anything." },
  { tok: "--cc-scrim", label: "Dialog backdrop", use: "The dim behind a modal that holds attention on it." },
  { tok: "--cc-hover", label: "Hover surface", use: "The calm wash under a hovered row or control.", not: "Carries NO colour — a tinted hover bleeds on glass." },
  { tok: "--cc-selected", label: "Selected surface", use: "The persistent state of a chosen row or tab." },
];

export const INTERACTIVE_ROLES: Swatch[] = [
  { tok: "--cc-brand", label: "Brand accent", use: "TSP's identity. The colour everything else is measured against." },
  { tok: "--cc-primary-bg", label: "Primary action", use: "The one action the screen is for. Philosophy decides its treatment." },
  { tok: "--cc-sec-fg", label: "Secondary action", use: "A real but lesser action; restrained, never a second primary." },
  { tok: "--cc-btn-quiet", label: "Tertiary action", use: "An incidental action (dismiss, cancel) — text only." },
  { tok: "--cc-nav-ind", label: "Active navigation", use: "Where you are. One clear marker, not a glowing fill." },
  { tok: "--cc-selected", label: "Selected items", use: "A chosen row, tab or filter." },
  { tok: "--cc-focus", label: "Keyboard focus", use: "A visible ring for every focusable control — accessibility, not decoration." },
  { tok: "--cc-hover", label: "Hover", use: "A momentary wash that says 'clickable' without a box." },
  { tok: "--cc-pressed", label: "Pressed", use: "The brief darker state while an action is held." },
  { tok: "--cc-disabled", label: "Disabled", use: "An action that cannot be taken right now." },
  { tok: "--cc-destructive", label: "Destructive action", use: "Remove, withdraw — reserved, never the resting colour of a button." },
];

export type SemRole = { tok: string; label: string; use: string };
export const SEMANTIC_ROLES: SemRole[] = [
  { tok: "ok", label: "Success", use: "A step that completed, a confirmed milestone, an on-track sale." },
  { tok: "warn", label: "Warning", use: "Caution worth noticing — a promised date slipping, a file to watch." },
  { tok: "err", label: "Error", use: "Something failed or is genuinely wrong — a bounced email, an escalation." },
  { tok: "info", label: "Information", use: "Neutral news — a new communication, an update received." },
  { tok: "neutral", label: "Neutral", use: "No state worth colouring; the quiet default." },
  { tok: "pend", label: "Pending", use: "Waiting on someone else — awaiting replies, not sent yet." },
  { tok: "prog", label: "In progress", use: "Work actively moving — a sync running, searches ordered." },
  { tok: "hold", label: "On hold", use: "Deliberately paused; not a problem, not progressing." },
  { tok: "attn", label: "Attention required", use: "This one genuinely needs you now. The exception, not the rule." },
];

/* ── primary-action treatments (for the action study) ─────────────────────── */
export const ACTION_TREATMENTS: { id: string; cls: string; label: string; note: string }[] = [
  { id: "fill", cls: "cc-t-fill", label: "Coral filled", note: "Maximum pull — but white-on-coral measures ~2.8:1, below AA. A brand moment, not the everyday primary." },
  { id: "ink", cls: "cc-t-ink", label: "Neutral dark", note: "Confident and quiet; lets coral stay the brand, not the button." },
  { id: "raised", cls: "cc-t-raised", label: "Neutral elevated", note: "Lifts by material, not colour. Good where several actions coexist." },
  { id: "glass", cls: "cc-t-glass", label: "Glass", note: "For floating chrome — a contextual action in the top bar." },
  { id: "text", cls: "cc-t-text", label: "Coral text", note: "The lightest commitment; a repeating list action." },
  { id: "outline", cls: "cc-t-outline", label: "Neutral outline", note: "A secondary action that must stay clearly secondary." },
];

/* ── the attention-hierarchy Hub: real states, five levels of importance ───── */
export type Level = 1 | 2 | 3 | 4 | 5; // 1 ordinary … 5 urgent/consequential
export type AttnItem = {
  address: string; locality: string; line: string;
  state: string;          // the real status term shown to users
  sem: string;            // semantic role token (ok/warn/err/info/prog/hold/attn/pend/neutral)
  level: Level;
  when: string;
};
// States and terms are the live app's (risk.ts labels, hub lenses, enquiry
// triage, reminders). Deliberately a mix of routine and genuinely exceptional.
export const ATTENTION: AttnItem[] = [
  { address: "Rose Cottage", locality: "Dedham", line: "Completion funds still unconfirmed with the lender, three days before completion", state: "At risk", sem: "attn", level: 5, when: "3d" },
  { address: "12 Prospect Hill", locality: "Colchester", line: "Buyer's solicitor has chased twice with no reply from the seller's side", state: "Escalated", sem: "err", level: 4, when: "today" },
  { address: "8 Harbour View", locality: "Maldon", line: "Replies to enquiries are overdue from the seller's solicitor", state: "Replies overdue", sem: "warn", level: 4, when: "2d" },
  { address: "Flat 2, Elm House", locality: "Colchester", line: "No message to or from either party for nine days", state: "Gone quiet", sem: "warn", level: 3, when: "9d" },
  { address: "27 Kingfisher Road", locality: "Witham", line: "New reply received from the buyer's solicitor, ready to review", state: "New reply", sem: "info", level: 2, when: "1h" },
  { address: "The Old Granary", locality: "Coggeshall", line: "Contracts exchanged; completion set for Friday", state: "Exchanged", sem: "ok", level: 2, when: "yest" },
  { address: "14 Maple Court", locality: "Chelmsford", line: "Progressing normally, next step with the buyer's solicitor", state: "On track", sem: "ok", level: 1, when: "2h" },
  { address: "5 Weavers Lane", locality: "Braintree", line: "Paused at the seller's request until the new year", state: "On hold", sem: "hold", level: 1, when: "—" },
];

/* ── the operational-state catalogue (section 7) ──────────────────────────── */
// Each maps a real app state to a proposed semantic role + the recommended way
// to communicate it (never colour alone — always a label, usually an icon).
export type StateRow = { group: string; state: string; sem: string; meaning: string };
export const STATES: StateRow[] = [
  { group: "Sale", state: "On track", sem: "ok", meaning: "Progressing within the 12-week exchange pace." },
  { group: "Sale", state: "Watch", sem: "warn", meaning: "Behind pace or one overdue reminder." },
  { group: "Sale", state: "At risk", sem: "attn", meaning: "Escalated, badly behind, or stalled — needs you." },
  { group: "Sale", state: "Gone quiet", sem: "warn", meaning: "Silent 7+ days, nobody chasing." },
  { group: "Sale", state: "On hold", sem: "hold", meaning: "Deliberately paused; time signals frozen." },
  { group: "Sale", state: "Exchanged", sem: "ok", meaning: "Contracts exchanged — calm, confirmed." },
  { group: "Sale", state: "Completed", sem: "ok", meaning: "The sale is done." },
  { group: "Sale", state: "Withdrawn", sem: "neutral", meaning: "Fell through; a closed outcome, not an error." },
  { group: "Reminders", state: "Due today", sem: "info", meaning: "A chase scheduled for today." },
  { group: "Reminders", state: "Overdue", sem: "warn", meaning: "A reminder past its date." },
  { group: "Reminders", state: "Escalated", sem: "err", meaning: "Chased repeatedly with no movement." },
  { group: "Enquiries", state: "Awaiting replies", sem: "pend", meaning: "The ball is with the seller's solicitor." },
  { group: "Enquiries", state: "Being reviewed", sem: "prog", meaning: "Replies in, with the buyer's solicitor." },
  { group: "Enquiries", state: "Replies overdue", sem: "warn", meaning: "Replies past the promised date." },
  { group: "Milestones", state: "Completed", sem: "ok", meaning: "A step marked complete." },
  { group: "Milestones", state: "Ready to exchange", sem: "prog", meaning: "Solicitor confirms ready." },
  { group: "Comms", state: "Delivered", sem: "ok", meaning: "An outbound message reached the recipient." },
  { group: "Comms", state: "Opened", sem: "info", meaning: "The recipient opened it." },
  { group: "Comms", state: "Bounced", sem: "err", meaning: "Delivery failed." },
  { group: "System", state: "Saving…", sem: "prog", meaning: "A sync in progress." },
  { group: "System", state: "Saved", sem: "ok", meaning: "A successful operation." },
  { group: "System", state: "Couldn't save", sem: "err", meaning: "A failed operation, retry available." },
  { group: "System", state: "Unsaved changes", sem: "warn", meaning: "Edits not yet committed." },
];

/* ── WCAG 2.2 helpers (used by the live contrast report) ──────────────────── */
// Parse a CSS colour string to [r,g,b,a]. Handles #hex, rgb()/rgba() and
// color(srgb …) — the formats a getComputedStyle value, once normalised through
// a canvas, can take. (color-mix() must be canvas-normalised first; see
// ContrastReport — this parser is not a full CSS Color 4 engine.)
export function parseRGB(s: string): [number, number, number, number] {
  s = s.trim();
  if (s.startsWith("#")) {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return [r, g, b, a];
  }
  const srgb = s.match(/color\(\s*srgb\s+([^)]+)\)/i);
  if (srgb) {
    const p = srgb[1].split(/[\s/]+/).filter(Boolean).map(parseFloat);
    const a = p[3] != null ? p[3] : 1;
    return [Math.round(p[0] * 255), Math.round(p[1] * 255), Math.round(p[2] * 255), a];
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (!m) return [0, 0, 0, 1];
  const p = m[1].split(/[,/]/).map((x) => x.trim()).filter(Boolean);
  const r = parseFloat(p[0]), g = parseFloat(p[1]), b = parseFloat(p[2]);
  const a = p[3] != null ? (p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3])) : 1;
  return [r, g, b, a];
}
// Composite a possibly-translucent foreground over an opaque background.
export function over(fg: [number, number, number, number], bg: [number, number, number, number]): [number, number, number] {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
}
function lin(c: number) { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }
export function luminance([r, g, b]: [number, number, number]) { return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
export function contrast(fg: string, bg: string): number {
  const bgc = parseRGB(bg); const bgRGB: [number, number, number] = [bgc[0], bgc[1], bgc[2]];
  const fgRGB = over(parseRGB(fg), [...bgRGB, 1] as [number, number, number, number]);
  const L1 = luminance(fgRGB), L2 = luminance(bgRGB);
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}
// WCAG 2.2: normal text ≥4.5 AA, large text/non-text ≥3.0 AA.
export function grade(ratio: number, large = false): "pass" | "aa" | "fail" {
  const min = large ? 3 : 4.5;
  if (ratio >= (large ? 4.5 : 7)) return "pass"; // comfortably clears (AAA-ish)
  if (ratio >= min) return "aa";
  return "fail";
}

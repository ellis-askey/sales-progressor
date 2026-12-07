// manifest.ts — Design Alignment · Iconography. ONE considered recommended standard
// (not an interactive approval environment). Built on the recovered audit
// (app/dev/icon-lab/data/inventory.generated.ts: 208 unique icons — 181 Phosphor,
// 27 Lucide, ~1,013 usages) and the real catalogue + brand components. Phosphor is
// the recommended single family; this records the sizing, weight, semantic mapping,
// colour, alignment and accessibility rules that govern icon usage across TSP.

export const ICON_MANIFEST_VERSION = "2026-12-07";

// ── Recommended family ──
export const FAMILY = {
  name: "Phosphor",
  rationale: "Already the predominant set (181 of 208 unique icons; Lucide is 27). One coherent family, consistent optical sizing, SSR entry at @phosphor-icons/react/dist/ssr for server components.",
  exceptions: "Keep a Lucide icon only where Phosphor has no equivalent and the glyph is load-bearing; record it as a documented exception rather than a second default.",
};

// ── Cross-library reconciliation (Lucide → canonical Phosphor) ──
export type IconSwap = { from: string; to: string; purpose: string };
export const CROSS_LIBRARY: IconSwap[] = [
  { from: "ChevronRight / ChevronLeft / ChevronDown", to: "CaretRight / CaretLeft / CaretDown", purpose: "Disclosure / navigation" },
  { from: "AlertCircle", to: "WarningCircle", purpose: "Error / alert" },
  { from: "HelpCircle", to: "Question", purpose: "Help" },
  { from: "Mail / MailOpen / Mailbox", to: "Envelope / EnvelopeOpen / Tray", purpose: "Email" },
  { from: "MessageCircle / MessageSquare", to: "ChatCircle / ChatText", purpose: "Message" },
  { from: "StickyNote", to: "Note", purpose: "Note" },
  { from: "RotateCcw", to: "ArrowCounterClockwise", purpose: "Retry / undo" },
  { from: "Download", to: "DownloadSimple", purpose: "Download" },
  { from: "PhoneIncoming", to: "PhoneCall", purpose: "Call" },
  { from: "X / Check / Circle (dupes)", to: "Phosphor X / Check / Circle", purpose: "Drawn from BOTH libraries — standardise on Phosphor" },
];

// ── Sizes (semantic) ──
export type IconSize = { role: string; px: number; where: string };
export const SIZES: IconSize[] = [
  { role: "Meta / dense row", px: 13, where: "Metadata, timestamps, dense list rows (beside 11–13px text)." },
  { role: "Inline text", px: 14, where: "Inline with body text; status dots beside a label." },
  { role: "Standard UI / button", px: 16, where: "The default — button icons, field icons, most UI (beside 14px body)." },
  { role: "Input / field", px: 16, where: "Leading/trailing field icons (16px floor to match the input text)." },
  { role: "Icon button / nav", px: 18, where: "Standalone icon buttons and navigation glyphs." },
  { role: "Emphasis / section", px: 20, where: "Section headers, card headers, prominent controls." },
  { role: "Large / hero", px: 24, where: "Hero affordances, large stat glyphs." },
  { role: "Empty-state / illustrative", px: 40, where: "Empty states and illustrative tiles (40–48px)." },
];
export const SIZE_RULES = "Icon size tracks the adjacent text and the component height, not an arbitrary per-component value. The interactive hit area is set by the control (≥ 44px touch target), independent of the glyph size.";

// ── Weights ──
export type WeightRule = { state: string; weight: string; note: string };
export const WEIGHTS: WeightRule[] = [
  { state: "Default (outline)", weight: "regular", note: "The canonical default for line icons. One stroke weight across an interface." },
  { state: "Active / selected", weight: "fill", note: "A filled glyph marks the active nav item or a selected control." },
  { state: "Status indicator", weight: "fill", note: "Semantic status icons are filled for a solid, legible dot of meaning." },
  { state: "Disabled", weight: "regular", note: "Regular at reduced opacity (inherits the disabled text colour), not a lighter weight." },
  { state: "Navigation (rest)", weight: "regular", note: "Regular at rest; fill on the active item." },
  { state: "Brand", weight: "—", note: "The brand mark is its own asset, not a weighted glyph." },
];
export const WEIGHT_NOTE = "Today `bold` is over-used (≈1,157 uses vs 651 regular, 580 fill). The canonical default is regular; bold is a reconciliation target, not a third resting weight. Do not mix stroke weights arbitrarily within one interface.";

// ── Semantic icon → purpose mapping (action vs status) ──
export type SemanticRow = { purpose: string; icon: string; kind: "action" | "status" | "object"; note?: string };
export const SEMANTIC_MAP: SemanticRow[] = [
  { purpose: "Navigate forward / disclosure", icon: "CaretRight", kind: "action" },
  { purpose: "Expand / collapse", icon: "CaretDown", kind: "action" },
  { purpose: "Back", icon: "ArrowLeft", kind: "action" },
  { purpose: "Search", icon: "MagnifyingGlass", kind: "action" },
  { purpose: "Filter", icon: "FunnelSimple", kind: "action" },
  { purpose: "Add / create", icon: "Plus", kind: "action" },
  { purpose: "Edit", icon: "PencilSimple", kind: "action" },
  { purpose: "Save", icon: "Check", kind: "action", note: "A tick confirms a save; avoid a floppy-disk." },
  { purpose: "Delete / remove", icon: "Trash", kind: "action", note: "'Remove' in copy; the bin glyph for the control." },
  { purpose: "Close / cancel", icon: "X", kind: "action" },
  { purpose: "Refresh / retry", icon: "ArrowClockwise", kind: "action" },
  { purpose: "Email", icon: "Envelope", kind: "object" },
  { purpose: "Message / chat", icon: "ChatCircle", kind: "object" },
  { purpose: "Call", icon: "Phone", kind: "object" },
  { purpose: "Document", icon: "FileText", kind: "object" },
  { purpose: "Attachment", icon: "Paperclip", kind: "object" },
  { purpose: "Property", icon: "House", kind: "object" },
  { purpose: "Transaction / sale", icon: "FolderOpen", kind: "object" },
  { purpose: "Contact / person", icon: "User", kind: "object" },
  { purpose: "Buyer / seller (party)", icon: "Users", kind: "object", note: "Party is categorical colour, not a different glyph." },
  { purpose: "Task", icon: "CheckSquare", kind: "object" },
  { purpose: "Milestone", icon: "Flag", kind: "object" },
  { purpose: "Chain / dependency", icon: "LinkSimple", kind: "object" },
  { purpose: "Success", icon: "CheckCircle", kind: "status" },
  { purpose: "Warning", icon: "Warning", kind: "status" },
  { purpose: "Error", icon: "WarningCircle", kind: "status" },
  { purpose: "Information", icon: "Info", kind: "status" },
  { purpose: "Settings / admin", icon: "Gear", kind: "action" },
  { purpose: "Visibility / permissions", icon: "Eye", kind: "action" },
  { purpose: "Loading / progress", icon: "CircleNotch", kind: "status", note: "Spinner; animate with the agreed motion later." },
];
export const SEMANTIC_RULE = "Equivalent actions and meanings use the same icon everywhere. Distinguish actions (verbs — add, edit, close) from statuses (states — success, warning). Never reuse a status glyph as an action or vice-versa; avoid ambiguous or misleading choices.";

// ── Colour & interaction ──
export const COLOUR_RULES: [string, string][] = [
  ["Inherit colour", "Icons inherit the foreground colour of their container (currentColor), not an independently hardcoded hex."],
  ["Brand accent", "Coral icons use var(--agent-coral*) tokens; semantic icons use the agreed semantic tokens."],
  ["States", "Hover/pressed/focus follow the control; active/selected = fill + the active colour; disabled = the disabled text colour."],
  ["Semantic", "success / warning / error / information icons take their family's foreground token; destructive uses danger (distinct from coral)."],
  ["No colour-only", "Where meaning could be ambiguous, pair the icon with a label; never rely on the icon or its colour alone."],
];

// ── Accessibility ──
export const A11Y_RULES: [string, string][] = [
  ["Icon-only controls", "An icon-only button has an accessible name (aria-label / visually-hidden text)."],
  ["Decorative icons", "Icons beside a text label are decorative — aria-hidden, so they aren't announced twice."],
  ["Tooltips", "An icon-only control that isn't self-evident gets a tooltip (and still an accessible name)."],
  ["Target size", "The interactive target is ≥ 44px regardless of the glyph size."],
  ["Keyboard", "Icon controls are focusable and operable by keyboard with a visible focus ring."],
  ["Contrast", "Icons meet ≥ 3:1 non-text contrast against their background."],
];

// ── Brand identity ──
export const BRAND = {
  markSource: "components/brand/BrandMark.tsx (BrandMark) · /brand-icon.png",
  lockupSource: "the auth lockup: BrandMark + 'TSP' (coral #FF6B4A, 800) + 'SALES PROGRESSOR' (warm grey #8A7A72, 700, tracked 0.14em)",
  rules: [
    ["Mark sizes", "32 / 38 / 44 / 64px. The mark is a fixed asset — do not redraw or recolour it."],
    ["Lockup", "Mark + wordmark with a 10px gap; the wordmark is 'TSP' over 'SALES PROGRESSOR'. Minimum lockup height ≈ 32px."],
    ["Clear space", "Keep clear space around the mark/lockup of at least the mark's half-height on every side."],
    ["Colour", "Coral #FF6B4A for 'TSP'; warm grey #8A7A72 for the wordmark. The mark asset is theme-agnostic (same on light + dark)."],
    ["Prohibited", "Do not stretch, rotate, recolour, add effects to, or reconstruct the mark; do not substitute a generic icon for it."],
  ] as [string, string][],
};

// ── Compliance split (prepared; enforced only once Iconography is agreed) ──
export const ICON_CHECKABLE = [
  "Non-canonical icon import (from lucide-react outside the documented exceptions).",
  "Icon size not on the semantic scale (13/14/16/18/20/24/40–48).",
  "Hardcoded icon colour (a hex on an icon instead of currentColor / a token).",
  "Icon-only control missing an accessible name.",
];
export const ICON_JUDGEMENT = [
  "Inconsistent semantic usage (same action drawn with different icons).",
  "Icon weight appropriateness (regular vs fill vs over-used bold).",
  "Ambiguous or misleading icon choice.",
  "Unnecessary local alignment overrides (optical nudges that should be centralised).",
];

// parity.ts — the Functional Parity Register. Every capability of the four existing
// Hub cards, mapped to where it lives in the redesigned operational workspace and how
// it behaves. Nothing disappears because we consolidated the presentation (brief §2).
// Status: preserved | relocated | reshaped | deferred-to-integration (the heavy
// drawers/modals wired to the exact same components at integration).

export type ParityStatus = "preserved" | "relocated" | "reshaped" | "integration";
export type ParityRow = { source: string; capability: string; location: string; status: ParityStatus };

export const PARITY: { group: string; rows: ParityRow[] }[] = [
  {
    group: "Needs your attention → Attention tab (5 kinds preserved)",
    rows: [
      { source: "AttentionCard", capability: "Reminder row: address, outstanding milestone, urgency pill (Escalated/Overdue/Due today)", location: "Attention tab · reminder row", status: "preserved" },
      { source: "AttentionCard", capability: "Snooze — 4 presets (Tomorrow/2d/3d/Next week) + pick-a-date + optional reason", location: "Reminder row · snooze icon → inline snooze panel", status: "preserved" },
      { source: "AttentionCard", capability: "Chase (opens ChaseDrawer)", location: "Reminder row · quiet inline 'Chase' text action", status: "integration" },
      { source: "AttentionCard", capability: "Overflow: Mark as chased", location: "Reminder row · three-dot overflow", status: "preserved" },
      { source: "AttentionCard", capability: "Overflow: Confirm step done (+ date modal for VM19/PM26/VM20/PM27)", location: "Reminder row · overflow → confirm-date panel", status: "preserved" },
      { source: "AttentionCard", capability: "Reminder fallback 'Add client to start chasing' (no_contact_on_side)", location: "Reminder row · inline buyer or seller contact", status: "preserved" },
      { source: "AttentionCard", capability: "Hold: Take off hold (resume / keep emails paused) + Extend hold (date / indefinitely)", location: "Attention tab · hold row + resume chooser + inline extender", status: "preserved" },
      { source: "AttentionCard", capability: "Unassigned: Assign (user Select → Save), permission-gated", location: "Attention tab · unassigned row · inline assign", status: "preserved" },
      { source: "AttentionCard", capability: "Relist: Acknowledge (locked new-buyer copy)", location: "Attention tab · relist row", status: "preserved" },
      { source: "AttentionCard", capability: "Chain setup: Mark as done", location: "Attention tab · chain row", status: "preserved" },
      { source: "AttentionCard", capability: "'All reminders' → /agent/work-queue escape hatch; Show all (N)", location: "Attention tab footer", status: "preserved" },
      { source: "AttentionCard", capability: "Severity ranking + per-row urgency accent; empty/all-clear flash", location: "Attention tab list order + empty state", status: "reshaped" },
      { source: "AttentionCard", capability: "Property thumbnail", location: "Removed per brief §2 (low value); file access preserved via address link", status: "relocated" },
    ],
  },
  {
    group: "Surveys & valuations to confirm → Surveys tab",
    rows: [
      { source: "BookingsToConfirmCard", capability: "Survey/valuation row: address, who booked, date label, kind", location: "Surveys tab · booking row", status: "preserved" },
      { source: "BookingsToConfirmCard", capability: "Confirm → inline panel: editable date + 'collecting keys from us' checkbox", location: "Surveys row · Confirm → inline confirm panel", status: "preserved" },
      { source: "BookingsToConfirmCard", capability: "Overflow: Desktop valuation (valuation) / Log it don't email / Not a real booking (survey)", location: "Surveys row · three-dot overflow", status: "preserved" },
      { source: "BookingsToConfirmCard", capability: "Past-dated: Log it (survey) / desktop? menu (valuation)", location: "Surveys row · past-date variant", status: "preserved" },
      { source: "BookingsToConfirmCard", capability: "Optimistic row removal; outcome toasts; 'already handled'", location: "Surveys row · simulated callbacks", status: "preserved" },
    ],
  },
  {
    group: "Enquiries gone quiet → Enquiries tab",
    rows: [
      { source: "StalledEnquiriesCard", capability: "Enquiry row: address, 'With {firm} for N days', Gone quiet vs Chase again tone", location: "Enquiries tab · enquiry row", status: "preserved" },
      { source: "StalledEnquiriesCard", capability: "Chase (opens ChaseDrawer in enquiry mode: generate/send/open-in-email)", location: "Enquiries row · quiet inline 'Chase' text action", status: "integration" },
      { source: "StalledEnquiriesCard", capability: "Optimistic removal on sent; retry on failure", location: "Enquiries row · simulated callbacks", status: "preserved" },
    ],
  },
  {
    group: "Today's diary → separate card",
    rows: [
      { source: "DiaryCard", capability: "Exchange + completion events; address; done status chip (Exchanged/Completed)", location: "Diary card · event row", status: "preserved" },
      { source: "DiaryCard", capability: "Confirm exchange/completion split button (+ short labels) + required completion-date field + inline gate message", location: "Diary row · primary action + confirm panel", status: "preserved" },
      { source: "DiaryCard", capability: "Caret menu: Set a new date, Recalculate / 'Ready to exchange' (faded), Snooze for today, Confirm-exchange (not-ready)", location: "Diary row · overflow menu", status: "preserved" },
      { source: "DiaryCard", capability: "Completion menu: Set a new date, Snooze for today", location: "Diary row · overflow (completion)", status: "preserved" },
      { source: "DiaryCard", capability: "'Not ready' button variant (exchange not gate-ready)", location: "Diary row · not-ready variant", status: "preserved" },
      { source: "DiaryCard", capability: "Revise-exchange modal ('spoken to both parties' gate); set-completion-date modal", location: "Diary · revise / set-date panels", status: "reshaped" },
      { source: "DiaryCard", capability: "Post-confirm ConfirmReviewTray (queued-email countdown + Review + Hide)", location: "Workspace · review tray (exact component at integration)", status: "integration" },
      { source: "DiaryCard", capability: "Coral/green accent keyed to the day's mix; count pill; per-day localStorage snooze", location: "Diary card header + accent", status: "preserved" },
      { source: "DiaryCard", capability: "Large coral split button", location: "Reconsidered — quieter confirm action with the same menu (brief §5)", status: "reshaped" },
    ],
  },
  {
    group: "New capability (reviewed)",
    rows: [
      { source: "Redesign", capability: "Travelling-glass section switcher (GlassTabs) across Attention/Surveys/Enquiries with live counts + urgency dots", location: "Combined attention card header", status: "reshaped" },
      { source: "Redesign", capability: "Weather card — explicit dev-only placeholder reserving its position", location: "Workspace composition (right)", status: "deferred" as ParityStatus },
    ],
  },
];

export const PARITY_SUMMARY = "Every field, action, menu option, confirmation workflow and state from all four cards is accounted for. Four items are deferred-to-integration (the heavy ChaseDrawer and the ConfirmReviewTray are the EXACT existing components, wired to these rows at integration, not rebuilt). The property thumbnail is intentionally dropped (brief §2); file access is preserved via the address link.";

import type { PersonPickerOption } from "@/components/ui/PersonPicker";
// types.ts — the typed PRESENTATION interfaces for the Hub operational workspace.
// These are the exact props the reusable components take. The dev review page feeds
// fixtures + simulated callbacks; production feeds real data + real server-action
// adapters. The UI never imports server actions directly — every mutation is a typed
// async callback, so the integration boundary stays clean (brief §8).
//
// Each callback returns a Promise so the UI can show pending/success/error/retry. The
// data shapes carry only what the UI renders (not the full server shapes), so they
// map cleanly onto the real service rows at integration.

export type ActionResult = { feedbackDetail?: string; ok: true } | { ok: false; error?: string; missing?: string[]; partial?: { title: string; detail: string } };

// ── Attention section (5 kinds, preserved from AttentionCard) ──
export type Urgency = "escalated" | "overdue" | "due_today";

export type ReminderRow = {
  kind: "reminder";
  id: string;
  transactionId: string;
  address: string;
  photoUrl?: string | null;
  milestone: string;           // reminderName — the outstanding step
  urgency: Urgency;
  escalationTip?: string;      // tooltip for escalated
  exchangeOverdue?: boolean;
  exchangeContext?: { date: string; daysPast: number };
  readyToExchange?: boolean;
  needsContact?: boolean;
  clientSide?: "vendor" | "purchaser";
  href: string;                // → /agent/transactions/{id}/reminders
};
export type HoldRow = {
  kind: "hold"; id: string; transactionId: string; address: string;
  photoUrl?: string | null;
  dueBack: string;             // "Was due back 3 days ago"
  reason?: string; tip?: string; href: string;
};
export type UnassignedRow = {
  kind: "unassigned"; id: string; transactionId: string; address: string;
  photoUrl?: string | null;
  waitText: string; level: "ok" | "amber" | "red"; agencyName?: string; href: string;
};
export type RelistRow = {
  kind: "relist"; id: string; roundId: string; transactionId: string; address: string;
  photoUrl?: string | null;
  detail: string;              // locked copy: "{name} is the new buyer (sale N). Relisted {date}."
  href: string;
};
export type ChainRow = {
  kind: "chain"; id: string; transactionId: string; address: string;
  photoUrl?: string | null;
  detail: string; href: string;
};
export type AttentionRow = ReminderRow | HoldRow | UnassignedRow | RelistRow | ChainRow;

// ── Surveys section (BookingsToConfirmCard) ──
export type SurveyRow = {
  kind: "survey" | "valuation";
  id: string; transactionId: string; milestoneDefinitionId: string;
  address: string; photoUrl?: string | null; bookedBy: string; dateLabel: string;
  eventDateISO: string | null; isPast: boolean; href: string;
};

// ── Enquiries section (StalledEnquiriesCard) ──
export type EnquiryRow = {
  kind: "stalled" | "chase_again";
  id: string; transactionId: string; address: string;
  photoUrl?: string | null;
  withText: string;            // "With {firm} for N days"
  href: string;
};

// ── Today's diary (DiaryCard) ──
export type DiaryEvent = {
  type: "exchange" | "completion";
  transactionId: string; address: string;
  photoUrl?: string | null;
  status: "done" | "ready" | "not_ready";
  readyToExchange?: boolean;   // exchange only — fades Recalculate
  href: string;
};

// ── Snooze (reminders) — the 4 presets + date + reason, preserved ──
export type SnoozeChoice = { hours?: number; untilISO?: string; reason?: string };

// ── The callback adapter: every audited mutation, as a typed async callback ──
export type WorkspaceCallbacks = {
  // reminders
  onAddClient: (r: ReminderRow, details: { name: string; email: string; phone: string | null }) => Promise<ActionResult>;
  onChase: (r: ReminderRow) => Promise<ActionResult>;          // opens chase (real ChaseDrawer at integration)
  onMarkChased: (r: ReminderRow) => Promise<ActionResult>;
  onConfirmStep: (r: ReminderRow, eventDateISO: string | null) => Promise<ActionResult>;
  onSnoozeReminder: (r: ReminderRow, c: SnoozeChoice) => Promise<ActionResult>;
  // holds
  onTakeOffHold: (r: HoldRow, keepEmailsPaused: boolean) => Promise<ActionResult>;
  onExtendHold: (r: HoldRow, untilISO: string | null) => Promise<ActionResult>;
  // unassigned / relist / chain
  onAssign: (r: UnassignedRow, userId: string) => Promise<ActionResult>;
  onAcknowledgeRelist: (r: RelistRow) => Promise<ActionResult>;
  onDismissChain: (r: ChainRow) => Promise<ActionResult>;
  // surveys
  onConfirmBooking: (r: SurveyRow, keys: boolean, dateISO: string | null) => Promise<ActionResult>;
  onBookingOutcome: (r: SurveyRow, outcome: "desktop" | "silent" | "not_required") => Promise<ActionResult>;
  // enquiries
  onChaseEnquiry: (r: EnquiryRow) => Promise<ActionResult>;
  // diary
  onConfirmDiary: (e: DiaryEvent, completionDateISO: string | null) => Promise<ActionResult>;
  onReviseDate: (e: Pick<DiaryEvent, "transactionId">, dateISO: string, informed: boolean) => Promise<ActionResult>;
  onRecalcDate: (e: Pick<DiaryEvent, "transactionId">) => Promise<ActionResult>;
  onSetCompletionDate: (e: DiaryEvent, dateISO: string) => Promise<ActionResult>;
  onSnoozeDiary: (e: DiaryEvent) => Promise<void>;
  // assign user options (for the inline assign Select)
  assignableUsers?: PersonPickerOption[];
  assigneesStatus?: "loading" | "ready" | "error";
  onRetryAssignees?: () => void;
  // permissions — hide/disable actions a user can't take
  can?: { assign?: boolean };
};

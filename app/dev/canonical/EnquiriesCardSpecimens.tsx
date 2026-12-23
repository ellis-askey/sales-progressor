"use client";

import { GlassStyles } from "@/app/dev/futureglass/liquid-glass";
import type { EnquiryHistoryEntry } from "@/lib/services/enquiries";
import { ChatCircleDots, ArrowClockwise, CheckCircle } from "@phosphor-icons/react";
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  EnquiriesTriageList, EnquiryActivity, EnquiryActivityToggle, EnquiryCompactQueue,
  EnquiryQueue, EnquiryQueueNavigation, EnquirySort, EnquirySummary, EnquirySummaryFilters,
  PropertyQueueRows, RowActions, surfaceOutcome, type ChaseOutcome,
} from "@/components/enquiries/EnquiriesTriageList";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import { SolicitorOwnership } from "@/components/enquiries/SolicitorOwnership";
import { EnquiriesLoading } from "@/components/enquiries/EnquiriesLoading";
import { EnquiryEmailPreview } from "@/components/enquiries/EnquiryEmailPreview";
import { AddSolicitorModal } from "@/components/enquiries/AddSolicitorModal";
import { AddFirmModal } from "@/components/solicitors/AddFirmModal";
import { RatioMeter } from "@/components/ui/RatioMeter";
import { SplitButton } from "@/components/ui/SplitButton";
import { PopoverMenuItem } from "@/components/ui/Popover";
import { CompactEmpty, ErrorState } from "@/app/dev/components/align/hub/states";
import { ShellFeedbackIsland, ShellFeedbackProvider, useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { enquiryFixtureHistory, enquiryFixtureRow } from "@/app/dev/enquiries-fg/EnquiriesSpecimen";
import type { OpenEnquiryRow } from "@/lib/services/enquiries";
import type { EnquiryChaseEmail } from "@/app/actions/enquiries";
import type { SolicitorSelection } from "@/components/solicitors/SolicitorPicker";
import { StatePicker } from "./HubCardSpecimens";

function ReviewStates({ label, options, children }: {
  label: string; options: readonly string[]; children: (state: string, reset: () => void) => ReactNode;
}) {
  const [state, setState] = useState(options[0]);
  return <div className="space-y-3">
    <StatePicker label={label} options={options} value={state} onChange={setState} />
    <div className="fge !pb-0 [&_.fge]:!pb-0" key={state}>{children(state, () => setState(options[0]))}</div>
  </div>;
}

export function EnquirySummaryFiltersSpecimen() {
  const [summary, setSummary] = useState<ComponentProps<typeof EnquirySummaryFilters>["summary"]>("all");
  return <div className="fge !pb-0"><EnquirySummaryFilters tiles={{ total: 3, needChecking: 1, awaiting: 1, expected: 0, onHold: 1 }}
    summary={summary} onChange={setSummary} /></div>;
}

export function EnquirySortSpecimen() {
  const [sort, setSort] = useState<ComponentProps<typeof EnquirySort>["sort"]>("attention");
  return <div className="fge !pb-0"><EnquirySort sort={sort} setSort={setSort} /></div>;
}

function QueuePreview({ kind, count }: { kind: "rows" | "navigation" | "card" | "compact"; count: number }) {
  const [selectedId, setSelectedId] = useState("fixture-enquiry-0");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rows = Array.from({ length: count }, (_, index) => enquiryFixtureRow(index))
    .filter(row => row.address.toLowerCase().includes(query.toLowerCase().trim()));
  const selected = rows.find(row => row.transactionId === selectedId) ?? rows[0];
  const index = rows.indexOf(selected);
  const navigation = selected && <EnquiryQueueNavigation selectedIndex={index} count={rows.length}
    previous={rows[index - 1]} next={rows[index + 1]} setSelectedId={setSelectedId} />;
  if (kind === "navigation") return navigation;
  if (kind === "rows") return <PropertyQueueRows className="fge-queue-list" rows={rows} selected={selected} onSelect={setSelectedId} />;
  const compact = <EnquiryCompactQueue rows={rows} selected={selected} navigation={navigation} q={query} queueOpen={open}
    onSearch={setQuery} onOpen={() => setOpen(true)} onClose={() => setOpen(false)}
    onSelect={id => { setSelectedId(id); setOpen(false); }} />;
  if (kind === "compact") return <div className="fge !pb-0" style={{ maxWidth: 390 }}>{compact}</div>;
  return <><EnquiryQueue rows={rows} selected={selected} onSelect={setSelectedId} navigation={navigation} />{compact}</>;
}

export function EnquiryQueueRowsSpecimen() { return <div className="fge !pb-0"><QueuePreview kind="rows" count={6} /></div>; }
export function EnquiryNavigationSpecimen() {
  return <ReviewStates label="Queue navigation states" options={["Multiple properties", "One property"]}>
    {state => <QueuePreview kind="navigation" count={state === "One property" ? 1 : 6} />}
  </ReviewStates>;
}

function solicitorFixture(state: string, index: number): OpenEnquiryRow {
  if (state !== "Both missing") return enquiryFixtureRow(index);
  const empty = { firm: null, handler: null, phone: null, email: null };
  return { ...enquiryFixtureRow(index), vendorSolicitor: null, purchaserSolicitor: null,
    solicitorDetails: { seller: { ...empty }, buyer: { ...empty } } };
}

export function EnquiryContactsSpecimen() {
  return <ReviewStates label="Solicitor ownership states" options={["Seller responsible", "Buyer responsible", "Both missing", "Missing contact", "Fully populated", "Busy"]}>
    {state => <Ownership state={state} />}
  </ReviewStates>;
}

function Ownership({ state }: { state: string }) {
  const [row, setRow] = useState(() => solicitorFixture(state, state === "Buyer responsible" ? 1 : state === "Missing contact" ? 3 : 0));
  const [edit, setEdit] = useState("");
  return <><SolicitorOwnership row={row} busy={state === "Busy"}
    onTransfer={direction => setRow(previous => ({ ...previous, currentlyWith: direction === "to_buyer" ? "buyer_solicitor" : "seller_solicitor", quietDays: 0 }))}
    onEdit={(_, __, title) => setEdit(title)} />
    {edit && <p role="status">{edit}. Fixture contact only.</p>}
  </>;
}

export function EnquiryContactPopoverSpecimen() {
  return <div className="fge !pb-0"><div className="fge-party-contact">
    <ContactInfoPopover label="Seller’s solicitor" name="Morgan Avery" firm="Example Conveyancing" phone="01632 960001" email="seller@example.test" />
  </div></div>;
}

const reviewDate = (days: number) => new Date(Date.UTC(2026, 9, 29 - days, 11));
const emailHistory: EnquiryHistoryEntry[] = [
  { id: "sent", at: reviewDate(0), label: "Chase email sent", by: null, delivery: "automated", kind: "email",
    detail: "To Morgan Avery", tone: "chase", messageId: "fixture-email" },
  // audit 8.4: a mailto handoff is in the timeline but labelled honestly — we opened
  // the draft, we did not confirm delivery.
  { id: "handoff", at: reviewDate(1), label: "Opened in your email", by: "Alex Ward", actorRole: "progressor",
    kind: "email", detail: "To Morgan Avery · delivery unconfirmed", tone: "chase", messageId: "fixture-email" },
  { id: "note", at: reviewDate(3), label: "Update", by: "Alex Ward", actorRole: "progressor", tone: "update",
    detail: "The seller has requested a copy of the building regulations certificate.", messageId: null },
  { id: "call", at: reviewDate(8), label: "Chased by phone", by: "Holly Reed", actorRole: "agent", kind: "phone",
    detail: "To Morgan Avery", tone: "chase", messageId: null },
  { id: "handover", at: reviewDate(29), label: "Replies sent", by: "Alex Ward", actorRole: "progressor",
    kind: "replies_sent", responsibility: "buyer_solicitor", detail: null, tone: "reply", messageId: null },
  { id: "reply", at: reviewDate(32), label: "Some replies sent", by: "Alex Ward", actorRole: "progressor",
    detail: "Two enquiries remain outstanding.", tone: "reply", messageId: null },
  { id: "move", at: reviewDate(35), label: "Responsibility changed", by: null, kind: "correction",
    responsibility: "seller_solicitor", detail: null, tone: "update", messageId: null },
];

export function EnquiryActivitySpecimen() {
  return <ReviewStates label="Enquiry activity states" options={["History", "Long history", "Filtered empty", "Opening event only", "Loading", "Unavailable"]}>
    {state => <Activity state={state} />}
  </ReviewStates>;
}

function reviewHistory(state: string): EnquiryHistoryEntry[] | "loading" | "error" {
  return state === "Loading" ? "loading" : state === "Unavailable" ? "error"
    : state === "Opening event only" || state === "Filtered empty" ? []
    : state === "Long history" ? [...emailHistory, ...Array.from({ length: 40 }, (_, i): EnquiryHistoryEntry => ({
        id: "history-" + i, at: reviewDate(37 + i), by: i % 3 ? "Alex Ward" : null, actorRole: "progressor",
        tone: i % 4 ? "chase" : "update", label: i % 4 ? "Chased" : "Update", messageId: null,
        detail: i % 4 ? "Requested an update on the outstanding replies." :
          "The solicitor has checked the paperwork and requested further details from the managing agent. The outstanding items include the service charge statement, insurance schedule and planned maintenance records.",
      }))] : emailHistory;
}

function Activity({ state }: { state: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [retried, setRetried] = useState(false);
  const row = { ...enquiryFixtureRow(0), openedAt: reviewDate(90), lastMovement: null };
  const history = reviewHistory(retried ? "History" : state);
  return <><GlassStyles /><EnquiryActivity row={row} history={history} initialFilter={state === "Filtered empty" ? "chases" : "all"}
    futureGlass onRetry={() => setRetried(true)} onOpenMessage={setMessage} />
    <EnquiryEmailPreview glass messageId={message} fixture={timelineEmail} onClose={() => setMessage(null)} />
  </>;
}

export function EnquiryActivityToggleSpecimen() {
  const [expanded, setExpanded] = useState(false);
  return <div className="fge !pb-0"><EnquiryActivityToggle futureGlass expanded={expanded} onToggleExpand={() => setExpanded(!expanded)} /></div>;
}

export function EnquirySummaryCardSpecimen() {
  return <ReviewStates label="Enquiries summary states" options={["Populated", "All with sellers", "All with buyers", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => state === "Loading" ? <EnquiriesLoading part="summary" /> : state === "Unavailable"
      ? <div className="fg-surface"><ErrorState onRetry={reset} /></div> : <Summary state={state} />}
  </ReviewStates>;
}

function Summary({ state }: { state: string }) {
  const [summary, onChange] = useState<ComponentProps<typeof EnquirySummary>["summary"]>("all");
  const total = state === "Empty" ? 0 : 4;
  const withSellers = state === "All with sellers" ? total : state === "All with buyers" ? 0 : total / 2;
  return <EnquirySummary tiles={{ total, withSellers, withBuyers: total - withSellers, needChecking: total ? 1 : 0, awaiting: total ? 2 : 0, expected: total ? 1 : 0 }}
    summary={summary} onChange={onChange} />;
}

export function EnquiryQueueCardSpecimen() {
  return <ReviewStates label="Property queue states" options={["Populated", "One property", "Many properties", "Compact picker", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => state === "Loading" ? <EnquiriesLoading part="queue" /> : state === "Unavailable"
      ? <div className="fg-surface"><ErrorState onRetry={reset} /></div> : state === "Empty"
      ? <div className="fg-surface"><CompactEmpty icon={<ChatCircleDots size={20} />} heading="No sales at enquiry stage" text="Sales will appear here when they reach the enquiries stage." /></div>
      : <QueuePreview kind={state === "Compact picker" ? "compact" : "card"} count={state === "One property" ? 1 : state === "Many properties" ? 24 : 6} />}
  </ReviewStates>;
}

export function EnquiryDetailCardSpecimen() {
  return <ReviewStates label="Enquiry detail states" options={["Seller responsible", "Buyer responsible", "Activity expanded", "Long history", "Filtered empty", "Opening event only", "Activity loading", "Activity unavailable", "Expected replies", "Missed expected date", "Partial replies", "Latest update", "On hold", "Not yet raised", "Both missing", "Missing solicitor", "Missing solicitor on phone", "Fully populated", "Action pending", "Action fails", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => state === "Loading" ? <EnquiriesLoading part="detail" /> : state === "Unavailable"
      ? <div className="fg-surface"><ErrorState onRetry={reset} /></div> : <Dossier state={state} />}
  </ReviewStates>;
}

// audit 5.2/8.1/10/2.3: give the new always-on detail lines a fixture that actually
// exercises them — a missed promise, a recorded last movement, a pack clock, an
// outstanding note — without touching the shared live fixture.
function decorateDetail(row: OpenEnquiryRow, state: string): OpenEnquiryRow {
  if (state === "On hold") return { ...row, awaitingPackAt: new Date(Date.now() - 6 * 86400000), outstandingNote: "Management pack outstanding" };
  if (state === "Partial replies") return { ...row, outstandingNote: "Two enquiries outstanding, further to follow" };
  if (state === "Latest update") return { ...row, lastMovement: { note: "Replies sent in full", kind: "replies_sent", occurredAt: new Date(Date.now() - 86400000), byName: "Alex Ward" } };
  if (state === "Missed expected date") return { ...row, status: "snoozed", snoozeKind: "expected", restingReason: "promise",
    attentionBucket: "expected", expectedDate: new Date(Date.now() - 5 * 86400000), restingUntil: new Date(Date.now() - 5 * 86400000) };
  return row;
}

function Dossier({ state }: { state: string }) {
  const index = state === "Buyer responsible" || state === "Latest update" ? 1 : state === "Partial replies" ? 2 : state === "Expected replies" || state === "Missed expected date" || state.startsWith("Missing solicitor") ? 3 : state === "On hold" ? 5 : 0;
  const expanded = state.startsWith("Activity") || ["Long history", "Filtered empty", "Opening event only"].includes(state);
  const [rows, setRows] = useState<OpenEnquiryRow[]>(() => state === "Empty" ? [] : [
    expanded ? { ...enquiryFixtureRow(index), openedAt: reviewDate(90), lastMovement: null } : decorateDetail(solicitorFixture(state, index), state),
  ]);
  const history = expanded ? reviewHistory(state === "Activity loading" ? "Loading" : state === "Activity unavailable" ? "Unavailable" : state) : enquiryFixtureHistory;
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <div style={state === "Missing solicitor on phone" ? { maxWidth: 360 } : undefined}>
    <EnquiriesTriageList futureGlass rows={rows} signedPhotos={{}} preview={{
      dossierOnly: true, history,
      activityPreview: { email: timelineEmail, initialFilter: state === "Filtered empty" ? "chases" : "all", retry: emailHistory },
      initialExpandedId: expanded ? rows[0]?.transactionId : undefined,
      outcome: state === "Action pending" ? "pending" : state === "Action fails" ? "failure" : state === "Not yet raised" ? "blocked" : "success",
      onUpdate: (id, update) => setRows(previous => previous.flatMap(row => {
        if (row.transactionId !== id) return [row];
        if (update.type === "satisfied") return [];
        if (update.type === "expected") return [{ ...row, expectedDate: update.date ? new Date(update.date + "T12:00:00") : null }];
        const { options } = update;
        return [{ ...row, currentlyWith: options.flipsCourtTo ?? row.currentlyWith,
          ...(options.mode === "handover" ? { quietDays: 0, stalled: false, status: "chasing" as const, needsAttention: false, partial: false } : {}),
          ...(options.kind === "partial_replies" ? { partial: true } : {}),
        }];
      })),
    }} />
    </div>
  </ShellFeedbackProvider>;
}

// §1 — the canonical split-button (tone + caret modes). ChaseSplitButton and the
// enquiries action cluster both render this control.
export function EnquirySplitButtonSpecimen() {
  const [log, setLog] = useState("");
  const [open, setOpen] = useState(false);
  return <ReviewStates label="Split button" options={["Coral · menu", "Success · controlled", "Neutral · menu", "Solo", "Disabled"]}>
    {state => {
      if (state === "Solo") return <div className="fge !pb-0"><SplitButton solo tone="coral" label="Chase" onClick={() => setLog("Primary action")} />{log && <p role="status" style={{ marginTop: 8 }}>{log}. Fixture only.</p>}</div>;
      if (state === "Disabled") return <div className="fge !pb-0"><SplitButton disabled tone="coral" label="Chase" onClick={() => {}} menu={() => null} /></div>;
      if (state === "Success · controlled") return <div className="fge !pb-0">
        <SplitButton tone="success" label="Mark satisfied" icon={<CheckCircle size={14} weight="fill" />} onClick={() => setLog("Primary action")} caretExpanded={open} onCaretClick={() => setOpen(o => !o)} />
        <p role="status" style={{ marginTop: 8 }}>Controlled caret toggles a caller-owned menu (open: {String(open)}).{log ? ` ${log}.` : ""}</p>
      </div>;
      const tone = state.startsWith("Coral") ? "coral" : "neutral";
      return <div className="fge !pb-0">
        <SplitButton tone={tone} label={tone === "coral" ? "Chase" : "Update"} onClick={() => setLog("Primary action")}
          menu={(close) => (<>
            <PopoverMenuItem icon={<ArrowClockwise size={15} weight="bold" />} onClick={() => { setLog("Mark chased"); close(); }}>Mark chased</PopoverMenuItem>
            <PopoverMenuItem icon={<CheckCircle size={15} weight="fill" />} onClick={() => { setLog("Mark done"); close(); }}>Mark done</PopoverMenuItem>
          </>)} />
        {log && <p role="status" style={{ marginTop: 8 }}>{log}. Fixture only.</p>}
      </div>;
    }}
  </ReviewStates>;
}

// The enquiry row action cluster (RowActions): primary + Send a chase + Mark as
// chased + overflow (Future Glass), or the canonical SplitButton + icon actions
// (Current). Pending, success, failure and disabled are all reachable here.
export function EnquiryActionClusterSpecimen() {
  return <ReviewStates label="Action cluster" options={["Future Glass · seller", "Future Glass · buyer", "Future Glass · phone", "Current · seller", "Busy"]}>
    {state => <ActionCluster state={state} />}
  </ReviewStates>;
}

function ActionCluster({ state }: { state: string }) {
  const futureGlass = !state.startsWith("Current");
  const row = enquiryFixtureRow(state.includes("buyer") ? 1 : 0);
  const [expanded, setExpanded] = useState(false);
  const [log, setLog] = useState("");
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <div className="fge !pb-0" style={state.endsWith("phone") ? { maxWidth: 300 } : undefined}>
      <RowActions
        futureGlass={futureGlass} saving={false} row={row} busy={state === "Busy"}
        isSeller={row.currentlyWith === "seller_solicitor"} expanded={expanded}
        onToggleExpand={() => setExpanded(e => !e)} onMenuOpenChange={() => {}}
        move={(_, msg) => setLog(msg)} onSatisfy={async () => { setLog("Enquiries satisfied"); return { ok: true }; }} onResolveRaised={async () => { setLog("Enquiries raised confirmed"); return { ok: true }; }}
        onSendChase={() => setLog("Send a chase")} onMarkChased={() => setLog("Marked as chased")}
        onPackHold={(held) => setLog(held ? "On hold, waiting on the pack" : "Loop resumed")}
        onOutstanding={(note) => setLog(`Outstanding: ${note}`)} />
      {log && <p role="status" style={{ marginTop: 8 }}>{log}. Fixture only.</p>}
    </div>
  </ShellFeedbackProvider>;
}

// Chase email preview drawer (glass variant): rendered email, loading and
// unavailable — all demo-safe via the fixture prop (no server read).
const fixtureEmail: EnquiryChaseEmail = {
  subject: "Enquiries chase for 14 Rosemary Gardens",
  recipientName: "Morgan Avery",
  recipientEmail: "seller@example.test",
  html: "<p>Dear Morgan,</p><p>Following up on the outstanding enquiry replies for 14 Rosemary Gardens. Could you let us know when we can expect them?</p><p>Kind regards,<br/>The progression team</p>",
  sentAt: new Date(),
};

const timelineEmail = { email: { ...fixtureEmail, sentAt: reviewDate(0) } };

export function EnquiryEmailPreviewSpecimen() {
  return <ReviewStates label="Chase email preview" options={["Rendered email", "Loading", "Unavailable"]}>
    {state => <EmailPreview state={state} />}
  </ReviewStates>;
}

function EmailPreview({ state }: { state: string }) {
  const [open, setOpen] = useState(false);
  const fixture = useMemo(() => state === "Loading" ? { loading: true } : state === "Unavailable" ? { error: "Couldn't load this email." } : { email: fixtureEmail }, [state]);
  return <div className="fge !pb-0">
    <button type="button" className="hw-quiet" onClick={() => setOpen(true)}>Open email preview</button>
    {open && <EnquiryEmailPreview glass messageId="fixture-email" fixture={fixture} onClose={() => setOpen(false)} />}
  </div>;
}

// Anatomy-matched loading skeleton: full, or one region. Resize below 700px to
// see the single-column + mobile-picker layout; honours reduced motion.
export function EnquiriesLoadingSpecimen() {
  return <ReviewStates label="Loading skeleton" options={["Full", "Summary", "Queue", "Detail"]}>
    {state => state === "Full" ? <EnquiriesLoading /> : <EnquiriesLoading part={state.toLowerCase() as "summary" | "queue" | "detail"} />}
  </ReviewStates>;
}

// The ONE authoritative RatioMeter — including the Enquiries "distribution bar"
// configuration (two-segment coral seller / info buyer). Variants: balanced,
// single-sided, all-one-side, genuine-zero, partial (parts don't fill the whole),
// empty, loading, unavailable. It fills the available width like the real
// distribution bar; toggle the page theme to review light and dark.
export function RatioMeterSpecimen() {
  return <ReviewStates label="Ratio meter" options={["Distribution (balanced)", "Seller majority", "All one side", "Genuine zero", "Partial data", "Empty", "Loading", "Unavailable"]}>
    {state => <Meter state={state} />}
  </ReviewStates>;
}

function Meter({ state }: { state: string }) {
  const parts = useMemo(() => {
    const [sellers, buyers] = state === "Seller majority" ? [7, 1] : state === "All one side" ? [8, 0] : state === "Genuine zero" ? [0, 8] : state === "Partial data" ? [3, 2] : [5, 3];
    return [{ value: sellers, color: "var(--agent-coral)", label: "with sellers" }, { value: buyers, color: "var(--agent-info)", label: "with buyers" }];
  }, [state]);
  const meterState = state === "Empty" ? "empty" : state === "Loading" ? "loading" : state === "Unavailable" ? "unavailable" : state === "Partial data" ? "partial" : "ready";
  // Partial: parts sum to 5 but the whole is 8, so the unfilled remainder shows.
  const total = state === "Partial data" ? 8 : parts[0].value + parts[1].value;
  return <RatioMeter label="Distribution by solicitor side" state={meterState} parts={parts} total={total} />;
}

// Assign a solicitor firm to a transaction side (AddSolicitorModal). Demo-safe via
// fixtureSelection — Add runs validation and confirms without a server write.
const fixtureSolicitorSelection: SolicitorSelection = {
  firmId: "demo-firm", firmName: "Example Conveyancing", contactId: "demo-handler",
  contactName: "Morgan Avery", phone: "01632 960001", email: "seller@example.test",
};

export function AddSolicitorModalSpecimen() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState("");
  return <div className="fge !pb-0">
    <button type="button" className="hw-quiet" onClick={() => { setOpen(true); setLog(""); }}>Add the seller’s solicitor</button>
    {log && <p role="status" style={{ marginTop: 8 }}>{log}</p>}
    {open && <AddSolicitorModal glass transactionId="fixture-enquiry-0" side="vendor" fixtureSelection={fixtureSolicitorSelection}
      onAdded={() => setLog("Solicitor assigned. Fixture only, nothing saved.")} onClose={() => setOpen(false)} />}
  </div>;
}

// Create a new solicitor firm + case handler (AddFirmModal). Demo-safe via the
// demo prop — validation runs and a create is simulated without persisting.
export function AddFirmModalSpecimen() {
  const [open, setOpen] = useState<null | "new" | "handler">(null);
  const [log, setLog] = useState("");
  return <div className="fge !pb-0" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
    <button type="button" className="hw-quiet" onClick={() => { setOpen("new"); setLog(""); }}>Add solicitor firm</button>
    <button type="button" className="hw-quiet" onClick={() => { setOpen("handler"); setLog(""); }}>Add case handler</button>
    {log && <p role="status" style={{ width: "100%" }}>{log}</p>}
    {open && <AddFirmModal demo prefillName={open === "new" ? "Carter & Wells Solicitors" : "Example Conveyancing"} lockFirm={open === "handler"}
      onCreated={(firm) => { setLog(`Created ${firm.name}. Fixture only, nothing saved.`); setOpen(null); }} onClose={() => setOpen(null)} />}
  </div>;
}

// §14 — background refresh + selection recovery. Marking the viewed property
// satisfied removes its row; the real recovery logic auto-advances and the shell
// feedback announces "Enquiries resolved for …". The button fires the quiet
// focus-refresh cue ("Enquiries updated"), which can't run under a preview.
export function EnquiryRefreshRecoverySpecimen() {
  return <ReviewStates label="Enquiries workspace width" options={["Available width", "Tablet", "Phone", "One property"]}>
    {(state) => <RefreshRecovery width={state === "Tablet" ? 620 : state === "Phone" ? 375 : undefined} single={state === "One property"} />}
  </ReviewStates>;
}

function RefreshRecovery({ width, single }: { width?: number; single: boolean }) {
  const initialRows = () => (single ? [1] : [0, 1, 2]).map(enquiryFixtureRow);
  const [rows, setRows] = useState<OpenEnquiryRow[]>(initialRows);
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <div className="fge !pb-0" style={{ width, maxWidth: "100%" }}>
      <RefreshControls onReset={() => setRows(initialRows())} />
      <EnquiriesTriageList futureGlass rows={rows} signedPhotos={{}} preview={{
        history: enquiryFixtureHistory, outcome: "success",
        onUpdate: (id, update) => { if (update.type === "satisfied") setRows(previous => previous.filter(row => row.transactionId !== id)); },
      }} />
    </div>
  </ShellFeedbackProvider>;
}

function RefreshControls({ onReset }: { onReset: () => void }) {
  const feedback = useShellFeedback();
  return <div role="group" aria-label="Refresh demonstration" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
    <button type="button" className="hw-quiet" onClick={() => feedback.notify("Enquiries updated")}>Simulate background refresh</button>
    <button type="button" className="hw-quiet" onClick={onReset}>Reset queue</button>
  </div>;
}

// §15 — partial-success + uncertain-communication feedback. Each button runs the
// real surfaceOutcome mapping through the real shell feedback island.
export function EnquiryPartialSuccessSpecimen() {
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <div className="fge !pb-0"><PartialSuccessControls /></div>
  </ShellFeedbackProvider>;
}

function PartialSuccessControls() {
  const [draft, setDraft] = useState<"failed" | "uncertain" | null>(null);
  const feedback = useShellFeedback();
  const fire = (outcome: ChaseOutcome) => {
    const handle = feedback.publish({ title: "Logging chase", channel: "enquiries" });
    window.setTimeout(() => surfaceOutcome(handle, "Chased by email", outcome), 500);
  };
  return <div role="group" aria-label="Chase outcomes" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
    {(["sent", "logged", "failed", "uncertain"] as ChaseOutcome[]).map(outcome =>
      <button key={outcome} type="button" className="hw-quiet" onClick={() => fire(outcome)} style={{ textTransform: "capitalize" }}>{outcome}</button>)}
    <button type="button" className="hw-quiet" onClick={() => setDraft("failed")}>Failed draft</button>
    <button type="button" className="hw-quiet" onClick={() => setDraft("uncertain")}>Unconfirmed draft</button>
    {draft && <ChaseDrawer chaseTaskId="" transactionId="fixture-enquiry" propertyAddress="12 Cedar Close"
      milestoneName="Enquiries" chaseCount={0} contacts={[{ id: "fixture-solicitor", name: "Morgan Avery", roleType: "solicitor", email: "morgan@example.test" }]}
      preferRole="solicitor" enquiry shellSendFeedback specimen
      specimenDraft={{ html: "<p>Could you let us know when the remaining replies are expected?</p>", outcome: draft }}
      onClose={() => setDraft(null)} onSent={() => setDraft(null)} />}
  </div>;
}

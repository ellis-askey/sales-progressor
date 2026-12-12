"use client";

import { ChatCircleDots } from "@phosphor-icons/react";
import { useState, type ComponentProps, type ReactNode } from "react";
import {
  EnquiriesTriageList, EnquiryActivity, EnquiryActivityToggle, EnquiryCompactQueue,
  EnquiryDistribution, EnquiryQueue, EnquiryQueueNavigation, EnquirySort, EnquirySummary, EnquirySummaryFilters,
  PropertyQueueRows,
} from "@/components/enquiries/EnquiriesTriageList";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import { SolicitorOwnership } from "@/components/enquiries/SolicitorOwnership";
import { EnquiriesLoading } from "@/components/enquiries/EnquiriesLoading";
import { CompactEmpty, ErrorState } from "@/app/dev/components/align/hub/states";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { enquiryFixtureHistory, enquiryFixtureRow } from "@/app/dev/enquiries-fg/EnquiriesSpecimen";
import type { OpenEnquiryRow } from "@/lib/services/enquiries";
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

export function EnquiryDistributionSpecimen() {
  return <ReviewStates label="Solicitor distribution" options={["Balanced", "Seller majority", "All buyers", "All sellers"]}>
    {state => {
      const sellers = state === "All buyers" ? 0 : state === "All sellers" ? 8 : state === "Seller majority" ? 6 : 4;
      return <EnquiryDistribution total={8} withSellers={sellers} withBuyers={8 - sellers} />;
    }}
  </ReviewStates>;
}

export function EnquirySummaryFiltersSpecimen() {
  const [summary, setSummary] = useState<ComponentProps<typeof EnquirySummaryFilters>["summary"]>("all");
  return <div className="fge !pb-0"><EnquirySummaryFilters tiles={{ total: 2, needChecking: 1, awaiting: 1, expected: 0 }}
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

export function EnquiryContactsSpecimen() {
  return <ReviewStates label="Solicitor ownership states" options={["Seller responsible", "Buyer responsible", "Missing contact", "Busy"]}>
    {state => <Ownership state={state} />}
  </ReviewStates>;
}

function Ownership({ state }: { state: string }) {
  const [row, setRow] = useState(() => enquiryFixtureRow(state === "Buyer responsible" ? 1 : state === "Missing contact" ? 3 : 0));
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

const emailHistory = [{
  id: "fixture-sent", at: new Date(), label: "Chase email sent", by: null,
  detail: "To Example Conveyancing", tone: "chase" as const, messageId: "fixture-email",
}, ...enquiryFixtureHistory];

export function EnquiryActivitySpecimen() {
  return <ReviewStates label="Enquiry activity states" options={["History", "Opening event only", "Loading", "Unavailable"]}>
    {state => <Activity state={state} />}
  </ReviewStates>;
}

function Activity({ state }: { state: string }) {
  const [emailOpen, setEmailOpen] = useState(false);
  return <><EnquiryActivity row={enquiryFixtureRow(0)} history={state === "Loading" ? "loading" : state === "Unavailable" ? "error" : state === "Opening event only" ? [] : emailHistory}
    futureGlass onOpenMessage={() => setEmailOpen(true)} />
    {emailOpen && <div role="status">Fixture email to Example Conveyancing. <button type="button" className="hw-quiet" onClick={() => setEmailOpen(false)}>Close preview</button></div>}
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
  return <ReviewStates label="Enquiry detail states" options={["Seller responsible", "Buyer responsible", "Activity expanded", "Activity loading", "Activity unavailable", "Expected replies", "Partial replies", "On hold", "Missing solicitor", "Action pending", "Action fails", "Empty", "Loading", "Unavailable"]}>
    {(state, reset) => state === "Loading" ? <EnquiriesLoading part="detail" /> : state === "Unavailable"
      ? <div className="fg-surface"><ErrorState onRetry={reset} /></div> : <Dossier state={state} />}
  </ReviewStates>;
}

function Dossier({ state }: { state: string }) {
  const index = state === "Buyer responsible" ? 1 : state === "Partial replies" ? 2 : state === "Expected replies" || state === "Missing solicitor" ? 3 : state === "On hold" ? 5 : 0;
  const [rows, setRows] = useState<OpenEnquiryRow[]>(() => state === "Empty" ? [] : [enquiryFixtureRow(index)]);
  const history = state === "Activity loading" ? "loading" : state === "Activity unavailable" ? "error" : enquiryFixtureHistory;
  return <ShellFeedbackProvider>
    <ShellFeedbackIsland />
    <EnquiriesTriageList futureGlass rows={rows} signedPhotos={{}} preview={{
      dossierOnly: true, history,
      initialExpandedId: state.startsWith("Activity") ? rows[0]?.transactionId : undefined,
      outcome: state === "Action pending" ? "pending" : state === "Action fails" ? "failure" : "success",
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
  </ShellFeedbackProvider>;
}

"use client";

import { useState, type ReactNode } from "react";
import { Warning, Clock, Robot, PaperPlaneTilt, MoonStars } from "@phosphor-icons/react";
import { CombinedAttentionCard } from "../hub/CombinedAttentionCard";
import { TodaysDiaryCard } from "../hub/TodaysDiaryCard";
import type { WeatherViewState } from "../hub/weather-types";
import { WeatherColumn } from "../hub/WeatherCard";
import { ATTENTION_EXTRA, DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks } from "../hub/fixtures";
import { WEATHER_BY_ID } from "../hub/weather-fixtures";
import { LowerWorkspace } from "../hub/lower/LowerWorkspace";
import { LOWER_POPULATED } from "../hub/lower/fixtures";
import { CompactEmpty, PositiveEmpty, RowSkeleton } from "../hub/states";
import { SectionCard } from "@/components/reminders/fg/RemindersCards";
import "@/components/reminders/fg/reminders-fg.css";
import { CompletionCollection, CompletionOverview, type CompletionQueue, type CompletionSort } from "@/components/completions/FutureGlassCompletions";
import { TodoReviewsSpecimen } from "@/app/dev/todo-next/TodoSpecimen";
import { SolicitorOwnership } from "@/components/enquiries/SolicitorOwnership";
import { AddSolicitorModal } from "@/components/enquiries/AddSolicitorModal";
import { EnquiriesLoading } from "@/components/enquiries/EnquiriesLoading";
import { UpdatesLoading } from "@/components/comms/UpdatesWorkspace";
import { FilesMapSpecimen } from "./FilesMapSpecimen";
import { ForecastSpecimen } from "./ForecastSpecimen";
import { PipelineSpecimen } from "./PipelineSpecimen";
import { ChainsSpecimen } from "./ChainsSpecimen";
import { FilesListSpecimen } from "./FilesListSpecimen";
import { AutomationCompositionSpecimen, automationCompositionEntries } from "./AutomationSpecimen";
import { EnquiryCompositionSpecimen, TodoCompositionSpecimen, CompletionDetailSpecimen, CompletionJourneySpecimen, CompletionTodaySpecimen, ReminderGroupSpecimen, UpdatesCompositionSpecimen } from "./IndependentSpecimens";
import { recordFor } from "../acceptance-registry";
import "./library.css";

const callbacks = makeSimCallbacks({ mode: "succeed" });
const acceptance = "/dev/components/align/acceptance#component-";
const hubReview = "/dev/components/align/hub/operational-workspace";
const lowerReview = "/dev/components/align/hub/lower-workspace";

type Entry = { id: string; name?: string; render?: () => ReactNode; review?: string };
type Page = { name: string; review: string; entries: Entry[] };

function Weather() {
  const [state, setState] = useState<WeatherViewState>(WEATHER_BY_ID.clear);
  const [postcode, setPostcode] = useState<string | null>("SW1A 1AA");
  return <WeatherColumn state={state} currentPostcode={postcode} onSaveLocation={async next => {
    setPostcode(next);
    setState(next ? { ...WEATHER_BY_ID.clear } : { status: "no-location" });
    return { ok: true };
  }} />;
}

function Overview() {
  const [queue, setQueue] = useState<CompletionQueue>("all");
  return <CompletionOverview tab="active" queue={queue} onQueue={setQueue}
    data={{ today: "2026-12-09", activeCount: 4, activeValue: 184500000, fees: 540000,
      feeLabel: "Expected client fees", completedCount: 14, completedValue: 667500000, averageDays: 81, onTime: 93 }}
    schedule={["2026-12-09", "2026-12-08", "2026-12-14", null].map(completionDateIso => ({ completionDateIso }))} />;
}

const sampleSales = [
  { id: "rowan", propertyAddress: "20 Rowan Place, Testford", purchasePrice: 42500000, photoUrl: "/dev/workspace-lab/house-a.jpg" },
  { id: "clover", propertyAddress: "8 Clover Road, Exampleton", purchasePrice: 69500000, photoUrl: null },
];

function Collection() {
  const [tab, setTab] = useState<"active" | "completed">("active");
  const [query, setQuery] = useState("");
  const [selected, select] = useState<string | null>(null);
  const [sort, setSort] = useState<CompletionSort>("property");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [hasPhoto, setHasPhoto] = useState(false);
  const rows = sampleSales
    .filter(row => (!hasPhoto || !!row.photoUrl) && row.propertyAddress.toLowerCase().includes(query.trim().toLowerCase()))
    .map((row, index) => ({ ...row, exchangedAtIso: "2026-11-19T12:00:00Z",
      completionDateIso: tab === "completed" ? "2026-12-07T12:00:00Z" : "2026-12-" + (14 + index) + "T12:00:00Z",
      people: [] }))
    .sort((a,b) => {
      const difference = sort === "price" ? a.purchasePrice - b.purchasePrice
        : sort === "completion" ? a.completionDateIso.localeCompare(b.completionDateIso)
        : sort === "exchanged" ? a.exchangedAtIso.localeCompare(b.exchangedAtIso)
        : sort === "property" ? a.propertyAddress.localeCompare(b.propertyAddress) : 0;
      return direction === "asc" ? difference : -difference;
    });
  return <CompletionCollection business={false} docked={false} detail={null} tab={tab} onTab={next => { setTab(next); select(null); }} counts={{ active: 2, completed: 2 }}
    query={query} onQuery={setQuery} agencies={[]} agency="" onAgency={() => {}} queueFiltered={false} clearQueue={() => {}}
    filters={[{ key: "photo", label: "With photos", checked: hasPhoto }]} filterCount={hasPhoto ? 1 : 0}
    onFilter={() => setHasPhoto(value => !value)} onClear={() => setHasPhoto(false)}
    sort={sort} direction={direction} onSort={column => {
      if (column === sort) setDirection(value => value === "asc" ? "desc" : "asc");
      else { setSort(column); setDirection("asc"); }
    }} rows={rows} selected={selected} onSelect={select} />;
}

const exampleSolicitor = {
  firmId: "fixture-firm", contactId: "fixture-handler", firmName: "Example Legal",
  contactName: "Taylor Ellis", phone: "01632 960001", email: "taylor@example.test",
};

function EnquirySolicitors() {
  const [currentlyWith, setWith] = useState<"seller_solicitor" | "buyer_solicitor">("seller_solicitor");
  const [editor, setEditor] = useState<"vendor" | "purchaser" | null>(null);
  const [buyerAdded, setBuyerAdded] = useState(false);
  const details = { firm: exampleSolicitor.firmName, handler: exampleSolicitor.contactName,
    phone: exampleSolicitor.phone, email: exampleSolicitor.email };
  return <>
    <SolicitorOwnership busy={false} row={{ currentlyWith, quietDays: 2,
      vendorSolicitor: details.firm, purchaserSolicitor: buyerAdded ? details.firm : "",
      solicitorDetails: { seller: details, buyer: buyerAdded ? details : { firm: null, handler: null, phone: null, email: null } } }}
      onTransfer={direction => setWith(direction === "to_buyer" ? "buyer_solicitor" : "seller_solicitor")}
      onEdit={side => setEditor(side)} />
    {editor && <AddSolicitorModal transactionId="fixture-enquiry" side={editor} glass
      fixtureSelection={exampleSolicitor} onClose={() => setEditor(null)}
      onAdded={() => { if (editor === "purchaser") setBuyerAdded(true); }} />}
  </>;
}

const lower = (id: string, name: string, key: keyof typeof LOWER_POPULATED): Entry => ({
  id, name, review: lowerReview,
  render: () => <LowerWorkspace data={{ forecast: null, wins: null, insight: null, activity: null, pipeline: null, [key]: LOWER_POPULATED[key] }} />,
});

const reminderVariants = [
  { name: "Needs your attention", tone: "danger", Icon: Warning, sub: "Due today or overdue", empty: "You’re all caught up", text: "Nothing needs your attention right now." },
  { name: "Coming up", tone: "warning", Icon: Clock, sub: "Approaching their due date", empty: "Nothing coming up", text: "Upcoming reminders will appear here." },
  { name: "On autopilot", tone: "muted", Icon: Robot, sub: "We’re chasing these for you", empty: "No reminders on autopilot", text: "" },
  { name: "Chased", tone: "neutral", Icon: PaperPlaneTilt, sub: "Waiting on a reply", empty: "No chased reminders", text: "Chased reminders will appear here." },
  { name: "Snoozed", tone: "neutral", Icon: MoonStars, sub: "Deferred for later", empty: "No snoozed reminders", text: "" },
] as const;

function ReminderSection({ index }: { index: number }) {
  const [open, setOpen] = useState(true);
  const [state, setState] = useState("empty");
  const { name, tone, Icon, sub, empty, text } = reminderVariants[index];
  return <>
    <label className="lib-variant">State <select className="agent-input agent-input-sm" value={state} onChange={event => setState(event.target.value)}>
      <option value="empty">Empty</option><option value="loading">Loading</option>
    </select></label>
    <SectionCard title={name} sub={sub} icon={<Icon size={15} weight={index === 0 || index === 2 ? "fill" : "regular"} />} tone={tone} count={0} open={open} onToggle={() => setOpen(value => !value)}>
      {state === "loading" ? <RowSkeleton rows={index === 0 ? 4 : 2} /> : index === 0
        ? <PositiveEmpty heading={empty} text={text} />
        : <CompactEmpty icon={<Icon size={16} />} heading={empty} text={text} />}
    </SectionCard>
  </>;
}

const pages: Page[] = [
  { name:"Hub", review:hubReview, entries:[
    { id:"combined-attention-card", render:()=> <CombinedAttentionCard attention={[...REMINDERS, ...ATTENTION_EXTRA]} surveys={SURVEYS} enquiries={ENQUIRIES} cb={callbacks} /> },
    { id:"todays-diary-card", render:()=> <TodaysDiaryCard events={DIARY} cb={callbacks} dateISO="2026-12-07T09:00:00Z" /> },
    { id:"weather-day-switcher", name:"Weather", render:()=> <Weather /> },
    lower("lw-pipeline","Pipeline","pipeline"), lower("lw-forecast","Exchange forecast","forecast"),
    lower("lw-wins","Wins","wins"), lower("lw-insight","Service split","insight"), lower("lw-activity","Recent activity","activity"),
  ] },
  { name:"Reminders", review:"/dev/reminders-fg", entries:[
    ...reminderVariants.map((variant,index)=>({ id:"reminder-section-card", name:variant.name, render:()=> <ReminderSection index={index} /> })),
    { id:"reminder-file-group",render:()=> <ReminderGroupSpecimen kind="file" /> },
    { id:"reminder-snoozed-group",render:()=> <ReminderGroupSpecimen kind="snoozed" /> },
    { id:"reminder-enquiry-escalation",render:()=> <ReminderGroupSpecimen kind="enquiry" /> },
  ] },
  { name:"Enquiries", review:"/dev/enquiries-fg", entries:[
    { id:"enquiries-summary",render:()=> <EnquiryCompositionSpecimen kind="summary" /> },
    { id:"enquiries-queue",render:()=> <EnquiryCompositionSpecimen kind="queue" /> },
    { id:"enquiries-detail" },
    { id:"enquiries-solicitor-contact",render:()=> <EnquirySolicitors /> },
    { id:"enquiries-activity",render:()=> <EnquiryCompositionSpecimen kind="activity" /> },
    { id:"enquiries-mobile-queue",render:()=> <EnquiryCompositionSpecimen kind="compact" /> },
    { id:"enquiries-loading",render:()=> <EnquiriesLoading /> },
  ] },
  { name:"Completions", review:"/dev/completions-fg", entries:[
    { id:"completions-overview",name:"Completion schedule and performance",render:()=> <Overview /> },
    { id:"completions-collection",name:"Active and completed property collections",render:()=> <Collection /> },
    { id:"completions-detail",render:()=> <CompletionDetailSpecimen /> },
    { id:"completion-journey",render:()=> <CompletionJourneySpecimen /> },
    { id:"completions-today",render:()=> <CompletionTodaySpecimen /> },
  ] },
  { name:"To-Do", review:"/dev/todo-next/preview", entries:[
    { id:"todo-daily-progress",render:()=> <TodoCompositionSpecimen kind="daily" /> },
    { id:"todo-recomposition",render:()=> <TodoCompositionSpecimen kind="collection" /> },
    { id:"todo-upcoming",render:()=> <TodoCompositionSpecimen kind="upcoming" /> },
    { id:"todo-requests",render:()=> <TodoCompositionSpecimen kind="requests" /> },
    { id:"todo-task-editor" },
    { id:"todo-task-history",render:()=> <TodoCompositionSpecimen kind="history" /> },
    { id:"todo-reviews",render:()=> <TodoReviewsSpecimen /> },
  ] },
  { name:"Chains", review:"/agent/chains", entries:[
    { id:"chains-summary",render:()=> <ChainsSpecimen kind="summary" /> },
    { id:"chains-structure",render:()=> <ChainsSpecimen kind="structure" /> },
    { id:"chains-card",render:()=> <ChainsSpecimen kind="card" /> },
    { id:"chains-setup",render:()=> <ChainsSpecimen kind="setup" /> },
    { id:"chains-free",render:()=> <ChainsSpecimen kind="free" /> },
    { id:"chains-check-in",render:()=> <ChainsSpecimen kind="check-in" /> },
    { id:"chains-exchange",render:()=> <ChainsSpecimen kind="exchange" /> },
  ] },
  { name:"Files Map", review:"/agent/transactions", entries:[
    { id:"files-map-overview",render:()=> <FilesMapSpecimen kind="overview" /> },
    { id:"files-map-legend",render:()=> <FilesMapSpecimen kind="legend" /> },
    { id:"files-map-ranking",render:()=> <FilesMapSpecimen kind="ranking" /> },
    { id:"files-map-area",render:()=> <FilesMapSpecimen kind="area" /> },
    { id:"files-map-property",render:()=> <FilesMapSpecimen kind="property" /> },
  ] },
  { name:"Files Forecast", review:"/agent/transactions", entries:[
    { id:"files-forecast-summary",render:()=> <ForecastSpecimen kind="summary" /> },
    { id:"files-forecast-chart",render:()=> <ForecastSpecimen kind="chart" /> },
    { id:"files-forecast-outlook",render:()=> <ForecastSpecimen kind="outlook" /> },
    { id:"files-forecast-properties",render:()=> <ForecastSpecimen kind="properties" /> },
    { id:"files-forecast-empty",render:()=> <ForecastSpecimen kind="empty" /> },
  ] },
  { name:"Files Pipeline", review:"/agent/transactions", entries:[
    { id:"files-pipeline-overview",render:()=> <PipelineSpecimen kind="overview" /> },
    { id:"files-pipeline-stage",render:()=> <PipelineSpecimen kind="stage" /> },
    { id:"files-pipeline-empty",render:()=> <PipelineSpecimen kind="empty" /> },
    { id:"files-pipeline-property",render:()=> <PipelineSpecimen kind="property" /> },
  ] },
  { name:"Files List", review:"/agent/transactions", entries:[
    { id:"files-portfolio-summary",render:()=> <FilesListSpecimen kind="summary" /> },
    { id:"files-property-table",render:()=> <FilesListSpecimen kind="table" /> },
    { id:"files-list-filters",render:()=> <FilesListSpecimen kind="filters" /> },
    { id:"files-list-collection",render:()=> <FilesListSpecimen kind="collection" /> },
  ] },
  { name:"Automated emails", review:"/dev/components/align/review/automated-emails", entries:
    automationCompositionEntries.map(([id, name]) => ({ id, name, render: () => <AutomationCompositionSpecimen kind={id} /> })) },
  { name:"Updates", review:"/dev/components/align/review/updates", entries:[
    { id:"updates-filter-panels",render:()=> <UpdatesCompositionSpecimen kind="filters" /> },
    { id:"updates-applied-filters",render:()=> <UpdatesCompositionSpecimen kind="applied" /> },
    { id:"updates-timeline",render:()=> <UpdatesCompositionSpecimen kind="card" /> },
    { id:"updates-property-context",render:()=> <UpdatesCompositionSpecimen kind="context" /> },
    { id:"updates-property-drawer",render:()=> <UpdatesCompositionSpecimen kind="drawer" /> },
    { id:"updates-workspace-states",name:"Loading composition",render:()=> <UpdatesLoading /> },
  ] },
];

export function CompositionLibrary() {
  return <section className="lib-compositions" id="align-compositions" aria-labelledby="align-compositions-title">
    <h2 className="lib-title" id="align-compositions-title">Application compositions</h2>
    {pages.map(page => <PageCompositions key={page.name} page={page} />)}
  </section>;
}

function PageCompositions({ page }: { page: Page }) {
  const [selected, setSelected] = useState(0);
  const active = page.entries[selected];
  const href = active.review ?? page.review;
  return <section className="lib-group" aria-label={page.name + " compositions"}>
    <h3 className="lib-cat">{page.name}</h3>
    <label className="lib-variant">{page.name} composition <select className="agent-input agent-input-sm" value={selected} onChange={event => setSelected(Number(event.target.value))}>
      {page.entries.map((entry,index)=> <option key={entry.name ?? entry.id} value={index}>{entry.name ?? recordFor(entry.id)?.name ?? entry.id}</option>)}
    </select></label>
    <div className="lib-composition-links">
      <a href={acceptance + active.id}>Acceptance record</a>
      <a href={href}>Open {page.name} review</a>
      {!active.render && <span>Review this composition in its workspace. An independent fixture needs a presentation boundary.</span>}
    </div>
    {active.render && <div key={selected} className="lib-composition-preview">{active.render()}</div>}
  </section>;
}

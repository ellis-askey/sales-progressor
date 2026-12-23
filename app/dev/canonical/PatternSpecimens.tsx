"use client";

import { PARTNER_SORTS } from "@/components/agent/PartnersDirectory";
import { CollectionFilterGroup, CollectionFilterMenu, CollectionSortMenu } from "@/components/ui/CollectionMenus";
import { Checkbox as CollectionCheckbox } from "@/components/ui/Checkbox";
import { FilesPortfolioCardSpecimen } from "./FilesCardSpecimens";
import { ChainSummaryCardSpecimen, ChainStructureExample, ChainsFilterExample, ChainsSearchExample, ChainsTabsExample } from "./ChainsCardSpecimens";

import { FilesSearchExample, FilesTabsExample } from "./FilesCardSpecimens";

import { useState, type ReactNode, type ComponentProps } from "react";
import { SearchField } from "@/components/ui/SearchField";
import { FilterMenu, type FilterSection } from "@/components/transactions/FilterMenu";
import { filesSortOptions, FilesSortMenu, nextFilesSort } from "@/components/transactions/TransactionTable";
import { filesColumns, type FilesTab } from "@/components/transactions/TransactionRowView";
import { FILTER_META, type FilterKey } from "@/components/transactions/segments";
import { EnquirySortSpecimen } from "./EnquiriesCardSpecimens";
import { RemindersSearchSpecimen } from "./RemindersSearchSpecimen";
import { HubAttentionTabsSpecimen, HubReminderPopoverSpecimen } from "./HubAttentionSpecimens";
import { ReminderSideFilter } from "@/components/reminders/fg/RemindersWorkspace";
import { ReminderActiveActions, ReminderBulkActions } from "@/components/reminders/fg/RemindersCards";
import { EnquirySideFilter, RowActions } from "@/components/enquiries/EnquiriesTriageList";
import { GlassStyles } from "@/app/dev/futureglass/liquid-glass";
import { enquiryFixtureRow } from "@/app/dev/enquiries-fg/EnquiriesSpecimen";
import {
  CompletionTabs, CompletionFilterMenu, CompletionSortMenu, CompletionSummaryFilters,
  completionSortFields, type CompletionTab, type CompletionSort,
} from "@/components/completions/FutureGlassCompletions";
import { COMPLETION_FILTERS } from "@/components/completions/CompletionsWorkspace";
import { EnquirySummaryFiltersSpecimen } from "./EnquiriesCardSpecimens";
import { EnquiryActivitySpecimen } from "./EnquiriesCardSpecimens";
import { TodoActivityExample, TodoCollectionsExample, TodoFilterExample, TodoScheduleExample, TodoTabsExample } from "./TodoCardSpecimens";
import { ReminderSnoozeSpecimen } from "./RemindersWorkflowSpecimens";
import { UpdatesEventSpecimen, UpdatesFilterExample, UpdatesGroupingExample, UpdatesSearchExample } from "./UpdatesCardSpecimens";
import { AutomationFilterExample, AutomationRunsExample, AutomationSearchExample, AutomationTabsExample } from "./AutomationCardSpecimens";
import { UpdatesDateDisclosureSpecimen } from "./UpdatesCardSpecimens";
import { StatePicker } from "./HubCardSpecimens";

function Examples({ label, examples }: { label: string; examples: { name: string; content: ReactNode }[] }) {
  const [selected, setSelected] = useState(examples[0].name);
  return <div className="space-y-3">
    <StatePicker label={label} options={examples.map(example => example.name)} value={selected} onChange={setSelected} />
    <div key={selected}>{examples.find(example => example.name === selected)?.content}</div>
  </div>;
}

const filesTabs = [
  { label: "Active", value: "active" },
  { label: "On hold", value: "on_hold" },
  { label: "Completed", value: "completed" },
  { label: "Withdrawn", value: "withdrawn" },
] satisfies { label: string; value: FilesTab }[];

function FilesSortExample() {
  const [tab, setTab] = useState<FilesTab>("active");
  const [sort, setSort] = useState<ReturnType<typeof nextFilesSort>>({ key: "lastActive", direction: "desc" });
  const columns = [...filesColumns(tab, true).filter(column => column !== "handled"), "people" as const];
  return <div className="space-y-3">
    <StatePicker label="Files collection" options={filesTabs.map(option => option.label)}
      value={filesTabs.find(option => option.value === tab)?.label ?? "Active"}
      onChange={label => setTab(filesTabs.find(option => option.label === label)?.value ?? "active")} />
    <FilesSortMenu futureGlass options={filesSortOptions(columns, tab)} sortKey={sort.key} sortDir={sort.direction}
      onSort={key => setSort(previous => nextFilesSort(previous, key))} />
  </div>;
}

function SortMenuStressExample() {
  const [selected, setSelected] = useState("option-0");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const options = Array.from({ length: 20 }, (_, index) => ({
    key: `option-${index}`,
    label: index === 0 ? "Most recent recorded progression activity" : `Additional sort field ${index}`,
    disabled: index === 1,
  }));
  return <CollectionSortMenu options={options} selected={selected} direction={direction} active={selected !== "option-0" || direction !== "desc"}
    onSelect={key => { setDirection(key === selected && direction === "desc" ? "asc" : "desc"); setSelected(key); }} />;
}

function PartnerSortExample() {
  const [selected, setSelected] = useState<(typeof PARTNER_SORTS)[number]["key"]>("name");
  return <CollectionSortMenu options={PARTNER_SORTS} selected={selected} active={selected !== "name"} onSelect={setSelected} />;
}

export function SortPatternSpecimen() {
  return <Examples label="Sort examples by page" examples={[
    { name: "Enquiries", content: <EnquirySortSpecimen /> },
    { name: "All Files", content: <FilesSortExample /> },
    { name: "Completions", content: <CompletionSortExample /> },
    { name: "Partners", content: <PartnerSortExample /> },
    { name: "Long collection", content: <SortMenuStressExample /> },
  ]} />;
}

const sections: FilterSection[] = [
  { title: "Yours", items: [{ key: "mine", ...FILTER_META.mine }] },
  { title: "Needs attention", items: [
    { key: "risk", ...FILTER_META.risk },
    { key: "quiet", ...FILTER_META.quiet },
    { key: "nosolicitor", ...FILTER_META.nosolicitor },
    { key: "stalled", ...FILTER_META.stalled },
  ] },
  { title: "Service", items: [{ key: "selfmanaged", ...FILTER_META.selfmanaged }, { key: "outsourced", ...FILTER_META.outsourced }] },
];
const counts = { mine: 9, risk: 3, quiet: 4, nosolicitor: 0, stalled: 2, selfmanaged: 8, outsourced: 7 };

export function FilesFilterPatternSpecimen() {
  const [selected, setSelected] = useState<Set<FilterKey>>(new Set());
  return <div className="space-y-3">
    <FilterMenu futureGlass sections={sections} counts={counts} selected={selected} onClear={() => setSelected(new Set())}
      onToggle={key => setSelected(previous => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      })} />
  </div>;
}

function EnquirySearchExample() {
  const [query, setQuery] = useState("");
  return <div className="fge-search">
    <SearchField futureGlass value={query} onChange={setQuery} placeholder="Search enquiries" ariaLabel="Search enquiries" />
  </div>;
}

export function SearchPatternSpecimen() {
  return <Examples label="Search examples by page" examples={[
    { name: "Reminders", content: <RemindersSearchSpecimen /> },
    { name: "Enquiries", content: <EnquirySearchExample /> },
    { name: "Completions", content: <CompletionSearchExample /> },
    { name: "To-Do", content: <TodoSearchExample /> },
    { name: "Updates", content: <UpdatesSearchExample /> },
    { name: "Automated emails", content: <AutomationSearchExample /> },
    { name: "All / My Files", content: <FilesSearchExample /> },
    { name: "Chains", content: <ChainsSearchExample /> },
  ]} />;
}


function ReminderSideExample() {
  const [side, setSide] = useState<ComponentProps<typeof ReminderSideFilter>["side"]>("all");
  return <div className="rem"><ReminderSideFilter side={side} setSide={setSide} /></div>;
}

function EnquirySideExample() {
  const [side, setSide] = useState<ComponentProps<typeof EnquirySideFilter>["side"]>("all");
  return <div className="fge !pb-0"><GlassStyles /><EnquirySideFilter side={side} setSide={setSide} /></div>;
}

export function TravellingTabsPatternSpecimen() {
  return <Examples label="Travelling tabs by page" examples={[
    { name: "Hub", content: <HubAttentionTabsSpecimen /> },
    { name: "Hub compact", content: <HubAttentionTabsSpecimen compact triple /> },
    { name: "Reminders", content: <ReminderSideExample /> },
    { name: "Enquiries", content: <EnquirySideExample /> },
    { name: "Completions", content: <CompletionTabsExample /> },
    { name: "To-Do", content: <TodoTabsExample /> },
    { name: "Updates", content: <UpdatesGroupingExample /> },
    { name: "Automated emails", content: <AutomationTabsExample /> },
    { name: "All / My Files", content: <FilesTabsExample /> },
    { name: "Chains", content: <ChainsTabsExample /> },
  ]} />;
}

function ReminderActionsExample({ bulk }: { bulk?: boolean }) {
  const [status, setStatus] = useState("");
  const actions = {
    onSnooze: () => setStatus("Snoozed in the preview."),
    onChase: () => setStatus("Chase selected in the preview."),
    onMarkChased: () => setStatus("Marked as chased in the preview."),
    onComplete: () => setStatus("Completion selected in the preview."),
  };
  return <div className="rem space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      {bulk ? <ReminderBulkActions {...actions} groupSize={3} count={3} /> : <ReminderActiveActions {...actions} />}
    </div>
    {status && <p role="status" className="text-xs">{status}</p>}
  </div>;
}

function EnquiryActionsExample() {
  const [side, setSide] = useState("Seller responsible");
  const [status, setStatus] = useState("");
  const [expanded, setExpanded] = useState(false);
  const index = side === "Buyer responsible" ? 1 : side === "On hold" ? 5 : 0;
  const row = enquiryFixtureRow(index);
  return <div className="fge !pb-0 space-y-3">
    <StatePicker label="Enquiry action context" options={["Seller responsible", "Buyer responsible", "On hold"]}
      value={side} onChange={value => { setSide(value); setStatus(""); setExpanded(false); }} />
    <RowActions key={side} row={row} futureGlass saving={false} busy={false} isSeller={row.currentlyWith === "seller_solicitor"}
      expanded={expanded} onToggleExpand={() => setExpanded(value => !value)} onMenuOpenChange={() => {}}
      move={(_, message) => setStatus(message)} onSatisfy={async () => { setStatus("Marked satisfied in the preview."); return { ok: true }; }} onResolveRaised={async () => { setStatus("Enquiries raised confirmed."); return { ok: true }; }}
      onSendChase={() => setStatus("Send a chase selected in the preview.")} onMarkChased={() => setStatus("Marked as chased in the preview.")}
      onPackHold={held => setStatus(held ? "Waiting on management pack." : "Pack received.")}
      onOutstanding={note => setStatus(`Outstanding: ${note}`)} />
    {status && <p role="status" className="text-xs">{status}</p>}
  </div>;
}

export function ActionMenuPatternSpecimen() {
  return <Examples label="Action menus by page" examples={[
    { name: "Hub", content: <HubReminderPopoverSpecimen /> },
    { name: "Reminders", content: <ReminderActionsExample /> },
    { name: "Reminders bulk", content: <ReminderActionsExample bulk /> },
    { name: "Enquiries", content: <EnquiryActionsExample /> },
  ]} />;
}


function CompletionTabsExample() {
  const [tab, onTab] = useState<CompletionTab>("active");
  return <CompletionTabs tab={tab} onTab={onTab} counts={{ active: 3, completed: 25 }} />;
}

function CompletionSearchExample() {
  const [query, onChange] = useState("");
  return <div className="fgc-search !max-w-none">
    <SearchField value={query} onChange={onChange} placeholder="Search by address" ariaLabel="Search completions" futureGlass />
  </div>;
}

function CompletionSortExample() {
  const [tab, setTab] = useState<CompletionTab>("active");
  const [sort, setSort] = useState<CompletionSort>("completion");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  return <div className="space-y-3">
    <StatePicker label="Completions sort collection" options={["Active", "Completed"]} value={tab === "active" ? "Active" : "Completed"}
      onChange={value => { setTab(value === "Active" ? "active" : "completed"); setSort("completion"); setDirection(value === "Active" ? "asc" : "desc"); }} />
    <CompletionSortMenu sortFields={completionSortFields(tab, "Agency commission")} sort={sort} direction={direction}
      onSort={key => { setDirection(sort === key ? direction === "asc" ? "desc" : "asc" : key === "price" || key === "fee" || (key === "completion" && tab === "completed") ? "desc" : "asc"); setSort(key); }} />
  </div>;
}

function CompletionFilterExample() {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progressor, setProgressor] = useState(false);
  return <div className="space-y-3">
    <StatePicker label="Completions filter audience" options={["Estate agency", "Progressor"]} value={progressor ? "Progressor" : "Estate agency"}
      onChange={value => { setProgressor(value === "Progressor"); setSelected(new Set()); }} />
    <CompletionFilterMenu filters={COMPLETION_FILTERS.filter(filter => progressor || !filter.internalOnly).map(filter => ({ ...filter, checked: selected.has(filter.key) }))}
      filterCount={selected.size} onClear={() => setSelected(new Set())}
      onFilter={key => setSelected(previous => { const next = new Set(previous); if (next.has(key)) next.delete(key); else next.add(key); return next; })} />
  </div>;
}

function FilterMenuStressExample() {
  const [selected, setSelected] = useState(false);
  return <CollectionFilterMenu title="Filter results" count={selected ? 1 : 0} onClear={() => setSelected(false)}>
    <CollectionFilterGroup title="Available filters">
      <CollectionCheckbox checked={selected} onChange={setSelected} label={<span className="fg-files-filter-label"><span>Sales with an overdue progression milestone</span><span>0</span></span>} />
      <CollectionCheckbox checked={false} disabled onChange={() => {}} label="Result count unavailable" />
    </CollectionFilterGroup>
  </CollectionFilterMenu>;
}

export function FilterPatternSpecimen() {
  return <Examples label="Filter menus by page" examples={[
    { name: "All Files", content: <FilesFilterPatternSpecimen /> },
    { name: "Completions", content: <CompletionFilterExample /> },
    { name: "To-Do", content: <TodoFilterExample /> },
    { name: "Updates", content: <UpdatesFilterExample /> },
    { name: "Automated emails", content: <AutomationFilterExample /> },
    { name: "Chains", content: <ChainsFilterExample /> },
    { name: "Count states", content: <FilterMenuStressExample /> },
  ]} />;
}

function CompletionSummaryExample() {
  const [value, onChange] = useState<ComponentProps<typeof CompletionSummaryFilters>["value"]>("all");
  return <CompletionSummaryFilters active={3} today={0} overdue={2} value={value} onChange={onChange} />;
}

export function SummaryFiltersPatternSpecimen() {
  return <Examples label="Summary filters by page" examples={[
    { name: "Enquiries", content: <EnquirySummaryFiltersSpecimen /> },
    { name: "Completions", content: <CompletionSummaryExample /> },
    { name: "All / My Files", content: <FilesPortfolioCardSpecimen /> },
    { name: "Chains", content: <ChainSummaryCardSpecimen /> },
  ]} />;
}


function TodoSearchExample() {
  const [query, onChange] = useState("");
  return <SearchField value={query} onChange={onChange} placeholder="Search tasks" ariaLabel="Search tasks" futureGlass />;
}

export function DateActionPatternSpecimen() {
  return <Examples label="Date actions by workflow" examples={[
    { name: "Reminder snooze", content: <ReminderSnoozeSpecimen /> },
    { name: "Task scheduling", content: <TodoScheduleExample /> },
  ]} />;
}

export function ActivityPatternSpecimen() {
  return <Examples label="Activity timelines by page" examples={[
    { name: "Enquiries", content: <EnquiryActivitySpecimen /> },
    { name: "To-Do", content: <TodoActivityExample /> },
    { name: "Updates", content: <UpdatesEventSpecimen /> },
  ]} />;
}

export function CollectionsPatternSpecimen() {
  return <Examples label="Collection menus by page" examples={[
    { name: "To-Do", content: <TodoCollectionsExample /> },
  ]} />;
}


export function SectionDisclosurePatternSpecimen() {
  return <Examples label="Section disclosure by page" examples={[
    { name: "Updates", content: <UpdatesDateDisclosureSpecimen /> },
    { name: "Automated emails", content: <AutomationRunsExample /> },
    { name: "Chains", content: <ChainStructureExample /> },
  ]} />;
}

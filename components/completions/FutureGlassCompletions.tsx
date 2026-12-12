"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CaretDown, CaretRight, CaretUp, WarningCircle } from "@phosphor-icons/react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import type { SaleIdentityRole } from "@/components/ui/Avatar";
import { CollectionFilterChoice, CollectionFilterGroup, CollectionFilterMenu, CollectionSortMenu } from "@/components/ui/CollectionMenus";
import { SummaryFilters } from "@/components/ui/SummaryFilters";
import { SearchField } from "@/components/ui/SearchField";
import { SelectableList } from "@/components/ui/SelectableList";
import { Checkbox } from "@/components/ui/Checkbox";
import { motion, MotionConfig } from "motion/react";
import { buttonClasses } from "@/components/arc/button/button";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { CompactEmpty, ErrorState } from "@/app/dev/components/align/hub/states";
import { toUKDateStr } from "@/lib/utils";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import "./future-glass.css";

export type CompletionTab = "active" | "completed";
export type CompletionSort = "property" | "price" | "exchanged" | "completion" | "fee";
export type CompletionOverviewData = {
  today: string;
  activeCount: number;
  activeValue: number;
  fees: number;
  feesUnpriced?: number;
  feeLabel: string;
  feeAudience?: "agency" | "business" | "tsp";
  completedCount: number;
  completedValue: number;
  averageDays: number | null;
  onTime: number | null;
};
export type CompletionCollectionRow = {
  id: string;
  propertyAddress: string;
  agencyName?: string | null;
  photoUrl?: string | null;
  purchasePrice: number | null;
  exchangedAtIso: string | null;
  completionDateIso: string | null;
  layoutOrder?: string;
  people: { name: string; image: string | null; role: string; identityRole?: SaleIdentityRole }[];
  status?: { label: string; tone: "overdue" | "today" | "neutral" };
  fee?: React.ReactNode;
};

const whole = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export function completionMoney(pence: number) {
  const rounded = Math.round(pence);
  return (rounded % 100 === 0 ? whole : exact).format(rounded / 100);
}
const days = (value: number) => {
  const n = Math.round(value);
  return n + (n === 1 ? " day" : " days");
};
const percent = (value: number) => Math.round(value) + "%";
const dateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" });
const scheduleFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" });
const date = (iso: string | null) => iso ? dateFormat.format(new Date(iso)) : "Not set";

type QueueFilter = "all" | "today" | "overdue";

export function CompletionSummaryFilters({ active, today, overdue, value, onChange }: {
  active: number; today: number; overdue: number; value: QueueFilter; onChange: (value: QueueFilter) => void;
}) {
  return (
    <SummaryFilters label="Filter active completions" value={value} onChange={onChange} options={[
      { value: "all", label: "All active", count: active },
      { value: "today", label: "Today", count: today },
      { value: "overdue", label: "Overdue", count: overdue, tone: "attention" },
    ]} />
  );
}

export function CompletionSchedule({ data, schedule, tab, queue, onQueue }: {
  queue: QueueFilter;
  onQueue: (value: QueueFilter) => void;
  data: CompletionOverviewData;
  tab: CompletionTab;
  schedule: ReadonlyArray<{ completionDateIso: string | null }>;
}) {
  const calendar = new Map<string, number>();
  let overdue = 0;
  let undated = 0;
  for (const row of schedule) {
    const key = row.completionDateIso ? toUKDateStr(row.completionDateIso) : null;
    if (!key) undated++;
    else if (key < data.today) overdue++;
    else calendar.set(key, (calendar.get(key) ?? 0) + 1);
  }
  const today = calendar.get(data.today) ?? 0;
  const prioritiseOverdue = today === 0 && overdue > 0;
  const upcoming = Array.from(calendar).filter(([key]) => key > data.today).sort(([a], [b]) => a.localeCompare(b));
  return (
      <motion.section layout className="fg-surface fgc-schedule" aria-label="Completion schedule">
        <h2>Completion schedule</h2>
        <div className="fgc-schedule-body">
          <div className="fgc-today" data-tone={prioritiseOverdue ? "overdue" : undefined}>
            {prioritiseOverdue ? <WarningCircle size={21} aria-hidden /> : <CalendarCheck size={21} aria-hidden />}
            <strong><AnimatedNumber value={prioritiseOverdue ? overdue : today} /></strong>
            <span>{prioritiseOverdue ? "Overdue completions" : "Completing today"}</span>
          </div>
          <div className="fgc-dates">
            <h3>Next scheduled</h3>
            {upcoming.length ? <ol>{upcoming.slice(0, 3).map(([key, count]) => (
              <li key={key}><time dateTime={key}>{scheduleFormat.format(new Date(key + "T12:00:00Z"))}</time><AnimatedNumber value={count} aria-label={count + (count === 1 ? " sale" : " sales")} /></li>
            ))}</ol> : <p>No upcoming dates scheduled</p>}
          </div>
        </div>
        <dl className="fgc-book">
          <div><dt>{prioritiseOverdue ? "Completing today" : "Overdue"}</dt><dd data-tone={!prioritiseOverdue && overdue ? "overdue" : undefined}><AnimatedNumber value={prioritiseOverdue ? today : overdue} /></dd></div>
          <div><dt>Date not set</dt><dd><AnimatedNumber value={undated} /></dd></div>
          <div><dt>Active property value</dt><dd><AnimatedNumber value={data.activeValue} format={completionMoney} /></dd></div>
          {data.activeCount > 0 && <div><dt>{data.feeLabel}</dt><dd>{data.feesUnpriced === data.activeCount ? "Rates not available" : <AnimatedNumber value={data.fees} format={completionMoney} />}{!!data.feesUnpriced && data.feesUnpriced < data.activeCount && <small className="fgc-fee-note">{data.feesUnpriced} without a rate</small>}</dd></div>}
        </dl>
        <CompletionSummaryFilters active={data.activeCount} today={today} overdue={overdue} value={tab === "active" ? queue : "all"} onChange={onQueue} />
        {data.feeAudience === "business" && <p className="fgc-scope-note">Schedule and performance cover your authorised portfolio. Filters apply to the collection.</p>}
      </motion.section>
  );
}

export function CompletionPerformance({ data }: { data: CompletionOverviewData }) {
  return (
      <motion.section layout className="fg-surface fgc-performance" aria-label="Completion performance">
        <h2>Completion performance</h2>
        <div className="fgc-result"><strong><AnimatedNumber value={data.completedCount} /></strong><span>Sales completed in the last 30 days</span></div>
        <dl>
          <div><dt>Completed property value</dt><dd><AnimatedNumber value={data.completedValue} format={completionMoney} /></dd></div>
        </dl>
        <h3 className="fgc-performance-period">Last 180 days</h3>
        <dl>
          <div><dt>Average exchange to completion</dt><dd>{data.averageDays == null ? "No matched dates" : <AnimatedNumber value={data.averageDays} format={days} />}</dd></div>
          <div><dt>Completed by the 12-week target</dt><dd>{data.onTime == null ? "No recorded targets" : <AnimatedNumber value={data.onTime} format={percent} />}</dd></div>
        </dl>
      </motion.section>
  );
}

export function CompletionOverview(props: Parameters<typeof CompletionSchedule>[0]) {
  return (
    <MotionConfig reducedMotion="user"><div className="fgc-overview" data-view={props.tab}>
      <CompletionSchedule {...props} />
      <CompletionPerformance data={props.data} />
    </div></MotionConfig>
  );
}

export function CompletionTabs({ tab, onTab, counts }: {
  tab: CompletionTab; onTab: (tab: CompletionTab) => void; counts: { active: number; completed: number };
}) {
  return (
    <GlassTabs options={[{ value: "active", label: <>Active <AnimatedNumber value={counts.active} /></> }, { value: "completed", label: <>Completed <AnimatedNumber value={counts.completed} /></> }]} value={tab} onValueChange={onTab} futureGlass aria-label="Completion view" />
  );
}

export function CompletionFilterMenu({ filters, filterCount, onFilter, onClear }: {
  filters: ReadonlyArray<{ key: string; label: string; checked: boolean }>;
  filterCount: number; onFilter: (key: string) => void; onClear: () => void;
}) {
  return <CollectionFilterMenu title="Filter active sales" count={filterCount} onClear={onClear}>
    <CollectionFilterGroup>{filters.map(filter => <Checkbox key={filter.key} checked={filter.checked}
      label={filter.label} onChange={() => onFilter(filter.key)} />)}</CollectionFilterGroup>
  </CollectionFilterMenu>;
}

export function completionSortFields(tab: CompletionTab, feeLabel: string) {
  const sortFields: [CompletionSort, string][] = [["property", "Property"], ["price", "Agreed price"], ["exchanged", "Exchanged"], ["completion", tab === "active" ? "Completion date" : "Completed"]];
  if (tab === "completed") sortFields.push(["fee", feeLabel]);
  return sortFields;
}

export function CompletionSortMenu({ sortFields, sort, direction, onSort }: {
  sortFields: ReturnType<typeof completionSortFields>; sort: CompletionSort;
  direction: "asc" | "desc"; onSort: (key: CompletionSort) => void;
}) {
  return <CollectionSortMenu options={sortFields.map(([key, label]) => ({ key, label }))}
    selected={sort} direction={direction} active={sort !== "completion" || direction !== (sortFields.some(([key, label]) => key === "completion" && label === "Completed") ? "desc" : "asc")} onSelect={onSort} />;
}

export function CompletionCollection({ tab, onTab, counts, query, onQuery, agencies, agency, onAgency, queueFiltered, clearQueue, filters, filterCount, onFilter, onClear, sort, direction, onSort, rows, selected, onSelect, feeLabel = "Fee" }: {
  tab: CompletionTab;
  onTab: (tab: CompletionTab) => void;
  counts: { active: number; completed: number };
  agencies: [string, string][];
  agency: string;
  onAgency: (agency: string) => void;
  queueFiltered: boolean;
  clearQueue: () => void;
  query: string;
  onQuery: (value: string) => void;
  filters: ReadonlyArray<{ key: string; label: string; checked: boolean }>;
  filterCount: number;
  onFilter: (key: string) => void;
  onClear: () => void;
  sort: CompletionSort;
  direction: "asc" | "desc";
  onSort: (column: CompletionSort) => void;
  rows: CompletionCollectionRow[];
  feeLabel?: string;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const search = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const [compactSearch, setCompactSearch] = useState(false);
  useEffect(() => {
    const field = search.current;
    const controls = toolbar.current;
    if (!field || !controls) return;
    const observer = new ResizeObserver(() => setCompactSearch(field.clientWidth < 165 || controls.clientWidth < 340));
    observer.observe(field);
    observer.observe(controls);
    return () => observer.disconnect();
  }, []);
  const filtered = !!query || filterCount > 0 || !!agency || queueFiltered;
  const sortFields = completionSortFields(tab, feeLabel);
  return (
    <section className="fgc-collection" aria-label="Completion properties">
      <div className="fgc-toolbar" ref={toolbar}>
        <CompletionTabs counts={counts} tab={tab} onTab={onTab} />
        <div className="fgc-tools">
          <div className="fgc-search" ref={search}><SearchField value={query} onChange={onQuery} placeholder={compactSearch ? "Search" : "Search by address"} ariaLabel="Search completions" futureGlass /></div>
          {agencies.length > 1 && (
            <CollectionFilterMenu title="Filter by agency" label={agencies.find(([key]) => key === agency)?.[1] || "All agencies"} active={!!agency}>
              {close => <CollectionFilterGroup>{[["", "All agencies"], ...agencies].map(([key, name]) =>
                <CollectionFilterChoice key={key} selected={key === agency}
                  onSelect={() => { onAgency(key); close(); }}>{name}</CollectionFilterChoice>
              )}</CollectionFilterGroup>}
            </CollectionFilterMenu>
          )}
          {tab === "active" && (
            <CompletionFilterMenu filters={filters} filterCount={filterCount} onFilter={onFilter} onClear={onClear} />
          )}
          <CompletionSortMenu sortFields={sortFields} sort={sort} direction={direction} onSort={onSort} />
        </div>
      </div>
      <span className="sr-only" role="status">{rows.length} {rows.length === 1 ? "sale" : "sales"}, sorted by {sortFields.find(([key]) => key === sort)?.[1]}, {direction === "asc" ? "ascending" : "descending"}</span>
      <div className="fg-surface fgc-properties" role={rows.length ? "table" : undefined} aria-label={rows.length ? "Property collection" : undefined}>
        {rows.length === 0 ? (
          <>
            <CompactEmpty icon={<CalendarCheck size={19} />} heading={filtered ? "No matching sales" : tab === "active" ? "No active completions" : "No completed sales"} text={filtered ? "Change the address or clear your filters." : tab === "active" ? "Sales appear here after exchange." : "Completed sales will appear here."} />
            {filtered && <div className="fgc-reset">{queueFiltered && <button type="button" className="hw-quiet" onClick={clearQueue}>Show all active dates</button>}{agency && <button type="button" className="hw-quiet" onClick={() => onAgency("")}>Clear agency</button>}{query && <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => onQuery("")}>Clear search</button>}{filterCount > 0 && <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={onClear}>Clear filters</button>}</div>}
          </>
        ) : (
          <>
            <div className="fgc-columns" role="row">
              {sortFields.map(([key, label]) => (
                <div role="columnheader" key={key} aria-sort={sort === key ? (direction === "asc" ? "ascending" : "descending") : undefined}>
                  <button type="button" className="fgc-column" data-sorted={sort === key}
                  aria-label={sort === key ? label + ", sorted " + (direction === "asc" ? "ascending" : "descending") : "Sort by " + label}
                  onClick={() => onSort(key)}>{label}<CompletionSortIcon direction={sort === key ? direction : undefined} /></button>
                </div>
              ))}
              {tab === "active" && <span role="columnheader">Status</span>}
            </div>
            <MotionConfig reducedMotion="user"><SelectableList role="rowgroup" selectedKey={selected ?? undefined} className="fgc-list">
              {rows.map((row, index) => (
                <CompletionPropertyRow key={row.id} row={{ ...row, layoutOrder: sort + direction + ":" + index }} completed={tab === "completed"} selected={selected === row.id} onSelect={() => onSelect(row.id)} />
              ))}
            </SelectableList></MotionConfig>
          </>
        )}
      </div>
    </section>
  );
}

function CompletionSortIcon({ direction }: { direction?: "asc" | "desc" }) {
  if (direction === "asc") return <CaretUp size={13} weight="bold" aria-hidden />;
  return <CaretDown size={13} weight={direction ? "bold" : "regular"} aria-hidden />;
}

function CompletionPropertyRow({ row, completed, selected, onSelect }: {
  row: CompletionCollectionRow;
  completed: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const actualDuration = completed && row.exchangedAtIso && row.completionDateIso
    ? Math.round((Date.parse(row.completionDateIso) - Date.parse(row.exchangedAtIso)) / 86_400_000)
    : null;
  const [street, ...locality] = row.propertyAddress.split(",");
  return (
    <motion.div layout="position" layoutDependency={row.layoutOrder} className="fgc-row" role="row" data-selectable-row={row.id} data-selected={selected}>
      <div className="fgc-property" role="cell">
        <button type="button" className="fgc-row-open" data-selectable-trigger aria-label={"Open completion for " + row.propertyAddress} aria-haspopup="dialog" aria-expanded={selected} onClick={onSelect} />
        <PropertyThumb photoUrl={row.photoUrl} size={42} />
        <div><strong>{street}</strong>{locality.length > 0 && <span>{locality.join(",").trim()}</span>}{row.agencyName && <span className="fgc-agency">{row.agencyName}</span>}</div>
        {row.people.length > 0 && <AvatarIdentity people={row.people} size={22} />}
      </div>
      <span className="fgc-value" role="cell"><span>Agreed price</span>{row.purchasePrice == null ? "Not set" : completionMoney(row.purchasePrice)}</span>
      <span className="fgc-value fgc-exchanged" role="cell"><span>Exchanged</span>{date(row.exchangedAtIso)}</span>
      <span className="fgc-value fgc-completion" role="cell"><span>{completed ? "Completed" : "Completion date"}</span>{date(row.completionDateIso)}{actualDuration != null && actualDuration >= 0 && <small>{days(actualDuration)} from exchange</small>}</span>
      <div className="fgc-row-tail" role="cell">{completed ? row.fee : <span data-tone={row.status?.tone}>{row.status?.label}</span>}<CaretRight size={14} aria-hidden /></div>
    </motion.div>
  );
}

export function CompletionJourney({ milestones, durations }: {
  milestones: { label: string; iso?: string | null; state: "achieved" | "scheduled" | "overdue" | "missing" }[];
  durations: (string | null)[];
}) {
  const labels = { achieved: "", scheduled: "Scheduled", overdue: "Overdue", missing: "Date not set" };
  return (
    <section className="fgc-journey" aria-label="Completion timeline">
      <h3>Sale timeline</h3>
      <ol>{milestones.map((milestone, index) => (
        <li key={milestone.label} data-state={milestone.state}>
          <span className="fgc-journey-marker" aria-hidden />
          {milestone.state === "achieved" && <span className="sr-only">Achieved</span>}
          <div><strong>{milestone.label}</strong>{labels[milestone.state] && <span>{labels[milestone.state]}</span>}{durations[index] && <small>{durations[index]}</small>}</div>
          {milestone.iso && <time dateTime={milestone.iso}>{date(milestone.iso)}</time>}
        </li>
      ))}</ol>
    </section>
  );
}

export function CompletionLoading({ part }: { part?: "overview" | "collection" } = {}) {
  const summary = <div className="fg-surface fgc-skeleton fgc-skeleton-summary" />;
  return <div className="fgc-root" aria-busy="true" aria-label="Loading completions">
    {!part && <div className="fgc-overview">{summary}{summary}</div>}
    {part === "overview" && summary}
    {part !== "overview" && <><div className="fgc-skeleton fgc-skeleton-toolbar" /><div className="fg-surface">{Array.from({ length: 5 }, (_, i) => <div className="fgc-skeleton fgc-skeleton-row" key={i} />)}</div></>}
  </div>;
}

export function CompletionError({ retry }: { retry?: () => void }) {
  const router = useRouter();
  return <ErrorState onRetry={retry ?? (() => router.refresh())} />;
}

"use client";

import { Fragment, useLayoutEffect, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCountUp } from "@/lib/hooks/useCountUp";
import { ArrowRight, CheckCircle, CalendarCheck, CalendarBlank, SquaresFour, CaretLeft, CaretRight, Warning } from "@phosphor-icons/react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import type { SaleIdentityRole } from "@/components/ui/Avatar";
import { CollectionFilterChoice, CollectionFilterGroup, CollectionFilterMenu, CollectionSortMenu } from "@/components/ui/CollectionMenus";
import { SummaryFilters } from "@/components/ui/SummaryFilters";
import { SearchField } from "@/components/ui/SearchField";
import { SelectableList } from "@/components/ui/SelectableList";
import { Checkbox } from "@/components/ui/Checkbox";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { SortableHeading } from "@/components/ui/SortableHeading";
import { AnimatePresence, motion, MotionConfig, useIsPresent, useReducedMotion } from "motion/react";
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
  completedValue: number | null;
  completedUnpriced?: number;
  trend?: { start: string; end: string; count: number }[] | null;
  averageDays: number | null;
  avgSampleSize?: number;     // audit 7.1: files behind the average
  onTime: number | null;
  onTimeSampleSize?: number;  // audit 7.1: files behind the 12-week %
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
  // audit 4: exceptions-only readiness (offer expiry / missing solicitor / funds) —
  // null when the row is healthy, so quiet rows stay quiet.
  readiness?: { count: number; first: string; all: string[] } | null;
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

export type CompletionQueue = QueueFilter | "undated" | `date:${string}`;

export function CompletionSummaryFilters({ active, today, overdue, value, onChange }: {
  active: number; today: number; overdue: number; value: QueueFilter | null; onChange: (value: QueueFilter) => void;
}) {
  return (
    <SummaryFilters label="Filter active completions" value={value} onChange={onChange} options={[
      { value: "all", label: "All active", count: active },
      { value: "today", label: "Today", count: today },
      { value: "overdue", label: "Overdue", count: overdue, tone: "attention" },
    ]} />
  );
}

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Europe/London" });
const sales = (n: number) => n + (n === 1 ? " sale" : " sales");

const monthTitle = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const monthAbbr = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

export function CompletionScheduleBoard({ dates, calendar, today, selected, onSelect, undated, overdueOnly, appointments = false }: {
  appointments?: boolean;
  dates: string[];
  calendar: ReadonlyMap<string, number>;
  today: string;
  selected: string | null;
  onSelect: (key: string) => void;
  undated: number;
  overdueOnly: boolean;
}) {
  const board = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const [capacity, setCapacity] = useState(4);
  const [month, setMonth] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = board.current;
    if (!el) return;
    const measure = () => setCapacity(Math.max(1, Math.min(7, Math.floor((el.clientWidth - 14) / 108))));
    measure();
    const content = stage.current!;
    const observer = new ResizeObserver(() => {
      measure();
      setHeight(content.offsetHeight);
    });
    observer.observe(content);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const next = dates.find(key => key > today);
  const pivot = dates.findIndex(key => key >= today);
  const focus = anchor && calendar.has(anchor) ? dates.indexOf(anchor)
    : selected && calendar.has(selected) ? dates.indexOf(selected) : Math.max(0, pivot);
  const start = Math.floor(focus / capacity) * capacity;
  const visible = dates.slice(start, start + capacity);
  const first = month && dates.length ? new Date(month + "-01T12:00:00Z") : null;
  const offset = first ? (first.getUTCDay() + 6) % 7 : 0;
  const length = first ? new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate() : 0;
  const browse = (step: number) => {
    if (first) {
      const target = new Date(first);
      target.setUTCMonth(target.getUTCMonth() + step);
      setMonth(target.toISOString().slice(0, 7));
    } else setAnchor(dates[start + step * capacity]);
  };
  const choose = (key: string) => {
    setAnchor(key);
    if (month) setMonth(key.slice(0, 7));
    onSelect(key);
  };
  // Keep the selected group in view when the summary or the account changes.
  const target = overdueOnly && dates[0] < today ? dates[0] : selected;
  const hasSelection = !!target && calendar.has(target);
  const hasDates = dates.length > 0;
  useEffect(() => {
    if (!hasDates) { setMonth(null); setAnchor(null); }
    else if (target && hasSelection) {
      setAnchor(target);
      setMonth(current => current ? target.slice(0, 7) : null);
    }
  }, [target, hasSelection, hasDates]);

  const dayButton = (key: string, i: number) => {
    const n = calendar.get(key)!;
    const dt = new Date(key);
    const diff = Math.round((Date.parse(key) - Date.parse(today)) / 86400000);
    const status = diff < 0 ? days(-diff) + " overdue" : diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : "Upcoming";
    const active = selected === key;
    return <button type="button" key={key} className={month ? "fgc-month-day" : "fgc-tile"}
      style={{ animationDelay: (month ? 0 : i * motionTokens.stagger.item) + "s" }}
      data-when={diff < 0 ? "late" : diff === 0 ? "now" : "next"}
      aria-label={date(key) + ", " + (appointments ? n + (n === 1 ? " call" : " calls") : sales(n)) + ", " + status}
      aria-current={diff === 0 ? "date" : undefined} aria-pressed={active} onClick={() => choose(key)}>
      {month ? <>{dt.getUTCDate()}<strong>{n}</strong></> : <>
        <span>{weekday.format(dt)}</span>
        <time dateTime={key}>{dt.getUTCDate()} <span>{monthAbbr.format(dt)}{key.slice(0,4) !== today.slice(0,4) && " ’" + key.slice(2,4)}</span></time>
        <span><AnimatedNumber value={n} /> {appointments ? (n === 1 ? "call" : "calls") : (n === 1 ? "sale" : "sales")}</span>
        <strong>{status}</strong>
      </>}
    </button>;
  };
  const paged = dates.length > capacity;
  const toggleLabel = first ? "Show scheduled dates" : "Show full calendar";
  return <div className="fgc-board fg-surface-inset" ref={board} role="group" aria-label={appointments ? "Appointment calendar" : "Completion planner"}>
    <div className="fgc-board-head">
      <strong aria-live="polite">{first ? monthTitle.format(first) : "Scheduled dates"}
        {!first && paged && <small>{start + 1}–{start + visible.length} of {dates.length}</small>}
      </strong>
      {(first || paged) && <>
        <button type="button" className="agent-icon-btn agent-icon-btn-md" aria-label={first ? "Previous month" : appointments ? "Earlier appointments" : "Earlier completion dates"}
          disabled={!first && !start} onClick={() => browse(-1)}><CaretLeft size={16} /></button>
        <button type="button" className="agent-icon-btn agent-icon-btn-md" aria-label={first ? "Next month" : appointments ? "Later appointments" : "Later completion dates"}
          disabled={!first && start + capacity >= dates.length} onClick={() => browse(1)}><CaretRight size={16} /></button>
      </>}
      {!!dates.length && <button type="button" key="toggle" className="agent-icon-btn agent-icon-btn-md" title={toggleLabel} aria-label={toggleLabel}
        onClick={() => setMonth(month ? null : (selected && visible.includes(selected) ? selected : visible[0]).slice(0, 7))}>
        {month ? <SquaresFour size={18} /> : <CalendarBlank size={18} />}
      </button>}
    </div>
    <motion.div initial={false} animate={{ height }} transition={reduced ? {duration:0} : motionTokens.spring.smooth} className="fgc-board-window">
    <div className="fgc-board-stage" ref={stage}>
      {!first && <div className="fgc-tiles">
        {visible.map(dayButton)}
        {!dates.length && <p>{appointments ? "No calls scheduled" : undated ? "No completion dates set yet" : "No active sales"}</p>}
      </div>}
      {first && <div className="fgc-month-grid" key={month}>
        {["Mo","Tu","We","Th","Fr","Sa","Su"].map(label => <small key={label}>{label}</small>)}
        {Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => {
          const day = i - offset + 1;
          if (day < 1 || day > length) return <span key={i} />;
          const key = month + "-" + String(day).padStart(2, "0");
          return calendar.has(key) ? dayButton(key, i) : <span key={key} aria-current={key === today ? "date" : undefined}>{day}</span>;
        })}
      </div>}
    </div>
    </motion.div>
    {!!dates.length && <div className="fgc-board-foot">
      {next ? <button type="button" onClick={() => choose(next)}>Next scheduled
        <strong>{scheduleFormat.format(new Date(next))}{next.slice(0,4) !== today.slice(0,4) && " " + next.slice(0,4)}</strong><CaretRight size={13} />
      </button> : <span>No upcoming dates scheduled</span>}
    </div>}
  </div>;
}

export function CompletionSchedule({ data, schedule, tab, queue, onQueue }: {
  queue: CompletionQueue;
  onQueue: (value: CompletionQueue) => void;
  data: CompletionOverviewData;
  tab: CompletionTab;
  schedule: ReadonlyArray<{ completionDateIso: string | null; purchasePrice?: number | null }>;
}) {
  const calendar = new Map<string, number>();
  let overdue = 0;
  let undated = 0;
  for (const row of schedule) {
    const key = row.completionDateIso ? toUKDateStr(row.completionDateIso) : null;
    if (!key) { undated++; continue; }
    if (key < data.today) overdue++;
    calendar.set(key, (calendar.get(key) ?? 0) + 1);
  }
  const today = calendar.get(data.today) ?? 0;
  const dates = Array.from(calendar.keys()).sort();
  const unpriced = schedule.filter(row => row.purchasePrice === null).length;
  const selected = tab === "active" ? queue : null;
  const specific = selected?.startsWith("date:") ? selected.slice(5) : null;
  const choose = (key: string) => onQueue(key === specific || (key === data.today && selected === "today")
    ? "all" : key === data.today ? "today" : `date:${key}`);
  return (
    <section className="fg-surface fgc-schedule" aria-label="Completion schedule">
      <header><h2>Completion schedule</h2><time dateTime={data.today}>{scheduleFormat.format(new Date(data.today))}</time></header>
      <div className="fgc-plan-foot">
        <CompletionSummaryFilters active={data.activeCount} today={today} overdue={overdue}
          value={selected === "all" || selected === "today" || selected === "overdue" ? selected : null}
          onChange={onQueue} />
        <CompletionScheduleBoard dates={dates} calendar={calendar} today={data.today} undated={undated} overdueOnly={selected === "overdue"}
          selected={selected === "today" ? data.today : specific} onSelect={choose} />
        {(specific || selected === "undated") && <button type="button" className="hw-quiet fgc-clear-date" onClick={() => onQueue("all")}>
          {specific ? date(specific) : "Date not set"} · {sales(specific ? calendar.get(specific) ?? 0 : undated)} · Clear filter
        </button>}
        <div className="fgc-finances">
          <div>Active property value<strong>{unpriced && unpriced === data.activeCount ? "Prices not available" : <AnimatedNumber value={data.activeValue} format={completionMoney} />}</strong>
            {unpriced > 0 && unpriced < data.activeCount && <span>{unpriced} without a price</span>}</div>
          {data.activeCount > 0 && <div>{data.feeLabel}<strong>{data.feesUnpriced === data.activeCount ? "Rates not available" : <AnimatedNumber value={data.fees} format={completionMoney} />}</strong>
            {!!data.feesUnpriced && data.feesUnpriced < data.activeCount && <span>{data.feesUnpriced} without a rate</span>}</div>}
        </div>
        {!!undated && selected !== "undated" && <button type="button" className="hw-quiet fgc-undated" onClick={() => onQueue("undated")}>
          {sales(undated)} without a completion date <CaretRight size={13} aria-hidden />
        </button>}
        {data.feeAudience === "business" && <p className="fgc-scope-note">Schedule and performance cover your authorised portfolio. Filters apply to the collection.</p>}
      </div>
    </section>
  );
}

const trendDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });
// 7.2: whole calendar days, not timestamps — users think in dates, and the buckets
// are non-overlapping, so a date belongs to exactly one period.
const trendTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });

export function GraduatedGauge({ value, label }: { value: number; label: string }) {
  const reduced = useReducedMotion();
  const amount = useCountUp(value, { duration: reduced ? 0 : 600 });
  return <div className="fgc-gauge" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
    <svg viewBox="0 0 300 154" fill="none" aria-hidden>
      {Array.from({length: 100}, (_, i) => (
        <path key={i} d={i % 10 === 0 || i === 99 ? "M150 9V34" : "M150 9V27"}
          transform={`rotate(${(i + .5) * 1.8 - 90} 150 150)`}
          stroke={i + .5 <= amount ? "var(--finish)" : "var(--track)"}
          strokeWidth="2.5" strokeLinecap="round" />
      ))}
      <g transform={`rotate(${amount * 1.8 - 90} 150 150)`}>
        <path d="M146 1 H154 L150 7 Z" fill="currentColor" />
      </g>
    </svg>
    <div aria-hidden><strong>{percent(amount)}</strong><span>{label}</span></div>
  </div>;
}

function CompletionTrend({ trend, count }: { trend: CompletionOverviewData["trend"]; count: number }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  if (!count) return <p className="fgc-no-history">No sales completed in the last 30 days.</p>;
  if (!trend?.length || trend.reduce((sum, bucket) => sum + bucket.count, 0) !== count)
    return <p className="fgc-no-history">Completion history is unavailable for this period.</p>;
  const max = Math.max(...trend.map(bucket => bucket.count));
  const index = hover ?? choice ?? trend.length - 1;
  const current = trend[index] ?? trend[trend.length - 1];
  return <div className="fgc-trend">
    <div className="fgc-bars" role="group" aria-label="Completions by five-day period" onMouseLeave={() => setHover(null)}>
      {trend.map((bucket, i) => {
        const from = new Date(bucket.start);
        const range = trendTime.format(from) + " – " + trendTime.format(new Date(bucket.end));
        return <button type="button" key={i} aria-label={range + ", " + sales(bucket.count)}
          aria-pressed={choice === i} data-highlight={index === i} title={range}
          onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
          onClick={() => { setChoice(i); setHover(null); }}
          onKeyDown={event => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
            event.preventDefault();
            const next = event.key === "ArrowRight" ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling;
            if (next instanceof HTMLButtonElement) next.focus();
          }}>
          <span><strong>{bucket.count}</strong><i style={{height: bucket.count / max * 75 + "%"}} /></span>
          <time dateTime={bucket.start}>{trendDate.format(from).replace(" ", "\n")}</time>
        </button>;
      })}
    </div>
    <div role="status">{trendDate.format(new Date(current.start))} – {trendDate.format(new Date(current.end))} · <strong>{sales(current.count)}</strong></div>
  </div>;
}

export function CompletionPerformance({ data }: { data: CompletionOverviewData }) {
  const [view, setView] = useState<"target" | "trend">("target");
  const recent = data.completedCount > 0;
  const unpriced = data.completedUnpriced ?? 0;
  const empty = !recent && data.onTime == null && data.averageDays == null;
  return <section className="fg-surface-celebration fgc-performance" data-empty={empty} aria-label="Completion performance">
    <header><h2>Completion performance</h2><span>Last 30 days</span></header>
    <div className="fgc-achievement">
      {recent ? <>
        {data.completedValue == null ? <strong>Value hidden</strong> : unpriced === data.completedCount
          ? <strong>Prices not recorded</strong>
          : <AnimatedNumber className="fgc-money" animateOnMount value={data.completedValue} format={completionMoney} />}
        <span>Completed property value{data.completedValue != null && unpriced > 0 && unpriced < data.completedCount && " · " + unpriced + " without a price"}</span>
        <div><CheckCircle weight="fill" size={18} aria-hidden /><AnimatedNumber animateOnMount value={data.completedCount} />
          {data.completedCount === 1 ? "sale completed" : "sales completed"}</div>
      </> : <strong>No sales completed in the last 30 days</strong>}
    </div>
    <div className="fgc-insight">
      <div className="fgc-view-head">
        <span>{view === "target" ? "Last 180 days" : "Last 30 days"}</span>
        <GlassTabs size="sm" aria-label="Completion analysis" className="fgc-analysis-tabs"
          options={[{value:"target", label:"Target"}, {value:"trend", label:"Trend"}]}
          value={view} onValueChange={setView} />
      </div>
      <div className="fgc-visual">
        <div aria-hidden={view !== "target"} inert={view !== "target"}>
          {data.onTime == null ? <p className="fgc-no-history">No recorded 12-week targets in the last 180 days.</p> : <>
            <GraduatedGauge value={data.onTime} label="Completed within 12 weeks" />
            <div className="fgc-breakdown">
              <span><AnimatedNumber value={data.onTime} format={percent} /> within target</span>
              <span><AnimatedNumber value={100 - data.onTime} format={percent} /> beyond target</span>
            </div>
            {/* 7.1: a percentage without its sample size can mislead (100% of 1 vs 96% of 125). */}
            {data.onTimeSampleSize != null && <p className="fgc-sample" style={{ fontSize: 11, color: "var(--agent-text-muted)", textAlign: "center", marginTop: 4 }}>{Math.round(data.onTime / 100 * data.onTimeSampleSize)} of {data.onTimeSampleSize} within 12 weeks</p>}
          </>}
        </div>
        <div aria-hidden={view !== "trend"} inert={view !== "trend"}>
          <CompletionTrend trend={data.trend} count={data.completedCount} />
        </div>
      </div>
    </div>
    <div className="fgc-duration">
      <span>Average exchange to completion · Last 180 days</span>
      {data.averageDays == null ? <p>No matched dates</p> : <div>
        <span>Exchange</span>
        <ArrowRight size={16} aria-hidden />
        <strong>{data.averageDays === 0 ? "Same day" : <AnimatedNumber animateOnMount value={data.averageDays} format={days} />}</strong>
        <ArrowRight size={16} aria-hidden />
        <span>Completion</span>
      </div>}
      {data.averageDays != null && data.avgSampleSize != null && <span className="fgc-sample" style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>across {data.avgSampleSize} {data.avgSampleSize === 1 ? "sale" : "sales"}</span>}
    </div>
  </section>;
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
  sortFields.push(["fee", feeLabel]);
  return sortFields;
}

export function CompletionSortMenu({ sortFields, sort, direction, onSort }: {
  sortFields: ReturnType<typeof completionSortFields>; sort: CompletionSort;
  direction: "asc" | "desc"; onSort: (key: CompletionSort) => void;
}) {
  return <CollectionSortMenu options={sortFields.map(([key, label]) => ({ key, label }))}
    selected={sort} direction={direction} active={sort !== "completion" || direction !== (sortFields.some(([key, label]) => key === "completion" && label === "Completed") ? "desc" : "asc")} onSelect={onSort} />;
}

function CollectionFade({ children, hasRows }: { children: React.ReactNode; hasRows: boolean }) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return <motion.div inert={!present} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: reduced ? 0 : motionTokens.duration.fast, ease: motionTokens.ease.standard }}
    className="fg-surface fgc-properties" role={hasRows ? "table" : undefined} aria-label={hasRows ? "Property collection" : undefined}>
    {/* Row layout animations must not delay disposal of the previous table. */}
    <AnimatePresence initial={false}>{children}</AnimatePresence>
  </motion.div>;
}

export function CompletionCollection({ business, detail, expand, docked, tab, onTab, counts, query, onQuery, agencies, agency, onAgency, queueFiltered, clearQueue, filters, filterCount, onFilter, onClear, sort, direction, onSort, rows, selected, onSelect, feeLabel = "Fee" }: {
  business: boolean; detail: React.ReactNode; expand?: () => void; docked: boolean;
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
          {expand && <button type="button" className={buttonClasses({variant:"secondary", size:"sm"})} onClick={expand}>Show details</button>}
          <CompletionSortMenu sortFields={sortFields} sort={sort} direction={direction} onSort={onSort} />
        </div>
      </div>
      <span className="sr-only" role="status">{rows.length} {rows.length === 1 ? "sale" : "sales"}, sorted by {sortFields.find(([key]) => key === sort)?.[1]}, {direction === "asc" ? "ascending" : "descending"}</span>
      <div className="fgc-split" data-open={docked}>
      <div className="fgc-table-stage">
      <AnimatePresence initial={false}>
      <CollectionFade key={tab} hasRows={!!rows.length}>
        {rows.length === 0 ? (
          <>
            <CompactEmpty icon={<CalendarCheck size={19} />} heading={filtered ? "No matching sales" : tab === "active" ? "No active completions" : "No completed sales"} text={filtered ? "Change the address or clear your filters." : tab === "active" ? "Sales appear here after exchange." : "Completed sales will appear here."} />
            {filtered && <div className="fgc-reset">{queueFiltered && <button type="button" className="hw-quiet" onClick={clearQueue}>Show all active dates</button>}{agency && <button type="button" className="hw-quiet" onClick={() => onAgency("")}>Clear agency</button>}{query && <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={() => onQuery("")}>Clear search</button>}{filterCount > 0 && <button type="button" className={buttonClasses({ variant: "ghost", size: "sm" })} onClick={onClear}>Clear filters</button>}</div>}
          </>
        ) : (
          <>
            <div className="fgc-columns" role="row">
              {sortFields.map(([key, label]) => (
                <Fragment key={key}>
                {key === "price" && <span className="fgc-who" role="columnheader">{business ? "Agency" : "Assigned"}</span>}
                {key === "fee" && tab === "completed" && <span className="fgc-elapsed" role="columnheader">Duration</span>}
                <div className={"fgc-col-" + key} role="columnheader" aria-sort={sort === key ? (direction === "asc" ? "ascending" : "descending") : undefined}>
                  <SortableHeading label={label} direction={sort === key ? direction : undefined} onSort={() => onSort(key)} />
                </div>
                </Fragment>
              ))}
              <span className="fgc-state" role="columnheader">Status</span>
            </div>
            <MotionConfig reducedMotion="user"><SelectableList role="rowgroup" selectedKey={selected ?? undefined} className="fgc-list">
              {rows.map((row, index) => (
                <CompletionPropertyRow business={business} docked={docked} key={row.id} row={{ ...row, layoutOrder: sort + direction + ":" + index }} completed={tab === "completed"} selected={selected === row.id} onSelect={() => onSelect(row.id)} />
              ))}
            </SelectableList></MotionConfig>
          </>
        )}
      </CollectionFade>
      </AnimatePresence>
      </div>
      <div className="fgc-slot">{detail}</div>
      </div>
    </section>
  );
}

function CompletionPropertyRow({ row, completed, selected, onSelect, business, docked }: {
  business: boolean; docked: boolean;
  row: CompletionCollectionRow;
  completed: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const actualDuration = completed && row.exchangedAtIso && row.completionDateIso
    ? Math.round((Date.parse(row.completionDateIso) - Date.parse(row.exchangedAtIso)) / 86_400_000)
    : null;
  const duration = actualDuration == null || actualDuration < 0 ? null : actualDuration === 0 ? "Simultaneous" : days(actualDuration);
  const caption = business && row.agencyName ? row.agencyName : row.people[0]?.name;
  const [street, ...locality] = row.propertyAddress.split(",");
  return (
    <motion.div layout="position" layoutDependency={row.layoutOrder} className="fgc-row" data-completed={completed} role="row" data-selectable-row={row.id} data-selected={selected} aria-selected={selected}>
      <div className="fgc-property" role="cell">
        <button type="button" className="fgc-row-open" data-selectable-trigger aria-label={"Open completion for " + row.propertyAddress} aria-haspopup={docked ? undefined : "dialog"} aria-expanded={selected} onClick={onSelect} />
        <PropertyThumb photoUrl={row.photoUrl} size={42} />
        <div><strong>{street}</strong>{locality.length > 0 && <span>{locality.join(",").trim()}</span>}
          {row.readiness && <span className="fgc-row-flag" title={row.readiness.all.join("; ")} style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 2, fontSize: 11, fontWeight: 600, color: "var(--agent-warning, #b06a00)" }}><Warning size={12} weight="fill" aria-hidden />{row.readiness.count === 1 ? row.readiness.first : `${row.readiness.count} checks`}</span>}
        </div>
      </div>
      <div className="fgc-who" role="cell">
        {row.people.length ? <AvatarIdentity people={row.people} size={24} caption={<span className="fgc-person">{caption}{!business && row.people.length > 1 && <small> +{row.people.length - 1}</small>}</span>} /> : caption ?? "Unassigned"}
      </div>
      <span className="fgc-value fgc-price" role="cell"><span>Agreed price</span>{row.purchasePrice == null ? "Not set" : completionMoney(row.purchasePrice)}</span>
      <span className="fgc-value fgc-exchanged" role="cell"><span>Exchanged</span>{date(row.exchangedAtIso)}</span>
      <span className="fgc-value fgc-completion" role="cell"><span>Completion date</span>{date(row.completionDateIso)}{duration && <small>{duration}{actualDuration ? " from exchange" : ""}</small>}
        <small className="fgc-inline-state" data-tone={completed ? "completed" : row.status?.tone}>{completed ? "Completed" : row.status?.label}</small>
      </span>
      {completed && <span className="fgc-elapsed" role="cell">{duration ?? "—"}</span>}
      <div className="fgc-row-tail" role="cell"><span className="fgc-mobile-fee">{business ? "Agency commission" : "Commission"}</span>{row.fee}</div>
      <span className="fgc-state" data-tone={completed ? "completed" : row.status?.tone} role="cell">{completed ? "Completed" : row.status?.label}</span>
    </motion.div>
  );
}

type Milestone = { label: string; iso?: string | null; state: "achieved" | "scheduled" | "overdue" | "missing" };
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dayCount = (n: number) => n + (n === 1 ? " day" : " days");

function journeyDate(iso?: string | null) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return null;
  const uk = toUKDateStr(iso);
  const stamp = new Date(uk);
  return { uk, day: stamp.getTime() / 86400000, number: stamp.getUTCDate(), month: monthName.format(stamp), year: stamp.getUTCFullYear(), short: shortDate.format(stamp) };
}

// Marks are measured in London calendar days. One tick can cover several days on longer sales.
function JourneyScale({ dates, selected, reduced }: {
  dates: ReturnType<typeof journeyDate>[]; selected: number; reduced: boolean;
}) {
  const points = dates.flatMap(d => d ? [d.day] : []);
  const start = Math.min(...points);
  const span = Math.max(...points) - start;
  if (points.length < 2) return <div className="sj-scale-note">Two dates needed to show elapsed time</div>;
  if (!span) return <div className="sj-scale sj-one-day" aria-hidden>
    {dates[selected] && <span className="sj-hand" />}Day 0
  </div>;
  const step = Math.ceil(span / 60);
  const position = (day: number) => (day - start) / span * 100;
  const active = dates[selected];
  return <div className="sj-scale" aria-hidden>
    <svg width="100%" height="32">
      {Array.from({length: Math.ceil(span / step)}, (_, i) => {
        const x = i * step / span * 100 + "%";
        return <line key={i} x1={x} x2={x} y1={i % 5 ? 16 : 8} y2="30" stroke="currentColor" opacity={i % 5 ? .42 : .85} />;
      })}
      {[...new Set(points)].map(day => <line key={day} x1={position(day) + "%"} x2={position(day) + "%"} y1="4" y2="30" stroke="var(--sj-paper)" strokeWidth="2" />)}
    </svg>
    {active && <motion.span className="sj-hand" initial={false} animate={{left:position(active.day) + "%"}}
      transition={reduced ? {duration:0} : motionTokens.spring.smooth} />}
    <div><span>Day 0</span><span>Day {span}</span></div>
  </div>;
}

export function CompletionJourney({ milestones, durations }: {
  milestones: Milestone[]; durations: (string | null)[];
}) {
  const [choice, choose] = useState("2");
  const index = Number(choice);
  const reduced = !!useReducedMotion();
  const dates = milestones.map(m => journeyDate(m.iso));
  const [added, exchange, end] = dates;
  const selected = dates[index];
  const state = milestones[index].state;
  const recorded = dates.flatMap(d => d ? [d.day] : []);
  const conflict = recorded.some((day, i) => i > 0 && day < recorded[i - 1]);
  const together = exchange && end && exchange.day === end.day;
  const start = index === 0 ? added : added ?? exchange;
  const finish = index === 0 ? exchange ?? end : selected;
  const elapsed = !conflict && start && finish && start !== finish ? finish.day - start.day : null;
  const relative = index === 0 ? exchange ? "to exchange" : "to completion" : added ? "from instruction" : "from exchange";
  const status = !selected ? "Date not set" : state === "achieved" ? "Recorded" : state === "overdue" ? "Overdue" : "Scheduled";
  const context = conflict ? "Dates are out of order. Check the sale record."
    : !selected ? ["Added date not recorded", "Exchange date not recorded", "Completion date not set"][index]
    : together && index !== 0 ? state === "overdue" && durations[2] ? "Simultaneous · " + durations[2] : "Simultaneous"
    : index === 0 ? "Sale added on " + new Date(selected.uk).toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", timeZone:"UTC" })
    : index === 1 ? added && durations[1] || "Added date not recorded"
    : exchange && durations[2] || "Exchange date not recorded";
  const fade = { duration: reduced ? 0 : motionTokens.duration.standard, ease: motionTokens.ease.standard };
  const key = choice + selected?.uk + context + status;
  return <motion.section className="sj-instrument" aria-label="Sale journey" initial={{opacity:reduced ? 1 : 0}} animate={{opacity:1}} transition={fade}>
    <div className="sj-face fg-surface-inset">
      <header><h3>Sale journey</h3><span data-status={status}>{status === "Recorded" && <CheckCircle size={15} weight="fill" aria-hidden />}{status}</span></header>
      <div className="sj-window" aria-live="polite" aria-atomic="true">
        <AnimatePresence initial={false}>
          <motion.div key={key} className="sj-reading" initial={{opacity:0, y:reduced ? 0 : 3}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={fade}>
            {selected ? <time dateTime={selected.uk}><b>{selected.number}</b><span>{selected.month}<small>{selected.year}</small></span></time>
              : <strong>No date</strong>}
            {elapsed !== null && !(together && elapsed === 0) && <span className="sj-total"><strong>{dayCount(elapsed)}</strong>{relative}</span>}
          </motion.div>
        </AnimatePresence>
      </div>
      <JourneyScale dates={dates} selected={index} reduced={reduced} />
      <GlassTabs aria-label="Sale milestone" value={choice} onValueChange={choose} size="sm"
        className="sj-controls" highlightClassName="sj-selected"
        options={milestones.map(({label}, i) => {
          const date = dates[i];
          return { value:String(i), "aria-label":label + ", " + (date ? date.short + " " + date.year : "Date not set"),
            label:<span className="sj-option">{label}<span>{date ? <>{date.short} <span>{date.year}</span></> : "Not set"}</span></span> };
        })} />
      <div className="sj-caption" aria-live="polite">
        <AnimatePresence initial={false}>
          <motion.span key={context} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={fade}>{context}</motion.span>
        </AnimatePresence>
      </div>
    </div>
  </motion.section>;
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

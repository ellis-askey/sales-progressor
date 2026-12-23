"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import {
  CompletionError, CompletionJourney, CompletionLoading, CompletionPerformance, CompletionSchedule,
  type CompletionOverviewData,
} from "@/components/completions/FutureGlassCompletions";
import { CompletionsSpecimen } from "@/app/dev/completions-fg/CompletionsSpecimen";
import { CompletingTodayCard, type TodayFile } from "@/components/completions/CompletingTodayCard";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { SortableHeading } from "@/components/ui/SortableHeading";
import { StatePicker } from "./HubCardSpecimens";

// 1.1/1.2/1.5: the same-day "Completing today" card. Click "Mark completed" to see
// the inline confirm (names the date + the steps it closes); funds reads honestly
// (available vs sent, never "with solicitor"); keys toggle is here and in the drawer.
function todayFile(over: Partial<TodayFile> & { id: string }): TodayFile {
  return { propertyAddress: "14 Church Road, York, YO1 6JJ", purchasers: ["Sam Okafor"], purchasePrice: 32500000, chainSize: 2, solsOk: true, fundsStatus: "available", keysReleased: false, ...over };
}
const TODAY_SETS: Record<string, TodayFile[]> = {
  "Funds available (buyer confirmed)": [todayFile({ id: "a", fundsStatus: "available" })],
  "Funds sent (buyer reported)": [todayFile({ id: "b", fundsStatus: "sent" })],
  "Funds not confirmed": [todayFile({ id: "c", fundsStatus: "awaiting" })],
  "Confirm closes outstanding steps": [todayFile({ id: "d", fundsStatus: "sent", outstandingSteps: 3 })],
  "Keys released": [todayFile({ id: "e", fundsStatus: "sent", keysReleased: true })],
  "Solicitors missing": [todayFile({ id: "f", solsOk: false, fundsStatus: "awaiting" })],
  "Multiple files": [todayFile({ id: "g", fundsStatus: "sent" }), todayFile({ id: "h", propertyAddress: "8 Maple Avenue, Leeds, LS1 4DB", purchasers: ["Jo Patel"], fundsStatus: "available", outstandingSteps: 2 })],
};
export function CompletionTodayCardSpecimen() {
  const options = Object.keys(TODAY_SETS);
  const [state, setState] = useState(options[0]);
  return <div className="space-y-3">
    <StatePicker label="Completing-today card states" options={options} value={state} onChange={setState} />
    <ShellFeedbackProvider key={state}>
      <ShellFeedbackIsland />
      <div className="fge !pb-0">
        <CompletingTodayCard files={TODAY_SETS[state]} futureGlass preview={async () => ({ ok: true as const })} />
      </div>
    </ShellFeedbackProvider>
  </div>;
}

const today = "2026-12-12";
const day = (offset: number) => new Date(Date.parse(today + "T12:00:00Z") + offset * 86_400_000).toISOString();
const base: CompletionOverviewData = {
  today, activeCount: 4, activeValue: 141500000, fees: 77000, feeLabel: "Expected progression fees",
  completedCount: 7, completedValue: 327350000, averageDays: 7, avgSampleSize: 24, onTime: 27, onTimeSampleSize: 22,
};

function OverviewPreview({ label, options, render }: {
  label: string; options: readonly string[]; render: (state: string) => ReactNode;
}) {
  const [state, setState] = useState(options[0]);
  return <div className="space-y-3 [&_.fgc-root]:!pb-0">
    <StatePicker label={label} options={options} value={state} onChange={setState} />
    {state === "Loading" ? <CompletionLoading part="overview" /> : state === "Unavailable"
      ? <div className="fg-surface"><CompletionError retry={() => setState(options[0])} /></div>
      : <MotionConfig reducedMotion="user">
          <div className="fgc-root !pb-0"><div className="fgc-overview !grid-cols-1">{render(state)}</div></div>
        </MotionConfig>}
  </div>;
}

function Schedule({ state }: { state: string }) {
  const [filter, setFilter] = useState<{ state: string; queue: ComponentProps<typeof CompletionSchedule>["queue"] }>();
  const examples: Record<string, (number | null)[]> = {
    "Completing today": [0, 0, 1, 4, 8, 8, 15],
    "Overdue first": [-42, -6, -6, 0, 2, 3, null],
    "All overdue": [-180, -124, -56, -56, -30, -22],
    "Single date": [5, 5],
    "Upcoming": [1, 1, 12, 36],
    "No future dates": [0, -1, null, null],
    "Missing dates": [null, null, null],
    "Busy schedule": [-30, -7, -1, 0, 0, 1, 2, 3, 4, 8, 12, 19, 22, 31, 70, ...Array(12).fill(1)],
    "Empty": [],
  };
  const offsets = examples[state] ?? [0, -1, 2, 3];
  const data = {
    ...base, activeCount: offsets.length, activeValue: offsets.length ? base.activeValue : 0,
    feeLabel: state === "Progression business" ? "Expected client fees" : base.feeLabel,
    feesUnpriced: state === "Rates unavailable" ? offsets.length : state === "Partial fees" ? 2 : 0,
    feeAudience: state === "Progression business" ? "business" as const : "agency" as const,
  };
  return <CompletionSchedule data={data} schedule={offsets.map((offset, i) => ({ purchasePrice: state === "Partial prices" && !i ? null : undefined, completionDateIso: offset == null ? null : day(offset) }))}
    tab="active" queue={filter?.state === state ? filter.queue : "all"} onQueue={queue => setFilter({state, queue})} />;
}

export function CompletionScheduleCardSpecimen() {
  return <OverviewPreview label="Completion schedule states"
    options={["Completing today", "Overdue first", "All overdue", "Single date", "Upcoming", "No future dates", "Missing dates", "Busy schedule", "Partial prices", "Partial fees", "Rates unavailable", "Progression business", "Empty", "Loading", "Unavailable"]}
    render={state => <Schedule state={state} />} />;
}

export function CompletionPerformanceCardSpecimen() {
  return <OverviewPreview label="Completion performance states"
    options={["Populated", "Lower attainment", "Genuine zero", "100% target", "Single sale", "Same day", "Partial prices", "Missing prices", "Restricted value", "Partial data", "Insufficient history", "No recent completions", "Empty", "Loading", "Unavailable"]}
    render={state => {
      const none = state === "Empty" || state === "No recent completions";
      const single = state === "Single sale";
      const counts = none ? [0,0,0,0,0,0] : single ? [0,0,0,1,0,0] : [3,6,2,0,7,5];
      return <CompletionPerformance data={{
        ...base,
        completedCount: counts.reduce((sum, n) => sum + n, 0),
        completedValue: none ? 0 : state === "Restricted value" ? null : single ? 39500000 : state === "Missing prices" ? 0 : 965250000,
        completedUnpriced: state === "Partial prices" ? 3 : state === "Missing prices" ? 23 : 0,
        trend: counts.map((count, i) => ({start: day(-30 + 5*i), end: day(-25 + 5*i), count})),
        onTime: state === "Lower attainment" ? 27 : state === "Genuine zero" ? 0 : state === "100% target" ? 100 : 86,
        ...(state === "Same day" ? { averageDays: 0 } : {}),
        ...(state === "Empty" || state === "Insufficient history" ? { averageDays: null, onTime: null } : {}),
        ...(state === "Partial data" ? { onTime: null } : {}),
      }} />;
    }} />;
}

export function CompletionJourneyCardSpecimen() {
  const [state, setState] = useState("Completed");
  const examples: Record<string, [number | null, number | null, number | null]> = {
    Completed: [-65, -19, -4], Simultaneous: [-65, -4, -4], Upcoming: [-65, -4, 12],
    Overdue: [-65, -19, -4], "Missing exchange": [-65, null, 12], "Missing completion": [-65, -4, null],
    "All missing": [null, null, null], "Same day": [-4, -4, -4], "Out of order": [-4, -19, 12],
  };
  const [start, exchange, finish] = examples[state] ?? examples.Completed;
  const completed = ["Completed", "Simultaneous", "Same day"].includes(state);
  return <div className="space-y-3">
    <StatePicker label="Sale journey examples" options={[...Object.keys(examples), "Loading", "Unavailable"]} value={state} onChange={setState} />
    <div style={{maxWidth:460}}>
      {state === "Loading" ? <div className="fgc-skeleton fgc-skeleton-summary" aria-busy="true" role="status"><span className="sr-only">Loading sale journey</span></div>
        : state === "Unavailable" ? <CompletionError retry={() => setState("Completed")} />
        : <CompletionJourney key={state} milestones={[
          { label:"Added", iso:start == null ? null : day(start), state:start == null ? "missing" : "achieved" },
          { label:"Exchanged", iso:exchange == null ? null : day(exchange), state:exchange == null ? "missing" : "achieved" },
          { label:completed ? "Completed" : "Completion", iso:finish == null ? null : day(finish), state:finish == null ? "missing" : completed ? "achieved" : finish < 0 ? "overdue" : "scheduled" },
        ]} durations={[null, start == null || exchange == null ? null : (exchange-start) + " days from instruction",
          finish == null || exchange == null ? null : state === "Overdue" ? "19 days elapsed since exchange" : (finish-exchange) + (completed ? " days since exchange" : " days scheduled from exchange")]} />}
    </div>
  </div>;
}

export function CompletionCollectionCardSpecimen() {
  return <CompletionsSpecimen embedded collectionOnly />;
}

export function SortableHeadingSpecimen() {
  const [sort, setSort] = useState({ label: "Completion date", asc: true });
  return <div className="flex flex-wrap gap-4">
    {["Property", "Agreed price", "Completion date"].map(label =>
      <SortableHeading key={label} label={label}
        direction={sort.label === label ? sort.asc ? "asc" : "desc" : undefined}
        onSort={() => setSort({ label, asc: label !== sort.label || !sort.asc })} />
    )}
  </div>;
}

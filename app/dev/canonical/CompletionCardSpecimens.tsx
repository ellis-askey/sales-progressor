"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import {
  CompletionError, CompletionLoading, CompletionPerformance, CompletionSchedule,
  type CompletionOverviewData,
} from "@/components/completions/FutureGlassCompletions";
import { CompletionsSpecimen } from "@/app/dev/completions-fg/CompletionsSpecimen";
import { StatePicker } from "./HubCardSpecimens";

const today = "2026-12-12";
const day = (offset: number) => new Date(Date.parse(today + "T12:00:00Z") + offset * 86_400_000).toISOString();
const base: CompletionOverviewData = {
  today, activeCount: 4, activeValue: 141500000, fees: 77000, feeLabel: "Expected progression fees",
  completedCount: 7, completedValue: 327350000, averageDays: 7, onTime: 27,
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
  const [queue, onQueue] = useState<ComponentProps<typeof CompletionSchedule>["queue"]>("all");
  const offsets = state === "Empty" ? [] : state === "Overdue first" ? [-2, -1, 2, null]
    : state === "No future dates" ? [0, -1, null, null] : [0, -1, 2, 3];
  const data = {
    ...base, activeCount: offsets.length, activeValue: offsets.length ? base.activeValue : 0,
    feesUnpriced: state === "Rates unavailable" ? offsets.length : state === "Partial fees" ? 2 : 0,
    feeAudience: state === "Progression business" ? "business" as const : "agency" as const,
  };
  return <CompletionSchedule data={data} schedule={offsets.map(offset => ({ completionDateIso: offset == null ? null : day(offset) }))}
    tab="active" queue={queue} onQueue={onQueue} />;
}

export function CompletionScheduleCardSpecimen() {
  return <OverviewPreview label="Completion schedule states"
    options={["Completing today", "Overdue first", "No future dates", "Partial fees", "Rates unavailable", "Progression business", "Empty", "Loading", "Unavailable"]}
    render={state => <Schedule key={state} state={state} />} />;
}

export function CompletionPerformanceCardSpecimen() {
  return <OverviewPreview label="Completion performance states"
    options={["Populated", "Partial data", "No recent completions", "Empty", "Loading", "Unavailable"]}
    render={state => <CompletionPerformance data={{
      ...base,
      ...(state === "Empty" || state === "No recent completions" ? { completedCount: 0, completedValue: 0 } : {}),
      ...(state === "Empty" ? { averageDays: null, onTime: null } : {}),
      ...(state === "Partial data" ? { onTime: null } : {}),
    }} />} />;
}

export function CompletionCollectionCardSpecimen() {
  return <CompletionsSpecimen embedded collectionOnly />;
}

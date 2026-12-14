"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarBlank, ChartLine, CheckCircle, Clock } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { ChevronIcon } from "@/components/arc/icon-morph/icon-morph";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Collapse } from "@/components/ui/Collapse";
import { SectionSkeleton } from "@/components/loading/PageSkeletons";
import { Sparkline } from "@/components/ui/Sparkline";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { GlassStyles, GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { CompactEmpty } from "../states";
import type { PipelineVitals } from "./types";

const TARGET_DAYS = 84;
const WEEK_MS = 7 * 86400000;
const weekDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });
const views = [{ value: "pace", label: "Pace" }, { value: "trend", label: "Trend" }] as const;

export function ExchangePaceRuler({ days }: { days: number | null }) {
  const reduced = useReducedMotion();
  if (days == null) return <CompactEmpty icon={<Clock size={16} />} heading="Pace unavailable" text="There isn’t enough exchange data to show a median." />;
  const end = Math.max(TARGET_DAYS, Math.ceil(days / 28) * 28);
  const major = end === TARGET_DAYS ? [0, 28, 56, TARGET_DAYS] : [0, TARGET_DAYS, end];
  const tickStep = Math.ceil(end / 168) * 7;
  const ticks = [...new Set([...Array.from({ length: Math.floor(end / tickStep) + 1 }, (_, index) => index * tickStep), ...major])];
  return <div className="lw-pace" role="img" aria-label={`Median ${days} days. Reference 12 weeks. Scale ends at ${end / 7} weeks.`}>
    <div className="lw-pace-track" aria-hidden="true">
      {ticks.map((day) => <span key={day} className="lw-pace-tick"
        data-major={major.includes(day) || undefined} data-reference={day === TARGET_DAYS || undefined}
        style={{ left: (day / end) * 100 + "%" }} />)}
      <motion.span className="lw-pace-marker" initial={false} animate={{ left: (days / end) * 100 + "%" }}
        transition={reduced ? { duration: 0 } : motionTokens.spring.smooth} />
    </div>
    <div className="lw-pace-scale" aria-hidden="true">
      {major.filter((day) => day === 0 || day === end || (day / end > 0.19 && day / end < 0.81)).map((day) => <span key={day}
        style={{ left: (day / end) * 100 + "%" }}>{day === 0 ? "0" : `${day / 7} weeks`}</span>)}
    </div>
    <p className="lw-performance-note">12-week reference</p>
  </div>;
}

function ExchangeTrend({ values, asOf, reduced }: { values: number[]; asOf?: string; reduced: boolean }) {
  const [point, setPoint] = useState<number | null>(null);
  if (!values.length) return <CompactEmpty icon={<ChartLine size={16} />} heading="Trend unavailable" text="There’s no weekly exchange history to display yet." />;
  const selected = Math.min(point ?? values.length - 1, values.length - 1);
  const anchor = asOf ? Date.parse(asOf) : NaN;
  const bounds = values.map((_, index) => {
    const age = values.length - 1 - index;
    const start = anchor - (age + 1) * WEEK_MS;
    const end = anchor - age * WEEK_MS;
    return Number.isFinite(anchor)
      ? { start: weekDate.format(start), end: weekDate.format(end), label: `${weekDate.format(start)} to ${weekDate.format(end)}` }
      : { start: `${age + 1} weeks ago`, end: age === 0 ? "Now" : `${age} weeks ago`, label: age === 0 ? "Last 7 days" : `${age * 7} to ${(age + 1) * 7} days ago` };
  });
  const label = (index: number) => `${bounds[index].label}, ${values[index]} ${values[index] === 1 ? "exchange" : "exchanges"}`;
  return <div className="lw-performance-trend">
    <Sparkline values={values} height={100} color="var(--agent-coral-deep)"
      points={{ labels: values.map((_, index) => label(index)), selected, onSelect: setPoint, reducedMotion: reduced }} />
    <div className="lw-trend-axis" aria-hidden="true"><span>{bounds[0].start}</span><span>{bounds.at(-1)!.end}</span></div>
    <p className="lw-trend-detail" role="status" aria-live="polite">
      <motion.span key={selected} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : motionTokens.duration.fast }}>
        <strong>{values[selected]} {values[selected] === 1 ? "exchange" : "exchanges"}</strong> <span>{bounds[selected].label}</span>
      </motion.span>
    </p>
  </div>;
}

function PerformanceRow({ value, label, detail, href, attention }: {
  value: ReactNode; label: string; detail?: string; href?: string; attention?: boolean;
}) {
  const contents = <><span className="lw-performance-row-value">{value}</span><span className="lw-performance-copy">
    <strong>{label}</strong>{detail && <span>{detail}</span>}
  </span>{href && <ChevronIcon pointing="right" size={16} />}</>;
  return href
    ? <Link href={href} className="lw-performance-row" data-attention={attention || undefined}>{contents}</Link>
    : <div className="lw-performance-row">{contents}</div>;
}

function ComingUp({ vitals }: { vitals: PipelineVitals }) {
  const [open, setOpen] = useState(false);
  const previewId = useId();
  const { upcoming, closingLinks, exchangingSoon } = vitals;
  const exchangeLink = closingLinks?.[0]?.href;
  const completionLink = closingLinks?.[1]?.href;
  const closingLink = closingLinks?.[2]?.href;
  const addresses = upcoming?.forecastAddresses;
  return <section className="lw-performance-section" aria-label="Coming up">
    <h4>Coming up</h4>
    <PerformanceRow value={<AnimatedNumber value={exchangingSoon} />} label="Exchanging soon"
      detail="Next 30 days" href={exchangingSoon > 0 ? "/agent/transactions?filter=exchanging-next-30-days" : undefined} />
    {upcoming ? <>
      {exchangeLink && !!addresses?.length ? <>
        <button type="button" className="lw-performance-row" aria-expanded={open} aria-controls={previewId} onClick={() => setOpen(!open)}>
          <span className="lw-performance-row-value"><AnimatedNumber value={upcoming.exchanging} /></span>
          <span className="lw-performance-copy"><strong>Exchanging this week</strong><span>Next 7 days</span></span>
          <ChevronIcon pointing="right" turn={90} state={open} size={16} />
        </button>
        <Collapse open={open}><div className="lw-upcoming-preview" id={previewId} inert={!open}>
          <strong>Forecast for the rest of this calendar week</strong>
          <ul>{addresses.map((address, index) => <li key={index}>{address}</li>)}</ul>
          <Link href={exchangeLink} className="hw-attention-more">View sales exchanging in the next 7 days</Link>
        </div></Collapse>
      </> : <PerformanceRow value={<AnimatedNumber value={upcoming.exchanging} />} label="Exchanging this week" detail="Next 7 days" href={exchangeLink} />}
      <PerformanceRow value={<AnimatedNumber value={upcoming.completing} />} label="Completing this week" detail="Next 7 days" href={completionLink} />
      <div className="lw-performance-closing">
        <PerformanceRow value={upcoming.closingValue ?? "—"} label="Closing this month" href={closingLink} detail={
          upcoming.closingUnpriced > 0 ? `${upcoming.closingUnpriced} without a price` : upcoming.closingValue == null ? "Value unavailable" : undefined
        } />
      </div>
    </> : closingLinks?.map((link) => <Link key={link.href} href={link.href} className="lw-performance-row">{link.label}<ChevronIcon pointing="right" size={16} /></Link>) ?? (
      <p className="lw-performance-note">{vitals.comingUp?.replace(" · ", " and ") ?? "Upcoming figures unavailable"}</p>
    )}
  </section>;
}

export function PipelineLoading() {
  return <SectionSkeleton minHeight={220} rows={3} label="Loading your pipeline" />;
}

export function PipelinePerformance({ vitals }: { vitals: PipelineVitals }) {
  const [mode, setMode] = useState<"pace" | "trend">("pace");
  const [visitedTrend, setVisitedTrend] = useState(false);
  const reduced = useReducedMotion();
  return <div className="lw-pipe-performance">
    <section className="lw-performance-section" aria-label="Exchange performance">
      <div className="lw-performance-heading">
        <h4>Exchange performance</h4>
        <GlassStyles />
        <GlassTabs aria-label="Exchange performance view" options={views} value={mode} futureGlass size="sm"
          onValueChange={(next) => { setMode(next); if (next === "trend") setVisitedTrend(true); }} />
      </div>
      <div className="lw-performance-metrics">
        <div><strong>{vitals.medianDaysToExchange == null ? "—" : <><AnimatedNumber value={vitals.medianDaysToExchange} /> <small>days</small></>}</strong><span>Median to exchange</span></div>
        <div><strong>{vitals.within12WeekPct == null ? "—" : <><AnimatedNumber value={vitals.within12WeekPct} />%</>}</strong><span>Within 12 weeks</span></div>
      </div>
      <div className="lw-performance-chart">
        <div hidden={mode !== "pace"}><ExchangePaceRuler days={vitals.medianDaysToExchange} /></div>
        {visitedTrend && <div hidden={mode !== "trend"}><ExchangeTrend values={vitals.weeklyExchanges} asOf={vitals.weeklyExchangesAsOf} reduced={reduced} /></div>}
      </div>
    </section>
    <section className="lw-performance-section" aria-label="Operational attention">
      {vitals.needAttention > 0
        ? <PerformanceRow value={<AnimatedNumber value={vitals.needAttention} />} label="Need attention" detail="Sales with reminders to review" href="/agent/work-queue" attention />
        : <CompactEmpty icon={<CheckCircle size={16} weight="fill" />} heading="No sales need attention" text="You’re up to date." tone="positive" />}
    </section>
    <ComingUp vitals={vitals} />
  </div>;
}

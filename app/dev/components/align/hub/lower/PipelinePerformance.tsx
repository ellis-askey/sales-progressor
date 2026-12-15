"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChartLine, CheckCircle } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { ChevronIcon } from "@/components/arc/icon-morph/icon-morph";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Collapse } from "@/components/ui/Collapse";
import { SectionSkeleton } from "@/components/loading/PageSkeletons";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { CompactEmpty } from "../states";
import type { PipelineVitals, UpcomingFile } from "./types";

const WEEK_MS = 7 * 86400000;
const weekDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });
export function WeeklyExchanges({ values, asOf }: { values: number[]; asOf?: string }) {
  const reduced = useReducedMotion();
  const [point, setPoint] = useState<number | null>(null);
  if (!values.length) return <CompactEmpty icon={<ChartLine size={16} />} heading="No exchange history" text="There’s no weekly exchange history to display yet." />;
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
  const peak = Math.max(...values);
  if (!peak) return <CompactEmpty icon={<ChartLine size={16} />} heading="No exchanges in the last eight weeks" text="Weekly activity will appear here after an exchange." />;
  return <div className="lw-weekly">
    <div className="lw-weekly-head">
      <strong>Weekly exchanges</strong>
      <span role="status" className="lw-weekly-tip" style={{ left: "clamp(min(102px, 50%), " + ((selected + 0.5) / values.length * 100) + "%, max(50%, 100% - 102px))" }}>
        {values[selected]} {values[selected] === 1 ? "exchange" : "exchanges"} · {bounds[selected].label}
      </span>
    </div>
    <div className="lw-weekly-bars" role="group" aria-label="Exchange trend weeks">
      {values.map((count, i) => <button key={i} type="button" aria-label={label(i)} aria-pressed={i === selected}
        onPointerEnter={event => { if (event.pointerType === "mouse") setPoint(i); }}
        onFocus={() => setPoint(i)} onClick={() => setPoint(i)}>
        <motion.span className="lw-weekly-fill" initial={reduced ? false : { scaleY: 0 }}
          animate={{ scaleY: 1, height: count ? Math.max(4, 100 * count / peak) + "%" : "2px" }}
          transition={{ duration: reduced ? 0 : motionTokens.duration.considered }} />
      </button>)}
    </div>
    <div className="lw-trend-axis" aria-hidden="true"><span>{bounds[0].start}</span><span>{bounds[Math.floor(values.length / 2)].start}</span><span>{bounds.at(-1)!.end}</span></div>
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

function UpcomingRow({ count, files, label, detail, href, amount }: {
  count?: number; files?: UpcomingFile[]; label: string; detail: string; href?: string; amount?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const value = amount ?? <AnimatedNumber value={count ?? 0} />;
  if (!count || !files?.length) return <PerformanceRow value={value} label={label} detail={detail} href={count === 0 ? undefined : href} />;
  return <>
    <button type="button" className="lw-performance-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <span className="lw-performance-row-value">{value}</span>
      <span className="lw-performance-copy"><strong>{label}</strong><span>{detail}</span></span>
      <ChevronIcon pointing="right" turn={90} state={open} size={16} />
    </button>
    <Collapse open={open}><div id={id} className="lw-upcoming-preview" aria-hidden={!open} inert={!open}>
      {files.slice(0, 3).map(file => <Link key={file.id} className="hw-row lw-file-link" href={"/agent/transactions/" + file.id}>
        <span><strong>{file.address}</strong><span>{label.startsWith("Completing") ? "Completion" : "Expected exchange"} · <time dateTime={file.date}>{weekDate.format(Date.parse(file.date))}</time></span></span>
        <ChevronIcon pointing="right" size={16} />
      </Link>)}
      {count > 3 && href && <Link className="hw-attention-more" href={href}>See all {count}</Link>}
    </div></Collapse>
  </>;
}

function ComingUp({ vitals }: { vitals: PipelineVitals }) {
  const { upcoming, closingLinks, exchangingSoon } = vitals;
  const previews = upcoming?.previews;
  const quiet = exchangingSoon === 0 && upcoming?.exchanging === 0 && upcoming.completing === 0;
  const sales = upcoming?.closingCount;
  return <section className="lw-performance-section" aria-label="Coming up">
    <h4>Coming up</h4>
    {quiet ? <p className="lw-quiet"><CheckCircle size={18} weight="fill" />No exchanges expected in the next 30 days or completions in the next 7 days.</p> : <>
      <UpcomingRow count={exchangingSoon} files={previews?.soon} label="Exchanging soon" detail="Next 30 days" href="/agent/transactions?filter=exchanging-next-30-days" />
      {upcoming ? <>
        <UpcomingRow count={upcoming.exchanging} files={previews?.exchanging} label="Exchanging this week" detail="Next 7 days" href={closingLinks?.[0]?.href} />
        <UpcomingRow count={upcoming.completing} files={previews?.completing} label="Completing this week" detail="Next 7 days" href={closingLinks?.[1]?.href} />
      </> : <p className="lw-performance-note">{vitals.comingUp ?? "Weekly figures unavailable"}</p>}
    </>}
    {upcoming && <div className="lw-performance-closing">
      <UpcomingRow count={sales} files={previews?.closing} amount={upcoming.closingValue ?? "—"} label="Closing this month" href={closingLinks?.[2]?.href}
        detail={[sales == null ? null : sales === 0 ? "No sales" : "Across " + sales + (sales === 1 ? " sale" : " sales"),
          upcoming.closingUnpriced ? upcoming.closingUnpriced + " without a price" : upcoming.closingValue == null ? "Value unavailable" : null].filter(Boolean).join(" · ")} />
    </div>}
  </section>;
}

export function PipelineLoading() {
  return <SectionSkeleton minHeight={220} rows={3} label="Loading your pipeline" />;
}

export function PipelinePerformance({ vitals }: { vitals: PipelineVitals }) {
  return <div className="lw-pipe-performance">
    <section className="lw-performance-section" aria-label="Exchange performance">
      <h4>Exchange performance</h4>
      <div className="lw-performance-metrics">
        <div><strong>{vitals.medianDaysToExchange == null ? "—" : <><AnimatedNumber value={vitals.medianDaysToExchange} /> <small>days</small></>}</strong><span>Median to exchange</span></div>
        <div><strong>{vitals.within12WeekPct == null ? "—" : <><AnimatedNumber value={vitals.within12WeekPct} />%</>}</strong><span>Within 12 weeks</span></div>
      </div>
      <div className="lw-performance-chart">
        <WeeklyExchanges values={vitals.weeklyExchanges} asOf={vitals.weeklyExchangesAsOf} />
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

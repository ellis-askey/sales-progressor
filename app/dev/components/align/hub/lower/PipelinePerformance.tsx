"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { splitAttentionAddress } from "../rows";
import { toUKDateStr } from "@/lib/utils";
import { CaretLeft, CaretRight, ChartLine, CheckCircle } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { ChevronIcon } from "@/components/arc/icon-morph/icon-morph";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Collapse } from "@/components/ui/Collapse";
import { SectionSkeleton } from "@/components/loading/PageSkeletons";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { CompactEmpty } from "../states";
import type { ExchangeHealth, PipelineVitals, UpcomingFile } from "./types";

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

type Group = NonNullable<PipelineVitals["initialGroup"]>;
type Summary = { key: Group; label: string; detail: string; count?: number; href?: string; amount?: string };
const PAGE = 3;

function dayLabel(date: string, asOf: string) {
  const days = Math.round((Date.parse(toUKDateStr(date)) - Date.parse(toUKDateStr(asOf))) / 86400000);
  return new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" }).format(days, "day").replace(/^./, c => c.toUpperCase());
}

function UpcomingFiles({ files, summary, asOf, previewHref }: { previewHref?: string; files: UpcomingFile[]; summary: Summary; asOf: string }) {
  const [page, setPage] = useState(0);
  const start = Math.min(page, Math.floor((files.length - 1) / PAGE)) * PAGE;
  const shown = files.slice(start, start + PAGE);
  const total = summary.count ?? files.length;
  return <div className="lw-upcoming-preview">
    <div className="lw-preview-head">
      <strong>{summary.label}</strong>
      {total > PAGE && summary.href && <Link className="hw-attention-more" href={previewHref ?? summary.href}>See all {total}</Link>}
    </div>
    <div key={start} className="lw-file-list">
      {shown.map(file => {
        const { line, location } = splitAttentionAddress(file.address);
        return <Link key={file.id} className="hw-row lw-file-link" href={previewHref ?? "/agent/transactions/" + file.id}>
          <PropertyThumb size={34} photoUrl={file.photoUrl ?? null} />
          <span className="lw-file-name"><strong>{line}</strong>{location && <span>{location}</span>}</span>
          <span className="lw-file-when"><strong>{dayLabel(file.date, asOf)}</strong>
            <time dateTime={file.date}>{weekDate.format(Date.parse(file.date))}</time></span>
          <ChevronIcon pointing="right" size={15} />
        </Link>;
      })}
    </div>
    {files.length > PAGE && <nav className="oc-pager" aria-label={summary.label + " pages"}>
      <button type="button" className="hw-icbtn hw-action-circle" disabled={!start} aria-label="Previous page" onClick={() => setPage(start / PAGE - 1)}><CaretLeft size={15} weight="bold" /></button>
      <span aria-live="polite">Showing {start+1}{shown.length > 1 && "–"+(start+shown.length)} of {files.length}{files.length < total && " previews"}</span>
      <button type="button" className="hw-icbtn hw-action-circle" disabled={start + PAGE >= files.length} aria-label="Next page" onClick={() => setPage(start / PAGE + 1)}><CaretRight size={15} weight="bold" /></button>
    </nav>}
  </div>;
}

export function ComingUp({ vitals, previewHref }: { previewHref?: string; vitals: PipelineVitals }) {
  const { upcoming, closingLinks, exchangingSoon } = vitals;
  const [selected, select] = useState<Group>(vitals.initialGroup ?? "soon");
  const [open, setOpen] = useState(!!vitals.initialGroup);
  const panelId = useId();
  const inset = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const reduced = useReducedMotion();
  // Collapse handles open/close. Measure the inner content for switches
  // between groups with different row counts or wrapping addresses.
  useLayoutEffect(() => {
    const node = inset.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const quiet = exchangingSoon === 0 && upcoming?.exchanging === 0 && upcoming.completing === 0;
  const summaries: Summary[] = [];
  if (!quiet) {
    summaries.push({key:"soon", label:"Exchanging soon", detail:"Next 30 days", count:exchangingSoon, href:"/agent/transactions?filter=exchanging-next-30-days"});
    if (upcoming) summaries.push(
      {key:"exchanging", label:"Exchanges", detail:"Next 7 days", count:upcoming.exchanging, href:closingLinks?.[0]?.href},
      {key:"completing", label:"Completions", detail:"Next 7 days", count:upcoming.completing, href:closingLinks?.[1]?.href}
    );
  }
  if (upcoming) {
    const sales = upcoming.closingCount;
    summaries.push({key:"closing", label:"Exchange value this month", amount:upcoming.closingValue ?? "—", count:sales, href:closingLinks?.[2]?.href,
      detail:[sales == null ? null : sales === 0 ? "No sales" : "Across " + sales + (sales === 1 ? " sale" : " sales"),
        upcoming.closingUnpriced ? upcoming.closingUnpriced + " without a price" : upcoming.closingValue == null ? "Value unavailable" : null].filter(Boolean).join(", ")});
  }
  const active = summaries.find(s => s.key === selected && s.count);
  const files = upcoming?.previews?.[selected];
  const expanded = !!(open && active && files?.length);
  return <section className="lw-performance-section lw-upcoming" aria-label="Coming up">
    <h4>Coming up</h4>
    <div className="lw-upcoming-grid">
      {quiet && <p className="lw-quiet"><CheckCircle size={18} weight="fill" />No exchanges expected in the next 30 days or completions in the next 7 days.</p>}
      {summaries.map(s => {
        const value = s.amount ?? <AnimatedNumber value={s.count ?? 0} />;
        const chosen = expanded && selected === s.key;
        return <div key={s.key} className={s.key === "closing" ? "lw-performance-closing" : undefined}>
          {!s.count || !upcoming?.previews?.[s.key]?.length
            ? <PerformanceRow value={value} label={s.label} detail={s.detail} href={s.count === 0 ? undefined : previewHref ?? s.href} />
            : <button type="button" className="lw-performance-row" aria-expanded={chosen} aria-controls={panelId}
                onClick={() => { select(s.key); setOpen(!chosen); }}>
              <span className="lw-performance-row-value">{value}</span>
              <span className="lw-performance-copy"><strong>{s.label}</strong><span>{s.detail}</span></span>
              <ChevronIcon pointing="right" turn={90} state={chosen} size={16} />
            </button>}
        </div>;
      })}
      {!upcoming && <p className="lw-performance-note">{vitals.comingUp ?? "Weekly figures unavailable"}</p>}
    </div>
    <Collapse open={expanded}><div id={panelId} inert={!expanded} aria-hidden={!expanded}
      style={{height, transition: reduced ? "none" : "height 240ms cubic-bezier(.22,1,.36,1)"}}>
      <div ref={inset} style={{display:"flow-root"}}>
      {active && files?.length ? <UpcomingFiles previewHref={previewHref} key={selected} files={files} summary={active} asOf={vitals.asOf ?? new Date().toISOString()} /> : null}
      </div>
    </div></Collapse>
  </section>;
}

export function PipelineLoading() {
  return <SectionSkeleton minHeight={220} rows={3} label="Loading your pipeline" />;
}

export function ExchangePerformance({ vitals }: {
  vitals: ExchangeHealth
}) {
  return <section className="hw-card fg-surface" aria-label="Exchange performance">
    <div className="hw-card-head hw-attn-head">
      <div className="hw-attn-head-text">
        <h3 className="hw-card-title">Exchange performance</h3>
        <p className="hw-attn-sub">Exchanges in the last 90 days</p>
      </div>
    </div>
    <div className="hw-card-body">
      <div className="lw-performance-metrics">
        <div><strong>{vitals.medianDaysToExchange == null ? "—" : <><AnimatedNumber value={vitals.medianDaysToExchange} /> <small>days</small></>}</strong><span>Median to exchange</span></div>
        <div><strong>{vitals.within12WeekPct == null ? "—" : <><AnimatedNumber value={vitals.within12WeekPct} />%</>}</strong><span>Within 12 weeks</span></div>
      </div>
      <div className="lw-performance-chart">
        <WeeklyExchanges values={vitals.weeklyExchanges} asOf={vitals.weeklyExchangesAsOf} />
      </div>
    </div>
  </section>;
}

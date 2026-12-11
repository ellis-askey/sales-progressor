"use client";

// All Files → Forecast view. A real revenue/volume forecast that stays clean at
// any width and lets you hover for the story behind each month.
//
//  1. Confidence band — a shaded range between the CONFIDENT total (files far
//     enough along and healthy enough to trust the date) and the OPTIMISTIC
//     total (everything, including early/shaky files). The gap between the two
//     lines is the uncertainty, drawn as a band rather than pretended away.
//  2. Responsive — the chart is measured and drawn to its real pixel width
//     (ResizeObserver), so it never stretches or flattens on a wide screen.
//  3. Hover — mousing over the chart (or a month row) reveals that month's
//     files, likely vs at-risk split, and the realistic exchange window.
//  4. Fees / Files toggle — the book is fee-light (many self-progress files are
//     £0), so a pure fee curve can look empty. The Files basis forecasts how
//     many exchange each month instead, and never reads as nothing.
//
// Built from the rows themselves (fee basis matches the board / strip /
// Completions). Clicking a month drills in via ?exchanging=YYYY-MM.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { SelectableList } from "@/components/ui/SelectableList";
import { Tooltip } from "@/components/ui/Popover";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { CalendarBlank } from "@phosphor-icons/react";
import { DISPLAY_STAGES } from "@/lib/milestones/display-stages";
import { GlassCard } from "@/components/glass/GlassCard";
import { fileFeePence, type PipelineRow } from "./PipelineBoard";
import { riskLevelForRow } from "./TransactionRowView";
import { MonthlyTargetMenu } from "./MonthlyTargetMenu";
import { gbpCompact } from "./money";
import type { DisplayStageKey } from "@/lib/milestones/display-stages";
import { ChartTipPortal } from "@/components/agent/ChartTipPortal";

function exchangeDateOf(r: PipelineRow): Date | null {
  const raw = (r as { overridePredictedDate?: Date | string | null }).overridePredictedDate ?? r.expectedExchangeDate;
  return raw ? new Date(raw) : null;
}

// Confidence in a file actually exchanging on its predicted date: LIKELY (firm)
// when it's past the middle of the journey (enquiries onward) AND not high-risk;
// AT-RISK (shaky) when it's early-stage or flagged. Stage comes from the same
// engine the board uses (decorated onto the row as boardStage).
const ADVANCED = new Set<DisplayStageKey>(["enquiries", "contracts", "exchange", "completion"]);
function isLikely(r: PipelineRow): boolean {
  const advanced = r.boardStage ? ADVANCED.has(r.boardStage) : false;
  return advanced && riskLevelForRow(r) !== "high";
}

// Phase 2 — how wide a file's realistic exchange window is, in days each side of
// its predicted date. Advanced + healthy files land close to the date; early or
// high-risk files can drift. This spread is what turns a single predicted date
// into an earliest–latest window; today it's a sensible fixed spread, and it's
// the seam we later calibrate from real completed-sale history (Phase 3).
function windowDaysOf(r: PipelineRow): number {
  const advanced = r.boardStage ? ADVANCED.has(r.boardStage) : false;
  const high = riskLevelForRow(r) === "high";
  if (advanced && !high) return 5;   // firm
  if (advanced) return 11;           // advanced but shaky
  return 20;                         // early-stage: wide
}
const DAY_MS = 86_400_000;
const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

type Mode = "fees" | "files";

export function buildForecast(active: PipelineRow[], cy: number, cm: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(cy, cm - 1 + i, 1);
    const y = d.getFullYear();
    const m = d.getMonth(); // 0-indexed
    const key = `${y}-${String(m + 1).padStart(2, "0")}`;
    const files = active.filter((r) => {
      const ex = exchangeDateOf(r);
      return ex != null && ex.getFullYear() === y && ex.getMonth() === m;
    });
    let likelyFees = 0, riskFees = 0, likelyCount = 0, riskCount = 0;
    let earliest: Date | null = null, latest: Date | null = null;
    for (const f of files) {
      const fee = fileFeePence(f);
      if (isLikely(f)) { likelyFees += fee; likelyCount++; } else { riskFees += fee; riskCount++; }
      const ex = exchangeDateOf(f);
      if (ex) {
        const wd = windowDaysOf(f);
        const e = new Date(ex.getTime() - wd * DAY_MS);
        const l = new Date(ex.getTime() + wd * DAY_MS);
        if (!earliest || e < earliest) earliest = e;
        if (!latest || l > latest) latest = l;
      }
    }
    return {
      key,
      label: d.toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
      monthLabel: d.toLocaleDateString("en-GB", { month: "short" }),
      files,
      count: files.length,
      fees: likelyFees + riskFees,
      likelyFees, riskFees, likelyCount, riskCount,
      earliest, latest,
      isCurrent: i === 0,
    };
  });
}

export function ForecastView({
  active,
  monthKey,
  basePath,
  monthlyTargetPence = null,
  canEditTarget = false,
}: {
  active: PipelineRow[];
  monthKey: string; // current calendar month, "YYYY-MM"
  basePath: string;
  // Agency monthly fees goal (pence) + whether this user (director) can edit it.
  monthlyTargetPence?: number | null;
  canEditTarget?: boolean;
}) {
  const [cy, cm] = monthKey.split("-").map(Number); // cm is 1-indexed
  const [mode, setMode] = useState<Mode>("fees");
  const [hoverI, setHoverI] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(680); // measured chart width in px

  // Measure the plot so the chart draws to real pixels and never stretches.
  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect.width;
      if (cw && cw > 0) setW(cw);
    });
    ro.observe(el);
    if (el.clientWidth > 0) setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const buckets = useMemo(() => buildForecast(active, cy, cm), [active, cy, cm]);

  type Bucket = (typeof buckets)[number];
  const n = buckets.length;
  const undated = active.filter((r) => exchangeDateOf(r) == null).length;
  const totalFiles = buckets.reduce((s, b) => s + b.count, 0);

  const lowOf = (b: Bucket) => (mode === "fees" ? b.likelyFees : b.likelyCount);
  const highOf = (b: Bucket) => (mode === "fees" ? b.fees : b.count);
  const fmtVal = (v: number) => (mode === "fees" ? gbpCompact(v) : String(v));

  // ── Cumulative geometry (drawn in real pixels) ───────────────────────────────
  const cumLo: number[] = [];
  const cumHi: number[] = [];
  let rl = 0, rh = 0;
  for (const b of buckets) { rl += lowOf(b); cumLo.push(rl); rh += highOf(b); cumHi.push(rh); }
  const totalLo = cumLo[n - 1];
  const totalHi = cumHi[n - 1];
  const maxCum = Math.max(1, totalHi);

  const H = 168, padL = 8, padR = 8, padT = 18, padB = 22;
  const plotW = Math.max(1, w - padL - padR);
  const plotH = H - padT - padB;
  const xAt = (i: number) => padL + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const yAt = (v: number) => padT + plotH - (v / maxCum) * plotH;
  const loPts = cumLo.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
  const hiPts = cumHi.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
  const loLine = "M" + loPts.join(" L");
  const hiLine = "M" + hiPts.join(" L");
  const band = "M" + hiPts.join(" L") + " L" + [...loPts].reverse().join(" L") + " Z";

  const onMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = plotRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const step = n > 1 ? plotW / (n - 1) : plotW;
    const i = Math.max(0, Math.min(n - 1, Math.round((x - padL) / step)));
    setHoverI(i);
  };

  const hb = hoverI != null ? buckets[hoverI] : null;

  // ── Month-row bars ───────────────────────────────────────────────────────────
  const target = monthlyTargetPence;
  const maxBar = Math.max(1, mode === "fees" ? target ?? 0 : 0, ...buckets.map(highOf));
  const targetPct = mode === "fees" && target != null ? Math.min(100, (target / maxBar) * 100) : null;

  return (
    <GlassCard glassId="files-forecast" label="My files · Forecast" className="fc agent-bloom">
      <div className="fc-head">
        <div style={{ minWidth: 0 }}>
          <p className="fc-title">Exchange forecast</p>
          <p className="fc-sub">
            {totalFiles} {totalFiles === 1 ? "file" : "files"} predicted to exchange over the next 12 months.
            {undated > 0 && ` ${undated} active ${undated === 1 ? "file has" : "files have"} no predicted date yet.`}
          </p>
        </div>
        <div className="fc-total">
          <span className="fc-range">
            <span className="fc-range-lo tabnum">{fmtVal(totalLo)}</span>
            <span className="fc-range-sep">–</span>
            <span className="fc-range-hi tabnum">{fmtVal(totalHi)}</span>
          </span>
          <span className="fc-total-l">{mode === "fees" ? "forecast fees range" : "files exchanging range"}</span>
          <div className="fc-toggle" role="group" aria-label="Forecast basis">
            <button type="button" className={mode === "fees" ? "on" : ""} aria-pressed={mode === "fees"} onClick={() => setMode("fees")}>Fees</button>
            <button type="button" className={mode === "files" ? "on" : ""} aria-pressed={mode === "files"} onClick={() => setMode("files")}>Files</button>
          </div>
          {canEditTarget ? (
            <MonthlyTargetMenu currentPence={target ?? null} />
          ) : target != null ? (
            <span className="fc-target-static">Target £{Math.round(target / 100).toLocaleString("en-GB")}/mo</span>
          ) : null}
        </div>
      </div>

      {/* Confidence band — confident vs optimistic cumulative, drawn to real width */}
      <div className="fc-curve">
        <div className="fc-plot" ref={plotRef} onMouseMove={onMove} onMouseLeave={() => setHoverI(null)}>
          <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="fc-curve-svg" role="img"
            aria-label={`Forecast ${fmtVal(totalLo)} to ${fmtVal(totalHi)} over 12 months`}>
            <defs>
              <linearGradient id="fc-band" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--agent-coral)" stopOpacity="0.18" />
                <stop offset="1" stopColor="var(--agent-coral)" stopOpacity="0.03" />
              </linearGradient>
            </defs>
            <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} stroke="var(--agent-border-subtle)" strokeWidth="1" />
            <path d={band} fill="url(#fc-band)" />
            <path d={hiLine} fill="none" stroke="var(--agent-coral-deep)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d={loLine} fill="none" stroke="var(--agent-success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={xAt(n - 1)} cy={yAt(totalHi)} r="3.5" fill="var(--agent-coral-deep)" />
            <circle cx={xAt(n - 1)} cy={yAt(totalLo)} r="3.5" fill="var(--agent-success)" />
            {hoverI != null && (
              <>
                <line x1={xAt(hoverI)} y1={padT} x2={xAt(hoverI)} y2={padT + plotH} stroke="var(--agent-text-muted)" strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />
                <circle cx={xAt(hoverI)} cy={yAt(cumHi[hoverI])} r="4" fill="var(--agent-coral-deep)" stroke="#fff" strokeWidth="1.5" />
                <circle cx={xAt(hoverI)} cy={yAt(cumLo[hoverI])} r="4" fill="var(--agent-success)" stroke="#fff" strokeWidth="1.5" />
              </>
            )}
          </svg>
          {hb && hoverI != null && (() => {
            // Portalled to <body> so the frosted glass escapes the card backdrop
            // context (inline, it flattened to see-through). Anchored below the
            // plot's top edge, centred on the hovered month, in viewport space.
            const rect = plotRef.current?.getBoundingClientRect();
            if (!rect) return null;
            const sx = w > 0 ? rect.width / w : 1;
            return (
            <ChartTipPortal
              x={rect.left + xAt(hoverI) * sx}
              y={rect.top}
              place="below"
              className="fc-tip"
              maxWidth={240}
            >
              <div className="fc-tip-h">{hb.label}<span>{hb.count} {hb.count === 1 ? "file" : "files"}</span></div>
              {mode === "fees" ? (
                <>
                  <div className="fc-tip-r"><i className="lk" />Likely<b className="tabnum">{gbpCompact(hb.likelyFees)}</b></div>
                  <div className="fc-tip-r"><i className="rk" />At risk<b className="tabnum">{gbpCompact(hb.riskFees)}</b></div>
                </>
              ) : (
                <>
                  <div className="fc-tip-r"><i className="lk" />Firm date<b className="tabnum">{hb.likelyCount}</b></div>
                  <div className="fc-tip-r"><i className="rk" />Shaky date<b className="tabnum">{hb.riskCount}</b></div>
                </>
              )}
              {hb.count > 0 && hb.earliest && hb.latest && (
                <div className="fc-tip-d">likely {shortDate(hb.earliest)} – {shortDate(hb.latest)}</div>
              )}
            </ChartTipPortal>
            );
          })()}
        </div>
        <div className="fc-curve-cap">
          <span>
            <b className="tabnum fc-cap-lo">{fmtVal(totalLo)}</b> confident
            <span className="fc-cap-sep">·</span>
            <b className="tabnum fc-cap-hi">{fmtVal(totalHi)}</b> if it all lands
          </span>
          <span className="fc-curve-end">by {buckets[n - 1].label}</span>
        </div>
      </div>

      <div className="fc-rows">
        {buckets.map((b, i) => {
          const lo = lowOf(b), hi = highOf(b), risk = hi - lo;
          const delta = mode === "fees" && target != null ? b.fees - target : null;
          const showDelta = delta != null && (b.count > 0 || b.isCurrent);
          const valLabel = b.count > 0
            ? (mode === "fees" ? `${b.count} · ${gbpCompact(b.fees)}` : `${b.count} ${b.count === 1 ? "file" : "files"}`)
            : "";
          return (
            <div
              key={b.key}
              className={`fc-row${b.isCurrent ? " now" : ""}${hoverI === i ? " hot" : ""}`}
              onMouseEnter={() => setHoverI(i)}
              onMouseLeave={() => setHoverI(null)}
            >
              <span className="fc-month">
                {b.label}
                {b.isCurrent && <span className="fc-now-tag">This month</span>}
              </span>
              <div className="fc-bar-cell">
                <div className="fc-bar-wrap">
                  <span className="fc-bar-likely" style={{ width: `${(lo / maxBar) * 100}%` }} />
                  <span className="fc-bar-risk" style={{ width: `${(risk / maxBar) * 100}%` }} />
                </div>
                {targetPct != null && <span className="fc-target-line" style={{ left: `${targetPct}%` }} aria-hidden />}
              </div>
              <span className="fc-count">
                <span className="fc-count-v tabnum">{valLabel}</span>
                {showDelta && (
                  <span className={`fc-delta ${delta >= 0 ? "ahead" : "short"}`}>
                    {delta >= 0 ? `${gbpCompact(delta)} ahead` : `${gbpCompact(-delta)} short`}
                  </span>
                )}
              </span>
              {b.count > 0 ? (
                <Link href={`${basePath}?exchanging=${b.key}`} className="fc-open">View</Link>
              ) : (
                <span className="fc-open-none" aria-hidden />
              )}
            </div>
          );
        })}
      </div>

      <div className="fc-legend">
        <span><span className="fc-sw fc-sw-likely" />{mode === "fees" ? "Likely, advanced and healthy" : "Firm date, advanced and healthy"}</span>
        <span><span className="fc-sw fc-sw-risk" />{mode === "fees" ? "At risk, early or shaky" : "Shaky date, early or shaky"}</span>
        <span><span className="fc-sw fc-sw-band" />Confidence band</span>
      </div>
    </GlassCard>
  );
}

type ForecastBucket = ReturnType<typeof buildForecast>[number];
type Horizon = "monthly" | "cumulative";
const exactFees = (pence: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: pence % 100 === 0 ? 0 : 2 }).format(pence / 100);
const fileCount = (count: number) => `${count} ${count === 1 ? "file" : "files"}`;
const axisLabel = (value: number, mode: Mode) => mode === "fees" ? gbpCompact(value) : String(value);

export function ForecastSummary({ buckets, withoutPrediction, outsideHorizon }: {
  buckets: ForecastBucket[];
  withoutPrediction: number;
  outsideHorizon: number;
}) {
  const totals = buckets.reduce((a, b) => ({ higher: a.higher + b.likelyFees, total: a.total + b.fees, files: a.files + b.count }), { higher: 0, total: 0, files: 0 });
  return <section className="fg-surface fg-forecast-summary" aria-label="Twelve-month forecast">
    <div><span>Total forecast fees</span><strong><AnimatedNumber value={totals.total} format={exactFees} /></strong><small>Across {fileCount(totals.files)} in the next 12 months</small></div>
    <div><span>Higher-confidence fees</span><strong><AnimatedNumber value={totals.higher} format={exactFees} /></strong><small>From enquiries onwards, excluding high-risk files</small></div>
    <div><span>Outside this forecast</span><small>{fileCount(withoutPrediction)} without a predicted date</small><small>{fileCount(outsideHorizon)} dated outside the forecast period</small></div>
  </section>;
}

export function ForecastChart({ buckets, mode, horizon, selected, onSelect, target }: {
  buckets: ForecastBucket[]; mode: Mode; horizon: Horizon; selected: string; onSelect: (key: string) => void; target: number | null;
}) {
  let runningLow = 0;
  let runningHigh = 0;
  const points = buckets.map((bucket) => {
    const low = mode === "fees" ? bucket.likelyFees : bucket.likelyCount;
    const total = mode === "fees" ? bucket.fees : bucket.count;
    runningLow += low;
    runningHigh += total;
    return { bucket, low: horizon === "monthly" ? low : runningLow, total: horizon === "monthly" ? total : runningHigh };
  });
  const monthlyTarget = mode === "fees" && horizon === "monthly" ? target : null;
  const maximum = Math.max(1, monthlyTarget ?? 0, ...points.map((point) => point.total));
  const ceiling = Math.ceil(maximum / (mode === "fees" ? 200 : 2)) * (mode === "fees" ? 200 : 2);
  const selectedPoint = points.find(({ bucket }) => bucket.key === selected);
  return <div className="fg-forecast-chart" aria-label={`${horizon === "monthly" ? "Monthly" : "Cumulative"} ${mode} forecast`}>
    <div className="fg-forecast-axis" aria-hidden="true"><span>{axisLabel(ceiling, mode)}</span><span>{axisLabel(ceiling / 2, mode)}</span><span>{axisLabel(0, mode)}</span></div>
    <div className="fg-forecast-plot">
      {monthlyTarget != null && <div className="fg-forecast-target" aria-hidden="true" style={{ bottom: `calc(19px + (100% - 19px) * ${monthlyTarget / ceiling})` }} />}
      {points.map(({ bucket, low, total }) => <button type="button" key={bucket.key} aria-pressed={selected === bucket.key} onClick={() => onSelect(bucket.key)}
        aria-label={`${bucket.label}, ${mode === "fees" ? exactFees(total) : fileCount(total)}, ${mode === "fees" ? exactFees(low) : fileCount(low)} higher confidence`}>
        <span className="fg-forecast-columns" aria-hidden="true">
          <span className="fg-forecast-less" style={{ height: `${(total - low) / ceiling * 100}%` }} />
          <span className="fg-forecast-higher" style={{ height: `${low / ceiling * 100}%` }} />
        </span>
        <span className="fg-forecast-month-label" aria-hidden="true">{bucket.monthLabel}</span>
      </button>)}
    </div>
    {selectedPoint && <small className="fg-forecast-chart-readout" aria-live="polite">
      {horizon === "cumulative" ? "Through " : ""}{selectedPoint.bucket.label}: {mode === "fees" ? exactFees(selectedPoint.total) : fileCount(selectedPoint.total)} total, {mode === "fees" ? exactFees(selectedPoint.low) : fileCount(selectedPoint.low)} higher confidence
    </small>}
  </div>;
}

export function ForecastMonthOutlook({ buckets, selected, onSelect, target }: {
  buckets: ForecastBucket[]; selected: string; onSelect: (key: string) => void; target: number | null;
}) {
  return <section className="fg-surface fg-forecast-outlook" aria-label="Monthly outlook">
    <h3>Monthly outlook</h3>
    <SelectableList selectedKey={selected}>
      {buckets.map((bucket) => {
        const delta = target == null ? null : bucket.fees - target;
        return <button key={bucket.key} data-selectable-row={bucket.key} type="button" aria-pressed={bucket.key === selected} onClick={() => onSelect(bucket.key)}>
          <span><strong>{bucket.label}</strong><small>{bucket.isCurrent ? "This month" : fileCount(bucket.count)}</small></span>
          <span><strong>{exactFees(bucket.fees)}</strong>{delta != null && (bucket.count > 0 || bucket.isCurrent) && <small>{delta === 0 ? "On target" : `${exactFees(Math.abs(delta))} ${delta > 0 ? "above target" : "below target"}`}</small>}</span>
        </button>;
      })}
    </SelectableList>
  </section>;
}

export function ForecastPropertyCollection({ bucket, basePath, showAgency }: { bucket: ForecastBucket; basePath: string; showAgency?: boolean }) {
  return <section className="fg-surface fg-forecast-details" aria-label="Selected month forecast">
    <header className="fg-forecast-detail-head">
      <div><h3>{bucket.label}</h3><small>{fileCount(bucket.count)} with a predicted exchange</small></div>
      {bucket.count > 0 && <Link href={`${basePath}?exchanging=${bucket.key}`} className="hw-more">View month in List</Link>}
    </header>
    {bucket.count > 0 ? <>
      <div className="fg-forecast-confidence"><span><strong>{exactFees(bucket.likelyFees)}</strong> higher confidence</span><span><strong>{exactFees(bucket.riskFees)}</strong> less certain</span>
        {bucket.earliest && bucket.latest && <small>Estimated exchange window {shortDate(bucket.earliest)} to {shortDate(bucket.latest)}</small>}
      </div>
      <ul className="fg-forecast-files">{bucket.files.map((file) => {
        const date = exchangeDateOf(file);
        const stage = DISPLAY_STAGES.find((entry) => entry.key === file.boardStage);
        const [address, ...location] = file.propertyAddress.split(",").map((part) => part.trim());
        const people: Parameters<typeof AvatarIdentity>[0]["people"] = [];
        if (file.agentUser) people.push({ name: file.agentUser.name, image: file.agentUser.image, role: "Estate agent", identityRole: "agent" });
        if (file.assignedUser && file.assignedUser.id !== file.agentUser?.id) people.push({ name: file.assignedUser.name, image: file.assignedUser.image, role: "Sales progressor", identityRole: "progressor" });
        return <li key={file.id}>
          <Link className="fg-forecast-property" href={`${basePath}/${file.id}`}><PropertyThumb photoUrl={file.photoUrl} size={36} /><span><strong>{address}</strong><small>{location.join(", ")}</small>{showAgency && file.agency?.name && <small>{file.agency.name}</small>}</span></Link>
          <span><strong>{date && shortDate(date)}</strong><small>{stage?.name ?? "Stage unavailable"}</small></span>
          <span><strong>{exactFees(fileFeePence(file))}</strong><small>{isLikely(file) ? "Higher confidence" : "Less certain"}</small></span>
          <span>{people.length ? <AvatarIdentity people={people} size={22} neutral /> : <small>Unassigned</small>}</span>
        </li>;
      })}</ul>
    </> : <EmptyState icon={<CalendarBlank size={24} />} title="No forecast files this month" description="Choose another month to see its predicted exchanges." />}
  </section>;
}

export function FutureGlassForecast({ active, monthKey, basePath, monthlyTargetPence = null, canEditTarget, showAgency }: {
  active: PipelineRow[]; monthKey: string; basePath: string; monthlyTargetPence?: number | null; canEditTarget?: boolean; showAgency?: boolean;
}) {
  const [year, month] = monthKey.split("-").map(Number);
  const buckets = useMemo(() => buildForecast(active, year, month), [active, year, month]);
  const [mode, setMode] = useState<Mode>("fees");
  const [horizon, setHorizon] = useState<Horizon>("monthly");
  const [selection, select] = useState<string>();
  const selected = buckets.find((bucket) => bucket.key === selection) ?? buckets.find((bucket) => bucket.count > 0) ?? buckets[0];
  const bucketIds = new Set(buckets.flatMap((bucket) => bucket.files.map((file) => file.id)));
  const withoutPrediction = active.filter((file) => exchangeDateOf(file) == null);
  const outsideHorizon = active.filter((file) => exchangeDateOf(file) != null && !bucketIds.has(file.id));
  return <div className="fg-forecast fg-workspace-content">
    <ForecastSummary buckets={buckets} withoutPrediction={withoutPrediction.length} outsideHorizon={outsideHorizon.length} />
    <section className="fg-surface fg-forecast-visual" aria-label="Exchange forecast">
      <header>
        <div><h2>Exchange forecast</h2><small>{buckets[0].label} to {buckets[buckets.length - 1].label}</small></div>
        <div className="fg-forecast-controls">
          <GlassTabs futureGlass size="sm" aria-label="Forecast basis" value={mode} onValueChange={setMode} options={[{ value: "fees", label: "Fees" }, { value: "files", label: "Files" }]} />
          <GlassTabs futureGlass size="sm" aria-label="Forecast period display" value={horizon} onValueChange={setHorizon} options={[{ value: "monthly", label: "Monthly" }, { value: "cumulative", label: "Cumulative" }]} />
        </div>
      </header>
      <ForecastChart buckets={buckets} mode={mode} horizon={horizon} selected={selected.key} onSelect={select} target={monthlyTargetPence} />
      <div className="fg-forecast-legend"><span>Higher confidence</span><span>Less certain</span>
        <Tooltip neutral triggerLabel="About forecast confidence" content="Higher-confidence files are at enquiries or later and are not classified as high risk. All figures are estimates."><span className="hw-more">How this is calculated</span></Tooltip>
        {canEditTarget ? <MonthlyTargetMenu currentPence={monthlyTargetPence} /> : monthlyTargetPence != null && <small>{exactFees(monthlyTargetPence)} monthly target</small>}
      </div>
    </section>
    {(withoutPrediction.length > 0 || outsideHorizon.length > 0) && <details className="fg-surface fg-forecast-exclusions">
      <summary>Review files outside the forecast</summary>
      {([{ label: "No predicted date", files: withoutPrediction }, { label: "Predicted date outside the period", files: outsideHorizon }]).map(({ label, files }) => files.length > 0 && <div key={label}>
        <h3>{label}</h3>
        <ul>{files.map((file) => <li key={file.id}><Link className="hw-more" href={`${basePath}/${file.id}`}>{file.propertyAddress}</Link></li>)}</ul>
      </div>)}
    </details>}
    <div className="fg-forecast-workspace">
      <ForecastMonthOutlook buckets={buckets} selected={selected.key} onSelect={select} target={monthlyTargetPence} />
      <ForecastPropertyCollection bucket={selected} basePath={basePath} showAgency={showAgency} />
    </div>
  </div>;
}

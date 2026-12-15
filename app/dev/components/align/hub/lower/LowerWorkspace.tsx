"use client";

// LowerWorkspace — the redesigned remaining Hub, as one coherent composition beneath
// the signed-off operational workspace. Three bands, not six competing cards:
//   1) Pipeline — the 7-stage lifecycle as a connected progression (neutral ramp +
//      coral accent; semantic tone only on genuine overdue/quiet notes) with the
//      health vital signs integrated (value, fee, median-to-exchange, %≤12wk, the
//      8-week trend) — merging the old "at a glance" + "health" cards.
//   2) Performance — Exchange forecast (a proportional week-bar timeline) + Wins.
//   3) Insight — Service split / Clients (role-conditional) + Recent activity.
// Charts REUSE the canonical components/ui primitives (Sparkline, Donut, StackedBar,
// LegendItem); everything else uses the agreed FG tokens + fg-surface, matching the
// signed-off components. Navigation is real <Link>s; no business logic here.

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Popover } from "@/components/ui/Popover";
import "@/app/dev/futureglass/futureglass.css";
import "../hub.css";
import "./lower.css";
import { CheckCircle, ChatCircleText, Phone, ChatText, EnvelopeSimple, ArrowUpRight, ArrowDownRight, ChartBar, CalendarBlank, ClockCounterClockwise, ChartDonut, Trophy } from "@phosphor-icons/react";
import { Sparkline } from "@/components/ui/Sparkline";
import { Donut } from "@/components/ui/Donut";
import { LegendItem } from "@/components/ui/LegendItem";
import { moneyCompact, moneyFull } from "@/lib/format/money";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { ErrorState, NeutralCardEmpty } from "../states";
import { applyAgreedTokens, type Theme } from "../../standards";
import { usePreview } from "../preview-store";
import { FORECAST_PREVIEW } from "../preview-fixtures";
import { PipelinePerformance } from "./PipelinePerformance";
import { PipelineDial } from "./PipelineDial";
import { ClientPortfolioCard } from "./ClientPortfolioCard";
import type { LowerWorkspaceData, ServiceSplitView, PipelineView, ForecastView, ForecastWeekView, WinsView, InsightView, ActivityView, ActivityGlyph } from "./types";

const GLYPH: Record<ActivityGlyph, React.ReactNode> = {
  milestone: <CheckCircle size={15} weight="fill" />, whatsapp: <ChatCircleText size={15} />, call: <Phone size={15} />, sms: <ChatText size={15} />, email: <EnvelopeSimple size={15} />,
};

const CHART_DURATION = 600;

function ChartState({ state, children }: { state: string; children: React.ReactNode }) {
  const reduced = useReducedMotion() || (typeof document !== "undefined" && document.documentElement.dataset.rm === "1");
  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div key={state} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.12 }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

function ChartFill({ value, max }: { value: number; max: number }) {
  return (
    <span className="lw-chart-track" aria-hidden="true">
      <span className="lw-chart-fill" style={{ height: `${(value / max) * 100}%` }} />
    </span>
  );
}

export function PipelineBand({ p, onRetry }: { p: PipelineView | null; onRetry?: () => void }) {
  const v = p?.vitals;
  const hasStages = p?.stages.some((stage) => stage.count > 0 || stage.note != null);
  const hasHistory = v?.weeklyExchanges.some((value) => value > 0);
  const hasVitals = v && (v.activeFiles > 0 || v.exchangingSoon > 0 || v.needAttention > 0 ||
    v.medianDaysToExchange != null || v.within12WeekPct != null || v.comingUp != null);
  const empty = p && !hasStages && !hasHistory && !hasVitals;
  return (
    <section className="hw-card fg-surface lw-pipe" aria-label="Pipeline">
      <div className="hw-card-head lw-pipe-head">
        <div className="hw-attn-head-text"><h3 className="hw-card-title">Pipeline</h3></div>
        {v && v.activeFiles > 0 && <div className="lw-pipe-vitals-top">
          <Link href="/agent/transactions?filter=active" className="lw-kpi hw-attention-more" aria-label="Active files"><span className="lw-kpi-v"><AnimatedNumber value={v.activeFiles} duration={CHART_DURATION} /></span><span className="lw-kpi-l">active</span></Link>
          <span className="lw-kpi"><span className="lw-kpi-v">{v.pipelineValue}</span><span className="lw-kpi-l">{v.pipelineValueSub ?? "pipeline value"}</span></span>
        </div>}
      </div>
      <PipelineDial stages={p?.stages ?? []} />
      <ChartState state={!p ? "unavailable" : empty ? "empty" : "data"}>
        {!p || !v ? <ErrorState onRetry={onRetry} /> : empty ? (
          <NeutralCardEmpty icon={<ChartBar size={22} />} heading="No active sales" text="Sales will appear here as they progress." />
        ) : <>
          {hasStages && <PipelineStages stages={p.stages} />}
          <PipelinePerformance vitals={v} />
          <div className="lw-pipe-desktop-performance">
          {(hasVitals || hasHistory) && <div className="lw-vitals hw-reveal">
            {v.medianDaysToExchange != null && <Vital label="Median to exchange" value={`${v.medianDaysToExchange}d`} />}
            {v.within12WeekPct != null && <Vital label="Within 12 weeks" value={`${v.within12WeekPct}%`} />}
            {hasVitals && <Vital label="Exchanging soon" value={`${v.exchangingSoon}`} href={v.exchangingSoon > 0 ? "/agent/transactions?filter=exchanging-next-30-days" : undefined} />}
            {hasVitals && <Vital label="Need attention" value={`${v.needAttention}`} tone={v.needAttention > 0 ? "attention" : undefined} href={v.needAttention > 0 ? "/agent/work-queue" : undefined} />}
            {hasHistory && <PipelineExchangeTrend values={v.weeklyExchanges} />}
          </div>}
          {v.closingLinks ? <div className="lw-coming flex flex-wrap gap-x-4 gap-y-2">
            {v.closingLinks.map(({ label, href }) => <Link key={href} className="hw-attention-more" href={href}>{label}</Link>)}
          </div> : v.comingUp && <div className="lw-coming">{v.comingUp}</div>}
          </div>
        </>}
      </ChartState>
    </section>
  );
}

export function PipelineStages({ stages }: { stages: PipelineView["stages"] }) {
  const max = Math.max(1, ...stages.map((stage) => stage.count));
  return (
    <div className="lw-pipe-flow hw-reveal" role="list" aria-label="Sales by pipeline stage">
      {stages.map((s) => (
        <div key={s.id} role="listitem" className="lw-stage-item">
          <Link href={s.href} className="lw-stage" data-empty={s.count === 0 || undefined} data-completed={s.id === "completed" || undefined}>
            <span className="lw-stage-n"><AnimatedNumber value={s.count} duration={CHART_DURATION} /></span>
            <ChartFill value={s.count} max={max} />
            <span className="lw-stage-l">{s.label}</span>
            <span className="lw-stage-note" data-u={s.noteTone}>{s.note}</span>
          </Link>
        </div>
      ))}
    </div>
  );
}

export function PipelineExchangeTrend({ values }: { values: PipelineView["vitals"]["weeklyExchanges"] }) {
  return (
    <div className="lw-vital lw-vital-trend">
      <span className="lw-vital-l">Exchanges · 8 weeks</span>
      <span className="sr-only">Weekly exchanges, oldest to newest: {values.join(", ")}</span>
      <Sparkline values={values} height={30} color="var(--agent-coral-deep)" />
    </div>
  );
}

function Vital({ label, value, tone, href }: { label: string; value: string; tone?: "attention"; href?: string }) {
  if (href) return <Link href={href} className="hw-attention-more"><Vital label={label} value={value} tone={tone} /></Link>;
  return <div className="lw-vital"><span className="lw-vital-l">{label}</span><span className="lw-vital-v" data-u={tone}>{value}</span></div>;
}

// ── Band 2a: Exchange forecast (proportional week bars) ──
export function ForecastCard({ f, onRetry }: { f: ForecastView | null; onRetry?: () => void }) {
  const empty = f?.forecastTotal === 0;
  const activeWeeks = f?.weeks.filter((week) => week.count > 0) ?? [];
  const highestCount = Math.max(0, ...activeWeeks.map((week) => week.count));
  const busiestWeeks = activeWeeks.filter((week) => week.count === highestCount);
  const busiest = activeWeeks.length > 1 && busiestWeeks.length === 1 ? busiestWeeks[0] : null;
  return (
    <section className="hw-card fg-surface lw-fc" aria-label="Exchange forecast">
      <div className="hw-card-head hw-attn-head">
        <div className="hw-attn-head-text">
          <h3 className="hw-card-title">Exchange forecast</h3>
          {f && <p className="hw-attn-sub">{empty ? `Next ${f.weeks.length} weeks` : `${f.forecastTotal} in the next ${f.weeks.length} weeks${busiest ? `, busiest ${forecastWeekLabel(busiest.label).toLowerCase()}` : ""}`}</p>}
        </div>
      </div>
      <div className="hw-card-body">
        <ChartState state={!f ? "unavailable" : empty ? "empty" : "data"}>
          {!f ? <ErrorState onRetry={onRetry} /> : empty ? (
            <NeutralCardEmpty icon={<CalendarBlank size={22} />} heading="No exchanges forecast" text="Exchanges will appear here as dates are confirmed." />
          ) : <ForecastBars f={f} />}
        </ChartState>
      </div>
    </section>
  );
}

function forecastWeekLabel(label: string) {
  if (label === "This wk") return "This week";
  const offset = /^\+(\d+)w$/.exec(label)?.[1];
  return offset === "1" ? "In 1 week" : offset ? `In ${offset} weeks` : label;
}

function ForecastWeek({ week, max, showFee }: { week: ForecastWeekView; max: number; showFee: boolean }) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const weekLabel = forecastWeekLabel(week.label);
  const chart = <>
    <span className="lw-fc-count"><AnimatedNumber value={week.count} animateOnMount duration={CHART_DURATION} /></span>
    <ChartFill value={week.count} max={max} />
    <span className="lw-fc-lbl"><span className="lw-fc-label-full">{weekLabel}</span><span className="lw-fc-label-compact" aria-hidden="true">{week.label}</span></span>
    {showFee && <span className="lw-fc-fee">{week.compactFeeLabel ? <><span className="lw-fc-label-full">{week.feeLabel}</span><span className="lw-fc-label-compact" aria-hidden="true">{week.compactFeeLabel}</span></> : week.feeLabel}</span>}
  </>;
  return (
    <div className="lw-fc-week" data-current={week.isCurrent || undefined} data-empty={week.count === 0 || undefined}>
      {week.count > 0 && (week.files.length > 0 || (showFee && week.feeLabel)) ? (
        <Popover preset="popover" placement="bottom-start" width={240} focusFirstOnKeyboardOpen trigger={(open) => (
          <button ref={triggerRef} type="button" className="lw-fc-column" aria-expanded={open} aria-controls={open ? panelId : undefined}
            aria-label={`${weekLabel}: ${week.count} ${week.count === 1 ? "exchange" : "exchanges"}, view details`}>
            {chart}
          </button>
        )}>
          {close => <div id={panelId} className="lw-fc-details" role="region" aria-label={`${weekLabel} forecast details`}
            onKeyDown={(event) => {
              if (event.key === "Escape") triggerRef.current?.focus();
            }}>
            <div className="flex items-center justify-between gap-2">
              <strong>{weekLabel}</strong>
              <button type="button" className="agent-icon-btn agent-icon-btn-sm" aria-label="Close forecast details" onClick={() => {
                close();
                triggerRef.current?.focus();
              }}>×</button>
            </div>
            {showFee && (week.feeLabel || (week.feeUnknownCount ?? 0) > 0) && (
              <p>{[week.feeLabel ? `${week.feeLabel} expected fees` : null, (week.feeUnknownCount ?? 0) > 0 ? `${week.feeUnknownCount} without a price` : null].filter(Boolean).join(", ")}</p>
            )}
            {week.files.length > 0 && <ul>{week.files.map((file, index) => <li key={`${file.address}-${index}`}>
              <span>{file.address}</span>{showFee && file.feeLabel && <span>{file.feeLabel}</span>}
            </li>)}</ul>}
          </div>}
        </Popover>
      ) : <div className="lw-fc-column">{chart}</div>}
    </div>
  );
}

export function ForecastBars({ f }: { f: ForecastView }) {
  const max = Math.max(1, ...f.weeks.map((w) => w.count));
  return (
    <div className="lw-fc-bars hw-reveal" data-fees={f.showFee || undefined}>
      {f.weeks.map((week) => <ForecastWeek key={week.label} week={week} max={max} showFee={f.showFee} />)}
    </div>
  );
}

// ── Band 2b: Wins this month ──
export function WinsCard({ w }: { w: WinsView }) {
  return (
    <section className="hw-card fg-surface-celebration lw-wins" aria-label="Wins">
      <div className="hw-card-head lw-wins-head">
        <div className="hw-attn-head-text"><h3 className="hw-card-title">Wins</h3></div>
        <Trophy size={20} weight="fill" className="lw-wins-trophy" aria-hidden />
      </div>
      <div className="hw-card-body">
        {w.empty
          ? <NeutralCardEmpty icon={<Trophy size={22} />} heading="Your wins will show here" text="Confirmed exchanges and completions appear as the month builds." />
          : <div className="lw-wins-grid hw-reveal">
              {w.stats.map((s) => (
                <div className="lw-win" key={s.key}>
                  <span className="lw-win-big">{s.count != null ? <AnimatedNumber value={s.count} /> : s.big}</span>
                  <span className="lw-win-l">{s.label}</span>
                  {(s.sub || s.deltaPct != null) && (
                    <span className="lw-win-sub">
                      {s.deltaPct != null && <span className={`lw-delta${s.deltaPct >= 0 ? " up" : " down"}`}>{s.deltaPct >= 0 ? <ArrowUpRight size={11} weight="bold" /> : <ArrowDownRight size={11} weight="bold" />}{Math.abs(s.deltaPct)}%</span>}
                      {s.sub}
                    </span>
                  )}
                </div>
              ))}
            </div>}
      </div>
    </section>
  );
}

// ── Band 3a: Service split / Clients ──
export function InsightCard({ i }: { i: NonNullable<InsightView> }) {
  if (i.kind === "service-split") {
    return (
      <section className="hw-card fg-surface lw-split" aria-label="Service split">
        <div className="hw-card-head hw-attn-head"><div className="hw-attn-head-text"><h3 className="hw-card-title">Service split</h3><p className="hw-attn-sub">Who’s progressing your active sales</p></div></div>
        {i.selfManaged + i.outsourced === 0 ? (
          <div className="hw-card-body"><NeutralCardEmpty icon={<ChartDonut size={22} />} heading="No active files" text="The service split will appear when there are active files." /></div>
        ) : (
          <div className="hw-card-body lw-split-body hw-reveal">
            <ServiceSplitChart i={i} />
            <ServiceSplitLegend i={i} />
            <CompactServiceSplit i={i} />
          </div>
        )}
      </section>
    );
  }
  return <ClientPortfolioCard portfolio={i} />;
}

export function ServiceSplitChart({ i }: { i: ServiceSplitView }) {
  const reducedMotion = useReducedMotion();
  return (
    <div className="lw-split-chart">
      <Donut
        segments={[{ value: i.selfManaged, color: "var(--agent-coral-deep)" }, { value: i.outsourced, color: "var(--agent-info)" }]}
        size={120} thickness={14} reduceMotion={!!reducedMotion}
        center={<span className="lw-split-center"><span className="lw-split-total"><AnimatedNumber value={i.selfManaged + i.outsourced} animateOnMount duration={CHART_DURATION} /></span><span className="lw-split-total-l">active</span></span>}
      />
    </div>
  );
}

function ServiceSplitShare({ percent, feePence, unknownCount = 0 }: { percent: number; feePence: number | null; unknownCount?: number }) {
  const fullFee = feePence == null ? null : moneyFull(feePence);
  return (
    <span className="lw-split-pct">
      {percent}%
      {fullFee != null && (
        <>
          {" · "}
          <span className="lw-split-fee-full">{fullFee}</span>
          <span className="lw-split-fee-compact" aria-hidden="true" title={fullFee}>{moneyCompact(feePence)}</span>
        </>
      )}
      {/* Financial honesty: outsourced files with no computable fee (keeps the
          component's own middle-dot separator by design). */}
      {unknownCount > 0 && <>{" · "}<span className="lw-split-fee-unknown">{unknownCount} without a price</span></>}
    </span>
  );
}

function CompactServiceSplit({ i }: { i: ServiceSplitView }) {
  const total = Math.max(1, i.selfManaged + i.outsourced);
  const services = [
    { label: "Self-managed", colour: "var(--agent-coral-deep)", count: i.selfManaged, fee: i.feeSelfPence, withoutPrice: 0 },
    { label: "Our team", colour: "var(--agent-info)", count: i.outsourced, fee: i.feeOutPence, withoutPrice: i.feeOutUnknownCount ?? 0 },
  ];
  return <>
    <div className="lw-split-compact" aria-label="Sales by service type" role="group">
      {services.map(({ label, colour, count, fee, withoutPrice }) => (
        <div className="lw-split-group" key={label}>
          <LegendItem color={colour} label={label} />
          <div className="lw-split-metrics">
            <AnimatedNumber className="lw-split-number" value={count} animateOnMount duration={CHART_DURATION} />
            <span>{Math.round((count / total) * 100)}%</span>
            {fee != null && <>
              <span className="sr-only">{moneyFull(fee)}</span>
              <span aria-hidden="true" title={moneyFull(fee)}>{moneyCompact(fee)}</span>
            </>}
          </div>
          {withoutPrice > 0 && <span className="lw-split-support-label">{withoutPrice} without a price</span>}
        </div>
      ))}
    </div>
    {(i.savedHours > 0 || !!i.topAgencies?.length) && <div className="lw-split-support">
      {i.savedHours > 0 && <div className="lw-split-hours">
        <AnimatedNumber className="lw-split-number" value={i.savedHours} animateOnMount duration={CHART_DURATION} />
        <span className="lw-split-support-label">Estimated {i.savedHours === 1 ? "hour" : "hours"} of chasing saved</span>
      </div>}
      {!!i.topAgencies?.length && <div className="lw-split-agencies">
        <span className="lw-split-agency-title">Top agencies</span>
        <ul aria-label="Top agencies">
          {i.topAgencies.map(({ name, count }) => <li key={name}><span>{name}</span><span>{count}</span></li>)}
        </ul>
      </div>}
    </div>}
  </>;
}

export function ServiceSplitLegend({ i }: { i: ServiceSplitView }) {
  const total = Math.max(1, i.selfManaged + i.outsourced);
  return (
    <div className="lw-split-legend">
      <div className="lw-split-row"><LegendItem color="var(--agent-coral-deep)" value={`${i.selfManaged}`} label="Self-managed" /><ServiceSplitShare percent={Math.round((i.selfManaged / total) * 100)} feePence={i.feeSelfPence} /></div>
      <div className="lw-split-row"><LegendItem color="var(--agent-info)" value={`${i.outsourced}`} label="Our team" /><ServiceSplitShare percent={Math.round((i.outsourced / total) * 100)} feePence={i.feeOutPence} unknownCount={i.feeOutUnknownCount} /></div>
      {i.savedHours > 0 && <div className="lw-split-saved">Estimated {i.savedHours} {i.savedHours === 1 ? "hour" : "hours"} of chasing saved</div>}
      {i.topAgencies && i.topAgencies.length > 0 && <div className="lw-split-top">Top: {i.topAgencies.map((a) => `${a.name} (${a.count})`).join(", ")}</div>}
    </div>
  );
}

// ── Band 3b: Recent activity ──
export function ActivityCard({ a }: { a: ActivityView }) {
  return (
    <section className="hw-card fg-surface lw-activity" aria-label="Recent activity">
      <div className="hw-card-head hw-attn-head"><div className="hw-attn-head-text"><h3 className="hw-card-title">Recent activity</h3></div></div>
      <div className="hw-card-body">
        {a.items.length === 0 ? <NeutralCardEmpty icon={<ClockCounterClockwise size={22} />} heading="No recent activity" text="Updates across your files will appear here as they happen." />
          : <div className="hw-rows lw-timeline hw-reveal">{a.items.map((it, n) => (
              <Link href={it.href} className="hw-row lw-act-row" data-first={n === 0 || undefined} key={it.id}>
                <span className="lw-act-glyph" data-g={it.glyph} aria-hidden>{GLYPH[it.glyph]}</span>
                <span className="lw-act-main"><span className="lw-act-desc">{it.description}</span><span className="lw-act-ctx">{it.context}</span></span>
                <span className="lw-act-time">{it.timeAgo}</span>
              </Link>
            ))}</div>}
      </div>
    </section>
  );
}

export function ClientPortfolioUnavailable() {
  const router = useRouter();
  return <ClientPortfolioCard portfolio={null} onRetry={() => router.refresh()} />;
}

export function LowerWorkspace({ data, showUnavailableCharts = false, unavailableInsight, clientPortfolioSlot, part }: {
  data: LowerWorkspaceData; showUnavailableCharts?: boolean; unavailableInsight?: string; clientPortfolioSlot?: React.ReactNode; part?: "pipeline" | "cards";
}) {
  const router = useRouter();
  const onRetry = () => router.refresh();
  const unavailable = (title: string) => <section className="hw-card fg-surface" aria-label={title}><div className="hw-card-head"><h3 className="hw-card-title">{title}</h3></div><ErrorState onRetry={onRetry} /></section>;
  const { pipeline, wins, insight, activity } = data;
  const preview = usePreview();
  const forecast = preview.forecast ? FORECAST_PREVIEW : data.forecast; // account-exclusive dev preview
  // Apply the agreed tokens (incl. the AA -ink variants) theme-aware, matching the
  // signed-off operational workspace, so the lower sections sit in the same system.
  const [theme, setTheme] = useState<Theme>("sunset");
  useEffect(() => {
    const read = () => { const el = document.documentElement; setTheme(el.getAttribute("data-theme") === "dark" || el.getAttribute("data-night") === "true" ? "dark" : "sunset"); };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-night"] });
    return () => obs.disconnect();
  }, []);
  const tokenStyle = useMemo(() => applyAgreedTokens(theme) as CSSProperties, [theme]);
  // Two independently-stacking columns for the lower cards: each column flows on its
  // own, so a short card never leaves a gap beside a taller neighbour (deterministic,
  // not masonry — reading order is stable). Collapses to one column on a narrow
  // container. The Hub can place Pipeline in a separate composition.
  return (
    <div className="lw" style={tokenStyle}>
      {part !== "cards" && (pipeline || showUnavailableCharts) && <PipelineBand p={pipeline} onRetry={onRetry} />}
      {part !== "pipeline" && (forecast || showUnavailableCharts || wins || insight || activity || clientPortfolioSlot) && (
        <div className="lw-cols">
          <div className="lw-col">
            {(forecast || showUnavailableCharts) && <ForecastCard f={forecast} onRetry={onRetry} />}
            {clientPortfolioSlot ?? (insight ? <InsightCard i={insight} /> : unavailableInsight && unavailable(unavailableInsight))}
          </div>
          <div className="lw-col">
            {wins ? <WinsCard w={wins} /> : showUnavailableCharts && unavailable("Wins")}
            {activity ? <ActivityCard a={activity} /> : showUnavailableCharts && unavailable("Recent activity")}
          </div>
        </div>
      )}
    </div>
  );
}

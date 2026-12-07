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

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import "@/app/dev/futureglass/futureglass.css";
import "../hub.css";
import "./lower.css";
import { CheckCircle, ChatCircleText, Phone, ChatText, EnvelopeSimple, ArrowUpRight, ArrowDownRight, Trophy } from "@phosphor-icons/react";
import { Sparkline } from "@/components/ui/Sparkline";
import { Donut } from "@/components/ui/Donut";
import { LegendItem } from "@/components/ui/LegendItem";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { NeutralEmpty } from "../states";
import { applyAgreedTokens, type Theme } from "../../standards";
import { usePreview } from "../preview-store";
import { FORECAST_PREVIEW } from "../preview-fixtures";
import type { LowerWorkspaceData, PipelineView, ForecastView, WinsView, InsightView, ActivityView, ActivityGlyph } from "./types";

const GLYPH: Record<ActivityGlyph, React.ReactNode> = {
  milestone: <CheckCircle size={15} weight="fill" />, whatsapp: <ChatCircleText size={15} />, call: <Phone size={15} />, sms: <ChatText size={15} />, email: <EnvelopeSimple size={15} />,
};

// ── Band 1: Pipeline progression + vitals ──
function PipelineBand({ p }: { p: PipelineView }) {
  const max = Math.max(1, ...p.stages.map((s) => s.count));
  const v = p.vitals;
  return (
    <section className="hw-card fg-surface lw-pipe" aria-label="Pipeline">
      <div className="hw-card-head lw-pipe-head">
        <div className="hw-attn-head-text"><h3 className="hw-card-title">Pipeline</h3></div>
        <div className="lw-pipe-vitals-top">
          <span className="lw-kpi"><span className="lw-kpi-v"><AnimatedNumber value={v.activeFiles} /></span><span className="lw-kpi-l">active</span></span>
          <span className="lw-kpi"><span className="lw-kpi-v">{v.pipelineValue}</span><span className="lw-kpi-l">{v.pipelineValueSub ?? "pipeline value"}</span></span>
        </div>
      </div>
      <div className="lw-pipe-flow" role="list">
        {p.stages.map((s) => (
          <Link key={s.id} href={s.href} className="lw-stage" role="listitem" data-empty={s.count === 0 || undefined}>
            <span className="lw-stage-n"><AnimatedNumber value={s.count} /></span>
            <span className="lw-stage-track"><span className="lw-stage-fill" style={{ height: `${s.count ? Math.max(6, Math.round((s.count / max) * 100)) : 0}%` }} /></span>
            <span className="lw-stage-l">{s.label}</span>
            <span className="lw-stage-note" data-u={s.noteTone}>{s.note ?? " "}</span>
          </Link>
        ))}
      </div>
      <div className="lw-vitals">
        {v.medianDaysToExchange != null && <Vital label="Median to exchange" value={`${v.medianDaysToExchange}d`} />}
        {v.within12WeekPct != null && <Vital label="Within 12 weeks" value={`${v.within12WeekPct}%`} />}
        <Vital label="Exchanging soon" value={`${v.exchangingSoon}`} />
        <Vital label="Need attention" value={`${v.needAttention}`} tone={v.needAttention > 0 ? "attention" : undefined} />
        {v.weeklyExchanges.some((n) => n > 0) && (
          <div className="lw-vital lw-vital-trend">
            <span className="lw-vital-l">Exchanges · 8 weeks</span>
            <Sparkline values={v.weeklyExchanges} height={30} color="var(--agent-coral-deep)" />
          </div>
        )}
      </div>
      {v.comingUp && <div className="lw-coming">{v.comingUp}</div>}
    </section>
  );
}
function Vital({ label, value, tone }: { label: string; value: string; tone?: "attention" }) {
  return <div className="lw-vital"><span className="lw-vital-l">{label}</span><span className="lw-vital-v" data-u={tone}>{value}</span></div>;
}

// ── Band 2a: Exchange forecast (proportional week bars) ──
function ForecastCard({ f }: { f: ForecastView }) {
  const max = Math.max(1, ...f.weeks.map((w) => w.count));
  return (
    <section className="hw-card fg-surface lw-fc" aria-label="Exchange forecast">
      <div className="hw-card-head hw-attn-head"><div className="hw-attn-head-text"><h3 className="hw-card-title">Exchange forecast</h3><p className="hw-attn-sub">{f.total30 === 0 ? `Next ${f.weeks.length} weeks` : `${f.total30} in the next ${f.weeks.length} weeks${f.busiest ? ` · busiest ${f.busiest}` : ""}`}</p></div></div>
      <div className="hw-card-body">
        {/* A five-week all-zero forecast is a VALID dataset, not a positive/empty/error
            state — keep the timeline structure with accurate zero baselines. */}
        <div className="lw-fc-bars" data-zero={f.total30 === 0 || undefined}>
          {f.weeks.map((w) => (
            <div className={`lw-fc-week${w.isCurrent ? " is-current" : ""}`} key={w.label} title={w.files.length ? w.files.map((x) => `${x.address}${x.feeLabel ? ` · ${x.feeLabel}` : ""}`).join("\n") : `${w.label}: no exchanges forecast`}>
              <span className="lw-fc-count">{w.count || "0"}</span>
              <span className="lw-fc-bar" style={{ height: `${w.count ? Math.max(8, Math.round((w.count / max) * 100)) : 0}%` }} data-empty={w.count === 0 || undefined} />
              <span className="lw-fc-lbl">{w.label}</span>
              {f.showFee && w.feeLabel && <span className="lw-fc-fee">{w.feeLabel}</span>}
            </div>
          ))}
        </div>
        {f.total30 === 0 && <p className="lw-fc-zero">No exchanges forecast in this window. We&rsquo;ll show them here as dates confirm.</p>}
      </div>
    </section>
  );
}

// ── Band 2b: Wins this month ──
function WinsCard({ w }: { w: WinsView }) {
  return (
    <section className="hw-card fg-surface-celebration lw-wins" aria-label="Wins">
      <div className="hw-card-head lw-wins-head">
        <div className="hw-attn-head-text"><h3 className="hw-card-title">Wins</h3></div>
        <Trophy size={20} weight="fill" className="lw-wins-trophy" aria-hidden />
      </div>
      <div className="hw-card-body">
        {w.empty
          ? <div className="lw-wins-empty"><Trophy size={26} weight="fill" aria-hidden /><div className="lw-wins-empty-t">Your wins will show here</div><div className="lw-wins-empty-s">Confirmed exchanges and completions appear as the month builds.</div></div>
          : <div className="lw-wins-grid">
              {w.stats.map((s, i) => (
                <div className="lw-win" key={s.key} style={{ animationDelay: `${i * 70}ms` }}>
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
function InsightCard({ i }: { i: NonNullable<InsightView> }) {
  if (i.kind === "service-split") {
    const total = Math.max(1, i.selfManaged + i.outsourced);
    return (
      <section className="hw-card fg-surface lw-split" aria-label="Service split">
        <div className="hw-card-head hw-attn-head"><div className="hw-attn-head-text"><h3 className="hw-card-title">Service split</h3></div></div>
        <div className="hw-card-body lw-split-body">
          <div className="lw-split-chart">
            <Donut
              segments={[{ value: i.selfManaged, color: "var(--agent-coral-deep)" }, { value: i.outsourced, color: "var(--agent-info)" }]}
              size={120} thickness={14}
              center={<span className="lw-split-center"><span className="lw-split-total"><AnimatedNumber value={i.selfManaged + i.outsourced} /></span><span className="lw-split-total-l">active</span></span>}
            />
          </div>
          <div className="lw-split-legend">
            <div className="lw-split-row"><LegendItem color="var(--agent-coral-deep)" value={`${i.selfManaged}`} label="Self-managed" /><span className="lw-split-pct">{Math.round((i.selfManaged / total) * 100)}%{i.feeSelf ? ` · ${i.feeSelf}` : ""}</span></div>
            <div className="lw-split-row"><LegendItem color="var(--agent-info)" value={`${i.outsourced}`} label="Our team" /><span className="lw-split-pct">{Math.round((i.outsourced / total) * 100)}%{i.feeOut ? ` · ${i.feeOut}` : ""}</span></div>
            {i.savedHours > 0 && <div className="lw-split-saved">{i.savedHours} {i.savedHours === 1 ? "hour" : "hours"} of chasing saved</div>}
            {i.topAgencies && i.topAgencies.length > 0 && <div className="lw-split-top">Top: {i.topAgencies.map((a) => `${a.name} (${a.count})`).join(", ")}</div>}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="hw-card fg-surface lw-clients" aria-label="Clients">
      <div className="hw-card-head hw-attn-head"><div className="hw-attn-head-text"><h3 className="hw-card-title">Your clients</h3><p className="hw-attn-sub">{i.rows.length} {i.rows.length === 1 ? "agency" : "agencies"}</p></div></div>
      <div className="hw-card-body">
        {i.rows.length === 0 ? <NeutralEmpty text="No client agencies yet." />
          : <div className="hw-rows">{i.rows.map((r, n) => (
              <div className="hw-row" data-first={n === 0 || undefined} key={r.agencyName}><div className="lw-client-row">
                <span className="lw-client-name">{r.agencyName}</span>
                <span className="lw-client-meta">{r.activeSales} active · {r.pipeline}{r.fee ? ` · ${r.feeSet ? r.fee : "Set fee"}` : ""}</span>
              </div></div>
            ))}</div>}
      </div>
    </section>
  );
}

// ── Band 3b: Recent activity ──
function ActivityCard({ a }: { a: ActivityView }) {
  return (
    <section className="hw-card fg-surface lw-activity" aria-label="Recent activity">
      <div className="hw-card-head hw-attn-head"><div className="hw-attn-head-text"><h3 className="hw-card-title">Recent activity</h3></div></div>
      <div className="hw-card-body">
        {a.items.length === 0 ? <NeutralEmpty text="No recent activity." />
          : <div className="hw-rows lw-timeline">{a.items.map((it, n) => (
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

export function LowerWorkspace({ data }: { data: LowerWorkspaceData }) {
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
  // container. Pipeline is always the full-width lead.
  return (
    <div className="lw" style={tokenStyle}>
      {pipeline && <PipelineBand p={pipeline} />}
      {(forecast || wins || insight || activity) && (
        <div className="lw-cols">
          <div className="lw-col">
            {forecast && <ForecastCard f={forecast} />}
            {insight && <InsightCard i={insight} />}
          </div>
          <div className="lw-col">
            {wins && <WinsCard w={wins} />}
            {activity && <ActivityCard a={activity} />}
          </div>
        </div>
      )}
    </div>
  );
}

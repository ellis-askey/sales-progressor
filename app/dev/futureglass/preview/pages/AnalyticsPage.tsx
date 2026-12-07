"use client";

// Analytics — faithful to the real /agent/analytics, and a deliberate contrast
// to the operational pages: calm, numerical, and read-only. Nothing here chases
// or mutates; it reports. Everything is derived from the preview store via
// analyticsSummary() and the files themselves, so it moves with the scenario.

import { useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import { TrendUp, ChartBar, Timer, CurrencyGbp, Scales, Export, ChartLineUp } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { analyticsSummary } from "../data/streams";
import { SxSegmented, SxToast } from "../../studio/primitives";
import {
  PkPageHead, PkSection, PkCard, PkCardHead, PkStat, PkPill, PkAvatar, PkEmpty, PxBtn,
  fmtGBP, fmtGBPk,
} from "../kit/PageKit";

type Period = "week" | "month" | "year" | "all";
const PERIODS: { value: Period; label: string }[] = [
  { value: "week", label: "Week" }, { value: "month", label: "Month" },
  { value: "year", label: "Year" }, { value: "all", label: "All" },
];

const DAY = 86400000;
const T0 = Date.parse("2026-12-07T09:00:00.000Z");
const tnum = { fontVariantNumeric: "tabular-nums" as const };

export function AnalyticsPage() {
  const p = usePreview();
  const [period, setPeriod] = useState<Period>("month");
  const [toast, setToast] = useState(false);
  const s = useMemo(() => analyticsSummary(p.files), [p.files]);

  const createdSeries = s.monthly.map((m) => m.created);
  const exchangedSeries = s.monthly.map((m) => m.exchanged);
  const completedSeries = s.monthly.map((m) => Math.round((m.exchanged * s.completionRate) / 100));

  const solicitors = useMemo(() => {
    const m = new Map<string, { firm: string; ids: Set<string>; onTrack: number; days: number }>();
    for (const f of p.files) {
      for (const firm of [f.solicitors.vendorFirm, f.solicitors.purchaserFirm]) {
        if (!firm) continue;
        const e = m.get(firm) ?? { firm, ids: new Set<string>(), onTrack: 0, days: 0 };
        if (!e.ids.has(f.id)) {
          e.ids.add(f.id);
          if (f.health.risk === "none") e.onTrack += 1;
          e.days += Math.max(1, Math.round((T0 - Date.parse(f.createdAt)) / DAY));
        }
        m.set(firm, e);
      }
    }
    return [...m.values()]
      .map((e) => ({ firm: e.firm, count: e.ids.size, avgDays: Math.round(e.days / e.ids.size), onTrack: Math.round((e.onTrack / e.ids.size) * 100) }))
      .sort((a, b) => b.count - a.count);
  }, [p.files]);

  function onExport() {
    p.bar.triggers.background();
    setToast(true);
    window.setTimeout(() => setToast(false), 2600);
  }

  if (p.files.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead eyebrow="Performance" title="Analytics" sub="Your pipeline is empty, so there is nothing to report yet." />
        <PkCard soft>
          <PkEmpty icon={<ChartLineUp size={22} />} title="No analytics yet" desc="Once you have added sales and started exchanging, your conversion, speed and fee performance appear here." />
        </PkCard>
      </div>
    );
  }

  const speed = s.avgDaysToExchange;
  const speedPill = speed < 70 ? { tone: "ok" as const, label: "Fast" } : speed > 100 ? { tone: "warn" as const, label: "Slow" } : { tone: "info" as const, label: "Typical" };

  return (
    <div className="px-enter-stagger">
      <PkPageHead
        eyebrow="Performance"
        title="Analytics"
        sub="How the pipeline is converting, how quickly sales reach exchange, and where the fee income sits."
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <SxSegmented value={period} onChange={setPeriod} options={PERIODS} />
            <PxBtn variant="secondary" icon={<Export size={15} />} onClick={onExport}>Export</PxBtn>
          </div>
        }
      />

      {/* COUNTS — submitted / exchanged / completed, each with trend + delta */}
      <PkSection title="Volume this period">
        <div className="pk-grid pk-cols-3">
          <CountCard value={s.submitted} label="Submitted" series={createdSeries} />
          <CountCard value={s.exchanged} label="Exchanged" series={exchangedSeries} />
          <CountCard value={s.completed} label="Completed" series={completedSeries} />
        </div>
        <div style={{ display: "flex", gap: 32, marginTop: 14, flexWrap: "wrap" }}>
          <RateFact label="Exchange rate" value={`${s.exchangeRate}%`} note="of submitted" />
          <RateFact label="Completion rate" value={`${s.completionRate}%`} note="of exchanged" />
        </div>
      </PkSection>

      {/* FUNNEL + SPEED */}
      <div className="pk-grid pk-cols-2" style={{ marginTop: "var(--sp-section)", alignItems: "start" }}>
        <PkCard className="pad">
          <PkCardHead title={<><TrendUp size={17} /> Conversion funnel</>} />
          <Funnel submitted={s.submitted} exchanged={s.exchanged} completed={s.completed} exchangeRate={s.exchangeRate} completionRate={s.completionRate} />
        </PkCard>
        <PkCard className="pad">
          <PkCardHead title={<><Timer size={17} /> Speed to exchange</>} />
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 6 }}>
            <span className="pk-stat-num" style={{ fontSize: 44, ...tnum }}>{speed}</span>
            <span className="pk-stat-label">days on average</span>
            <span style={{ marginLeft: "auto" }}><PkPill tone={speedPill.tone}>{speedPill.label}</PkPill></span>
          </div>
          <SpeedGauge days={speed} />
          <p className="pk-metaline" style={{ marginTop: 10 }}>Measured from offer accepted to exchange of contracts. Fast is under 70 days; over 100 is worth investigating.</p>
        </PkCard>
      </div>

      {/* VALUE + FEES */}
      <PkSection title="Value and fees">
        <div className="pk-grid pk-cols-2">
          <PkCard className="pad">
            <div className="pk-card-title" style={{ marginBottom: 12 }}><CurrencyGbp size={17} /> Value</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <MoneyFact label="Pipeline value" value={fmtGBP(s.pipelineValuePence)} />
              <MoneyFact label="Value exchanged" value={fmtGBP(s.valueExchangedPence)} />
            </div>
          </PkCard>
          <PkCard className="pad">
            <div className="pk-card-title" style={{ marginBottom: 12 }}><CurrencyGbp size={17} /> Fees</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <MoneyFact label="Fee pipeline" value={fmtGBP(s.feePipelinePence)} />
              <MoneyFact label="Locked in" value={fmtGBP(s.lockedFeesPence)} />
              <MoneyFact label="Average fee" value={fmtGBP(s.avgFeePence)} />
            </div>
          </PkCard>
        </div>
      </PkSection>

      {/* VOLUME CHART */}
      <PkSection title="Submitted and exchanged by month">
        <PkCard className="pad">
          <VolumeChart monthly={s.monthly} />
        </PkCard>
      </PkSection>

      {/* SOLICITOR PERFORMANCE */}
      <PkSection title="Solicitor performance" note="Firms acting on your files">
        <PkCard>
          <div style={{ overflowX: "auto" }}>
            <table className="sx-table">
              <thead>
                <tr>
                  <th><Scales size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />Firm</th>
                  <th data-num="true">Files</th>
                  <th data-num="true">Avg days open</th>
                  <th data-num="true">On track</th>
                </tr>
              </thead>
              <tbody>
                {solicitors.map((row) => (
                  <tr key={row.firm}>
                    <td>{row.firm}</td>
                    <td data-num="true">{row.count}</td>
                    <td data-num="true">{row.avgDays}</td>
                    <td data-num="true">{row.onTrack}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PkCard>
      </PkSection>

      {/* TEAM LEADERBOARD */}
      <PkSection title="Team leaderboard" note="Conversion by negotiator">
        <PkCard>
          <div style={{ overflowX: "auto" }}>
            <table className="sx-table">
              <thead>
                <tr>
                  <th><ChartBar size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />Agent</th>
                  <th data-num="true">Submitted</th>
                  <th data-num="true">Exchanged</th>
                  <th data-num="true">Conversion</th>
                  <th data-num="true">Locked fees</th>
                </tr>
              </thead>
              <tbody>
                {s.leaderboard.map((row) => {
                  const agent = p.agents.find((a) => a.name === row.agent);
                  return (
                    <tr key={row.agent}>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                          {agent && <PkAvatar id={agent.id} size={24} />}{row.agent}
                        </span>
                      </td>
                      <td data-num="true">{row.submitted}</td>
                      <td data-num="true">{row.exchanged}</td>
                      <td data-num="true">{row.conversion}%</td>
                      <td data-num="true">{fmtGBPk(row.lockedPence)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </PkCard>
      </PkSection>

      <div style={{ position: "fixed", left: "50%", bottom: 90, transform: "translateX(-50%)", zIndex: 130 }}>
        <AnimatePresence>
          {toast && <SxToast key="export-toast" kind="success" title="Export ready" desc="Your analytics export is being prepared in the background." />}
        </AnimatePresence>
      </div>
    </div>
  );
}

function CountCard({ value, label, series }: { value: number; label: string; series: number[] }) {
  return (
    <PkCard style={{ position: "relative" }}>
      <span style={{ position: "absolute", top: 16, right: 16 }}><Sparkline data={series} /></span>
      <PkStat value={value} label={label} delta={deltaOf(series)} />
    </PkCard>
  );
}

function deltaOf(series: number[]): { dir: "up" | "down"; text: string } | undefined {
  if (series.length < 2) return undefined;
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  if (!prev) return undefined;
  const pct = Math.round(((last - prev) / prev) * 100);
  if (pct === 0) return undefined;
  return { dir: pct >= 0 ? "up" : "down", text: `${Math.abs(pct)}%` };
}

function Sparkline({ data }: { data: number[] }) {
  const w = 76, h = 26, pad = 2;
  if (data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => {
    const x = pad + (i / (data.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden style={{ display: "block", overflow: "visible" }}>
      <polyline points={pts} fill="none" stroke="var(--sx-text-3)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={w - pad} cy={h - pad - ((data[data.length - 1] - min) / span) * (h - pad * 2)} r={2.4} fill="var(--coral)" />
    </svg>
  );
}

function RateFact({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <div className="pk-stat-label">{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 7, marginTop: 2 }}>
        <span style={{ fontSize: 24, fontWeight: 540, letterSpacing: "-0.01em", color: "var(--sx-text)", ...tnum }}>{value}</span>
        <span className="pk-stat-label">{note}</span>
      </div>
    </div>
  );
}

function MoneyFact({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <span className="pk-stat-label">{label}</span>
      <span style={{ fontSize: 18, fontWeight: 540, letterSpacing: "-0.01em", color: "var(--sx-text)", ...tnum }}>{value}</span>
    </div>
  );
}

function Funnel({ submitted, exchanged, completed, exchangeRate, completionRate }: { submitted: number; exchanged: number; completed: number; exchangeRate: number; completionRate: number }) {
  const max = submitted || 1;
  const rows = [
    { label: "Submitted", value: submitted, pct: 100 },
    { label: "Exchanged", value: exchanged, pct: Math.round((exchanged / max) * 100) },
    { label: "Completed", value: completed, pct: Math.round((completed / max) * 100) },
  ];
  const conv = [exchangeRate, completionRate];
  return (
    <div style={{ marginTop: 6 }}>
      {rows.map((r, i) => (
        <div key={r.label}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 6 }}>
            <span style={{ fontSize: 13, color: "var(--sx-text)" }}>{r.label}</span>
            <span style={{ fontSize: 13, fontWeight: 540, color: "var(--sx-text)", ...tnum }}>{r.value}</span>
          </div>
          <div style={{ height: 12, borderRadius: 999, background: "var(--sx-sunken)", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(2, r.pct)}%`, height: "100%", background: "var(--coral)", borderRadius: 999 }} />
          </div>
          {i < 2 && (
            <div className="pk-metaline" style={{ justifyContent: "center", margin: "8px 0", fontSize: 11.5 }}>
              {conv[i]}% carried through
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function SpeedGauge({ days }: { days: number }) {
  // 40..130 day range mapped to the track; marker sits at the current average.
  const lo = 40, hi = 130;
  const pos = Math.min(100, Math.max(0, ((days - lo) / (hi - lo)) * 100));
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ position: "relative", height: 8, borderRadius: 999, background: "linear-gradient(90deg, var(--sx-ok-bg), var(--sx-sunken) 55%, var(--sx-warn-bg))" }}>
        <span style={{ position: "absolute", top: -3, left: `calc(${pos}% - 7px)`, width: 14, height: 14, borderRadius: 999, background: "var(--sx-surface)", border: "2px solid var(--coral)", boxShadow: "var(--sx-shadow-sm)" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 7 }}>
        <span className="pk-stat-label">Fast</span>
        <span className="pk-stat-label">Typical</span>
        <span className="pk-stat-label">Slow</span>
      </div>
    </div>
  );
}

function VolumeChart({ monthly }: { monthly: { label: string; created: number; exchanged: number }[] }) {
  const w = 560, h = 180, padT = 12, padB = 30, padX = 10;
  const max = Math.max(...monthly.flatMap((m) => [m.created, m.exchanged]), 1);
  const groups = monthly.length;
  const gw = (w - padX * 2) / groups;
  const barW = Math.min(18, (gw - 10) / 2);
  const gap = 4;
  const plotH = h - padT - padB;
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  return (
    <div>
      <div style={{ display: "flex", gap: 18, marginBottom: 12 }}>
        <Legend swatch="color-mix(in srgb, var(--sx-text) 22%, transparent)" label="Submitted" />
        <Legend swatch="var(--coral)" label="Exchanged" />
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ display: "block", maxWidth: w, margin: "0 auto" }} role="img" aria-label="Submitted and exchanged volume by month">
        <line x1={padX} y1={padT + plotH} x2={w - padX} y2={padT + plotH} stroke="var(--sx-hair)" strokeWidth={1} />
        {monthly.map((m, i) => {
          const cx = padX + i * gw + gw / 2;
          const x0 = cx - barW - gap / 2;
          const x1 = cx + gap / 2;
          return (
            <g key={m.label}>
              <rect x={x0} y={y(m.created)} width={barW} height={padT + plotH - y(m.created)} rx={3} fill="color-mix(in srgb, var(--sx-text) 22%, transparent)" />
              <rect x={x1} y={y(m.exchanged)} width={barW} height={padT + plotH - y(m.exchanged)} rx={3} fill="var(--coral)" />
              <text x={cx} y={h - 10} textAnchor="middle" fontSize={11} fill="var(--sx-meta)" style={tnum}>{m.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="pk-metaline" style={{ fontSize: 12 }}>
      <span style={{ width: 10, height: 10, borderRadius: 3, background: swatch, display: "inline-block" }} /> {label}
    </span>
  );
}

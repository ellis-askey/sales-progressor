"use client";

// ForecastCharts — lightweight, dependency-free SVG charts for the expanded card.
// Three metrics over the next 24h: temperature (smooth area), precipitation chance
// (bars) and wind (line). Responsive via a fixed viewBox + width:100%. Colours are
// translucent white so they stay legible over any atmospheric background.

import type { HourPoint } from "../fixtures";

export type Metric = "temp" | "precip" | "wind";

const W = 320;
const H = 110;
const PAD_X = 8;
const PAD_T = 18;
const PAD_B = 18;

function niceRange(values: number[], metric: Metric): [number, number] {
  if (metric === "precip") return [0, 100];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  if (metric === "wind") return [0, Math.max(10, Math.ceil(hi / 5) * 5)];
  const pad = Math.max(1, (hi - lo) * 0.25);
  return [Math.floor(lo - pad), Math.ceil(hi + pad)];
}

function smoothPath(pts: [number, number][]): string {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const mx = (x0 + x1) / 2;
    d += ` C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

export function HourlyChart({ hours, metric }: { hours: HourPoint[]; metric: Metric }) {
  const values = hours.map((h) => (metric === "temp" ? h.tempC : metric === "precip" ? h.precipPct : h.windMph));
  const [lo, hi] = niceRange(values, metric);
  const plotW = W - PAD_X * 2;
  const plotH = H - PAD_T - PAD_B;
  const x = (i: number) => PAD_X + (i / (hours.length - 1)) * plotW;
  const y = (v: number) => PAD_T + plotH - ((v - lo) / Math.max(1e-3, hi - lo)) * plotH;

  const unit = metric === "temp" ? "°" : metric === "precip" ? "%" : "";
  const accent =
    metric === "temp" ? "rgba(255,196,120,0.95)" : metric === "precip" ? "rgba(140,196,255,0.95)" : "rgba(190,230,255,0.9)";

  const pts = values.map((v, i) => [x(i), y(v)] as [number, number]);
  const ticks = [0, 6, 12, 18, 23];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="none" role="img" aria-label={`${metric} over the next 24 hours`} style={{ display: "block" }}>
      <defs>
        <linearGradient id={`wl-fill-${metric}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.38" />
          <stop offset="100%" stopColor={accent} stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* horizontal guide lines */}
      {[0, 0.5, 1].map((g) => (
        <line key={g} x1={PAD_X} x2={W - PAD_X} y1={PAD_T + g * plotH} y2={PAD_T + g * plotH} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      ))}

      {metric === "precip" ? (
        values.map((v, i) => {
          const bx = x(i);
          const bh = ((v - lo) / Math.max(1e-3, hi - lo)) * plotH;
          const bw = plotW / hours.length - 1.5;
          return <rect key={i} x={bx - bw / 2} y={PAD_T + plotH - bh} width={Math.max(1, bw)} height={Math.max(0, bh)} rx="1.5" fill={accent} opacity="0.8" />;
        })
      ) : (
        <>
          <path d={`${smoothPath(pts)} L ${x(hours.length - 1)} ${PAD_T + plotH} L ${x(0)} ${PAD_T + plotH} Z`} fill={`url(#wl-fill-${metric})`} />
          <path d={smoothPath(pts)} fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {/* current-value marker (first point) */}
      <circle cx={x(0)} cy={y(values[0])} r="3" fill="#fff" />
      <text x={x(0)} y={y(values[0]) - 7} fill="#fff" fontSize="10" fontWeight="700" textAnchor="middle" style={{ paintOrder: "stroke", textShadow: "0 1px 3px rgba(0,0,0,0.5)" }}>
        {Math.round(values[0])}{unit}
      </text>

      {/* hour ticks */}
      {ticks.map((i) => (
        <text key={i} x={x(i)} y={H - 5} fill="rgba(255,255,255,0.7)" fontSize="9" textAnchor="middle">
          {i === 0 ? "Now" : `${hours[i].hour}:00`}
        </text>
      ))}
    </svg>
  );
}

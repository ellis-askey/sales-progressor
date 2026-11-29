// Hand-rolled SVG charts for the Command Centre business-ops workspaces. No chart
// library (the CC convention — bars are divs/SVG, per the pulse/spark pattern).
// Pure, server-safe (no state); native <title> gives hover tooltips. Dark theme.

import type { ReactNode } from "react";

const AXIS = "#262626";
const GRID = "#1a1a1a";
const TEXT = "#737373";

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

// ─── Area / line chart (cash flow, balance, trend) ───────────────────────────
export function AreaChart({
  points,
  height = 160,
  color = "#2563eb",
  fmt,
  zeroLine = false,
}: {
  points: { label: string; value: number }[];
  height?: number;
  color?: string;
  fmt?: (v: number) => string;
  zeroLine?: boolean; // show a baseline at 0 (for series that go negative)
}) {
  const w = 720;
  const h = height;
  const padL = 8;
  const padR = 8;
  const padT = 10;
  const padB = 20;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  if (!points.length) return <ChartEmpty height={height} />;

  const vals = points.map((p) => p.value);
  const rawMax = Math.max(0, ...vals);
  const rawMin = Math.min(0, ...vals);
  const max = niceMax(rawMax || 1);
  const min = rawMin < 0 ? -niceMax(-rawMin) : 0;
  const span = max - min || 1;

  const x = (i: number) => padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => padT + innerH - ((v - min) / span) * innerH;

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${y(min).toFixed(1)} L${x(0).toFixed(1)},${y(min).toFixed(1)} Z`;
  const zeroY = y(0);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" role="img">
      <defs>
        <linearGradient id={`g-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {(zeroLine || min < 0) && (
        <line x1={padL} y1={zeroY} x2={w - padR} y2={zeroY} stroke={AXIS} strokeWidth="1" strokeDasharray="3 3" />
      )}
      <path d={area} fill={`url(#g-${color.replace("#", "")})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.value)} r="2.5" fill={color} />
          <title>{`${p.label}: ${fmt ? fmt(p.value) : p.value}`}</title>
        </g>
      ))}
      {points.map((p, i) =>
        i % Math.ceil(points.length / 12) === 0 ? (
          <text key={`l${i}`} x={x(i)} y={h - 6} fontSize="9" fill={TEXT} textAnchor="middle">
            {p.label}
          </text>
        ) : null,
      )}
    </svg>
  );
}

// ─── Grouped bar chart (revenue by month, budget vs actual, revenue vs cost) ──
export function BarChart({
  groups,
  height = 170,
  fmt,
  series,
}: {
  groups: { label: string; values: number[] }[];
  height?: number;
  fmt?: (v: number) => string;
  series: { name: string; color: string }[];
}) {
  const w = 720;
  const h = height;
  const padL = 8;
  const padR = 8;
  const padT = 10;
  const padB = 22;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  if (!groups.length) return <ChartEmpty height={height} />;

  const allVals = groups.flatMap((g) => g.values);
  const max = niceMax(Math.max(1, ...allVals));
  const groupW = innerW / groups.length;
  const barGap = 3;
  const barW = Math.max(2, (groupW - 10 - barGap * (series.length - 1)) / series.length);
  const y = (v: number) => padT + innerH - (v / max) * innerH;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img">
      <line x1={padL} y1={padT + innerH} x2={w - padR} y2={padT + innerH} stroke={AXIS} strokeWidth="1" />
      {groups.map((g, gi) => {
        const gx = padL + gi * groupW + 5;
        return (
          <g key={gi}>
            {g.values.map((v, si) => {
              const bx = gx + si * (barW + barGap);
              const by = y(v);
              return (
                <g key={si}>
                  <rect x={bx} y={by} width={barW} height={padT + innerH - by} fill={series[si]?.color ?? "#2563eb"} rx="1.5" />
                  <title>{`${g.label} · ${series[si]?.name}: ${fmt ? fmt(v) : v}`}</title>
                </g>
              );
            })}
            {gi % Math.ceil(groups.length / 12) === 0 && (
              <text x={gx + (groupW - 10) / 2} y={h - 7} fontSize="9" fill={TEXT} textAnchor="middle">
                {g.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ─── Horizontal proportion bars (expenditure by category, concentration) ──────
export function ProportionBars({
  rows,
  fmt,
}: {
  rows: { label: string; value: number; color?: string }[];
  fmt?: (v: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <ChartEmpty height={80} />;
  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="w-32 shrink-0 truncate text-[11px] text-neutral-400" title={r.label}>
            {r.label}
          </div>
          <div className="relative h-4 flex-1 overflow-hidden rounded bg-[#161616]">
            <div
              className="h-full rounded"
              style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? "#2563eb", opacity: 0.85 }}
            />
          </div>
          <div className="w-20 shrink-0 text-right text-[11px] tabular-nums text-neutral-300">
            {fmt ? fmt(r.value) : r.value}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChartLegend({ series }: { series: { name: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {series.map((s) => (
        <div key={s.name} className="flex items-center gap-1.5 text-[11px] text-neutral-400">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          {s.name}
        </div>
      ))}
    </div>
  );
}

function ChartEmpty({ height }: { height: number }): ReactNode {
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-dashed border-neutral-800 text-[11px] text-neutral-600"
      style={{ height }}
    >
      No data yet
    </div>
  );
}

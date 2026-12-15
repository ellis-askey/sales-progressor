"use client";

// Canonical donut / ring chart. Extracted 2026-11-21 from the hub's ServiceSplitDonut
// (the "who's managing" split) and generalised: pass `segments` (value + colour). recharts
// stays the engine; this just gives every donut in the app one component + sizing. An
// all-zero series renders a single faint ring so the slot never collapses.

import type { ReactNode } from "react";
import { PieChart, Pie, Cell } from "recharts";

export function Donut({
  segments,
  size = 92,
  thickness = 10,
  reduceMotion = false,
  center,
}: {
  segments: { value: number; color: string }[];
  size?: number;
  /** Ring thickness in px (outer − inner). */
  thickness?: number;
  reduceMotion?: boolean;
  /** Optional content rendered perfectly centred in the ring's hole (a figure +
   *  label). Centred on the ACTUAL chart box so it stays optically correct across
   *  sizes / values / themes — no per-value offsets. */
  center?: ReactNode;
}) {
  const c = size / 2;
  const outer = c - 8;
  const inner = outer - thickness;
  const hasData = segments.some((s) => s.value > 0);
  const data = hasData
    ? segments.filter((s) => s.value > 0)
    : [{ value: 1, color: "rgba(var(--agent-shadow-rgb),0.09)" }];

  const chart = (
    // margin 0 so the pie's cx/cy = size/2 is the TRUE box centre (recharts' default
    // chart margin otherwise offsets the ring up-left of the box, leaving the HTML
    // `center` overlay — which is centred on the box — off-centre relative to the ring).
    <PieChart width={size} height={size} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
      <Pie
        data={data}
        cx={c}
        cy={c}
        innerRadius={inner}
        outerRadius={outer}
        dataKey="value"
        {...(reduceMotion ? { isAnimationActive: false } : {})}
        strokeWidth={0}
        startAngle={90}
        endAngle={-270}
      >
        {data.map((entry, i) => (
          <Cell key={i} fill={entry.color} />
        ))}
      </Pie>
    </PieChart>
  );

  if (center === undefined) return chart;
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {chart}
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", pointerEvents: "none", lineHeight: 1 }}>
        {center}
      </div>
    </div>
  );
}

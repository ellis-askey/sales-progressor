"use client";

// Canonical proportional ratio meter — shows how a single whole splits across two
// or more named parts (e.g. "with sellers" vs "with buyers"). It composes the
// canonical StackedBar renderer and adds the things a bare StackedBar lacks:
//   • the proportional math, so callers pass RAW COUNTS, not percentages;
//   • genuine zero handling — a 0-value part contributes no width, and a zero
//     total renders the empty state instead of NaN%;
//   • loading / empty / unavailable states as first-class presentations;
//   • an accessible group label carrying the live values;
//   • responsive width and reduced-motion-aware width easing.
// Keep it a ratio of whatever counts the caller already has — it never counts
// anything itself. Pair with LegendItem when a colour key is wanted.

import type { CSSProperties, ReactNode } from "react";
import { StackedBar } from "./StackedBar";
import "./RatioMeter.css";

export type RatioMeterPart = {
  /** Raw count — same unit across all parts. */
  value: number;
  /** Fill colour (token or literal). */
  color: string;
  /** Short label used in the caption and the accessible summary. */
  label: string;
  /** Render this part's fill at reduced opacity (e.g. a de-emphasised remainder). */
  dim?: boolean;
};

// "partial" renders the bar like "ready" but is the honest state when the parts
// don't account for the whole `total` — the unfilled remainder shows as track.
export type RatioMeterState = "ready" | "partial" | "loading" | "empty" | "unavailable";

export function RatioMeter({
  parts,
  label,
  total,
  height = 5,
  state = "ready",
  loadingText = "Loading",
  emptyText = "Nothing yet",
  unavailableText = "Unavailable",
  caption,
  className,
  style,
}: {
  parts: RatioMeterPart[];
  /** Accessible name for the whole meter (e.g. "Distribution by solicitor side"). */
  label: string;
  /** Denominator override; defaults to the sum of the (non-negative) part values. */
  total?: number;
  height?: number;
  state?: RatioMeterState;
  loadingText?: string;
  emptyText?: string;
  unavailableText?: string;
  /** Replace the default caption. Default: each part's "value label", spaced apart. */
  caption?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const sum = total ?? parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  // A ready/partial meter with nothing in it is an empty meter, not a NaN one.
  const resolved: RatioMeterState = (state === "ready" || state === "partial") && sum <= 0 ? "empty" : state;
  // "ready" and "partial" both draw the bar; partial simply leaves an unfilled
  // remainder when the parts don't sum to `total`.
  const ready = resolved === "ready" || resolved === "partial";

  const summary = parts.map((p) => `${p.value} ${p.label}`).join(", ");
  const stateText =
    resolved === "loading" ? loadingText : resolved === "unavailable" ? unavailableText : emptyText;

  return (
    <figure
      className={`rmeter${className ? ` ${className}` : ""}`}
      data-state={resolved}
      style={style}
      aria-label={ready ? `${label}: ${summary}` : `${label}: ${stateText}`}
    >
      {ready ? (
        <StackedBar
          height={height}
          style={{ borderRadius: 6 }}
          segments={parts.map((p) => ({
            pct: sum > 0 ? (Math.max(0, p.value) / sum) * 100 : 0,
            color: p.color,
            dim: p.dim,
          }))}
        />
      ) : (
        <div className="rmeter-track" aria-hidden style={{ height }} />
      )}
      <figcaption>
        {caption ??
          (ready ? (
            parts.map((p) => (
              <span key={p.label}>
                {p.value} {p.label}
              </span>
            ))
          ) : (
            <span className="rmeter-state">{stateText}</span>
          ))}
      </figcaption>
    </figure>
  );
}

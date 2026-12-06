"use client";

// ReviewPanel — the discreet, accessible review surface. It is deliberately NOT
// part of the proposed application interface: utilitarian dark chrome, fixed to
// the corner, collapsed by default, so the app can be experienced naturally. It
// drives the shared preview preferences and scenarios, and offers the comparison
// tool. Everything here is evaluation-only.

import { useState } from "react";
import { SlidersHorizontal, X, ArrowSquareOut, ArrowCounterClockwise } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { SCENARIO_ORDER, makeScenario } from "../data/scenarios";

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="px-seg">
      {options.map((o) => (
        <button key={o.v} data-on={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  );
}

export function ReviewPanel() {
  const p = usePreview();
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button className="px-review-toggle" onClick={() => setOpen(true)} aria-label="Open review controls">
        <SlidersHorizontal size={16} weight="bold" /> Review
      </button>
    );
  }

  return (
    <div className="px-review" role="dialog" aria-label="Preview review controls">
      <div className="px-review-title">
        <b>Review controls</b>
        <button className="px-review-x" onClick={() => setOpen(false)} aria-label="Close review controls"><X size={16} /></button>
      </div>
      <p style={{ fontSize: 11.5, color: "#9a958c", margin: "0 0 4px", lineHeight: 1.4 }}>
        An isolated, simulated preview. Nothing here sends email or touches live sales.
      </p>

      <h4>Scenario</h4>
      <div className="px-scenarios">
        {SCENARIO_ORDER.map((id) => {
          const sc = makeScenario(id);
          return (
            <button key={id} className="px-scenario" data-on={p.scenario === id} onClick={() => p.setScenario(id)} title={sc.blurb}>
              <b>{sc.label}</b>
              <span>{sc.blurb}</span>
            </button>
          );
        })}
      </div>

      <h4>Appearance</h4>
      <div className="px-review-row"><span>Theme</span><Seg value={p.theme} onChange={p.setTheme} options={[{ v: "light", label: "Light" }, { v: "dark", label: "Dark" }]} /></div>
      <div className="px-review-row"><span>Density</span><Seg value={p.density} onChange={p.setDensity} options={[{ v: "compact", label: "Compact" }, { v: "balanced", label: "Balanced" }, { v: "comfortable", label: "Comfort" }]} /></div>
      <div className="px-review-row"><span>Viewport</span><Seg value={p.viewport} onChange={p.setViewport} options={[{ v: "desktop", label: "Desktop" }, { v: "mobile", label: "Mobile" }]} /></div>

      <h4>Primary action (§14)</h4>
      <Seg value={p.accent} onChange={p.setAccent} options={[{ v: "ink", label: "Neutral ink" }, { v: "coral", label: "Accessible coral" }, { v: "deep", label: "Deeper coral" }]} />

      <h4>Effects & motion</h4>
      <div className="px-review-row"><span>Graphical effects</span><Seg value={p.glass} onChange={p.setGlass} options={[{ v: "full", label: "Full glass" }, { v: "reduced", label: "Reduced" }]} /></div>
      <div className="px-review-row"><span>Motion</span><Seg value={p.reducedMotion ? "reduced" : "full"} onChange={(v) => p.setReducedMotion(v === "reduced")} options={[{ v: "full", label: "Full" }, { v: "reduced", label: "Reduced" }]} /></div>

      <h4>Tools</h4>
      <div className="px-review-row"><span>Compare with current TSP</span><Seg value={p.compare ? "on" : "off"} onChange={(v) => p.setCompare(v === "on")} options={[{ v: "off", label: "Off" }, { v: "on", label: "On" }]} /></div>

      <div style={{ display: "grid", gap: 7, marginTop: 14 }}>
        <button className="px-review-btn" onClick={p.resetData}><ArrowCounterClockwise size={14} /> Reset simulated data</button>
        <a className="px-review-btn accent" href="/dev/futureglass"><ArrowSquareOut size={14} /> Return to Future Glass</a>
      </div>
    </div>
  );
}

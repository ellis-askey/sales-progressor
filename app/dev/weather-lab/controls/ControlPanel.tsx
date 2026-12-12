"use client";

// ControlPanel — every lab control in one rail. Condition, time of day, intensity,
// pause/resume, replay, rendering approach (shader vs the shipped CSS card), the
// side-by-side comparison toggle, card dimensions, internal resolution (quality) and
// the lab chrome theme.

import { Pause, Play, ArrowClockwise, Sun, MoonStars } from "@phosphor-icons/react";
import { CONDITIONS, TIMES, SIZES, type Approach, type LabState } from "../types";

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="wl-field">
      <div className="wl-field-l">{label}</div>
      <div className="wl-seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" className="wl-seg-b" data-active={value === o.id} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const APPROACHES: { id: Approach; label: string }[] = [
  { id: "shader", label: "Shader (proposed)" },
  { id: "legacy", label: "CSS (shipped)" },
];

export function ControlPanel({
  state, onChange, onReplay, dark, onToggleTheme,
}: {
  state: LabState;
  onChange: (patch: Partial<LabState>) => void;
  onReplay: () => void;
  dark: boolean;
  onToggleTheme: () => void;
}) {
  return (
    <aside className="wl-panel">
      <div className="wl-panel-head">
        <h1 className="wl-title">Weather Lab</h1>
        <button type="button" className="wl-icbtn" onClick={onToggleTheme} aria-label={dark ? "Light chrome" : "Dark chrome"} title={dark ? "Light chrome" : "Dark chrome"}>
          {dark ? <Sun size={15} weight="fill" /> : <MoonStars size={15} weight="fill" />}
        </button>
      </div>
      <p className="wl-sub">Procedural WebGL atmospheres · isolated prototype</p>

      <Seg label="Condition" value={state.condition} options={CONDITIONS} onChange={(v) => onChange({ condition: v })} />
      <Seg label="Time of day" value={state.time} options={TIMES} onChange={(v) => onChange({ time: v })} />

      <div className="wl-field">
        <div className="wl-field-l">Intensity <span className="wl-field-v">{Math.round(state.intensity * 100)}%</span></div>
        <input className="wl-range" type="range" min={0} max={1} step={0.01} value={state.intensity} onChange={(e) => onChange({ intensity: Number(e.target.value) })} aria-label="Animation and atmosphere intensity" />
      </div>

      <div className="wl-field">
        <div className="wl-field-l">Resolution <span className="wl-field-v">{Math.round(state.quality * 100)}%</span></div>
        <input className="wl-range" type="range" min={0.5} max={1} step={0.05} value={state.quality} onChange={(e) => onChange({ quality: Number(e.target.value) })} aria-label="Internal render resolution" />
      </div>

      <div className="wl-row">
        <button type="button" className="wl-btn" onClick={() => onChange({ paused: !state.paused })} aria-pressed={state.paused}>
          {state.paused ? <Play size={14} weight="fill" /> : <Pause size={14} weight="fill" />}
          {state.paused ? "Resume" : "Pause"}
        </button>
        <button type="button" className="wl-btn" onClick={onReplay}>
          <ArrowClockwise size={14} weight="bold" /> Replay
        </button>
      </div>

      <Seg label="Rendering approach" value={state.approach} options={APPROACHES} onChange={(v) => onChange({ approach: v })} />

      <Seg label="Card size" value={state.size} options={SIZES.map((s) => ({ id: s.id, label: s.label }))} onChange={(v) => onChange({ size: v })} />

      <label className="wl-check">
        <input type="checkbox" checked={state.compare} onChange={(e) => onChange({ compare: e.target.checked })} />
        <span>Compare against the shipped card</span>
      </label>

      <p className="wl-note">Throwaway lab (Law 22). Nothing here is wired to the Hub. Reduced-motion renders a still; WebGL-less devices get a static sky.</p>
    </aside>
  );
}

"use client";

// LowerReview — the dev state inspector for the redesigned lower Hub. Renders the
// EXACT LowerWorkspace component the real Hub consumes, on isolated fixtures, on the
// real app background, with theme / width / state controls. Parity with /agent/hub.

import { useEffect, useState } from "react";
import { LowerWorkspace } from "../lower/LowerWorkspace";
import { LOWER_STATES, LOWER_BY_ID } from "../lower/fixtures";
import { Compliant } from "../../compliance";
import { applyAgreedTokens, type Theme } from "../../standards";

const WIDTHS: [number, string][] = [[0, "Full"], [375, "375"], [768, "768"], [1024, "1024"], [1280, "1280"], [1440, "1440"], [1600, "1600"], [1920, "1920"]];

export function LowerReview() {
  const [theme, setTheme] = useState<Theme>("sunset");
  const [width, setWidth] = useState(0);
  const [stateId, setStateId] = useState("populated");

  useEffect(() => {
    const el = document.documentElement;
    el.setAttribute("data-theme", theme);
    if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
  }, [theme]);
  const agreed = applyAgreedTokens(theme) as React.CSSProperties;

  return (
    <div className="agent-shell-root" style={agreed}>
      <div className="hwr">
        <div className="hwr-top">
          <div><div className="da-eyebrow">Hub · lower workspace</div><h1 className="hwr-title">Pipeline, performance &amp; insight</h1><p className="hwr-sub">The exact reusable composition the Future Glass Hub consumes, on isolated fixtures. Pipeline progression + health vitals, exchange forecast, wins, service split / clients, recent activity.</p></div>
          <a className="hwr-ref" href="/agent/hub" target="_blank" rel="noreferrer">Current Hub ↗</a>
        </div>
        <div className="hwr-controls">
          <Seg label="Theme" value={theme} set={(v) => setTheme(v as Theme)} opts={[["sunset", "Light"], ["dark", "Dark"]]} />
          <Seg label="State" value={stateId} set={setStateId} opts={LOWER_STATES.map((s) => [s.id, s.label] as [string, string])} />
          <div className="hwr-seg-wrap"><span className="hwr-seg-lbl">Width</span><select className="hw-input" value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label="Width">{WIDTHS.map(([w, l]) => <option key={w} value={w}>{l}{w > 0 ? "px" : ""}</option>)}</select></div>
        </div>
        <div className="hwr-stage" data-theme={theme}>
          <div className="app-bg-layer hwr-bg" aria-hidden />
          <div className="hwr-vp" style={width > 0 ? { maxWidth: width } : undefined}>
            <Compliant sig={`${theme}-${stateId}-${width}`}>
              <LowerWorkspace data={LOWER_BY_ID[stateId]} />
            </Compliant>
          </div>
        </div>
      </div>
    </div>
  );
}

function Seg({ label, value, set, opts }: { label?: string; value: string; set: (v: string) => void; opts: [string, string][] }) {
  return (
    <div className="hwr-seg-wrap">
      {label && <span className="hwr-seg-lbl">{label}</span>}
      <div className="hwr-seg">{opts.map(([v, l]) => <button key={v} data-on={value === v || undefined} onClick={() => set(v)}>{l}</button>)}</div>
    </div>
  );
}

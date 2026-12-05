"use client";

// Comparison harness — renders a finding's Current vs Recommended side by side
// under equivalent conditions, with interaction controls that sit OUTSIDE the
// previewed components (per the brief) and never alter their appearance. All
// state is local; simulated latency is clearly labelled.

import { useState, useCallback, type ReactNode } from "react";

const CORAL = "#FF6B4A";

export type DemoTrigger = "none" | "loading" | "success" | "failure";
export type DemoCtx = {
  /** Bumps on Reset/Replay — demos key off it to fully remount + reset state. */
  nonce: number;
  /** Simulated response time (ms) for the demo's async op. CLEARLY SIMULATED. */
  latencyMs: number;
  /** A one-shot trigger the controls fire; demos that support it consume it. */
  trigger: DemoTrigger;
  /** Resolves after the simulated latency, then yields `ok` (true for success,
   *  false for failure). Demos use this in place of a real request. */
  simulate: (ok: boolean) => Promise<boolean>;
};

export type HarnessControls = {
  /** show the loading / success / failure trigger buttons */
  triggers?: boolean;
  /** default simulated latency (ms) */
  latency?: boolean;
};

const VIEWPORTS: { id: string; label: string; w: number | null }[] = [
  { id: "full", label: "Full", w: null },
  { id: "tablet", label: "Tablet 768", w: 768 },
  { id: "mobile", label: "Mobile 375", w: 375 },
];
const LATENCIES = [0, 150, 600, 2000];

function CtrlBtn({ active, onClick, children, title }: { active?: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button type="button" onClick={onClick} title={title}
      style={{ fontSize: 11.5, fontWeight: 600, padding: "5px 10px", borderRadius: 8, cursor: "pointer",
        border: active ? `1px solid ${CORAL}` : "1px solid rgba(23,23,30,0.14)",
        background: active ? "rgba(255,107,74,0.1)" : "#fff", color: active ? CORAL : "#46433f" }}>
      {children}
    </button>
  );
}

export function ComparisonHarness({
  current, recommended, controls = {},
}: {
  current: (ctx: DemoCtx) => ReactNode;
  recommended: (ctx: DemoCtx) => ReactNode;
  controls?: HarnessControls;
}) {
  const [nonce, setNonce] = useState(0);
  const [latencyMs, setLatencyMs] = useState(controls.latency ? 600 : 0);
  const [viewport, setViewport] = useState("full");
  const [reduced, setReduced] = useState(false);
  const [trigger, setTrigger] = useState<DemoTrigger>("none");

  const vp = VIEWPORTS.find((v) => v.id === viewport)!;

  const setReducedMotion = useCallback((on: boolean) => {
    setReduced(on);
    if (typeof document !== "undefined") {
      if (on) document.documentElement.dataset.forceReducedMotion = "1";
      else delete document.documentElement.dataset.forceReducedMotion;
    }
  }, []);

  const simulate = useCallback((ok: boolean) => new Promise<boolean>((res) => setTimeout(() => res(ok), latencyMs)), [latencyMs]);
  const ctx: DemoCtx = { nonce, latencyMs, trigger, simulate };

  const reset = () => { setTrigger("none"); setNonce((n) => n + 1); };
  const fire = (t: DemoTrigger) => { setTrigger("none"); requestAnimationFrame(() => setTrigger(t)); };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {/* Controls — outside the previews */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", padding: "10px 12px", borderRadius: 12, background: "rgba(23,23,30,0.03)", border: "1px solid rgba(23,23,30,0.07)" }}>
        <div style={{ display: "flex", gap: 6 }}>
          <CtrlBtn onClick={reset} title="Remount + reset both">↺ Reset</CtrlBtn>
          <CtrlBtn onClick={() => setNonce((n) => n + 1)} title="Replay the entrance/interaction">▸ Replay</CtrlBtn>
        </div>
        {controls.triggers && (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#9a948c" }}>Trigger</span>
            <CtrlBtn onClick={() => fire("loading")}>Loading</CtrlBtn>
            <CtrlBtn onClick={() => fire("success")}>Success</CtrlBtn>
            <CtrlBtn onClick={() => fire("failure")}>Failure</CtrlBtn>
          </div>
        )}
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#9a948c" }}>Viewport</span>
          {VIEWPORTS.map((v) => <CtrlBtn key={v.id} active={viewport === v.id} onClick={() => setViewport(v.id)}>{v.label}</CtrlBtn>)}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "#9a948c" }} title="Clearly simulated — no real network">Latency (sim)</span>
          {LATENCIES.map((l) => <CtrlBtn key={l} active={latencyMs === l} onClick={() => setLatencyMs(l)}>{l === 0 ? "0" : `${l}ms`}</CtrlBtn>)}
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 600, color: "#46433f", cursor: "pointer" }}>
          <input type="checkbox" checked={reduced} onChange={(e) => setReducedMotion(e.target.checked)} />
          Reduced motion
        </label>
      </div>

      {/* Panes */}
      <div style={{ display: "grid", gridTemplateColumns: vp.w ? "1fr" : "1fr 1fr", gap: 14 }}>
        {(["current", "recommended"] as const).map((side) => (
          <div key={side} style={{ display: "grid", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: side === "current" ? "#9a948c" : CORAL }} />
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: side === "current" ? "#9a948c" : CORAL }}>{side === "current" ? "Current (production)" : "Recommended"}</span>
            </div>
            <div style={{ position: "relative", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 14, background: "#fff", padding: 20, minHeight: 120, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <div style={{ width: vp.w ?? "100%", maxWidth: "100%", transition: "width 220ms cubic-bezier(0.25,0,0,1)" }}>
                <div key={`${side}-${nonce}`} style={{ display: "flex", justifyContent: "center" }}>
                  {side === "current" ? current(ctx) : recommended(ctx)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

// HubDevControls — the account-exclusive floating developer overlay for the Hub. It
// holds the Current/Future Glass switch + the diary/forecast preview toggles. It is
// OUTSIDE the document flow (position: fixed), so it never occupies layout space,
// shifts cards or changes page height — the composition we're inspecting is untouched.
// Draggable by a discreet handle (a click on a control never drags; a drag never
// toggles), position persisted locally, clamped to the viewport, re-clamped on resize,
// with accessible reset + keyboard nudge. Rendered only for the authorised account
// (the server gate decides whether to mount it); unauthorised users never receive it.

import { useCallback, useEffect, useRef, useState } from "react";
import { DotsSixVertical, ArrowCounterClockwise } from "@phosphor-icons/react";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { usePreview, setPreview } from "./preview-store";

const KEY = "hubDevCtl.pos.v1"; // gitleaks:allow — localStorage key name, not a credential
const MARGIN = 12;
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

export function HubDevControls({ enabled, fgMode }: { enabled: boolean; fgMode: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const preview = usePreview();

  // restore (or default to bottom-right) after mount, then clamp into view
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    let p: { x: number; y: number } | null = null;
    try { const raw = localStorage.getItem(KEY); if (raw) p = JSON.parse(raw); } catch { /* ignore */ }
    if (!p) p = { x: window.innerWidth - w - MARGIN, y: window.innerHeight - h - MARGIN };
    setPos({ x: clamp(p.x, MARGIN, window.innerWidth - w - MARGIN), y: clamp(p.y, MARGIN, window.innerHeight - h - MARGIN) });
  }, []);

  // keep in view on resize / zoom
  useEffect(() => {
    const onResize = () => {
      const el = ref.current; if (!el) return;
      setPos((cur) => cur ? { x: clamp(cur.x, MARGIN, window.innerWidth - el.offsetWidth - MARGIN), y: clamp(cur.y, MARGIN, window.innerHeight - el.offsetHeight - MARGIN) } : cur);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const persist = useCallback((p: { x: number; y: number }) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ } }, []);

  const onHandleDown = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || !pos) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, moved: false };
  };
  const onHandleMove = (e: React.PointerEvent) => {
    const d = drag.current; const el = ref.current; if (!d || !el) return;
    d.moved = true;
    const x = clamp(e.clientX - d.dx, MARGIN, window.innerWidth - el.offsetWidth - MARGIN);
    const y = clamp(e.clientY - d.dy, MARGIN, window.innerHeight - el.offsetHeight - MARGIN);
    setPos({ x, y });
  };
  const onHandleUp = () => { if (drag.current && pos) persist(pos); drag.current = null; };

  const nudge = (e: React.KeyboardEvent) => {
    if (!pos || !ref.current) return;
    const step = e.shiftKey ? 24 : 6; let { x, y } = pos;
    if (e.key === "ArrowLeft") x -= step; else if (e.key === "ArrowRight") x += step; else if (e.key === "ArrowUp") y -= step; else if (e.key === "ArrowDown") y += step; else return;
    e.preventDefault();
    const el = ref.current; x = clamp(x, MARGIN, window.innerWidth - el.offsetWidth - MARGIN); y = clamp(y, MARGIN, window.innerHeight - el.offsetHeight - MARGIN);
    setPos({ x, y }); persist({ x, y });
  };
  const reset = () => {
    const el = ref.current; if (!el) return;
    const p = { x: window.innerWidth - el.offsetWidth - MARGIN, y: window.innerHeight - el.offsetHeight - MARGIN };
    setPos(p); persist(p);
  };

  return (
    <div ref={ref} className="hub-devctl" role="region" aria-label="Hub developer controls" style={pos ? { left: pos.x, top: pos.y, visibility: "visible" } : { visibility: "hidden" }}>
      <div className="hub-devctl-bar">
        <button type="button" className="hub-devctl-handle" aria-label="Move developer controls (drag, or arrow keys)" onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onKeyDown={nudge}><DotsSixVertical size={14} weight="bold" /></button>
        <span className="hub-devctl-title">Dev</span>
        <button type="button" className="hub-devctl-reset" aria-label="Reset position" title="Reset position" onClick={reset}><ArrowCounterClockwise size={13} /></button>
      </div>
      <div className="hub-devctl-row"><span className="hub-devctl-l">Appearance</span><ExperimentalAppearanceSwitch enabled={enabled} /></div>
      {fgMode && <>
        <div className="hub-devctl-row"><span className="hub-devctl-l">Diary</span><Toggle on={preview.diary} onChange={(v) => setPreview({ diary: v })} /></div>
        <div className="hub-devctl-row"><span className="hub-devctl-l">Forecast</span><Toggle on={preview.forecast} onChange={(v) => setPreview({ forecast: v })} /></div>
        {(preview.diary || preview.forecast) && <p className="hub-devctl-note">Showing preview data — not real transactions.</p>}
      </>}
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="hub-devctl-seg" role="group" aria-label="Data source">
      <button type="button" data-on={!on || undefined} onClick={() => onChange(false)}>Real</button>
      <button type="button" data-on={on || undefined} onClick={() => onChange(true)}>Preview</button>
    </div>
  );
}

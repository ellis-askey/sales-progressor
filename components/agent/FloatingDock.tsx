"use client";

// FloatingDock — a reusable, account-exclusive floating developer overlay. OUTSIDE
// the document flow (position: fixed), so it never occupies layout space, shifts
// content or changes page height — the composition it sits over is untouched.
// Draggable by a discreet handle (a click on a control never drags; a drag never
// toggles), position persisted locally per `storageKey`, clamped to the viewport,
// re-clamped on resize, with accessible reset + keyboard nudge. Generalised from the
// Hub's HubDevControls so other surfaces (e.g. the Reminders workspace) get the same
// moveable control without duplicating the drag mechanism. Mount it only for the
// authorised account (the server gate decides).

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DotsSixVertical, ArrowCounterClockwise } from "@phosphor-icons/react";
import "./floating-dock.css";

const MARGIN = 12;
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

export function FloatingDock({
  storageKey, title = "Dev", label = "Developer controls", className = "", children,
}: {
  storageKey: string; title?: string; label?: string; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);

  // restore (or default to bottom-right) after mount, then clamp into view
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    let p: { x: number; y: number } | null = null;
    try { const raw = localStorage.getItem(storageKey); if (raw) p = JSON.parse(raw); } catch { /* ignore */ }
    if (!p) p = { x: document.documentElement.clientWidth - w - MARGIN, y: document.documentElement.clientHeight - h - MARGIN };
    setPos({ x: clamp(p.x, MARGIN, document.documentElement.clientWidth - w - MARGIN), y: clamp(p.y, MARGIN, document.documentElement.clientHeight - h - MARGIN) });
  }, [storageKey]);

  // keep in view on resize / zoom
  useEffect(() => {
    const onResize = () => {
      const el = ref.current; if (!el) return;
      setPos((cur) => cur ? { x: clamp(cur.x, MARGIN, document.documentElement.clientWidth - el.offsetWidth - MARGIN), y: clamp(cur.y, MARGIN, document.documentElement.clientHeight - el.offsetHeight - MARGIN) } : cur);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const persist = useCallback((p: { x: number; y: number }) => { try { localStorage.setItem(storageKey, JSON.stringify(p)); } catch { /* ignore */ } }, [storageKey]);

  const onHandleDown = (e: React.PointerEvent) => {
    const el = ref.current; if (!el || !pos) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, moved: false };
  };
  const onHandleMove = (e: React.PointerEvent) => {
    const d = drag.current; const el = ref.current; if (!d || !el) return;
    d.moved = true;
    const x = clamp(e.clientX - d.dx, MARGIN, document.documentElement.clientWidth - el.offsetWidth - MARGIN);
    const y = clamp(e.clientY - d.dy, MARGIN, document.documentElement.clientHeight - el.offsetHeight - MARGIN);
    setPos({ x, y });
  };
  const onHandleUp = () => { if (drag.current && pos) persist(pos); drag.current = null; };

  const nudge = (e: React.KeyboardEvent) => {
    if (!pos || !ref.current) return;
    const step = e.shiftKey ? 24 : 6; let { x, y } = pos;
    if (e.key === "ArrowLeft") x -= step; else if (e.key === "ArrowRight") x += step; else if (e.key === "ArrowUp") y -= step; else if (e.key === "ArrowDown") y += step; else return;
    e.preventDefault();
    const el = ref.current; x = clamp(x, MARGIN, document.documentElement.clientWidth - el.offsetWidth - MARGIN); y = clamp(y, MARGIN, document.documentElement.clientHeight - el.offsetHeight - MARGIN);
    setPos({ x, y }); persist({ x, y });
  };
  const reset = () => {
    const el = ref.current; if (!el) return;
    const p = { x: document.documentElement.clientWidth - el.offsetWidth - MARGIN, y: document.documentElement.clientHeight - el.offsetHeight - MARGIN };
    setPos(p); persist(p);
  };

  return (
    <div ref={ref} className={`fdock ${className}`} role="region" aria-label={label} style={pos ? { left: pos.x, top: pos.y, visibility: "visible" } : { visibility: "hidden" }}>
      <div className="fdock-bar">
        <button type="button" className="fdock-handle" aria-label="Move controls (drag, or arrow keys)" onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onKeyDown={nudge}><DotsSixVertical size={14} weight="bold" /></button>
        <span className="fdock-title">{title}</span>
        <button type="button" className="fdock-reset" aria-label="Reset position" title="Reset position" onClick={reset}><ArrowCounterClockwise size={13} /></button>
      </div>
      {children}
    </div>
  );
}

export default FloatingDock;

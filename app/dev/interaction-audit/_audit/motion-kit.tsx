"use client";

// ─────────────────────────────────────────────────────────────────────────────
// PROPOSED canonical motion primitives — DEV-ISOLATED (not production).
//
// These are the reusable interaction primitives the audit recommends adding to
// the real canonical library. They are implemented here, inside /dev, so each
// finding's "Recommended" side can mount a genuinely-working version you can
// interact with — nothing here ships until approved.
//
// Principles honoured: build on the EXISTING motion system (design/tokens.ts
// `motion` + the agent-* keyframes + AnimatedTick), lightweight CSS transitions
// only (no animation library, no new dependency, no persistent RAF loops),
// reduced-motion aware, interruptible. Durations mirror the real tokens.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef, useCallback, type ReactNode, type CSSProperties } from "react";
import { AnimatedTick } from "@/components/ui/AnimatedTick";

const CORAL = "#FF6B4A";

/** Mirrors design/tokens.ts `motion` so demos use the real values. Plus a thin
 *  frequency scale the audit recommends naming canonically (Principle 1.7). */
export const MOTION = {
  // frequency → duration (ms). The more often an action is performed, the less
  // it animates. These map onto the existing token durations.
  instant: 0, // very-frequent: state flips immediately (no transition)
  fast: 120, // frequent: dropdownIn — quick, purposeful
  base: 200, // occasional: transitionBase
  deliberate: 280, // rare/significant: modalIn (spring)
  // easings (from tokens.ts)
  standard: "cubic-bezier(0.4, 0, 0.2, 1)",
  decelerate: "cubic-bezier(0.25, 0, 0, 1)",
  spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/** Reduced-motion preference, live. Also respects a dev override (the harness
 *  can force it on via a data attribute on <html> for testing). */
export function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(mq.matches || document.documentElement.dataset.forceReducedMotion === "1");
    read();
    mq.addEventListener("change", read);
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-force-reduced-motion"] });
    return () => { mq.removeEventListener("change", read); obs.disconnect(); };
  }, []);
  return reduced;
}

// ── Pressable ────────────────────────────────────────────────────────────────
// The missing press feedback (Principle: tactility / Fitts). A subtle scale on
// pointer-down so the control acknowledges the touch instantly, independent of
// the async result. CSS-only; reduced-motion → no scale.
export function Pressable({ children, scale = 0.97, style, ...rest }: { children: ReactNode; scale?: number; style?: CSSProperties } & React.HTMLAttributes<HTMLSpanElement>) {
  const reduced = useReducedMotionPref();
  const [down, setDown] = useState(false);
  return (
    <span
      {...rest}
      onPointerDown={(e) => { setDown(true); rest.onPointerDown?.(e); }}
      onPointerUp={(e) => { setDown(false); rest.onPointerUp?.(e); }}
      onPointerLeave={(e) => { setDown(false); rest.onPointerLeave?.(e); }}
      style={{ display: "inline-flex", transition: reduced ? "none" : `transform ${MOTION.fast}ms ${MOTION.standard}`, transform: down && !reduced ? `scale(${scale})` : "scale(1)", ...style }}
    >
      {children}
    </span>
  );
}

// ── MorphIcon ──────────────────────────────────────────────────────────────
// Crossfade + slight scale between two icon states so a state change reads as
// the SAME object transforming, not a hard swap (Principle 1.3). reduced-motion
// → instant swap.
export function MorphIcon({ active, a, b, size = 18 }: { active: boolean; a: ReactNode; b: ReactNode; size?: number }) {
  const reduced = useReducedMotionPref();
  const t = reduced ? "none" : `opacity ${MOTION.fast}ms ${MOTION.standard}, transform ${MOTION.fast}ms ${MOTION.standard}`;
  const layer = (show: boolean, node: ReactNode): CSSProperties => ({
    gridArea: "1 / 1", display: "inline-flex", alignItems: "center", justifyContent: "center",
    transition: t, opacity: show ? 1 : 0, transform: reduced ? "none" : show ? "scale(1) rotate(0)" : "scale(0.6) rotate(-30deg)",
    pointerEvents: "none",
  });
  return (
    <span style={{ display: "inline-grid", width: size, height: size }} aria-hidden>
      <span style={layer(!active, a)}>{a}</span>
      <span style={layer(active, b)}>{b}</span>
    </span>
  );
}

// ── Collapse ──────────────────────────────────────────────────────────────
// Visual-continuity expand/collapse (Principle 1.2 / 1.5). Formalises the
// grid-template-rows 0fr↔1fr pattern already used in a few components so content
// grows in place (no remount, no height jump). reduced-motion → instant.
export function Collapse({ open, children, durationMs = MOTION.base }: { open: boolean; children: ReactNode; durationMs?: number }) {
  const reduced = useReducedMotionPref();
  return (
    <div style={{ display: "grid", gridTemplateRows: open ? "1fr" : "0fr", transition: reduced ? "none" : `grid-template-rows ${durationMs}ms ${MOTION.decelerate}` }}>
      <div style={{ overflow: "hidden", minHeight: 0 }}>{children}</div>
    </div>
  );
}

// ── SuccessButton ────────────────────────────────────────────────────────────
// Button-to-success morph (Principles 1.1, 1.3, 1.10). idle → (press ack) →
// loading (spinner) → success (AnimatedTick draws on) → settles back; error →
// a short shake + revert. The tick appears ONLY after the async op resolves
// true. reduced-motion → no spin/shake; the tick appears instantly. Duplicate
// clicks ignored while in-flight. Pure CSS + the canonical AnimatedTick; no deps.
type SBState = "idle" | "loading" | "success" | "error";
export function SuccessButton({
  label = "Save", successLabel = "Saved", errorLabel = "Try again",
  run, style,
}: {
  label?: string; successLabel?: string; errorLabel?: string;
  /** The real async op. Resolve true = success, false/throw = error. */
  run: () => Promise<boolean>;
  style?: CSSProperties;
}) {
  const reduced = useReducedMotionPref();
  const [state, setState] = useState<SBState>("idle");
  const busy = state === "loading";
  const onClick = useCallback(async () => {
    if (busy) return; // duplicate-click guard
    setState("loading");
    let ok = false;
    try { ok = await run(); } catch { ok = false; }
    setState(ok ? "success" : "error");
    // Acknowledge the outcome, then settle back so the control is reusable.
    setTimeout(() => setState("idle"), ok ? 1400 : 1600);
  }, [busy, run]);

  const bg = state === "error" ? "var(--agent-danger, #C73E3E)" : state === "success" ? "var(--agent-success, #1F8A4A)" : CORAL;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-busy={busy}
      aria-live="polite"
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
        minWidth: 118, height: 40, padding: "0 18px", borderRadius: 12, border: "none", cursor: busy ? "default" : "pointer",
        background: bg, color: "#fff", fontSize: 13.5, fontWeight: 600,
        transition: reduced ? "background 120ms linear" : `background ${MOTION.base}ms ${MOTION.standard}, transform ${MOTION.fast}ms ${MOTION.standard}`,
        transform: reduced ? "none" : busy ? "scale(0.99)" : "scale(1)",
        animation: !reduced && state === "error" ? "sp-sb-shake 320ms ease" : undefined,
        ...style,
      }}
    >
      {state === "loading" && <span aria-hidden style={{ width: 15, height: 15, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "#fff", animation: reduced ? undefined : "sp-sb-spin 620ms linear infinite" }} />}
      {state === "success" && <AnimatedTick size={15} color="#fff" strokeWidth={2.5} />}
      <span style={{ transition: reduced ? "none" : `opacity ${MOTION.fast}ms ${MOTION.standard}` }}>
        {state === "loading" ? "Saving…" : state === "success" ? successLabel : state === "error" ? errorLabel : label}
      </span>
      <style>{"@keyframes sp-sb-spin{to{transform:rotate(360deg)}}@keyframes sp-sb-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}"}</style>
    </button>
  );
}

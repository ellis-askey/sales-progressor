// motion.ts — the proposed canonical TSP motion vocabulary. One source of truth
// for duration, easing and spring, so no component ever hand-picks a timing.
// Built on motion/react (the codebase standard, framer-motion 11) and the
// frequency-scaled principle already in design/tokens.ts: the more often an
// action is performed, the LESS it animates.
//
// Usage: import { DUR, EASE, SPRING, useMotionLevel, press } and feed motion/react.
// Everything respects a reduced-motion level (OS preference OR the lab control):
// at "reduced", transforms collapse to instant opacity, springs become short tweens.

import { useReducedMotion } from "motion/react";

/* ── duration (seconds — motion/react units) ─────────────────────────────────
   Named by role, not by number, and scaled by how often the interaction fires. */
export const DUR = {
  instant: 0,      // very frequent: flip now (selection flip, hover tint)
  fast: 0.12,      // frequent: press, tooltip, small reveals
  base: 0.2,       // occasional: menus, inline validation, row actions
  deliberate: 0.28,// rare / significant: drawers, dialogs, stage changes
  slow: 0.42,      // one-off confirmations (exchange, completion)
} as const;

/* ── easing (cubic-bezier control points) ───────────────────────────────────── */
export const EASE = {
  // the default for most UI movement — calm, no overshoot
  standard: [0.4, 0, 0.2, 1] as [number, number, number, number],
  // decelerate: things ENTERING the screen settle softly
  out: [0.16, 1, 0.3, 1] as [number, number, number, number],
  // accelerate: things LEAVING the screen pick up speed
  in: [0.4, 0, 1, 1] as [number, number, number, number],
  // a restrained entrance overshoot for surfaces that should feel physical
  entrance: [0.34, 1.3, 0.5, 1] as [number, number, number, number],
} as const;

/* ── spring (motion/react spring configs) ────────────────────────────────────
   Springs are interruptible and reverse naturally — the right tool for anything
   the user can grab mid-flight (press, drawer, traveling indicator). */
export const SPRING = {
  // a crisp, barely-visible press — tactile, never bouncy
  press: { type: "spring", stiffness: 820, damping: 34, mass: 0.7 },
  // small interactive movement (switch knob, chevron)
  snappy: { type: "spring", stiffness: 560, damping: 32 },
  // the traveling selection indicator (segmented / tabs / nav) — object constancy
  indicator: { type: "spring", stiffness: 520, damping: 40, mass: 0.9 },
  // floating surfaces emerging from a trigger (menu / popover)
  surface: { type: "spring", stiffness: 420, damping: 36, mass: 0.9 },
  // large surfaces (drawer / dialog) — present, slightly weightier
  overlay: { type: "spring", stiffness: 320, damping: 34, mass: 1 },
  // layout reflow (list reorder, height change) — smooth, no overshoot
  layout: { type: "spring", stiffness: 460, damping: 40 },
} as const;

export type MotionLevel = "full" | "reduced";

/* Resolve the effective motion level: the lab control wins if it forces
   "reduced"; otherwise the OS prefers-reduced-motion decides. */
export function useMotionLevel(labForcedReduced: boolean): MotionLevel {
  const osReduced = useReducedMotion();
  return labForcedReduced || osReduced ? "reduced" : "full";
}

/* A spring that degrades to a short tween when motion is reduced. */
export function spring(kind: keyof typeof SPRING, level: MotionLevel) {
  if (level === "reduced") return { duration: 0.12, ease: EASE.standard };
  return SPRING[kind];
}

/* A tween that collapses to instant when motion is reduced. */
export function tween(d: number, ease: readonly number[] = EASE.standard, level: MotionLevel = "full") {
  return { duration: level === "reduced" ? Math.min(d, 0.12) : d, ease: ease as number[] };
}

/* The canonical press interaction: a tiny inward scale, spring-settled. Used by
   whileTap on every pressable so press feel is identical everywhere. Reduced
   motion drops the scale entirely. */
export function press(level: MotionLevel, amount = 0.97) {
  return level === "reduced" ? {} : { scale: amount };
}
export function hoverLift(level: MotionLevel, amount = -1) {
  return level === "reduced" ? {} : { y: amount };
}

/* The motion catalogue shown in the Motion section — each primitive's contract
   (purpose, timing, interruptible, reverses, affects layout, reduced-motion,
   where NOT to use). Data only; the demos render live. */
export type MotionPrimitive = {
  name: string; purpose: string; timing: string; interruptible: boolean;
  reverses: string; layout: boolean; reduced: string; avoid: string;
};
export const MOTION_CATALOGUE: MotionPrimitive[] = [
  { name: "Hover response", purpose: "Signal a control is live under the pointer.", timing: "fast · standard ease", interruptible: true, reverses: "symmetric fade out", layout: false, reduced: "colour change only, no movement", avoid: "Static information surfaces." },
  { name: "Press response", purpose: "Confirm the finger/pointer landed.", timing: "press spring (820/34)", interruptible: true, reverses: "springs back on release", layout: false, reduced: "no scale; keep the active colour", avoid: "Non-interactive elements." },
  { name: "Active indicator", purpose: "Move the selection between options with object constancy.", timing: "indicator spring (520/40)", interruptible: true, reverses: "retargets mid-flight, never restarts", layout: false, reduced: "indicator jumps instantly", avoid: "When the set reorders — fade instead." },
  { name: "Surface from trigger", purpose: "A menu/popover grows from the control that opened it.", timing: "surface spring + scale 0.96→1 from origin", interruptible: true, reverses: "collapses back toward the trigger", layout: false, reduced: "instant opacity, no scale", avoid: "Full-screen or unrelated surfaces." },
  { name: "Overlay entrance", purpose: "A drawer/dialog arrives and takes stage focus.", timing: "overlay spring, backdrop fades base", interruptible: true, reverses: "reverses to origin edge", layout: false, reduced: "fade only", avoid: "Frequent, lightweight surfaces." },
  { name: "Height reveal", purpose: "Make room for disclosed content.", timing: "layout spring on height", interruptible: true, reverses: "collapses smoothly from current height", layout: true, reduced: "instant height, content fades", avoid: "Very large content — virtualise instead." },
  { name: "Staggered appearance", purpose: "A list arrives with order and calm.", timing: "base, 28ms stagger, fade+6px rise", interruptible: false, reverses: "n/a (entrance only)", layout: false, reduced: "all at once, no rise", avoid: "Lists over ~12 items or on refresh." },
  { name: "Success morph", purpose: "A button's label becomes its confirmation in place.", timing: "base crossfade, width held", interruptible: true, reverses: "resets to label after dwell", layout: false, reduced: "swap label, no crossfade", avoid: "Before the operation truly succeeds." },
  { name: "Layout reorder", purpose: "Rows move to new positions without teleporting.", timing: "layout spring", interruptible: true, reverses: "retargets to latest order", layout: true, reduced: "instant", avoid: "Large virtualised tables." },
  { name: "Crossfade / refresh", purpose: "Replace content without a flash of empty.", timing: "fast opacity, old held until new ready", interruptible: true, reverses: "n/a", layout: false, reduced: "instant swap", avoid: "When structure changes — use skeleton." },
];

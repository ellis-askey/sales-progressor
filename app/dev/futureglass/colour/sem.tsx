"use client";

// sem.tsx — shared semantic rendering for the colour lab. One source of truth
// for: the role → token mapping, a meaningful icon per role, and the several
// ACCESSIBLE ways to communicate a state (dot, icon, label, tinted surface,
// edge, chip). Nothing here ever relies on colour alone — every method pairs
// the colour with a shape or a word.

import type { CSSProperties } from "react";

export type SemKey = "ok" | "warn" | "err" | "info" | "prog" | "hold" | "pend" | "attn" | "neutral";

type SemMeta = { fg: string; bg: string; bd: string; icon: Glyph };
type Glyph = "check" | "warn" | "cross" | "info" | "spin" | "pause" | "clock" | "bell" | "dash";

export const SEM: Record<SemKey, SemMeta> = {
  ok:      { fg: "var(--cc-ok)",   bg: "var(--cc-ok-bg)",   bd: "var(--cc-ok-bd)",   icon: "check" },
  warn:    { fg: "var(--cc-warn)", bg: "var(--cc-warn-bg)", bd: "var(--cc-warn-bd)", icon: "warn" },
  err:     { fg: "var(--cc-err)",  bg: "var(--cc-err-bg)",  bd: "var(--cc-err-bd)",  icon: "cross" },
  info:    { fg: "var(--cc-info)", bg: "var(--cc-info-bg)", bd: "var(--cc-info-bd)", icon: "info" },
  prog:    { fg: "var(--cc-prog)", bg: "var(--cc-prog-bg)", bd: "color-mix(in srgb, var(--cc-prog) 22%, transparent)", icon: "spin" },
  hold:    { fg: "var(--cc-hold)", bg: "var(--cc-hold-bg)", bd: "color-mix(in srgb, var(--cc-hold) 22%, transparent)", icon: "pause" },
  pend:    { fg: "var(--cc-pend)", bg: "var(--cc-pend-bg)", bd: "color-mix(in srgb, var(--cc-pend) 22%, transparent)", icon: "clock" },
  attn:    { fg: "var(--cc-attn)", bg: "var(--cc-attn-bg)", bd: "var(--cc-attn-bd)", icon: "bell" },
  neutral: { fg: "var(--cc-neutral)", bg: "var(--cc-neutral-bg)", bd: "var(--cc-hair)", icon: "dash" },
};

export function Icon({ kind, size = 14, style }: { kind: Glyph; size?: number; style?: CSSProperties }) {
  const p = { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: 2.1, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, style };
  switch (kind) {
    case "check": return <svg {...p}><path d="M20 6 9 17l-5-5" /></svg>;
    case "warn":  return <svg {...p}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>;
    case "cross": return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m15 9-6 6M9 9l6 6" /></svg>;
    case "info":  return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></svg>;
    case "spin":  return <svg {...p}><path d="M21 12a9 9 0 1 1-6.2-8.6" /></svg>;
    case "pause": return <svg {...p}><path d="M9 5v14M15 5v14" /></svg>;
    case "clock": return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "bell":  return <svg {...p}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>;
    case "dash":  return <svg {...p}><path d="M5 12h14" /></svg>;
  }
}

/* A small coloured dot — paired with a label elsewhere, never alone. */
export function Dot({ sem }: { sem: SemKey }) {
  return <span className="cc-dot" style={{ background: SEM[sem].fg }} />;
}

/* Icon + natural-language label. The recommended default: shape + word + colour,
   so the state survives greyscale and colour-blindness. */
export function StateLabel({ sem, children, strong }: { sem: SemKey; children: React.ReactNode; strong?: boolean }) {
  return (
    <span className="cc-status" style={{ color: SEM[sem].fg, fontWeight: strong ? 600 : 500 }}>
      <Icon kind={SEM[sem].icon} size={13} /> {children}
    </span>
  );
}

/* A chip — used sparingly, only where a state must be scannable in a dense row. */
export function Chip({ sem, children }: { sem: SemKey; children: React.ReactNode }) {
  return (
    <span className="cc-chip" style={{ color: SEM[sem].fg, background: SEM[sem].bg, border: `1px solid ${SEM[sem].bd}` }}>
      <Icon kind={SEM[sem].icon} size={12} /> {children}
    </span>
  );
}

"use client";

// GlassDrawer — the forward canonical drawer/modal surface (critique #271).
//
// This is the REAL component drawers/modals migrate onto, not a mock: the markup,
// class names, tokens, motion and controls here are exactly what ships. The
// /dev/drawer-headers lab renders this same component so what is approved there
// is byte-for-byte what lands in the app.
//
// Three form factors off one header: `side` (desktop drawer, in from the right),
// `sheet` (small breakpoints, up from the bottom with a grab handle + safe-area)
// and `modal` (confirmations, scales up). The frosted header samples whatever is
// behind the panel (real glass); the body + footer are the opaque surface. The
// close is the canonical X; the minimise is its circular-hover twin. Scroll fades
// top + bottom appear only when content is actually hidden; the footer divider
// rides the bottom fade.
//
// Visuals live in app/agent/styles/glass-drawer.css, keyed on the `data-gd-theme`
// this component stamps. Pass `theme` explicitly (the lab, or any caller that
// already resolved light/dark); the dark surface is a neutral charcoal, off the
// old slate-blue.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, Minus } from "@phosphor-icons/react";
import "@/app/agent/styles/glass-drawer.css";

export type GlassDrawerMode = "side" | "sheet" | "modal";
export type GlassDrawerTheme = "light" | "dark";

/** Canonical window controls: the canonical close, plus a matching minimise when
 *  `onMinimise` is provided (omit it for drawers that cannot be minimised). */
export function WindowControls({ onMinimise, onClose }: { onMinimise?: () => void; onClose: () => void }) {
  return (
    <div className="gdw-ctrls">
      {onMinimise && (
        <button type="button" className="gdw-ic" aria-label="Minimise" onClick={onMinimise}>
          <Minus size={16} weight="bold" />
        </button>
      )}
      <button type="button" className="gdw-ic" aria-label="Close" onClick={onClose}>
        <X size={16} weight="bold" />
      </button>
    </div>
  );
}

/** The frosted header: title + optional subtitle, with the coral underline that
 *  draws in on open. */
export function GlassDrawerHeader({ title, subtitle }: { title: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="gdw-head">
      <div style={{ minWidth: 0, flex: 1 }}>
        <p className="gdw-title">
          {title}
          <span className="gdw-underline" />
        </p>
        {subtitle != null && subtitle !== "" && <p className="gdw-sub">{subtitle}</p>}
      </div>
    </div>
  );
}

export function GlassDrawer({
  open,
  mode = "side",
  theme = "light",
  title,
  subtitle,
  onClose,
  onMinimise,
  footer,
  inline = false,
  children,
}: {
  open: boolean;
  mode?: GlassDrawerMode;
  theme?: GlassDrawerTheme;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  /** When provided, the minimise control renders. The parent owns the minimised
   *  state (render <GlassDrawerChip> while minimised), mirroring FloatingWindow. */
  onMinimise?: () => void;
  footer?: ReactNode;
  /** Render in place instead of portalling to <body>. Used by the dev lab and any
   *  embedded host; production overlays leave this false. */
  inline?: boolean;
  children: ReactNode;
}) {
  const [atTop, setAtTop] = useState(true);
  const [atBottom, setAtBottom] = useState(false);
  const [mounted, setMounted] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  function measure() {
    const el = bodyRef.current;
    if (!el) return;
    setAtTop(el.scrollTop <= 1);
    setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  }
  useLayoutEffect(() => {
    if (open) measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, children]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLButtonElement>(".gdw-ic")?.focus(), 60);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(t); };
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <div className="gdw-root" data-gd-theme={theme} data-gd-inline={inline ? "true" : "false"}>
      <div className="gdw-scrim" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        className={`gdw-panel gdw-panel--${mode}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
      >
        {mode === "sheet" && <span className="gdw-grab" aria-hidden />}
        <WindowControls onMinimise={onMinimise} onClose={onClose} />
        <GlassDrawerHeader title={title} subtitle={subtitle} />
        <div className="gdw-bodywrap">
          <div className={`gdw-fade gdw-fade--top ${atTop ? "" : "is-on"}`} aria-hidden />
          <div className="gdw-body" ref={bodyRef} onScroll={measure}>{children}</div>
          <div className={`gdw-fade gdw-fade--bottom ${atBottom ? "" : "is-on"}`} aria-hidden />
        </div>
        {footer != null && <div className={`gdw-foot ${atBottom ? "" : "is-divided"}`}>{footer}</div>}
      </div>
    </div>
  );

  if (inline) return content;
  if (!mounted) return null;
  return createPortal(content, document.body);
}

/** The minimised chip. The coral is carried by its icon, not a side bar. The
 *  parent positions it (e.g. a docked stack bottom-right, like QuickActionDock). */
export function GlassDrawerChip({
  theme = "light",
  title,
  subtitle,
  icon,
  onRestore,
  onClose,
  style,
}: {
  theme?: GlassDrawerTheme;
  title: ReactNode;
  subtitle?: ReactNode;
  icon: ReactNode;
  onRestore: () => void;
  onClose: () => void;
  style?: CSSProperties;
}) {
  return (
    <button type="button" className="gdw-chip" data-gd-theme={theme} onClick={onRestore} aria-label="Restore" style={style}>
      <span className="gdw-chip-ic">{icon}</span>
      <span className="gdw-chip-txt">
        <span className="gdw-chip-title">{title}</span>
        {subtitle != null && subtitle !== "" && <span className="gdw-chip-sub">{subtitle}</span>}
      </span>
      <span
        className="gdw-chip-x"
        aria-hidden
        onClick={(e) => { e.stopPropagation(); onClose(); }}
      >
        <X size={13} weight="bold" />
      </span>
    </button>
  );
}

export default GlassDrawer;

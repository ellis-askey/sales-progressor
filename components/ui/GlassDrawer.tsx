"use client";

// GlassDrawer — the forward canonical drawer/modal surface (critique #271).
//
// This is the REAL component drawers/modals migrate onto, not a mock: the markup,
// class names, tokens, motion and controls here are exactly what ships. The
// /dev/drawer-headers lab renders this same component (in `inline` mode) so what
// was approved there is byte-for-byte what lands in the app.
//
// Three form factors off one header: `side` (desktop drawer, in from the right),
// `sheet` (small breakpoints, up from the bottom with a grab handle + safe-area)
// and `modal` (confirmations, scales up; drops to a bottom sheet on phones). The
// frosted header samples whatever is behind the panel (real glass); the body +
// footer are the opaque surface. The close is the canonical X; the minimise is
// its circular-hover twin. Scroll fades top + bottom appear only when content is
// hidden; the footer divider rides the bottom fade.
//
// Production wiring (matches the canonical Drawer/Modal primitives):
//   - portals to <body>; stamps data-theme/data-night so the migrated body's
//     --agent-* tokens resolve, and data-gd-theme (derived from the live app
//     theme via usePortalTheme) so this component's own --gd-* palette resolves.
//   - z-index escalation (default 210 above the nav / escalated 1500 / deep 2000)
//   - body scroll-lock, Escape-to-close, initial focus + focus restoration
//   - dismissOnBackdrop / showClose configurability
//   - keeps mounted through its exit animation (data-closing)
// The `inline` escape hatch (used only by the dev lab) skips the portal, the
// scroll-lock and the live-theme read, taking the explicit `theme` prop instead.
//
// Visuals live in app/agent/styles/glass-drawer.css. The dark surface is a
// neutral charcoal, off the old slate-blue.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, Minus } from "@phosphor-icons/react";
import { ShellFeedbackIsland, useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import "@/app/agent/styles/glass-drawer.css";

export type GlassDrawerMode = "side" | "sheet" | "modal";
export type GlassDrawerTheme = "light" | "dark";
export type GlassDrawerZLayer = "default" | "escalated" | "deep";

// z-index per DESIGN_TOKENS "modal escalation rule" (matches Drawer/Modal).
const Z: Record<GlassDrawerZLayer, number> = { default: 210, escalated: 1500, deep: 2000 };

/** Canonical window controls: the canonical close, plus a matching minimise when
 *  `onMinimise` is provided (omit it for drawers that cannot be minimised). */
export function WindowControls({ onMinimise, onClose, showClose = true, inline = false, closeLabel = "Close" }: { onMinimise?: () => void; onClose: () => void; showClose?: boolean; inline?: boolean; closeLabel?: string }) {
  return (
    <div className="gdw-ctrls" data-gd-controls-inline={inline || undefined}>
      {onMinimise && (
        <button type="button" className="gdw-ic" aria-label="Minimise" onClick={onMinimise}>
          <Minus size={16} weight="bold" />
        </button>
      )}
      {showClose && (
        <button type="button" className="gdw-ic" aria-label={closeLabel} onClick={onClose}>
          <X size={16} weight="bold" />
        </button>
      )}
    </div>
  );
}

/** The frosted header: title + optional subtitle, with the coral underline that
 *  draws in on open. */
export function GlassDrawerHeader({ title, subtitle, actions, showUnderline = true }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; showUnderline?: boolean }) {
  return (
    <div className="gdw-head">
      <div style={{ minWidth: 0, flex: 1 }}>
        <p className="gdw-title">
          {title}
          {showUnderline && <span className="gdw-underline" />}
        </p>
        {subtitle != null && subtitle !== "" && <p className="gdw-sub">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function GlassDrawer({
  open,
  mode = "side",
  theme,
  zLayer = "default",
  title,
  subtitle,
  onClose,
  onMinimise,
  headerActions,
  showUnderline,
  showOverlayFeedback,
  onAfterClose,
  footer,
  flush = false,
  futureGlassForm = false,
  width,
  dismissOnBackdrop = true,
  showClose = true,
  inline = false,
  children,
}: {
  open: boolean;
  mode?: GlassDrawerMode;
  /** Explicit light/dark. Omit in the app (derived from the live theme); the dev
   *  lab passes it for its side-by-side stages. */
  theme?: GlassDrawerTheme;
  zLayer?: GlassDrawerZLayer;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  /** When provided, the minimise control renders. The parent owns the minimised
   *  state (render <GlassDrawerChip> while minimised), mirroring FloatingWindow. */
  onMinimise?: () => void;
  headerActions?: ReactNode;
  showUnderline?: boolean;
  showOverlayFeedback?: boolean;
  onAfterClose?: () => void;
  footer?: ReactNode;
  /** Remove the body's default padding (for bodies that manage their own, e.g.
   *  full-bleed section lists). */
  flush?: boolean;
  /** Apply the Future Glass form material and foreground to portalled content. */
  futureGlassForm?: boolean;
  /** Override the side-drawer / modal panel width in px (default side=380,
   *  modal=380). For wide-content drawers (e.g. a script workspace). */
  width?: number;
  /** When false, clicking the backdrop does not dismiss (forms with data). */
  dismissOnBackdrop?: boolean;
  /** When false, hides the X (Escape still closes). */
  showClose?: boolean;
  /** Render in place instead of portalling to <body>. Dev lab / embedded hosts
   *  only; production overlays leave this false. */
  inline?: boolean;
  children: ReactNode;
}) {
  const portal = usePortalTheme();
  const feedback = useShellFeedback();
  const resolvedTheme: GlassDrawerTheme = theme ?? (portal.isNight ? "dark" : "light");

  const [atTop, setAtTop] = useState(true);
  const [atBottom, setAtBottom] = useState(false);
  const [rendered, setRendered] = useState(open);
  const [exiting, setExiting] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  // Keep mounted through the exit animation (data-closing reverses the entrance).
  useEffect(() => {
    if (open) { setRendered(true); setExiting(false); return; }
    if (!rendered) return;
    setExiting(true);
    const duration = onAfterClose && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300;
    const t = setTimeout(() => {
      setRendered(false);
      setExiting(false);
      onAfterClose?.();
    }, duration);
    return () => clearTimeout(t);
  }, [open, rendered, onAfterClose]);

  function measure() {
    const el = bodyRef.current;
    if (!el) return;
    setAtTop(el.scrollTop <= 1);
    setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  }
  useLayoutEffect(() => {
    if (rendered && !exiting) measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered, exiting, mode, children]);

  // Closing callbacks change as form state changes. Keep focus ownership for the whole opening.
  const closeLatest = useRef(onClose);
  useEffect(() => { closeLatest.current = onClose; }, [onClose]);
  // Escape, body scroll-lock, initial focus, focus restoration.
  useEffect(() => {
    if (!open) return;
    prevFocus.current = document.activeElement as HTMLElement;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeLatest.current(); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    if (!inline) document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>(
        'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      (focusable ?? panelRef.current)?.focus();
    }, 60);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (!inline) document.body.style.overflow = prevOverflow;
      clearTimeout(t);
      prevFocus.current?.focus?.();
    };
  }, [open, inline]);

  if (!rendered) return null;
  if (!inline && typeof window === "undefined") return null;

  const closing = exiting ? "1" : undefined;

  const content = (
    <div
      className="gdw-root"
      data-gd-theme={resolvedTheme}
      data-gd-inline={inline ? "true" : "false"}
      // Stamp the agent theme so the migrated body keeps its --agent-* tokens
      // (the portal is a <body> sibling, not a shell descendant). Skipped inline.
      data-theme={inline ? undefined : portal.theme}
      data-appearance={futureGlassForm ? "futureglass" : inline ? undefined : portal.appearance}
      data-gd-form={futureGlassForm || undefined}
      data-night={!inline && portal.isNight ? "" : undefined}
      style={inline ? undefined : { zIndex: Z[zLayer] }}
    >
      <div className="gdw-scrim" data-closing={closing} onClick={dismissOnBackdrop ? onClose : undefined} aria-hidden />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`gdw-panel gdw-panel--${mode}`}
        data-closing={closing}
        style={width ? { width, maxWidth: "calc(100% - 32px)" } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
      >
        {mode !== "side" && <span className="gdw-grab" aria-hidden />}
        {(showClose || onMinimise) && <WindowControls onMinimise={onMinimise} onClose={onClose} showClose={showClose} />}
        <GlassDrawerHeader title={title} subtitle={subtitle} actions={headerActions} showUnderline={showUnderline} />
        {showOverlayFeedback && feedback.items.length > 0 && <div className="gdw-feedback"><ShellFeedbackIsland /></div>}
        <div className="gdw-bodywrap">
          <div className={`gdw-fade gdw-fade--top ${atTop ? "" : "is-on"}`} aria-hidden />
          <div className="gdw-body" ref={bodyRef} onScroll={measure} style={flush ? { padding: 0 } : undefined}>{children}</div>
          <div className={`gdw-fade gdw-fade--bottom ${atBottom ? "" : "is-on"}`} aria-hidden />
        </div>
        {footer != null && <div className={`gdw-foot ${atBottom ? "" : "is-divided"}`}>{footer}</div>}
      </div>
    </div>
  );

  if (inline) return content;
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

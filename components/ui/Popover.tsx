"use client";

// The canonical floating primitive for the agent/TSP surfaces: dropdown menus,
// tooltips and rich popovers. ONE surface (Ellis's locked recipe, 2026-10-24:
// glass 30% + blur30 + saturate200 + 1px border + soft shadow + radius 10, Lift
// hover), ONE behaviour (portalled to <body>, above everything, flips/shifts to
// stay on screen with an edge gutter, closes on outside-click/escape/scroll).
//
// Presets share the shell: `menu` (list rows + Lift hover), `popover` (rich
// content), `tooltip` (hover-triggered). Replaces the scattered ad-hoc menus
// (agent-dropdown-in, RowActionsMenu, fcl-tip, lum-menu, …).
// See project_menus_consolidation.

import { useState, useRef, useEffect, useLayoutEffect, useCallback, useId, type ReactNode, type CSSProperties, type Ref, type RefObject } from "react";
import { createPortal } from "react-dom";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { useAnchoredPosition, type Placement } from "@/lib/agent/use-anchored-position";
import { ScrollFade } from "@/components/ui/ScrollFade";

// A listbox picker (Select, broker / solicitor / "who's progressing" pickers)
// can hold many rows: cap its height and let it scroll, with a soft top/bottom
// fade so it dissolves into the glass edge instead of a hard cut (critique #292).
const LISTBOX_MAX_HEIGHT = "min(360px, calc(100dvh - 24px))";

type Preset = "menu" | "popover" | "tooltip";

// Keeps a floating layer mounted briefly after it closes so its exit animation
// (.agent-dropdown-out) can play, then unmounts. A timer (not animationend) does
// the unmount so reduced-motion — which kills the animation — can't strand it.
// This is the one place every Popover / AnchoredPanel / Tooltip gets a uniform
// close animation (the per-consumer ones were dropped during migration).
function useExitAnimation(open: boolean, duration = 120): { render: boolean; closing: boolean } {
  const [render, setRender] = useState(open);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (open) { setRender(true); setClosing(false); }
  }, [open]);
  useEffect(() => {
    if (open || !render) return;
    setClosing(true);
    const t = setTimeout(() => { setRender(false); setClosing(false); }, duration);
    return () => clearTimeout(t);
  }, [open, render, duration]);
  return { render, closing };
}

// Future Glass uses the floating-surface tokens. Current keeps its legacy glass.
function surfaceStyle(isNight: boolean, futureGlass: boolean): CSSProperties {
  return {
    background: futureGlass
      ? (isNight ? "var(--fg-popover-dark-bg)" : "var(--fg-popover-light-bg)")
      : `rgba(${isNight ? "20,26,36" : "255,255,255"}, 0.30)`,
    backdropFilter: futureGlass ? undefined : "blur(30px) saturate(200%)",
    WebkitBackdropFilter: futureGlass ? undefined : "blur(30px) saturate(200%)",
    border: "1px solid var(--agent-border-default)",
    boxShadow: "0 12px 30px rgba(20,12,6,0.16)",
    borderRadius: futureGlass ? "var(--fg-popover-radius)" : 10,
  };
}

// Opening/closing animation. "dropdown" is the shared default (translateY fade,
// .agent-dropdown-in/out). "scale" is the macOS-style scale-from-origin used by
// the File Summary popover — the panel grows out of the corner nearest its
// trigger; transformOrigin is derived from placement by the caller.
type PopAnim = "dropdown" | "scale";

function animClass(anim: PopAnim, closing: boolean): string {
  if (anim === "scale") return closing ? "fs-pop-out" : "fs-pop-in";
  return closing ? "agent-dropdown-out" : "agent-dropdown-in";
}

// transform-origin pointing back at the trigger, from the panel's placement.
function originFor(placement: Placement): string {
  const vertical = placement.startsWith("top") ? "bottom" : "top";
  const horizontal = placement.endsWith("end") ? "right" : placement.endsWith("start") ? "left" : "center";
  return `${vertical} ${horizontal}`;
}

function FloatLayer({ portalRef, isNight, theme, appearance, neutral, preset, bare, closing, floatRef, pos, width, role, zIndex, anim = "dropdown", transformOrigin, children, onMouseEnter, onMouseLeave, id, passive }: {
  passive?: boolean;
  portalRef?: RefObject<HTMLElement | null>;
  isNight: boolean; theme: string; appearance?: "futureglass"; neutral?: boolean; preset: Preset; bare?: boolean; closing?: boolean; floatRef: Ref<HTMLDivElement>;
  pos: { top: number; left: number } | null; width?: number; role?: string; zIndex?: number; anim?: PopAnim; transformOrigin?: string; children: ReactNode; onMouseEnter?: () => void; onMouseLeave?: () => void; id?: string;
}) {
  return createPortal(
    <div
      id={id}
      ref={floatRef}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      data-theme={theme}
      data-appearance={appearance}
      data-fg-neutral={neutral && appearance === "futureglass" ? "" : undefined}
      data-night={isNight ? "" : undefined}
      role={role}
      data-action-tip={passive || undefined}
      className={`ui-pop ui-pop-${preset} ${animClass(anim, !!closing)}${isNight ? " nv2-night" : ""}`}
      style={{
        position: "fixed",
        top: pos?.top ?? 0,
        left: pos?.left ?? 0,
        width,
        visibility: pos ? "visible" : "hidden",
        zIndex: zIndex ?? 1400,
        transformOrigin: anim === "scale" ? transformOrigin : undefined,
        // While exiting, don't let the fading layer swallow clicks.
        pointerEvents: closing || passive ? "none" : undefined,
        ...surfaceStyle(isNight, appearance === "futureglass"),
        ...(passive ? { borderRadius: 8, boxShadow: "0 3px 10px rgba(20,12,6,0.12)" } : null),
        // Full-bleed panels (changelog, notifications, pickers) manage their own
        // internal padding and need the surface to clip their edge-to-edge rows.
        ...(bare ? { padding: 0, overflow: "hidden" } : null),
        // A listbox picker scrolls inside an inner ScrollFade (below) rather than
        // on the surface itself, so the soft top/bottom fade masks the rows into
        // the glass edge without revealing what's behind the floating panel.
        // Clip the inner scroller to the panel's rounded corners.
        ...(role === "listbox" ? { overflow: "hidden" } : null),
      }}
    >
      {role === "listbox"
        ? <ScrollFade maxHeight={LISTBOX_MAX_HEIGHT}>{children}</ScrollFade>
        : children}
    </div>,
    portalRef?.current ?? document.body,
  );
}

export function Popover({ interactiveInfo = false, portalRef, trigger, children, placement = "bottom-start", preset = "menu", bare, neutral, width, zIndex, anim = "dropdown", focusFirstOnKeyboardOpen = false, restoreTriggerFocus = false, menuArrowNavigation = false, observeSize = false }: {
  /** Rich information panels can be read on hover or pinned with a click. */
  interactiveInfo?: boolean;
  // Native modal dialogs render above body portals. Keep their popovers in the same top layer.
  portalRef?: RefObject<HTMLElement | null>;
  // Pass a function to style the trigger by open state (e.g. rotate a caret /
  // tint when open). The anchor also carries data-open so CSS carets can target
  // `.ui-pop-anchor[data-open]`.
  trigger: ReactNode | ((open: boolean) => ReactNode);
  children: ReactNode | ((close: () => void, appearance?: "futureglass") => ReactNode);
  placement?: Placement;
  preset?: "menu" | "popover";
  bare?: boolean;
  neutral?: boolean;
  width?: number;
  // Stacking context (default 1400). Raise it when the trigger lives inside an
  // escalated drawer/modal (z 1500) so the menu isn't hidden behind it.
  zIndex?: number;
  // Entrance style. Defaults to the shared translateY dropdown; "scale" opts
  // into the macOS scale-from-origin used by the File Summary popover.
  anim?: PopAnim;
  focusFirstOnKeyboardOpen?: boolean;
  restoreTriggerFocus?: boolean;
  menuArrowNavigation?: boolean;
  observeSize?: boolean;
}) {
  const { theme, isNight, appearance } = usePortalTheme();
  const [open, setOpen] = useState(false);
  const { render, closing } = useExitAnimation(open);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const pos = useAnchoredPosition(anchorRef, floatRef, render, { placement, observeSize, fitSide:interactiveInfo });
  const pinned = useRef(false);
  const delay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearDelay = () => clearTimeout(delay.current);
  useEffect(() => clearDelay, []);
  const leave = () => {
    clearDelay();
    if (!pinned.current) delay.current = setTimeout(() => setOpen(false), 200);
  };
  const close = () => {
    clearDelay();
    pinned.current = false;
    setOpen(false);
    if (restoreTriggerFocus) anchorRef.current?.querySelector<HTMLElement>("button:not(:disabled), [tabindex]")?.focus({ preventScroll: true });
  };
  const keyboardOpen = useRef(false);
  useEffect(() => {
    if (interactiveInfo && open && pos && keyboardOpen.current) {
      keyboardOpen.current = false;
      floatRef.current?.querySelector<HTMLElement>('[role="region"]')?.focus({preventScroll:true});
      return;
    }
    if (!focusFirstOnKeyboardOpen || !open || !pos || !keyboardOpen.current) return;
    keyboardOpen.current = false;
    floatRef.current?.querySelector<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled)")?.focus({ preventScroll: true });
  }, [interactiveInfo, focusFirstOnKeyboardOpen, open, pos]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t) || floatRef.current?.contains(t)) return;
      pinned.current = false;
      clearDelay();
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (interactiveInfo && e.key === "Tab") {
        if (floatRef.current?.contains(document.activeElement)) close();
        else { pinned.current = false; clearDelay(); setOpen(false); }
        return;
      }
      if (e.key === "Escape") {
        if (menuArrowNavigation) e.preventDefault();
        if (interactiveInfo) {
          e.preventDefault();
          if (!pinned.current) { clearDelay(); setOpen(false); return; }
        }
        close();
      }
      if (menuArrowNavigation && e.key === "Tab" && floatRef.current?.contains(document.activeElement)) close();
      if (!menuArrowNavigation || !floatRef.current?.contains(document.activeElement)) return;
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const items = Array.from(floatRef.current.querySelectorAll<HTMLButtonElement>("button[role^=menuitem]:not(:disabled)"));
      if (!items.length) return;
      e.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const index = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1
        : (current + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[index]?.focus();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, interactiveInfo);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey, interactiveInfo); };
  }, [open, restoreTriggerFocus, menuArrowNavigation, interactiveInfo]);

  return (
    <>
      <span ref={anchorRef} className="ui-pop-anchor" data-open={open ? "" : undefined} data-interactive-info={interactiveInfo ? "" : undefined} onPointerEnter={interactiveInfo ? e => {
          if (e.pointerType !== "mouse") return;
          clearDelay();
          if (!open) delay.current = setTimeout(() => {
            if (!document.querySelector('[data-interactive-info] [aria-expanded="true"]')) setOpen(true);
          }, 160);
        } : undefined}
        onPointerLeave={interactiveInfo ? leave : undefined}
        onClick={(e) => {
          e.preventDefault(); e.stopPropagation();
          keyboardOpen.current = e.detail === 0;
          if (!interactiveInfo) { setOpen(o => !o); return; }
          clearDelay();
          pinned.current = !pinned.current;
          setOpen(pinned.current);
          if (keyboardOpen.current && open && pinned.current)
            floatRef.current?.querySelector<HTMLElement>('[role="region"]')?.focus({preventScroll:true});
        }}>{typeof trigger === "function" ? trigger(open) : trigger}</span>
      {render && typeof document !== "undefined" && (
        <FloatLayer onMouseEnter={interactiveInfo ? clearDelay : undefined} onMouseLeave={interactiveInfo ? leave : undefined} portalRef={portalRef} isNight={isNight} theme={theme} appearance={appearance} neutral={neutral} preset={preset} bare={bare} closing={closing} floatRef={floatRef} pos={pos} width={width} zIndex={zIndex} anim={anim} transformOrigin={originFor(placement)} role={preset === "menu" ? "menu" : undefined}>
          {typeof children === "function" ? children(close, appearance) : children}
        </FloatLayer>
      )}
    </>
  );
}

export function PopoverMenuItem({ icon, children, description, onClick, tone = "default", disabled, checked }: { checked?: boolean; icon?: ReactNode; children: ReactNode; description?: ReactNode; onClick?: () => void; tone?: "default" | "danger"; disabled?: boolean }) {
  return (
    <button type="button" role={checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={checked} disabled={disabled} className={`ui-pop-item${description ? " has-desc" : ""}${tone === "danger" ? " danger" : ""}`} onClick={onClick}>
      {icon && <span className="ui-pop-item-ic">{icon}</span>}
      {description ? (
        <span className="ui-pop-item-txt">{children}<small>{description}</small></span>
      ) : (
        <span>{children}</span>
      )}
    </button>
  );
}

export function PopoverDivider() { return <div className="ui-pop-div" aria-hidden />; }

// Controlled sibling of Popover for typeaheads / comboboxes: the consumer owns
// an input (with its own ref) and drives `open` from what's typed + focus, while
// this shares the exact same portal, positioning (flip/shift/gutter) and locked
// glass surface. `matchWidth` sizes the panel to the anchor (the search field).
// Results should use onMouseDown (not onClick) so they fire before the input's
// blur. Outside-click / Escape call onClose.
export function AnchoredPanel({
  anchorRef,
  open,
  onClose,
  placement = "bottom-start",
  matchWidth,
  width,
  bare,
  preset = "popover",
  role,
  zIndex,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  placement?: Placement;
  matchWidth?: boolean;
  width?: number;
  bare?: boolean;
  preset?: "menu" | "popover";
  role?: string;
  // Stacking context (default 1400). Raise it when the anchor lives inside an
  // escalated drawer/modal (z 1500+) so the panel isn't hidden behind it.
  zIndex?: number;
  children: ReactNode;
}) {
  const { theme, isNight, appearance } = usePortalTheme();
  const { render, closing } = useExitAnimation(open);
  const floatRef = useRef<HTMLDivElement>(null);
  const [anchorWidth, setAnchorWidth] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (!open || !matchWidth) return;
    const measure = () => {
      const w = anchorRef.current?.getBoundingClientRect().width;
      if (w) setAnchorWidth(w);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, matchWidth, anchorRef]);

  const pos = useAnchoredPosition(anchorRef, floatRef, render, { placement });

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t) || floatRef.current?.contains(t)) return;
      onClose();
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, anchorRef, onClose]);

  if (!render || typeof document === "undefined") return null;
  return (
    <FloatLayer
      isNight={isNight}
      theme={theme}
      appearance={appearance}
      preset={preset}
      bare={bare}
      closing={closing}
      floatRef={floatRef}
      pos={pos}
      width={matchWidth ? anchorWidth : width}
      role={role}
      zIndex={zIndex}
    >
      {children}
    </FloatLayer>
  );
}

// Tooltip — same surface. Opens on hover/focus (desktop) AND on tap (touch):
// there's no hover on touch, so a hover-only tip is unreachable on mobile. A tap
// "pins" it open until an outside-tap / Escape (so it behaves like the bespoke
// fcl-tip #298 / InfoTip it replaces). While pinned, hover-out doesn't close it.
// Only one tooltip is ever open at a time: when one shows it closes whichever
// was already open (including a pinned one), so hovering/clicking a second
// anchor never leaves two floating layers stacked.
let activeTooltipClose: (() => void) | null = null;

export function Tooltip({ children, content, placement = "top-start", block, triggerLabel, neutral, passive }: {
  neutral?: boolean; children: ReactNode; content: ReactNode; placement?: Placement; block?: boolean; triggerLabel?: string;
  /** The child is already a focusable action. Leave clicks and tab order to it. */
  passive?: boolean;
}) {
  const panelId = useId();
  const { theme, isNight, appearance } = usePortalTheme();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const { render, closing } = useExitAnimation(open);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const pos = useAnchoredPosition(anchorRef, floatRef, render, { placement, center: passive, gap: passive ? 4 : 6 });

  const closeSelf = useCallback(() => { setPinned(false); setOpen(false); }, []);
  const show = useCallback(() => {
    if (activeTooltipClose && activeTooltipClose !== closeSelf) activeTooltipClose();
    activeTooltipClose = closeSelf;
    setOpen(true);
  }, [closeSelf]);
  const hide = useCallback(() => {
    closeSelf();
    if (activeTooltipClose === closeSelf) activeTooltipClose = null;
  }, [closeSelf]);
  // Drop the global reference if this tooltip unmounts while open.
  useEffect(() => () => { if (activeTooltipClose === closeSelf) activeTooltipClose = null; }, [closeSelf]);

  useEffect(() => {
    if (!pinned) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t) || floatRef.current?.contains(t)) return;
      hide();
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") hide(); }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [pinned]);

  function cancelHover() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }
  useEffect(() => () => { if (hoverTimer.current) clearTimeout(hoverTimer.current); }, []);

  function leaveIdentity() {
    cancelHover();
    if (!pinned) hoverTimer.current = setTimeout(hide, 240);
  }

  return (
    <>
      <span
        ref={anchorRef}
        className="ui-pop-anchor"
        tabIndex={passive ? undefined : 0}
        style={block ? { display: "block", width: "100%" } : undefined}
        role={triggerLabel ? "button" : undefined}
        aria-label={triggerLabel}
        aria-expanded={triggerLabel ? open : undefined}
        aria-describedby={triggerLabel && open ? panelId : undefined}
        onMouseEnter={() => {
          if (triggerLabel) { cancelHover(); if (!open) hoverTimer.current = setTimeout(show, 160); }
          else show();
        }}
        onMouseLeave={triggerLabel ? leaveIdentity : () => { cancelHover(); if (!pinned) hide(); }}
        onKeyDown={passive ? event => { if (event.key === "Escape") hide(); } : triggerLabel ? event => {
          if (event.key === "Escape" && open) { event.stopPropagation(); hide(); }
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); show(); setPinned(true); }
        } : undefined}
        onFocus={show}
        onBlur={() => { if (!pinned) hide(); }}
        onClick={passive ? hide : event => { if (triggerLabel) event.stopPropagation(); const next = !pinned; setPinned(next); if (next) show(); else hide(); }}
      >
        {children}
      </span>
      {render && typeof document !== "undefined" && (
        <FloatLayer passive={passive} isNight={isNight} theme={theme} appearance={appearance} neutral={neutral} preset="tooltip" closing={closing} floatRef={floatRef} pos={pos} role="tooltip" id={triggerLabel ? panelId : undefined} onMouseEnter={triggerLabel ? cancelHover : undefined} onMouseLeave={triggerLabel ? leaveIdentity : undefined}>
          {content}
        </FloatLayer>
      )}
    </>
  );
}

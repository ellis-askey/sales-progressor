"use client";

import { CountBadge } from "@/components/ui/CountBadge";

// FutureGlassRail — the Future Glass left navigation, rebuilt to the reference
// ("Sidebar state & variations"):
//   · A collapse/expand control at the TOP, visible in BOTH states (never traps
//     the user in a collapsed rail).
//   · Global search beneath it (field when expanded, icon when collapsed).
//   · Primary destinations (production buildNavGroups) with a travelling active
//     pill. A destination with navigable sections discloses them INLINE — nested
//     beneath the item, within the rail (like the reference's Automations →
//     Workflows/Sequences) — NOT a separate sidebar. Only when the rail is
//     COLLAPSED does hovering reveal a compact flyout beside the icons.
//   · A bespoke account area + theme control pinned to the foot (passed in).
//
// Sections come from the authoritative nav model / page-published contexts via
// resolveContext. Presentation only; the real shell + /dev specimen consume it
// (§14). It owns its optical glass so the collapsed flyout can escape the clip.

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RailPointerEvent, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { SidebarSimple, CaretRight, MagnifyingGlass, ClockCounterClockwise, type Icon } from "@phosphor-icons/react";
import { sectionActive } from "@/lib/agent/nav-model.client";
import type { NavContext } from "@/lib/agent/nav-sections";

const SPRING = { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.9 };
const DISCLOSE = { duration: 0.2, ease: [0.2, 0.86, 0.26, 1] as const };

export type FgNavItem = { href: string; label: string; Icon: Icon; badge?: number; dot?: boolean; hoverPrefetch?: boolean };
export type FgRecentItem = { id: string; address: string };
export type FgRailCta = { href: string; label: string; Icon: Icon; active: boolean };

function isItemActive(pathname: string, href: string): boolean {
  if (href === "/agent/transactions") return pathname === href || /^\/agent\/transactions\/[^/]+/.test(pathname);
  return pathname === href || pathname.startsWith(href);
}

function fireCmdK() {
  if (typeof window !== "undefined") window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, ctrlKey: true }));
}

// ── Sub-section rows (inline disclosure + collapsed flyout share these) ──────
function SubItem({ item, pathname, search, onNavigate }: { item: NavContext["groups"][number]["items"][number]; pathname: string; search: string; onNavigate?: () => void }) {
  const active = sectionActive(item, pathname, search);
  const Ico = item.Icon;
  const inner = (
    <>
      {active && <motion.span layoutId="fgsh-sub-pill" className="fgsh-active-pill" transition={SPRING} />}
      {Ico && <span className="fgsh-ico fgsh-sub-ico"><Ico size={15} weight={active ? "fill" : "regular"} /></span>}
      <span className="fgsh-label">{item.label}</span>
      {item.badge ? <CountBadge value={item.badge} variant="navigation" /> : null}
    </>
  );
  const cls = "fgsh-item fgsh-sub-item";
  if (item.href) {
    return <Link href={item.href} onClick={onNavigate} className={cls} data-active={active} aria-current={active ? "page" : undefined}>{inner}</Link>;
  }
  return <button type="button" className={cls} data-active={active} aria-current={active ? "true" : undefined} onClick={() => { item.onSelect?.(); onNavigate?.(); }}>{inner}</button>;
}

function SubSections({ context, pathname, search, onNavigate, connector = true }: { context: NavContext; pathname: string; search: string; onNavigate?: () => void; connector?: boolean }) {
  return (
    <LayoutGroup id="fgsh-sub">
      <div className={`fgsh-sub${connector ? " fgsh-sub-connected" : ""}`}>
        {context.groups.map((g, gi) => (
          <div className="fgsh-sub-group" key={gi}>
            {g.label && <div className="fgsh-sub-grouplabel">{g.label}</div>}
            {g.items.map((item) => <SubItem key={item.id} item={item} pathname={pathname} search={search} onNavigate={onNavigate} />)}
          </div>
        ))}
      </div>
    </LayoutGroup>
  );
}

// ── Primary nav item (with inline disclosure when expanded) ─────────────────
function NavItemRow({
  item, showLabel, pathname, search, context, open, onToggle, onHoverOpen, onHoverClose, onNavigate,
}: {
  item: FgNavItem; showLabel: boolean; pathname: string; search: string;
  context: NavContext | null; open: boolean;
  onToggle: () => void; onHoverOpen: (anchor: HTMLElement) => void; onHoverClose: () => void; onNavigate?: () => void;
}) {
  const active = isItemActive(pathname, item.href);
  const Ico = item.Icon;
  const hasCtx = !!context;
  return (
    <div className="fgsh-navrow" onMouseEnter={event => { if (!showLabel && !event.currentTarget.closest("[data-hover-rail]")) onHoverOpen(event.currentTarget); }} onMouseLeave={onHoverClose}>
      <div className="fgsh-navrow-main">
        <Link
          href={item.href}
          {...(item.hoverPrefetch ? { unstable_dynamicOnHover: true } : {})}
          onClick={onNavigate}
          onFocus={event => { if (!showLabel && event.currentTarget.matches(":focus-visible")) onHoverOpen(event.currentTarget); }}
          className={`fgsh-item${showLabel ? "" : " fgsh-rail-item"}${hasCtx ? " fgsh-has-ctx" : ""}`}
          data-active={active}
          aria-current={active ? "page" : undefined}
          aria-haspopup={hasCtx || undefined}
          aria-expanded={hasCtx && showLabel ? open : undefined}
          aria-label={showLabel ? undefined : item.label}
        >
          {active && <motion.span layoutId="fgsh-active-pill" className="fgsh-active-pill" transition={SPRING} />}
          <span className="fgsh-ico"><Ico size={18} weight={active ? "fill" : "regular"} /></span>
          {showLabel ? (
            <>
              <span className="fgsh-label">{item.label}</span>
              {item.badge ? <CountBadge value={item.badge} variant="navigation" /> : null}
              {item.dot ? <span className="fgsh-dot" /> : null}
            </>
          ) : (
            <>
              {item.badge ? <CountBadge value={item.badge} variant="navigation-overlay" /> : null}
              {item.dot ? <span className="fgsh-dot fgsh-dot-rail" /> : null}
              {hasCtx && <span className="fgsh-ctx-dot-rail" aria-hidden />}
            </>
          )}
        </Link>
        {/* Disclosure chevron — expanded rail only, for items with sections */}
        {hasCtx && showLabel && (
          <button type="button" className={`fgsh-disclose${open ? " is-open" : ""}`} onClick={onToggle} aria-label={open ? `Collapse ${item.label} sections` : `Expand ${item.label} sections`} aria-expanded={open} tabIndex={-1}>
            <CaretRight size={13} weight="bold" />
          </button>
        )}
      </div>
      {/* Inline disclosure (expanded rail) */}
      {hasCtx && showLabel && (
        <AnimatePresence initial={false}>
          {open && context && (
            <motion.div className="fgsh-disclose-body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={DISCLOSE} style={{ overflow: "hidden" }}>
              <SubSections context={context} pathname={pathname} search={search} onNavigate={onNavigate} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

function RailCta({ cta, showLabel, onNavigate }: { cta: FgRailCta; showLabel: boolean; onNavigate?: () => void }) {
  const Ico = cta.Icon;
  return (
    <Link href={cta.href} prefetch onClick={onNavigate} className={`agent-newsale-cta${cta.active ? " is-active" : ""}${showLabel ? "" : " fgsh-cta-rail"}`} aria-label={cta.label}>
      <span className="agent-newsale-badge" aria-hidden><Ico size={14} weight="bold" color="#fff" /></span>
      {showLabel && <span className="agent-newsale-label">{cta.label}</span>}
    </Link>
  );
}

// ── Collapsed-rail flyout (compact popover beside the icons) ─────────────────
function CollapsedFlyout({ context, label, pathname, search, onEnter, onLeave, onNavigate }: { context: NavContext; label: string; pathname: string; search: string; onEnter: () => void; onLeave: () => void; onNavigate?: () => void }) {
  return (
    <div className="fgsh-flyout" role="menu" aria-label={`${label} sections`} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <div className="fgsh-flyout-inner">
        <div className="fgsh-flyout-head">{context.titleHref ? <Link href={context.titleHref} className="fgsh-flyout-title" onClick={onNavigate}>{context.title}</Link> : <span className="fgsh-flyout-title">{context.title}</span>}</div>
        <div className="fgsh-flyout-scroll"><SubSections context={context} pathname={pathname} search={search} onNavigate={onNavigate} connector={false} /></div>
      </div>
    </div>
  );
}

export function RailBackdrop({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [open, onClose]);

  return <button type="button" className="agent-backdrop-overlay fgsh-scrim" data-open={open}
    aria-label="Close navigation" disabled={!open} onClick={onClose} />;
}

// Manual opening stays active until dismissed. A brief hover only previews the drawer.
export function useRailDrawer() {
  const [mode, setMode] = useState<"closed" | "preview" | "open">("closed");
  const timer = useRef<number | undefined>(undefined);
  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  const setNavOpen = useCallback((open: boolean) => {
    cancel();
    setMode(open ? "open" : "closed");
  }, [cancel]);
  useEffect(() => {
    const desktop = matchMedia("(width >= 1023px) and (any-hover: hover)");
    const reset = () => {
      cancel();
      setMode(previous => previous === "preview" ? "closed" : previous);
    };
    desktop.addEventListener("change", reset);
    return () => { cancel(); desktop.removeEventListener("change", reset); };
  }, [cancel]);

  const railProps = {
    "data-hover-rail": mode,
    onPointerEnter: cancel,
    onPointerDown: cancel,
    onPointerOver(event: RailPointerEvent<HTMLElement>) {
      if (mode !== "closed" || event.pointerType !== "mouse" || event.buttons ||
          !matchMedia("(width >= 1023px) and (any-hover: hover)").matches) return;
      const control = (event.target as Element).closest("a, button, [role=button]");
      if (!control || control.matches(".fgsh-collapse")) return cancel();
      if (timer.current === undefined) timer.current = window.setTimeout(() => {
        timer.current = undefined;
        setMode("preview");
      }, 110);
    },
    onPointerLeave(event: RailPointerEvent<HTMLElement>) {
      cancel();
      const rail = event.currentTarget;
      if (mode === "preview") timer.current = window.setTimeout(() => {
        timer.current = undefined;
        if (!rail.querySelector(":focus-visible")) setMode("closed");
      }, 200);
    },
    onBlurCapture(event: React.FocusEvent<HTMLElement>) {
      if (mode === "preview" && !event.currentTarget.matches(":hover") &&
          !event.currentTarget.contains(event.relatedTarget)) setNavOpen(false);
    },
  };
  return { navOpen: mode !== "closed", preview: mode === "preview", setNavOpen, railProps };
}

function RailScroller({ children }: { children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = body.current!;
    const update = () => {
      // Reveal each feather progressively over the first 40px of hidden content.
      const depth = (hidden: number) => Math.min(24, Math.max(0, hidden * .6)) + "px";
      node.style.setProperty("--rail-top", depth(node.scrollTop));
      node.style.setProperty("--rail-bottom", depth(node.scrollHeight - node.clientHeight - node.scrollTop));
    };
    update();
    const size = new ResizeObserver(update);
    size.observe(node);
    size.observe(node.firstElementChild!);
    node.addEventListener("scroll", update, { passive: true });
    return () => { size.disconnect(); node.removeEventListener("scroll", update); };
  }, []);
  return <div className="fgsh-rail-body" ref={body}><div className="fgsh-rail-list">{children}</div></div>;
}

export function FutureGlassRail({
  main, secondary, pathname, search = "", expanded, preview = false, onToggleExpanded,
  ctas = [], recents = [], resolveContext,
  searchSlot, visibilitySlot, accountSlot, themeSlot, workspaceSlot, onNavigate,
}: {
  main: FgNavItem[]; secondary: FgNavItem[]; pathname: string; search?: string;
  expanded: boolean; preview?: boolean; onToggleExpanded?: () => void;
  ctas?: FgRailCta[]; recents?: FgRecentItem[];
  resolveContext: (href: string) => NavContext | null;
  searchSlot?: ReactNode; visibilitySlot?: (labelled: boolean) => ReactNode; accountSlot?: ReactNode; themeSlot?: ReactNode; workspaceSlot?: ReactNode;
  onNavigate?: () => void;
}) {
  // Below the desktop breakpoint the rail is an off-canvas drawer that is ALWAYS
  // the full labelled nav (the desktop collapse preference doesn't apply there) —
  // so labels show whenever expanded OR on a narrow viewport. SSR-safe: starts
  // false (matches the server) and corrects on mount.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(width < 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const showLabels = expanded || isMobile;

  // The destination whose sections are the CURRENT page (auto-open its disclosure).
  const activeCtxKey = [...main, ...secondary].find((i) => isItemActive(pathname, i.href) && resolveContext(i.href))?.href ?? null;

  const [openKey, setOpenKey] = useState<string | null>(showLabels && !preview ? activeCtxKey : null);
  const openT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const flyoutAnchor = useRef<HTMLElement | null>(null);

  const cancelTimers = useCallback(() => {
    if (openT.current) clearTimeout(openT.current);
    if (closeT.current) clearTimeout(closeT.current);
  }, []);

  useEffect(() => {
    cancelTimers();
    setOpenKey(showLabels && !preview ? activeCtxKey : null);
    return cancelTimers;
  }, [activeCtxKey, pathname, search, showLabels, preview, cancelTimers]);

  const dismiss = useCallback(() => {
    cancelTimers();
    setOpenKey(null);
  }, [cancelTimers]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dismiss]);

  const hoverClose = useCallback(() => {
    cancelTimers();
    if (!showLabels) closeT.current = setTimeout(() => setOpenKey(null), 180);
  }, [cancelTimers, showLabels]);

  const hoverOpen = useCallback((href: string, anchor: HTMLElement) => {
    cancelTimers();
    if (!resolveContext(href)) {
      setOpenKey(null);
      return;
    }
    openT.current = setTimeout(() => {
      flyoutAnchor.current = anchor;
      setOpenKey(href);
    }, 90);
  }, [cancelTimers, resolveContext]);

  const keepOpen = useCallback(() => { if (closeT.current) clearTimeout(closeT.current); }, []);
  const toggle = useCallback((href: string) => {
    cancelTimers();
    setOpenKey(key => key === href ? null : href);
  }, [cancelTimers]);
  const navigate = () => {
    if (!showLabels) dismiss();
    onNavigate?.();
  };

  const renderRow = (item: FgNavItem) => {
    const ctx = resolveContext(item.href);
    return (
      <NavItemRow
        key={item.href}
        item={item}
        showLabel={showLabels}
        pathname={pathname}
        search={search}
        context={ctx}
        open={openKey === item.href}
        onToggle={() => toggle(item.href)}
        onHoverOpen={anchor => hoverOpen(item.href, anchor)}
        onHoverClose={hoverClose}
        onNavigate={navigate}
      />
    );
  };

  // Collapsed flyouts only open for a hovered or keyboard-focused destination.
  const flyoutCtx = !showLabels && openKey ? resolveContext(openKey) : null;
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const anchor = flyoutAnchor.current;
    const flyout = flyoutRef.current?.firstElementChild;
    if (!openKey || showLabels || !shell || !anchor || !(flyout instanceof HTMLElement)) return;

    const positionFlyout = () => {
      const bounds = shell.getBoundingClientRect();
      const item = anchor.getBoundingClientRect();
      const bottom = Math.min(bounds.bottom, window.innerHeight - 8);
      const maxTop = bottom - bounds.top - flyout.offsetHeight;
      flyout.style.top = Math.max(0, Math.min(maxTop, item.top - bounds.top)) + "px";
    };
    positionFlyout();
    const observer = new ResizeObserver(positionFlyout);
    observer.observe(shell);
    observer.observe(flyout);
    observer.observe(anchor);
    window.addEventListener("resize", positionFlyout);
    window.addEventListener("scroll", positionFlyout, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", positionFlyout);
      window.removeEventListener("scroll", positionFlyout, true);
    };
  }, [openKey, showLabels]);

  const flyoutLabel = [...main, ...secondary].find((i) => i.href === openKey)?.label ?? "";

  return (
    <div ref={shellRef} className="fgsh-rail-shell" onMouseLeave={hoverClose}
      onBlur={event => { if (!showLabels && !event.currentTarget.contains(event.relatedTarget)) dismiss(); }}
      onKeyDown={event => {
        if (!showLabels && event.key === "ArrowRight" && flyoutRef.current) {
          const firstLink = flyoutRef.current.querySelector("a");
          if (firstLink) { event.preventDefault(); firstLink.focus(); }
        }
      }}>
      {/* Shared canonical navigation material (same surface as the top bar), as a
          background layer so the content's height is bound to the rail and the
          body scrolls. */}
      <div className="fgsh-rail-bg fgsh-nav-surface" aria-hidden />
      <div className="fgsh-rail-inner">
          {/* Head: workspace identity (expanded) + collapse/expand — ALWAYS visible */}
          {(workspaceSlot || onToggleExpanded) && (
            <div className="fgsh-rail-head">
              {showLabels && workspaceSlot}
              {onToggleExpanded && (
                <button type="button" className={showLabels ? "fgsh-collapse" : "fgsh-collapse fgsh-item fgsh-rail-item"} onClick={onToggleExpanded} aria-label={expanded ? "Collapse navigation" : "Expand navigation"} aria-pressed={!expanded} title={expanded ? "Collapse navigation" : "Expand navigation"}>
                  <SidebarSimple size={18} weight="regular" />
                </button>
              )}
            </div>
          )}

          {searchSlot && (
            <div className="fgsh-rail-search" data-collapsed={!showLabels}>
              {searchSlot}
              <button type="button" className="fgsh-rail-search-icon fgsh-item fgsh-rail-item" onClick={fireCmdK} aria-label="Search (⌘K)" title="Search (⌘K)"><span className="fgsh-ico"><MagnifyingGlass size={18} /></span></button>
            </div>
          )}

          {visibilitySlot && <div className="fgsh-rail-visibility" data-collapsed={!showLabels}>{visibilitySlot(showLabels)}</div>}

          <RailScroller>
            {ctas.map((cta) => <RailCta key={cta.href} cta={cta} showLabel={showLabels} onNavigate={onNavigate} />)}
            <LayoutGroup id="fgsh-nav">
              <nav className="fgsh-nav" aria-label="Primary">
                {main.map(renderRow)}
                {secondary.length > 0 && (
                  <>
                    <div className="fgsh-nav-div" />
                    {secondary.map(renderRow)}
                  </>
                )}
              </nav>
            </LayoutGroup>

            {showLabels && recents.length > 0 && (
              <div className="fgsh-recents">
                <div className="fgsh-nav-div" />
                <p className="fgsh-recents-title">Recently viewed</p>
                {recents.map((entry) => {
                  const active = pathname.startsWith(`/agent/transactions/${entry.id}`);
                  return (
                    <Link key={entry.id} href={`/agent/transactions/${entry.id}`} unstable_dynamicOnHover onClick={onNavigate} className={`fgsh-item fgsh-recent-item${active ? " fgsh-recent-active" : ""}`} data-active={active}>
                      <span className="fgsh-ico"><ClockCounterClockwise size={15} weight="regular" /></span>
                      <span className="fgsh-label fgsh-recent-label">{entry.address}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </RailScroller>

          <div className="fgsh-rail-foot">
            {themeSlot && <div className="fgsh-rail-theme" data-collapsed={!showLabels}>{themeSlot}</div>}
            {accountSlot}
          </div>
      </div>

      {/* Collapsed-rail flyout (compact; only when collapsed) */}
      {flyoutCtx && (
        <div ref={flyoutRef}><CollapsedFlyout context={flyoutCtx} label={flyoutLabel} pathname={pathname} search={search} onEnter={keepOpen} onLeave={hoverClose} onNavigate={navigate} /></div>
      )}
    </div>
  );
}

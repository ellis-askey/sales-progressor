"use client";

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
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
      {item.badge ? <span className="fgsh-badge">{item.badge}</span> : null}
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
  onToggle: () => void; onHoverOpen: () => void; onHoverClose: () => void; onNavigate?: () => void;
}) {
  const active = isItemActive(pathname, item.href);
  const Ico = item.Icon;
  const hasCtx = !!context;
  return (
    <div className="fgsh-navrow" onMouseEnter={onHoverOpen} onMouseLeave={onHoverClose}>
      <div className="fgsh-navrow-main">
        <Link
          href={item.href}
          {...(item.hoverPrefetch ? { unstable_dynamicOnHover: true } : {})}
          onClick={onNavigate}
          onFocus={onHoverOpen}
          className={`fgsh-item${showLabel ? "" : " fgsh-rail-item"}${hasCtx ? " fgsh-has-ctx" : ""}`}
          data-active={active}
          aria-current={active ? "page" : undefined}
          aria-haspopup={hasCtx || undefined}
          aria-expanded={hasCtx && showLabel ? open : undefined}
          title={showLabel ? undefined : item.label}
        >
          {active && <motion.span layoutId="fgsh-active-pill" className="fgsh-active-pill" transition={SPRING} />}
          <span className="fgsh-ico"><Ico size={18} weight={active ? "fill" : "regular"} /></span>
          {showLabel ? (
            <>
              <span className="fgsh-label">{item.label}</span>
              {item.badge ? <span className="fgsh-badge">{item.badge}</span> : null}
              {item.dot ? <span className="fgsh-dot" /> : null}
            </>
          ) : (
            <>
              {item.badge ? <span className="fgsh-badge fgsh-badge-rail">{item.badge}</span> : null}
              {item.dot ? <span className="fgsh-dot fgsh-dot-rail" /> : null}
              {hasCtx && <span className="fgsh-ctx-dot-rail" aria-hidden />}
              <span className="fgsh-tip">{item.label}</span>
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
    <Link href={cta.href} prefetch onClick={onNavigate} className={`agent-newsale-cta${cta.active ? " is-active" : ""}${showLabel ? "" : " fgsh-cta-rail"}`} title={cta.label}>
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

export function FutureGlassRail({
  main, secondary, pathname, search = "", expanded, onToggleExpanded,
  ctas = [], recents = [], resolveContext,
  searchSlot, accountSlot, themeSlot, workspaceSlot, onNavigate, defaultFlyoutKey = null,
}: {
  main: FgNavItem[]; secondary: FgNavItem[]; pathname: string; search?: string;
  expanded: boolean; onToggleExpanded?: () => void;
  ctas?: FgRailCta[]; recents?: FgRecentItem[];
  resolveContext: (href: string) => NavContext | null;
  searchSlot?: ReactNode; accountSlot?: ReactNode; themeSlot?: ReactNode; workspaceSlot?: ReactNode;
  onNavigate?: () => void;
  defaultFlyoutKey?: string | null;
}) {
  // Below the desktop breakpoint the rail is an off-canvas drawer that is ALWAYS
  // the full labelled nav (the desktop collapse preference doesn't apply there) —
  // so labels show whenever expanded OR on a narrow viewport. SSR-safe: starts
  // false (matches the server) and corrects on mount.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const showLabels = expanded || isMobile;

  // The destination whose sections are the CURRENT page (auto-open its disclosure).
  const activeCtxKey = [...main, ...secondary].find((i) => isItemActive(pathname, i.href) && resolveContext(i.href))?.href ?? null;

  // Which destination's sections are showing (inline when expanded, flyout when
  // collapsed). Defaults to the active destination; hover previews another.
  const [openKey, setOpenKey] = useState<string | null>(defaultFlyoutKey ?? activeCtxKey);
  const openT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userToggled = useRef(false);

  // Keep the active destination open as the page changes (unless the user
  // explicitly toggled). StrictMode-safe: derive, don't flip-once.
  const lastActive = useRef(activeCtxKey);
  useEffect(() => {
    if (lastActive.current !== activeCtxKey) {
      lastActive.current = activeCtxKey;
      userToggled.current = false;
      setOpenKey(activeCtxKey);
    }
  }, [activeCtxKey]);
  useEffect(() => () => { if (openT.current) clearTimeout(openT.current); if (closeT.current) clearTimeout(closeT.current); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenKey(activeCtxKey); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeCtxKey]);

  // Collapse any previewed dropdown back to the ACTIVE destination's sections.
  const revertSoon = useCallback(() => {
    if (openT.current) clearTimeout(openT.current);
    if (closeT.current) clearTimeout(closeT.current);
    closeT.current = setTimeout(() => setOpenKey(activeCtxKey), 180);
  }, [activeCtxKey]);
  const hoverOpen = useCallback((href: string) => {
    if (openT.current) clearTimeout(openT.current);
    if (closeT.current) clearTimeout(closeT.current);
    userToggled.current = false;
    // Hovering a destination WITH sections previews them; hovering one WITHOUT
    // (another page) collapses the open dropdown back to the active one.
    if (!resolveContext(href)) { revertSoon(); return; }
    openT.current = setTimeout(() => setOpenKey(href), 90);
  }, [resolveContext, revertSoon]);
  // Leaving a row, or the whole nav, reverts to the active destination's sections.
  const hoverClose = useCallback(() => { revertSoon(); }, [revertSoon]);
  const keepOpen = useCallback(() => { if (closeT.current) clearTimeout(closeT.current); }, []);
  const toggle = useCallback((href: string) => { userToggled.current = true; setOpenKey((k) => (k === href ? null : href)); }, []);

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
        onHoverOpen={() => (showLabels ? hoverOpen(item.href) : hoverOpen(item.href))}
        onHoverClose={hoverClose}
        onNavigate={onNavigate}
      />
    );
  };

  // Collapsed flyout: the hovered/active destination's sections, beside the icons.
  const flyoutCtx = !showLabels && openKey ? resolveContext(openKey) : null;
  const flyoutLabel = [...main, ...secondary].find((i) => i.href === openKey)?.label ?? "";

  return (
    <div className="fgsh-rail-shell" onMouseLeave={hoverClose}>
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
                <button type="button" className="fgsh-collapse" onClick={onToggleExpanded} aria-label={expanded ? "Collapse navigation" : "Expand navigation"} aria-pressed={!expanded} title={expanded ? "Collapse navigation" : "Expand navigation"}>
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

          <div className="fgsh-rail-body">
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
          </div>

          <div className="fgsh-rail-foot">
            {themeSlot && <div className="fgsh-rail-theme" data-collapsed={!showLabels}>{themeSlot}</div>}
            {accountSlot}
          </div>
      </div>

      {/* Collapsed-rail flyout (compact; only when collapsed) */}
      {flyoutCtx && (
        <CollapsedFlyout context={flyoutCtx} label={flyoutLabel} pathname={pathname} search={search} onEnter={keepOpen} onLeave={hoverClose} onNavigate={onNavigate} />
      )}
    </div>
  );
}

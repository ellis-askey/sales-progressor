"use client";

// FutureGlassRail — the Future Glass left navigation, matching the selected
// reference ("Sidebar state & variations"):
//   · Brand/workspace + collapse toggle at the top.
//   · Global search directly beneath it (field when expanded, icon when collapsed).
//   · Primary destinations (from the production buildNavGroups) with a travelling
//     active pill; labels when expanded, icons + tooltips when collapsed.
//   · Recently-viewed, then the account control pinned to the foot.
//   · HOVER-REVEAL contextual secondary navigation: hovering (or keyboard-focusing)
//     a destination that has navigable sections reveals a flyout panel beside the
//     rail listing those sections; the pointer can cross into it (hover-intent +
//     close delay) and select a section, navigating directly. Destinations with no
//     sections reveal nothing. This is a dynamic extension of the rail, not a
//     permanently expanded sidebar.
//
// Sections come from the authoritative nav model (deep-linkable route/query
// sections) or are PUBLISHED by the page (per-file tabs, already gated), resolved
// by the `resolveContext` prop. Presentation only; the real shell + /dev specimen
// consume it (§14 parity). It owns its optical glass so the flyout can sit
// outside the glass clip.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LayoutGroup, motion } from "motion/react";
import { CaretDoubleLeft, CaretDoubleRight, CaretRight, MagnifyingGlass, ClockCounterClockwise, type Icon } from "@phosphor-icons/react";
import { BrandMark } from "@/components/brand/BrandMark";
import { sectionActive } from "@/lib/agent/nav-model.client";
import type { NavContext } from "@/lib/agent/nav-sections";
import { FgGlass } from "./FgGlass";

const SPRING = { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.9 };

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

// ── Contextual flyout ───────────────────────────────────────────────────────
function ContextItem({ item, pathname, search, onNavigate }: { item: NavContext["groups"][number]["items"][number]; pathname: string; search: string; onNavigate?: () => void }) {
  const active = sectionActive(item, pathname, search);
  const Ico = item.Icon;
  const inner = (
    <>
      {active && <motion.span layoutId="fgsh-ctx-pill" className="fgsh-active-pill" transition={SPRING} />}
      {Ico && <span className="fgsh-ico"><Ico size={16} weight={active ? "fill" : "regular"} /></span>}
      <span className="fgsh-label">{item.label}</span>
      {item.badge ? <span className="fgsh-badge">{item.badge}</span> : null}
    </>
  );
  if (item.href) {
    return <Link href={item.href} onClick={onNavigate} className="fgsh-item fgsh-ctx-item" data-active={active} aria-current={active ? "page" : undefined}>{inner}</Link>;
  }
  return <button type="button" className="fgsh-item fgsh-ctx-item" data-active={active} aria-current={active ? "true" : undefined} onClick={() => { item.onSelect?.(); onNavigate?.(); }}>{inner}</button>;
}

function Flyout({ context, pathname, search, onEnter, onLeave, onNavigate }: { context: NavContext; pathname: string; search: string; onEnter: () => void; onLeave: () => void; onNavigate?: () => void }) {
  return (
    <div className="fgsh-flyout" role="menu" aria-label={`${context.title} sections`} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <div className="fgsh-flyout-inner">
        <div className="fgsh-ctx-head">
          {context.titleHref ? <Link href={context.titleHref} className="fgsh-ctx-title" onClick={onNavigate}>{context.title}</Link> : <span className="fgsh-ctx-title">{context.title}</span>}
        </div>
        <div className="fgsh-ctx-scroll">
          <LayoutGroup id="fgsh-ctx">
            {context.groups.map((g, gi) => (
              <div className="fgsh-ctx-group" key={gi}>
                {g.label && <div className="fgsh-ctx-label">{g.label}</div>}
                {g.items.map((item) => <ContextItem key={item.id} item={item} pathname={pathname} search={search} onNavigate={onNavigate} />)}
              </div>
            ))}
          </LayoutGroup>
        </div>
      </div>
    </div>
  );
}

// ── Primary rail item ───────────────────────────────────────────────────────
function RailLink({ item, showLabel, pathname, hasContext, onEnter, onLeave, onNavigate }: {
  item: FgNavItem; showLabel: boolean; pathname: string; hasContext: boolean;
  onEnter: () => void; onLeave: () => void; onNavigate?: () => void;
}) {
  const active = isItemActive(pathname, item.href);
  const Ico = item.Icon;
  return (
    <Link
      href={item.href}
      {...(item.hoverPrefetch ? { unstable_dynamicOnHover: true } : {})}
      onClick={onNavigate}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocus={onEnter}
      className={`fgsh-item${showLabel ? "" : " fgsh-rail-item"}${hasContext ? " fgsh-has-ctx" : ""}`}
      data-active={active}
      aria-current={active ? "page" : undefined}
      aria-haspopup={hasContext || undefined}
      title={showLabel ? undefined : item.label}
    >
      {active && <motion.span layoutId="fgsh-active-pill" className="fgsh-active-pill" transition={SPRING} />}
      <span className="fgsh-ico"><Ico size={18} weight={active ? "fill" : "regular"} /></span>
      {showLabel ? (
        <>
          <span className="fgsh-label">{item.label}</span>
          {item.badge ? <span className="fgsh-badge">{item.badge}</span> : null}
          {item.dot ? <span className="fgsh-dot" /> : null}
          {hasContext && <CaretRight size={12} className="fgsh-ctx-caret" aria-hidden />}
        </>
      ) : (
        <>
          {item.badge ? <span className="fgsh-badge fgsh-badge-rail">{item.badge}</span> : null}
          {item.dot ? <span className="fgsh-dot fgsh-dot-rail" /> : null}
          {hasContext && <span className="fgsh-ctx-dot-rail" aria-hidden />}
          <span className="fgsh-tip">{item.label}</span>
        </>
      )}
    </Link>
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

export function FutureGlassRail({
  main, secondary, pathname, search = "", expanded, onToggleExpanded,
  ctas = [], recents = [], resolveContext, fallback, isDark,
  brandName = "Sales Progressor", firmName, searchSlot, accountSlot, footUtils, onNavigate,
  defaultFlyoutKey = null,
}: {
  main: FgNavItem[]; secondary: FgNavItem[]; pathname: string; search?: string;
  expanded: boolean; onToggleExpanded?: () => void;
  ctas?: FgRailCta[]; recents?: FgRecentItem[];
  resolveContext: (href: string) => NavContext | null;
  fallback: boolean; isDark: boolean;
  brandName?: string; firmName?: string | null;
  searchSlot?: ReactNode; accountSlot?: ReactNode; footUtils?: ReactNode;
  onNavigate?: () => void;
  /** Dev-only: force a flyout open on mount (the /dev specimen demos it; never set in the app). */
  defaultFlyoutKey?: string | null;
}) {
  const showLabels = expanded;
  const [flyKey, setFlyKey] = useState<string | null>(defaultFlyoutKey);
  const openT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimers = () => { if (openT.current) clearTimeout(openT.current); if (closeT.current) clearTimeout(closeT.current); };

  const scheduleOpen = useCallback((href: string) => {
    if (!resolveContext(href)) return;
    if (closeT.current) clearTimeout(closeT.current);
    if (openT.current) clearTimeout(openT.current);
    openT.current = setTimeout(() => setFlyKey(href), 110);
  }, [resolveContext]);
  const scheduleClose = useCallback(() => {
    if (openT.current) clearTimeout(openT.current);
    if (closeT.current) clearTimeout(closeT.current);
    closeT.current = setTimeout(() => setFlyKey(null), 200);
  }, []);
  const keepOpen = useCallback(() => { if (closeT.current) clearTimeout(closeT.current); }, []);

  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFlyKey(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Close the flyout on a genuine navigation (compare the actual location, not a
  // flip-once flag — StrictMode double-invokes effects on mount and would wrongly
  // clear a dev-forced flyout).
  const lastLoc = useRef(pathname + " " + search);
  useEffect(() => {
    const cur = pathname + " " + search;
    if (cur === lastLoc.current) return;
    lastLoc.current = cur;
    setFlyKey(null);
  }, [pathname, search]);

  const flyContext = flyKey ? resolveContext(flyKey) : null;
  const onFlyNavigate = () => { setFlyKey(null); onNavigate?.(); };

  const renderLink = (item: FgNavItem) => (
    <RailLink key={item.href} item={item} showLabel={showLabels} pathname={pathname} hasContext={!!resolveContext(item.href)} onEnter={() => scheduleOpen(item.href)} onLeave={scheduleClose} onNavigate={onNavigate} />
  );

  return (
    <div className="fgsh-rail-shell">
      <FgGlass fallback={fallback} isDark={isDark} radius={22} className="fgsh-rail-glass">
        <div className="fgsh-rail-inner">
          <div className="fgsh-brand">
            <BrandMark size={28} />
            {showLabels && (
              <div className="fgsh-brand-text">
                <p className="fgsh-brand-name">{brandName}</p>
                {firmName && <p className="fgsh-brand-firm">{firmName}</p>}
              </div>
            )}
            {onToggleExpanded && (
              <button type="button" className="fgsh-iconbtn fgsh-collapse" onClick={onToggleExpanded} aria-label={expanded ? "Collapse navigation" : "Expand navigation"} aria-pressed={!expanded} title={expanded ? "Collapse" : "Expand"}>
                {expanded ? <CaretDoubleLeft size={15} /> : <CaretDoubleRight size={15} />}
              </button>
            )}
          </div>

          {searchSlot && (
            <div className="fgsh-rail-search" data-collapsed={!showLabels}>
              {searchSlot}
              <button type="button" className="fgsh-rail-search-icon fgsh-item fgsh-rail-item" onClick={fireCmdK} aria-label="Search (⌘K)" title="Search (⌘K)"><span className="fgsh-ico"><MagnifyingGlass size={18} /></span></button>
            </div>
          )}

          <div className="fgsh-rail-body" onMouseLeave={scheduleClose}>
            {ctas.map((cta) => <RailCta key={cta.href} cta={cta} showLabel={showLabels} onNavigate={onNavigate} />)}
            <LayoutGroup id="fgsh-nav">
              <nav className="fgsh-nav" aria-label="Primary">
                {main.map(renderLink)}
                {secondary.length > 0 && (
                  <>
                    <div className="fgsh-nav-div" />
                    {secondary.map(renderLink)}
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
            {accountSlot && <div className="fgsh-rail-account" data-collapsed={!showLabels}>{accountSlot}</div>}
            {footUtils && <div className="fgsh-rail-foot-utils">{footUtils}</div>}
          </div>
        </div>
      </FgGlass>

      {flyContext && (
        <Flyout context={flyContext} pathname={pathname} search={search} onEnter={keepOpen} onLeave={scheduleClose} onNavigate={onFlyNavigate} />
      )}
    </div>
  );
}

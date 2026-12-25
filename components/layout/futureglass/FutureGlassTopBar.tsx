"use client";

// FutureGlassTopBar — the Future Glass contextual top bar: the recovered organic
// curved silhouette from app/dev/futureglass/topbar/TopBar.tsx, COMPACT and
// attached to the top edge (no gap above). Sides meet the top edge (transparent),
// concave shoulders flow into a shallow flat command surface.
//
// LEFT: the official TSP logo (home) + a functional breadcrumb (parent crumbs are
// real navigation Links; the current page is emphasised, not a link).
// RIGHT: canonical circular icon controls (refresh, notifications) + the per-page
// contextual primary action. All content sits in the FLAT interior — never in the
// decorative shoulders where it could clip. The clip-path dictates CSS glass (the
// rail keeps optical glass).
//
// Presentation only; the real shell + /dev specimen consume the same bar (§14).

import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/arc/button/button";
import { ArrowsClockwise, List, CaretRight, type Icon } from "@phosphor-icons/react";
import type { Crumb } from "@/lib/agent/nav-model.client";

const BAR_H = 48; // compact flat-centre depth

// Normalised geometry scales with the bar before hydration and during rail resizing.
const BAR_FLAT_INSET_PERCENT = 14;
const BAR_EDGE = `M .06 0 C .10 0 .10 1 ${BAR_FLAT_INSET_PERCENT / 100} 1 H ${(100 - BAR_FLAT_INSET_PERCENT) / 100} C .90 1 .90 0 .94 0`;
const BAR_CLIP = `${BAR_EDGE} Z`;

function Breadcrumb({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav className="fgsh-tbx-crumb" aria-label="Breadcrumb">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <span key={`${c.label}-${i}`} className="fgsh-crumb-seg">
            {i > 0 && <CaretRight size={11} className="sep" aria-hidden />}
            {c.href && !last ? (
              <Link href={c.href} className="fgsh-crumb-link">{c.label}</Link>
            ) : (
              <span className={`fgsh-crumb-cur${last ? "" : " fgsh-crumb-mid"}`} aria-current={last ? "page" : undefined}>{c.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function NavigationMenuButton({ navOpen, hasPendingWork, onOpenNav }: {
  navOpen: boolean;
  hasPendingWork: boolean;
  onOpenNav: () => void;
}) {
  return (
    <button type="button" className="fgsh-tbx-nav-trigger agent-icon-btn agent-icon-btn-md" aria-label={hasPendingWork ? "Open navigation. Items need your attention" : "Open navigation"} aria-expanded={navOpen} onClick={onOpenNav}>
      <List weight="bold" />
      {hasPendingWork && <span className="fgsh-trigger-dot" aria-hidden />}
    </button>
  );
}

export function FutureGlassTopBar({
  crumbs, refreshControl, rightControls, centerSlot, onOpenNav, navOpen = false, hasPendingWork = false,
}: {
  crumbs: Crumb[];
  refreshControl?: ReactNode;
  rightControls?: ReactNode;
  /** integrated action-feedback surface (ShellFeedbackIsland) — absolutely centred in
   *  the flat interior so it never shifts the breadcrumb or right controls. */
  centerSlot?: ReactNode;
  onOpenNav?: () => void;
  navOpen?: boolean;
  hasPendingWork?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const leftContent = useRef<HTMLDivElement>(null);
  const rightContent = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState({ left: 0, width: 0, compact: false, narrow: false });
  const clipId = useId();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const bounds = el.getBoundingClientRect();
      const centre = bounds.left + bounds.width / 2;
      const leftEdge = leftContent.current?.lastElementChild?.getBoundingClientRect().right ?? centre;
      const rightEdge = rightContent.current?.getBoundingClientRect().left ?? centre;
      const compact = rightEdge - leftEdge < 216;
      const navigationEdge = Array.from(leftContent.current?.children ?? [])
        .filter((child) => child.matches(".fgsh-tbx-nav-trigger, .fgsh-tbx-refresh-wide") && child.getClientRects().length)
        .at(-1)?.getBoundingClientRect().right ?? bounds.left;
      const start = (compact ? navigationEdge : leftEdge) + 8;
      // Measure the resting controls even while they fade. This prevents the
      // available space oscillating when the confirmation replaces them.
      const narrow = compact && rightEdge - start < 196;
      const end = narrow ? bounds.right - parseFloat(getComputedStyle(rightContent.current!.parentElement!).paddingRight) : rightEdge - 8;
      const centred = 2 * Math.min(centre - start, end - centre);
      const width = Math.max(0, Math.min(520, centred >= 200 ? centred : end - start));
      const left = Math.max(start, Math.min(centre - width / 2, end - width)) - bounds.left;
      setSlot(old => old.left === left && old.width === width && old.compact === compact && old.narrow === narrow ? old : { left, width, compact, narrow });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const breadcrumb = leftContent.current?.lastElementChild;
    if (breadcrumb) ro.observe(breadcrumb);
    if (rightContent.current) ro.observe(rightContent.current);
    measure();
    return () => ro.disconnect();
  }, []);

  return (
    <>
    <div ref={ref} className="fgsh-tbx" style={{ height: BAR_H, "--fgsh-tbx-flat-inset": `${BAR_FLAT_INSET_PERCENT}%` } as CSSProperties}>
      <svg className="fgsh-tbx-edge" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox"><path d={BAR_CLIP} /></clipPath>
        </defs>
        <path d={BAR_EDGE} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="fgsh-tbx-material" style={{ clipPath: `url("#${clipId}")` }} aria-hidden />
      <div className="fgsh-tbx-row">
        <div className="fgsh-tbx-left" ref={leftContent}>
          {onOpenNav && (
            <NavigationMenuButton navOpen={navOpen} hasPendingWork={hasPendingWork} onOpenNav={onOpenNav} />
          )}
          {refreshControl && <div className="fgsh-tbx-refresh-wide">{refreshControl}</div>}
          <Breadcrumb crumbs={crumbs} />
        </div>
        <div className="fgsh-tbx-right" ref={rightContent}>
          {refreshControl && <div className="fgsh-tbx-refresh-compact">{refreshControl}</div>}
          {rightControls}
        </div>
      </div>
    </div>
    {centerSlot && (
      <div className="fgsh-feedback-slot" data-compact={slot.compact} data-narrow={slot.narrow} style={{ left: slot.left, width: slot.width, right: "auto" }}>
        {centerSlot}
      </div>
    )}
    </>
  );
}

export { BAR_H as FG_TOPBAR_DEPTH };

export function TopBarRefreshButton({ onRefresh, refreshing = false, title = "Refresh data" }: {
  onRefresh: () => void;
  refreshing?: boolean;
  title?: string;
}) {
  return <button aria-busy={refreshing} onClick={onRefresh} disabled={refreshing} title={title} aria-label="Refresh data" type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh">
    <ArrowsClockwise className="fgsh-refresh-icon" size={16} style={{ animation: refreshing ? "agent-spin 700ms linear infinite" : undefined }} />
  </button>;
}

export function TopBarActionButton({ label, Icon, onAction, iconSize = 15, iconWeight = "bold" }: {
  label: string; Icon: Icon; onAction: () => void; iconSize?: number; iconWeight?: "regular" | "bold";
}) {
  return <Button variant="primary" size="sm" onClick={onAction} className={label === "New sale" ? "fgsh-tbx-action fgsh-new-sale" : "fgsh-tbx-action"} aria-label={label}>
    <Icon size={iconSize} weight={iconWeight} /> <span className="fgsh-tbx-action-label">{label}</span>
  </Button>;
}

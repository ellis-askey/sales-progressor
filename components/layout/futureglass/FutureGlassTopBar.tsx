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

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/arc/button/button";
import { ArrowsClockwise, List, CaretRight, type Icon } from "@phosphor-icons/react";
import type { Crumb } from "@/lib/agent/nav-model.client";

const BAR_H = 48; // compact flat-centre depth

function tabPoints(W: number, H = BAR_H) {
  const cx = W / 2;
  const flatHalf = W * 0.36;
  const shoulder = Math.min(130, Math.max(72, W * 0.08));
  const xLf = cx - flatHalf;
  const xRf = cx + flatHalf;
  const xLt = Math.max(0, xLf - shoulder);
  const xRt = Math.min(W, xRf + shoulder);
  const k = shoulder * 0.5;
  return { xLf, xRf, xLt, xRt, k, H };
}
function barClip(W: number) {
  const { xLf, xRf, xLt, xRt, k, H } = tabPoints(W);
  return [`M 0 0`, `L ${W} 0`, `L ${xRt} 0`, `C ${xRt - k} 0, ${xRf + k} ${H}, ${xRf} ${H}`, `L ${xLf} ${H}`, `C ${xLf - k} ${H}, ${xLt + k} 0, ${xLt} 0`, `L 0 0`, `Z`].join(" ");
}
function barEdge(W: number) {
  const { xLf, xRf, xLt, xRt, k, H } = tabPoints(W);
  return [`M ${xLt} 0`, `C ${xLt + k} 0, ${xLf - k} ${H}, ${xLf} ${H}`, `L ${xRf} ${H}`, `C ${xRf + k} ${H}, ${xRt - k} 0, ${xRt} 0`].join(" ");
}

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
  crumbs, rightControls, centerSlot, onOpenNav, navOpen = false, hasPendingWork = false,
}: {
  crumbs: Crumb[];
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
  const [slot, setSlot] = useState({ left: 0, width: 0, compact: false });
  const [w, setW] = useState(1120);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const bounds = el.getBoundingClientRect();
      const centre = bounds.left + bounds.width / 2;
      const leftEdge = leftContent.current?.lastElementChild?.getBoundingClientRect().right ?? centre;
      const rightEdge = rightContent.current?.getBoundingClientRect().left ?? centre;
      setW(el.clientWidth);
      const compact = rightEdge - leftEdge < 180;
      const start = (compact ? leftContent.current?.querySelector(".fgsh-tbx-nav-trigger")?.getBoundingClientRect().right ?? bounds.left : leftEdge) + 8;
      const end = rightEdge - 8;
      const centred = 2 * Math.min(centre - start, end - centre);
      const width = Math.max(0, Math.min(520, centred >= 200 ? centred : end - start));
      const left = Math.max(start, Math.min(centre - width / 2, end - width)) - bounds.left;
      setSlot({ left, width, compact });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const breadcrumb = leftContent.current?.lastElementChild;
    if (breadcrumb) ro.observe(breadcrumb);
    if (rightContent.current) ro.observe(rightContent.current);
    measure();
    return () => ro.disconnect();
  }, []);
  const clip = barClip(w);
  const edge = barEdge(w);

  return (
    <>
    <div ref={ref} className="fgsh-tbx" style={{ height: BAR_H, clipPath: `path('${clip}')`, WebkitClipPath: `path('${clip}')` }}>
      <svg className="fgsh-tbx-edge" viewBox={`0 0 ${w} ${BAR_H}`} preserveAspectRatio="none" aria-hidden>
        <path d={edge} />
      </svg>
      <div className="fgsh-tbx-row">
        <div className="fgsh-tbx-left" ref={leftContent}>
          {onOpenNav && (
            <NavigationMenuButton navOpen={navOpen} hasPendingWork={hasPendingWork} onOpenNav={onOpenNav} />
          )}
          <Breadcrumb crumbs={crumbs} />
        </div>
        <div className="fgsh-tbx-right" ref={rightContent}>{rightControls}</div>
      </div>
    </div>
    {centerSlot && (
      <div className="fgsh-feedback-slot" data-compact={slot.compact} style={{ left: slot.left, width: slot.width, right: "auto" }}>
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
  return <button onClick={onRefresh} disabled={refreshing} title={title} aria-label="Refresh data" type="button" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh">
    <ArrowsClockwise size={16} style={{ animation: refreshing ? "agent-spin 700ms linear infinite" : undefined }} />
  </button>;
}

export function TopBarActionButton({ label, Icon, onAction, iconSize = 15, iconWeight = "bold" }: {
  label: string; Icon: Icon; onAction: () => void; iconSize?: number; iconWeight?: "regular" | "bold";
}) {
  return <Button variant="primary" size="sm" onClick={onAction} className="fgsh-tbx-action" aria-label={label}>
    <Icon size={iconSize} weight={iconWeight} /> <span className="fgsh-tbx-action-label">{label}</span>
  </Button>;
}

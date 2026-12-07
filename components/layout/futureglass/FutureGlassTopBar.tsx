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
import { List, CaretRight } from "@phosphor-icons/react";
import { BrandMark } from "@/components/brand/BrandMark";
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

export function FutureGlassTopBar({
  crumbs, logoHref = "/agent/hub", rightControls, onOpenNav, navOpen = false, hasPendingWork = false,
}: {
  crumbs: Crumb[];
  logoHref?: string;
  rightControls?: ReactNode;
  onOpenNav?: () => void;
  navOpen?: boolean;
  hasPendingWork?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1120);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const clip = barClip(w);
  const edge = barEdge(w);

  return (
    <div ref={ref} className="fgsh-tbx" style={{ height: BAR_H, clipPath: `path('${clip}')`, WebkitClipPath: `path('${clip}')` }}>
      <svg className="fgsh-tbx-edge" viewBox={`0 0 ${w} ${BAR_H}`} preserveAspectRatio="none" aria-hidden>
        <path d={edge} />
      </svg>
      <div className="fgsh-tbx-row">
        <div className="fgsh-tbx-left">
          {onOpenNav && (
            <button type="button" className="fgsh-tbx-nav-trigger agent-icon-btn agent-icon-btn-md" aria-label={hasPendingWork ? "Open navigation. Items need your attention" : "Open navigation"} aria-expanded={navOpen} onClick={onOpenNav}>
              <List weight="bold" />
              {hasPendingWork && <span className="fgsh-trigger-dot" aria-hidden />}
            </button>
          )}
          <Link href={logoHref} className="fgsh-tbx-logo" aria-label="Sales Progressor — home"><BrandMark size={24} /></Link>
          <Breadcrumb crumbs={crumbs} />
        </div>
        <div className="fgsh-tbx-right">{rightControls}</div>
      </div>
    </div>
  );
}

export { BAR_H as FG_TOPBAR_DEPTH };

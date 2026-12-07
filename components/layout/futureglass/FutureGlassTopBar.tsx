"use client";

// FutureGlassTopBar — the Future Glass contextual top bar: the recovered organic
// curved silhouette from app/dev/futureglass/topbar/TopBar.tsx, but COMPACT and
// attached to the top edge of the content area (no gap above it). The sides meet
// the top edge (transparent there, so the app background shows through); concave
// shoulders flow down into a shallow flat command surface. Responsive via
// ResizeObserver; the geometry is tuned for the compact height.
//
// After the reference pass, the bar is intentionally sparse: breadcrumb (where
// you are) on the left; the contextual primary action + canonical refresh/updates
// icon controls on the right. Global search and the account menu live in the LEFT
// rail (per the selected reference), so the bar stays clean. The clip-path dictates
// CSS glass (optical sampling can't wrap it); the rail keeps optical glass.
//
// Presentation only: slots in, nothing wired here (real shell + /dev specimen
// consume the same bar, §14).

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { List, CaretRight } from "@phosphor-icons/react";

const BAR_H = 48; // compact flat-centre depth

function tabPoints(W: number, H = BAR_H) {
  const cx = W / 2;
  const flatHalf = W * 0.36;                              // slightly wider flat centre at this height
  const shoulder = Math.min(130, Math.max(72, W * 0.08)); // shorter shoulder run for the compact bar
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

export function FutureGlassTopBar({
  crumbs, rightControls, onOpenNav, navOpen = false, hasPendingWork = false,
}: {
  crumbs: string[];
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
            <button type="button" className="fgsh-tbx-nav-trigger" aria-label={hasPendingWork ? "Open navigation. Items need your attention" : "Open navigation"} aria-expanded={navOpen} onClick={onOpenNav}>
              <List weight="bold" />
              {hasPendingWork && <span className="fgsh-trigger-dot" aria-hidden />}
            </button>
          )}
          <nav className="fgsh-tbx-crumb" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <span key={`${c}-${i}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                {i > 0 && <CaretRight size={11} className="sep" aria-hidden />}
                <span className={`c${i === crumbs.length - 1 ? " cur" : ""}`}>{c}</span>
              </span>
            ))}
          </nav>
        </div>
        <div className="fgsh-tbx-right">{rightControls}</div>
      </div>
    </div>
  );
}

export { BAR_H as FG_TOPBAR_DEPTH };

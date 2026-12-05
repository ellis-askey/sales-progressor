"use client";

// TopBar — the contextual command/feedback surface. An organically-curved dark
// bar attached to the top edge (clip-path silhouette with concave flowing
// shoulders + a shallow central surface), three regions (breadcrumb · island ·
// action), and a Dynamic-Island centre that morphs with spring physics to carry
// activity. Selection flips the whole bar into a bulk toolbar. motion/react
// drives it; CSS owns the material. Isolated, simulated, no side effects.

import { useLayoutEffect, useRef, useState } from "react";
import { MotionConfig, motion, AnimatePresence } from "motion/react";
import { CaretRight, Check, Warning, X, Lightning, type Icon } from "@phosphor-icons/react";
import { PAGES, type PageId } from "./topbar-data";
import { displayActivity, type Activity, type TopBarApi } from "./topbar-state";

const SPRING = { type: "spring" as const, stiffness: 400, damping: 34, mass: 0.9 };

// Organic silhouette — the reference's shape: the full-width top edge of the app
// is "pulled down" in the centre into a command surface. The sides stay at the
// top edge (zero height → background shows through there), then inverted/concave
// shoulders flow down from the top edge into a PERFECTLY FLAT centre. Responsive
// to width; the geometry is identical in every interaction state (only the
// centre island morphs, not this shape).
const BAR_H = 84; // depth of the flat centre

function tabPoints(W: number, H = BAR_H) {
  const cx = W / 2;
  const flatHalf = W * 0.33; // the flat centre is ~66% of the width
  const shoulder = Math.min(190, Math.max(110, W * 0.1)); // shoulder run
  const xLf = cx - flatHalf; // flat bottom, left end
  const xRf = cx + flatHalf; // flat bottom, right end
  const xLt = Math.max(0, xLf - shoulder); // left shoulder meets the top edge
  const xRt = Math.min(W, xRf + shoulder); // right shoulder meets the top edge
  const k = shoulder * 0.5; // control-handle length (horizontal tangents = smooth)
  return { xLf, xRf, xLt, xRt, k, H };
}

// Full fill path: top edge across, down the right shoulder, flat bottom, up the
// left shoulder, back along the top. Side regions have zero height = transparent.
function barClip(W: number) {
  const { xLf, xRf, xLt, xRt, k, H } = tabPoints(W);
  return [
    `M 0 0`,
    `L ${W} 0`,
    `L ${xRt} 0`,
    `C ${xRt - k} 0, ${xRf + k} ${H}, ${xRf} ${H}`,
    `L ${xLf} ${H}`,
    `C ${xLf - k} ${H}, ${xLt + k} 0, ${xLt} 0`,
    `L 0 0`,
    `Z`,
  ].join(" ");
}

// Hairline: just the organic bottom silhouette (shoulders + flat), not the top.
function barEdge(W: number) {
  const { xLf, xRf, xLt, xRt, k, H } = tabPoints(W);
  return [
    `M ${xLt} 0`,
    `C ${xLt + k} 0, ${xLf - k} ${H}, ${xLf} ${H}`,
    `L ${xRf} ${H}`,
    `C ${xRf + k} ${H}, ${xRt - k} 0, ${xRt} 0`,
  ].join(" ");
}

type Bar = TopBarApi;

export function TopBar({ page, bar, onAction, reduced = false }: { page: PageId; bar: Bar; onAction: () => void; reduced?: boolean }) {
  const ctx = PAGES[page];
  const { state, remove, exitSelection } = bar;
  const display = displayActivity(state.items);
  const extra = state.items.length - 1;

  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1120);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const clip = barClip(w);
  const edge = barEdge(w);

  const selecting = state.selection > 0;

  return (
    <MotionConfig transition={SPRING} reducedMotion={reduced ? "always" : "user"}>
      <div ref={ref} className="tbx-bar" style={{ height: BAR_H, clipPath: `path('${clip}')`, WebkitClipPath: `path('${clip}')` }}>
        {/* hairline tracing only the organic bottom silhouette */}
        <svg className="tbx-edge" viewBox={`0 0 ${w} ${BAR_H}`} preserveAspectRatio="none" aria-hidden>
          <path d={edge} />
        </svg>

        <AnimatePresence mode="wait" initial={false}>
          {selecting ? (
            <motion.div key="sel" className="tbx-row" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
              <div className="tbx-left">
                <span className="tbx-mark"><Check size={15} weight="bold" /></span>
                <span style={{ fontSize: 14, fontWeight: 650 }}>{state.selection} selected</span>
              </div>
              <div className="tbx-center" style={{ gap: 7 }}>
                {["Assign", "Add reminder", "Export"].map((b) => (
                  <button key={b} className="tbx-pill-btn" onClick={() => {}}>{b}</button>
                ))}
              </div>
              <div className="tbx-right">
                <button className="tbx-action ghost" onClick={exitSelection}>Done</button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="rest" className="tbx-row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.18 }}>
              {/* LEFT — context / breadcrumb */}
              <div className="tbx-left">
                <span className="tbx-mark"><Lightning size={14} weight="fill" /></span>
                <div className="tbx-crumb">
                  {ctx.crumbs.map((c, i) => (
                    <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                      {i > 0 && <CaretRight size={11} className="sep" />}
                      <AnimatePresence mode="popLayout">
                        <motion.span key={c} className={`c${i === ctx.crumbs.length - 1 ? " cur" : ""}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {c}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                  ))}
                </div>
              </div>

              {/* CENTRE — the Dynamic Island */}
              <div className="tbx-center">
                <AnimatePresence>
                  {display && (
                    <motion.div
                      className="tbx-island"
                      layout
                      initial={{ opacity: 0, scaleX: 0.5, scaleY: 0.7 }}
                      animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                      exit={{ opacity: 0, scaleX: 0.5, scaleY: 0.7 }}
                      transition={SPRING}
                      style={{ transformOrigin: "center" }}
                    >
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div key={display.id + display.status} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <IslandContent a={display} />
                        </motion.div>
                      </AnimatePresence>
                      {extra > 0 && <span className="tbx-pill-btn" style={{ pointerEvents: "none", height: 22, padding: "0 8px" }}>+{extra}</span>}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* RIGHT — primary contextual action */}
              <div className="tbx-right">
                {ctx.secondary && (
                  <button className="tbx-action ghost" onClick={onAction}>
                    <ctx.secondary.icon size={15} /> {ctx.secondary.label}
                  </button>
                )}
                <motion.button layout className="tbx-action" onClick={onAction}>
                  <AnimatePresence mode="popLayout">
                    <motion.span key={ctx.action.label} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.18 }} style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                      <ctx.action.icon size={15} weight="bold" /> {ctx.action.label}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

function IslandContent({ a }: { a: Activity }) {
  const leading =
    a.status === "success" ? (
      <span className="tbx-ok"><Check size={12} weight="bold" /></span>
    ) : a.status === "error" ? (
      <span className="tbx-err"><Warning size={12} weight="bold" /></span>
    ) : a.kind === "incoming" ? (
      <span className="tbx-live" />
    ) : (
      <span className="tbx-spin" />
    );

  const showProgress = a.status === "active" && (a.kind === "sending" || a.kind === "background") && a.duration;

  return (
    <>
      {leading}
      <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2, maxWidth: 230, overflow: "hidden" }}>
        <span className="t" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.title}</span>
        {a.detail && <span className="d" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.detail}</span>}
      </span>
      {showProgress && (
        <span className="tbx-prog" aria-hidden>
          <motion.i initial={{ width: "4%" }} animate={{ width: "100%" }} transition={{ duration: a.duration, ease: "linear" }} />
        </span>
      )}
      {a.actions?.map((btn) => (
        <button key={btn.label} className={`tbx-pill-btn${btn.tone === "primary" ? " primary" : ""}`} onClick={btn.run}>
          {btn.label === "Dismiss" ? <X size={12} weight="bold" /> : btn.label}
        </button>
      ))}
    </>
  );
}

export type { Icon };

"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import type { PipelineStageView } from "./types";

const formatCount = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format;

function point(radius: number, angle: number) {
  const radians = angle * Math.PI / 180;
  return [50 + radius * Math.sin(radians), 50 - radius * Math.cos(radians)];
}

function sectorPath(step: number) {
  const half = step / 2 - 1.4;
  return ["M", ...point(48, -half), "A 48 48 0 0 1", ...point(48, half),
    "L", ...point(24, half), "A 24 24 0 0 0", ...point(24, -half), "Z"].join(" ");
}

function DialCrossfade({ entry, reduced, children }: { entry: string; reduced: boolean; children: ReactNode }) {
  return <span className="lw-dial-crossfade" aria-hidden="true">
    <AnimatePresence initial={false}>
      <motion.span key={entry} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: reduced ? 0 : motionTokens.duration.fast, ease: motionTokens.ease.standard }}>
        {children}
      </motion.span>
    </AnimatePresence>
  </span>;
}

export function PipelineDial({ stages, activeFiles }: { stages: PipelineStageView[]; activeFiles?: number }) {
  const prefersReduced = useReducedMotion();
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setReduced(!!prefersReduced || root.dataset.rm === "1" || root.dataset.hwMotion === "reduced");
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributeFilter: ["data-rm", "data-hw-motion"] });
    return () => observer.disconnect();
  }, [prefersReduced]);
  const pointer = useRef<{ id: number; x: number; y: number; lastIndex: number; dragged: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [selection, setSelection] = useState({ id: "", rotation: 0 });
  const selectedIndex = Math.max(0, stages.findIndex((stage) => stage.id === selection.id));
  const stage = stages[selectedIndex];
  if (!stage) return null;
  const step = 360 / stages.length;
  const path = sectorPath(step);

  function select(index: number) {
    setSelection((previous) => {
      const from = Math.max(0, stages.findIndex((item) => item.id === previous.id));
      const delta = (index - from + stages.length) % stages.length;
      const shortest = delta > stages.length / 2 ? delta - stages.length : delta;
      return { id: stages[index].id, rotation: previous.rotation + shortest * step };
    });
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    suppressClick.current = false;
    if (!event.target.closest(".lw-dial-sector, .lw-dial-stage")) return;
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, lastIndex: selectedIndex, dragged: false };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = pointer.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.dragged) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 7) return;
      current.dragged = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    if (Math.hypot(x, y) < bounds.width * 0.2) return;
    const angle = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    const index = Math.round(angle / step) % stages.length;
    if (index !== current.lastIndex) {
      select(index);
      current.lastIndex = index;
    }
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    setDragging(false);
  }

  return <div className="lw-pipe-dial">
    <div className="lw-dial-face" data-dragging={dragging || undefined}
      onPointerDown={startDrag} onPointerMove={moveDrag}
      onPointerUp={(event) => { if (pointer.current?.dragged) moveDrag(event); endDrag(event); }}
      onPointerCancel={endDrag} onLostPointerCapture={(event) => { if (event.target === event.currentTarget) endDrag(event); }}
      onClickCapture={(event) => {
        if (event.detail && suppressClick.current) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
      <svg className="lw-dial-ring" viewBox="0 0 100 100" aria-hidden="true">
        {stages.map((s, index) => <path key={s.id} className="lw-dial-sector" data-completed={s.id === "completed" || undefined} d={path} transform={"rotate(" + index * step + " 50 50)"} onClick={() => select(index)} />)}
      </svg>
      <motion.div className="lw-dial-highlight" aria-hidden="true" initial={false} animate={{ rotate: selection.rotation }}
        transition={reduced ? { duration: 0 } : dragging ? motionTokens.spring.responsive : motionTokens.spring.smooth}>
        <svg className="lw-dial-ring" viewBox="0 0 100 100">
          <path className="lw-dial-selection" d={path} data-completed={stage.id === "completed" || undefined} />
        </svg>
      </motion.div>
      <div role="group" aria-label="Pipeline stages">
        {stages.map((s, index) => {
          const [x, y] = point(35, step * index);
          return <button key={s.id} type="button" className="lw-dial-stage" data-completed={s.id === "completed" || undefined} aria-pressed={index === selectedIndex}
            style={{ left: x + "%", top: y + "%" }} onClick={() => select(index)}>
            <span className="lw-dial-stage-count">{formatCount(s.count)}</span>
            <span>{s.label}</span>
          </button>;
        })}
      </div>
      <div className="lw-dial-centre" aria-hidden="true">
        {reduced ? <span className="lw-dial-value">{formatCount(stage.count)}</span>
          : <AnimatedNumber className="lw-dial-value" value={stage.count} format={formatCount} duration={360} />}
        <DialCrossfade entry={stage.id} reduced={reduced}>{stage.label}</DialCrossfade>
      </div>
    </div>
    <div className="lw-dial-controls">
      <button type="button" className="agent-icon-btn agent-icon-btn-md" aria-label="Previous stage"
        onClick={() => select((selectedIndex - 1 + stages.length) % stages.length)}><CaretLeft size={16} aria-hidden /></button>
      <div className="lw-dial-details">
        <span className="sr-only" role="status">{stage.label}: {formatCount(stage.count)}{stage.note ? ", " + stage.note : ""}</span>
        <DialCrossfade entry={stage.id + ":" + (stage.note ?? "")} reduced={reduced}>
          {stage.note && <span className="lw-stage-note" data-u={stage.noteTone}>{stage.note}</span>}
        </DialCrossfade>
        {stage.id !== "completed" && !!activeFiles && stage.count <= activeFiles &&
          <span className="lw-stage-note">{Math.round(100 * stage.count / activeFiles)}% of active files</span>}
        <Link className="hw-attention-more" href={stage.href} aria-label={"View " + stage.label + " files"}>View files</Link>
      </div>
      <button type="button" className="agent-icon-btn agent-icon-btn-md" aria-label="Next stage"
        onClick={() => select((selectedIndex + 1) % stages.length)}><CaretRight size={16} aria-hidden /></button>
    </div>
  </div>;
}

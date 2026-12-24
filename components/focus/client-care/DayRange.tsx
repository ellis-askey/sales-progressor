"use client";

import { useRef, type PointerEvent } from "react";
import { useElementSize } from "@/components/futureglass/liquid-glass/controls/shared";
import { useGlassCanvas } from "@/components/futureglass/liquid-glass/controls/glass/useGlassCanvas";
import { pressedLens, PRESS, saturate, stepSpring } from "@/components/futureglass/liquid-glass/controls/glass/physics";
import { drawTrack } from "@/components/futureglass/liquid-glass/controls/glass/draw";

// Use the Future Glass brightness slider's optics, with a smaller resting thumb.
// The continuous pointer position drives the lens only. Dates always use whole days.
const unit = .25;
const inset = 10.5;
const margin = 22;
const rest = { w: 84, h: 76 };
const pressed = { w: 178, h: 108 };

type Props = {
  label: string;
  position: number;
  max: number;
  change: (days: number) => void;
  description?: string;
};

export function DayRange({ label, position, max, change, description }: Props) {
  const [host, { width }] = useElementSize<HTMLDivElement>();
  const input = useRef<HTMLInputElement>(null);
  const fraction = (position - 1) / (max - 1);
  const drag = useRef<{ id: number; offset: number; start: number; raw: number; day: number } | null>(null);
  const motion = useRef({ value: { x: fraction, v: 0 }, press: { x: 0, v: 0 } });
  const { canvasRef, invalidate } = useGlassCanvas({
    width: width + margin * 2, height: 64, unit, cursorLight: true,
    step(dt, reduced) {
      const { value, press } = motion.current;
      const target = drag.current?.raw ?? fraction;
      const held = drag.current ? 1 : 0;
      if (reduced) {
        value.x = target;
        press.x = held;
        value.v = press.v = 0;
        return false;
      }
      const moving = stepSpring(value, target, held ? 80 : 32, held ? 1 : .76, dt);
      const pressing = stepSpring(press, held, PRESS.omega, PRESS.zeta, dt);
      return moving || pressing;
    },
    draw(bg, _fg, tokens, theme) {
      const { value, press } = motion.current;
      const x = margin + inset + saturate(value.x) * (width - 2 * inset);
      drawTrack(bg, {
        x: margin, y: 32, length: width, height: 5, fillEnd: x,
        track: tokens.track, accent: theme === "dark" ? "#f0f0f2" : "#272423",
      });
      if (width) host.current?.setAttribute("data-rendered", "");
      const stretch = Math.min(.09, Math.abs(value.v) * .026) * saturate(press.x);
      return {
        ...pressedLens(press.x, rest, pressed, 1),
        x: x / unit, y: 32 / unit, stretchX: 1 + stretch, stretchY: 1 - stretch * .45,
        shiftX: 0, frostCenter: "#ffffff", frostEdge: "#e9ebef",
      };
    },
  });

  function move(e: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    active.raw = saturate((e.clientX - rect.left - inset - active.offset) / Math.max(1, rect.width - 2 * inset));
    const day = 1 + Math.round(active.raw * (max - 1));
    if (day !== active.day) {
      active.day = day;
      change(day);
    }
    invalidate();
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag.current) return;
    e.preventDefault();
    input.current?.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const distance = e.clientX - rect.left - inset - fraction * (rect.width - 2 * inset);
    drag.current = { id: e.pointerId, offset: Math.abs(distance) <= inset ? distance : 0, start: position, raw: fraction, day: position };
    move(e);
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.id !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    else if (active.day !== active.start) change(active.start);
    drag.current = null;
    invalidate();
  }

  return <div ref={host} className="cc-day-range" onPointerDown={start} onPointerMove={move}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <input ref={input} className="cc-range" type="range" min={1} max={max} step={1} value={position}
      style={{ backgroundSize: fraction * 100 + "% 5px, 100% 5px" }}
      aria-label={label} aria-valuetext={description ?? position + (position === 1 ? " working day" : " working days")}
      onChange={e => change(Number(e.target.value))}/>
    <canvas ref={canvasRef} aria-hidden="true" style={{ width: width + margin * 2, height: 64, left: -margin, top: -16 }}/>
  </div>;
}

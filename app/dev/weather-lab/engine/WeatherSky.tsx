"use client";

// WeatherSky — the atmosphere, fully decoupled from the weather overlay. It owns:
//   • the single RAF loop (one per instance, cancelled on unmount — no accumulation)
//   • the eased transition lerp between Looks (condition / time-of-day morphs)
//   • offscreen pause (IntersectionObserver), hidden-tab pause (visibilitychange)
//   • reduced-motion (renders one representative still, no loop)
//   • responsive sizing from the ACTUAL container (ResizeObserver), DPR + quality caps
//   • a static CSS fallback when WebGL is unavailable
// The overlay is composed on top by the card — this component draws only the sky.

import { useEffect, useMemo, useRef, useState } from "react";
import { SkyRenderer } from "./renderer";
import { resolveLook, lerpLook } from "../looks";
import type { Condition, TimeOfDay, WeatherLook } from "../types";

type Props = {
  condition: Condition;
  time: TimeOfDay;
  intensity: number;
  paused: boolean;
  quality: number; // 0.5..1 internal-resolution scale
  replayKey?: number; // bump to replay the last transition
  className?: string;
};

type Trans = { from: WeatherLook; to: WeatherLook; dur: number; elapsed: number };

const clone = (l: WeatherLook): WeatherLook => ({
  ...l,
  sunPos: [l.sunPos[0], l.sunPos[1]],
  sunColor: [...l.sunColor] as [number, number, number],
  skyTop: [...l.skyTop] as [number, number, number],
  skyHorizon: [...l.skyHorizon] as [number, number, number],
  skyHaze: [...l.skyHaze] as [number, number, number],
});

const rgb = (c: [number, number, number]) =>
  `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;

export function WeatherSky({ condition, time, intensity, paused, quality, replayKey = 0, className }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<SkyRenderer | null>(null);

  const [fallback, setFallback] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  const target = useMemo(() => resolveLook(condition, time, intensity), [condition, time, intensity]);

  // mutable animation state (refs so the single RAF never re-binds React state)
  const lookRef = useRef<WeatherLook>(target);
  const targetRef = useRef<WeatherLook>(target);
  const transRef = useRef<Trans | null>(null);
  const lastTransRef = useRef<{ from: WeatherLook; to: WeatherLook } | null>(null);
  const animTimeRef = useRef(0);
  const lastTsRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const intensityRef = useRef(intensity);

  const running = !reduced && !paused && !offscreen && !tabHidden && !fallback;

  // ── create / dispose the renderer once ──────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = SkyRenderer.create(canvas);
    if (!r) {
      setFallback(true);
      return;
    }
    rendererRef.current = r;
    // size immediately so the first frame isn't 1×1
    const el = rootRef.current;
    if (el) r.resize(el.clientWidth || 300, el.clientHeight || 400, Math.min(window.devicePixelRatio || 1, 2), quality);
    kick(); // draw the initial still
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      r.dispose();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── reduced motion ──────────────────────────────────────────────────────────
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // ── offscreen + hidden-tab pause ────────────────────────────────────────────
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setOffscreen(!e.isIntersecting), { threshold: 0.03 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const onVis = () => setTabHidden(document.visibilityState === "hidden");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // ── responsive sizing ───────────────────────────────────────────────────────
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const r = rendererRef.current;
      if (!r) return;
      r.resize(el.clientWidth || 1, el.clientHeight || 1, Math.min(window.devicePixelRatio || 1, 2), quality);
      kick(); // redraw at the new size even when paused
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quality]);

  // quality change → re-size + redraw
  useEffect(() => {
    const el = rootRef.current;
    const r = rendererRef.current;
    if (el && r) {
      r.resize(el.clientWidth || 1, el.clientHeight || 1, Math.min(window.devicePixelRatio || 1, 2), quality);
      kick();
    }
  }, [quality]);

  // ── target / transition ─────────────────────────────────────────────────────
  useEffect(() => {
    intensityRef.current = intensity;
    targetRef.current = target;
    if (reduced || fallback) {
      lookRef.current = target;
      transRef.current = null;
      kick();
      return;
    }
    const from = clone(lookRef.current);
    transRef.current = { from, to: target, dur: 0.95, elapsed: 0 };
    lastTransRef.current = { from, to: clone(target) };
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduced, fallback]);

  // replay the last transition
  useEffect(() => {
    if (replayKey === 0 || reduced || fallback) return;
    const lt = lastTransRef.current;
    if (!lt) return;
    lookRef.current = clone(lt.from);
    transRef.current = { from: clone(lt.from), to: clone(lt.to), dur: 0.95, elapsed: 0 };
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayKey]);

  // start/stop the loop as the running flag flips
  useEffect(() => {
    runningRef.current = running;
    kick(); // either resumes the loop or paints one final paused frame
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // ── the single RAF ───────────────────────────────────────────────────────────
  function frame(ts: number) {
    rafRef.current = null;
    const r = rendererRef.current;
    if (!r) return;
    const last = lastTsRef.current ?? ts;
    let dt = (ts - last) / 1000;
    lastTsRef.current = ts;
    if (dt > 0.05) dt = 0.05; // clamp after a tab stall so motion never jumps

    if (runningRef.current) animTimeRef.current += dt;

    let look = targetRef.current;
    const tr = transRef.current;
    if (tr) {
      // transitions progress on real time even when ambient motion is paused, so a
      // condition change (or Replay) while paused still morphs the sky.
      tr.elapsed += dt;
      const t = Math.min(1, tr.elapsed / tr.dur);
      const e = t * t * (3.0 - 2.0 * t); // smoothstep ease
      look = lerpLook(tr.from, tr.to, e);
      if (t >= 1) {
        transRef.current = null;
        look = tr.to;
      }
    }
    lookRef.current = look;
    r.draw(animTimeRef.current, look, intensityRef.current);

    const loopActive = runningRef.current || transRef.current !== null;
    if (loopActive) {
      rafRef.current = requestAnimationFrame(frame);
    } else {
      lastTsRef.current = null;
    }
  }
  function kick() {
    if (rafRef.current == null) {
      lastTsRef.current = null;
      rafRef.current = requestAnimationFrame(frame);
    }
  }

  // Static fallback palette from the resolved look.
  const fallbackStyle: React.CSSProperties = {
    background: `linear-gradient(180deg, ${rgb(target.skyTop)} 0%, ${rgb(target.skyHorizon)} 100%)`,
  };

  return (
    <div ref={rootRef} className={className} style={{ position: "absolute", inset: 0, overflow: "hidden" }} aria-hidden>
      {fallback ? (
        <div style={{ position: "absolute", inset: 0, ...fallbackStyle }}>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 10, textAlign: "center", fontSize: 10, color: "rgba(255,255,255,0.65)", letterSpacing: 0.3 }}>
            Static sky — WebGL unavailable
          </div>
        </div>
      ) : (
        <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
      )}
    </div>
  );
}

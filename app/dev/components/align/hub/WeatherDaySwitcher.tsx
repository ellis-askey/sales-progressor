"use client";

// WeatherDaySwitcher — the unified, interactive Hub weather card. ONE living-sky
// card (replacing the former current + forecast pair), adapted from the
// Transitions.dev "Weather Day Switcher" reference into our React/Next stack and
// motion tokens. The sky, bold animated glyph, large temperature and condition all
// transition as the viewer switches forecast day; a travelling pill marks the
// selection.
//
// Fed the SAME real WeatherData the Hub already resolves (lib/weather). It renders
// only the genuine forecast horizon the provider returns (up to three days, first
// = today) and distinguishes the live current observation (today: live temp +
// rain% + wind) from the future forecast days (headline = the day's high; no
// fabricated per-day wind/rain the provider doesn't give).
//
// Scoped + lifecycle-safe (no global handlers, no hardcoded ids, no unmanaged DOM
// mutation): supports multiple instances, rapid/interrupted switching, reduced
// motion, and pauses its persistent decorative motion when offscreen, on a hidden
// tab, or when the viewer pauses it.

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  Sun, Moon, CloudSun, CloudMoon, Cloud, CloudFog, CloudRain, CloudSnow, CloudLightning,
  MapPinSimple, PencilSimple, ArrowUp, ArrowDown, Drop, Wind, Pause, Play,
} from "@phosphor-icons/react";
import type { WeatherKind, WeatherData } from "./weather-types";
import "./weather-switcher.css";

// ── condition → sky + glyph (extends the demo's 4 skies to our full set + night) ─
type SkyKey = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm" | "night";
type GlyphKey = "sun" | "moon" | "cloudSun" | "cloudMoon" | "cloud" | "fog" | "rain" | "snow" | "bolt";

function skyFor(kind: WeatherKind, isDay: boolean): SkyKey {
  if (!isDay && (kind === "clear" || kind === "partly")) return "night";
  switch (kind) {
    case "clear": return "clear";
    case "partly": return "partly";
    case "cloudy": return "cloudy";
    case "fog": return "fog";
    case "rain": return "rain";
    case "snow": return "snow";
    case "thunder": return "storm";
  }
}
function glyphFor(kind: WeatherKind, isDay: boolean): GlyphKey {
  switch (kind) {
    case "clear": return isDay ? "sun" : "moon";
    case "partly": return isDay ? "cloudSun" : "cloudMoon";
    case "cloudy": return "cloud";
    case "fog": return "fog";
    case "rain": return "rain";
    case "snow": return "snow";
    case "thunder": return "bolt";
  }
}
// idle motion family — sun spins, moon breathes, clouds float, bolt flickers.
function idleClass(g: GlyphKey): string {
  if (g === "sun") return "wxs-idle wxs-idle-spin";
  if (g === "bolt") return "wxs-idle wxs-idle-flicker";
  if (g === "moon") return "wxs-idle wxs-idle-breathe";
  return "wxs-idle wxs-idle-float";
}
function Glyph({ g, size = 48 }: { g: GlyphKey; size?: number }) {
  const common = { size, weight: "regular" as const, "aria-hidden": true };
  switch (g) {
    case "sun": return <Sun {...common} />;
    case "moon": return <Moon {...common} />;
    case "cloudSun": return <CloudSun {...common} />;
    case "cloudMoon": return <CloudMoon {...common} />;
    case "cloud": return <Cloud {...common} />;
    case "fog": return <CloudFog {...common} />;
    case "rain": return <CloudRain {...common} />;
    case "snow": return <CloudSnow {...common} />;
    case "bolt": return <CloudLightning {...common} />;
  }
}

// ── per-day view model built from the real WeatherData ───────────────────────────
type SwitcherDay = {
  key: string;
  dayFull: string;   // hero: "Today" / "Tuesday"
  dayShort: string;  // tab:  "Today" / "Tue"
  kind: WeatherKind;
  isDay: boolean;
  sky: SkyKey;
  glyph: GlyphKey;
  tempC: number;     // headline (today: live obs; future: the day's high)
  highC: number;
  lowC: number;
  conditionText: string;
  isToday: boolean;
  rainChance?: number; // today only (live observation)
  windMph?: number;    // today only (live observation)
};

function weekdayLong(iso: string): string {
  try { return new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" }); }
  catch { return ""; }
}

function buildDays(data: WeatherData): SwitcherDay[] {
  const c = data.current;
  return data.forecast.map((d, i) => {
    const isToday = i === 0;
    const isDay = isToday ? c.isDay : true;      // forecast days are a daytime outlook
    const kind = isToday ? c.kind : d.kind;
    return {
      key: d.dateISO || String(i),
      dayFull: isToday ? "Today" : weekdayLong(d.dateISO),
      dayShort: d.label,
      kind,
      isDay,
      sky: skyFor(kind, isDay),
      glyph: glyphFor(kind, isDay),
      tempC: Math.round(isToday ? c.tempC : d.maxC),
      highC: Math.round(isToday ? c.highC : d.maxC),
      lowC: Math.round(isToday ? c.lowC : d.minC),
      conditionText: isToday ? c.conditionText : d.conditionText,
      isToday,
      rainChance: isToday ? c.rainChance : undefined,
      windMph: isToday ? c.windMph : undefined,
    };
  });
}

// ── per-digit temperature pop-in (keyed digits; unchanged ones never re-animate) ─
function TempDigits({ value, reduced }: { value: number; reduced: boolean }) {
  const prev = useRef(String(value));
  const str = String(value);
  const prevStr = prev.current;
  // leading digits shared with the previous value don't animate (as the reference)
  let same = 0;
  while (same < prevStr.length && same < str.length && prevStr[same] === str[same]) same++;
  useEffect(() => { prev.current = str; });
  const chars = str.split("");
  return (
    <span className="wxs-digits">
      {chars.map((ch, i) => {
        const fromRight = chars.length - 1 - i;
        const animate = !reduced && i >= same;
        return (
          <motion.span
            // keying by index+char re-mounts only the digits that changed, so an
            // unchanged leading digit keeps its node and does not re-animate
            key={`${i}-${ch}`}
            className="wxs-digit"
            initial={animate ? { y: 8, opacity: 0, filter: "blur(2px)" } : false}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: 0.5, delay: Math.min(fromRight, 2) * 0.07, ease: [0.34, 1.45, 0.64, 1] }}
          >
            {ch}
          </motion.span>
        );
      })}
    </span>
  );
}

export function WeatherDaySwitcher({
  data, stale = false, since, onEdit,
}: { data: WeatherData; stale?: boolean; since?: string; onEdit?: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const days = useMemo(() => buildDays(data), [data]);
  const [sel, setSel] = useState(0);
  const hasDays = days.length > 0;
  // clamp selection if the forecast horizon shrinks on refresh
  useEffect(() => { setSel((s) => (s < days.length ? s : 0)); }, [days.length]);
  const d = days[Math.min(sel, days.length - 1)] ?? days[0];

  const rootRef = useRef<HTMLDivElement>(null);
  const tablistRef = useRef<HTMLDivElement>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const ambientPaused = reduced || userPaused || offscreen || tabHidden;

  // pause persistent decorative motion when offscreen or on a hidden tab
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setOffscreen(!e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const onVis = () => setTabHidden(document.visibilityState === "hidden");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // keyboard: arrow keys move the selection (roving tabindex), matching the reference
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); move((sel + 1) % days.length); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); move((sel - 1 + days.length) % days.length); }
    else if (e.key === "Home") { e.preventDefault(); move(0); }
    else if (e.key === "End") { e.preventDefault(); move(days.length - 1); }
  };
  const move = (i: number) => {
    setSel(i);
    const btns = tablistRef.current?.querySelectorAll<HTMLButtonElement>("[role=tab]");
    btns?.[i]?.focus();
  };

  const swap = reduced
    ? { duration: 0.1 }
    : { duration: 0.25, ease: [0.16, 1, 0.3, 1] as const };

  // Defensive: the resolver only yields `ok` with a populated forecast, but never
  // index into an empty horizon.
  if (!hasDays || !d) return null;

  return (
    <section
      ref={rootRef}
      className="wxs hw-reveal"
      data-sky={d.sky}
      data-paused={ambientPaused ? "true" : undefined}
      aria-label={`Weather for ${data.locationLabel}`}
    >
      {/* living sky — stacked gradient layers crossfade; ambient drift / rain / flash */}
      <div className="wxs-bg" aria-hidden>
        {(["clear", "partly", "cloudy", "fog", "rain", "snow", "storm", "night"] as SkyKey[]).map((k) => (
          <div key={k} className="wxs-sky" data-key={k}>
            {k === "clear" && <><span className="wxs-blob wxs-blob-cool" /><span className="wxs-blob wxs-blob-glow" /></>}
            {k === "partly" && <><span className="wxs-blob wxs-blob-glow" /><span className="wxs-blob wxs-blob-cloud1" /></>}
            {(k === "cloudy" || k === "fog") && <><span className="wxs-blob wxs-blob-cloud1" /><span className="wxs-blob wxs-blob-cloud2" /></>}
            {k === "rain" && <><span className="wxs-blob wxs-blob-mist" /><span className="wxs-rain" data-count="14" /></>}
            {k === "snow" && <><span className="wxs-blob wxs-blob-cloud2" /><span className="wxs-snow" data-count="18" /></>}
            {k === "storm" && <><span className="wxs-blob wxs-blob-storm" /><span className="wxs-rain" data-count="18" /><span className="wxs-flash" /></>}
            {k === "night" && <><span className="wxs-blob wxs-blob-cool" /><span className="wxs-blob wxs-blob-moonglow" /></>}
          </div>
        ))}
      </div>

      <div className="wxs-body" role="tabpanel" aria-label={`${d.dayFull} weather`}>
        <div className="wxs-top">
          <span className="wxs-loc"><MapPinSimple size={13} weight="fill" aria-hidden /> {data.locationLabel}</span>
          <span className="wxs-top-r">
            {stale && <span className="wxs-stale" title={`Last updated ${since ?? "a while ago"}`}>Last known</span>}
            <button type="button" className="wxs-icbtn" aria-label={ambientPaused ? "Resume motion" : "Pause motion"} aria-pressed={userPaused} title={ambientPaused ? "Resume motion" : "Pause motion"} onClick={() => setUserPaused((p) => !p)}>
              {userPaused ? <Play size={13} weight="fill" /> : <Pause size={13} weight="fill" />}
            </button>
            {onEdit && <button type="button" className="wxs-icbtn" aria-label="Change postcode" title="Change postcode" onClick={onEdit}><PencilSimple size={13} /></button>}
          </span>
        </div>

        <div className="wxs-day">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={d.dayFull}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4, filter: "blur(2px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, filter: "blur(2px)" }}
              transition={{ duration: reduced ? 0.1 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {d.dayFull}
            </motion.span>
          </AnimatePresence>
          {d.isToday && <span className="wxs-now">Now</span>}
        </div>

        <div className="wxs-hero">
          <div className="wxs-temp"><TempDigits value={d.tempC} reduced={reduced} /><span className="wxs-deg">°</span></div>
          <div className="wxs-glyph">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={d.glyph}
                className={idleClass(d.glyph)}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, filter: "blur(2px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, filter: "blur(2px)" }}
                transition={swap}
              >
                <Glyph g={d.glyph} size={46} />
                {d.glyph === "rain" && <span className="wxs-drops"><span /><span /><span /></span>}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        <div className="wxs-cond">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={d.conditionText}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4, filter: "blur(2px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, filter: "blur(2px)" }}
              transition={{ duration: reduced ? 0.1 : 0.15, ease: [0.16, 1, 0.3, 1] }}
            >
              {d.conditionText}
            </motion.span>
          </AnimatePresence>
        </div>

        <div className="wxs-meta">
          <span className="wxs-m"><ArrowUp size={12} weight="bold" aria-hidden />{d.highC}°<span className="sr-only"> high</span></span>
          <span className="wxs-m"><ArrowDown size={12} weight="bold" aria-hidden />{d.lowC}°<span className="sr-only"> low</span></span>
          {d.rainChance != null && <span className="wxs-m"><Drop size={13} weight="fill" aria-hidden />{d.rainChance}%<span className="sr-only"> chance of rain</span></span>}
          {d.windMph != null && <span className="wxs-m"><Wind size={13} aria-hidden />{Math.round(d.windMph)} mph</span>}
        </div>
      </div>

      {/* day selector — travelling pill via shared layout */}
      <LayoutGroup>
        <div ref={tablistRef} className="wxs-tabs" role="tablist" aria-label="Forecast days" onKeyDown={onKey}>
          {days.map((day, i) => {
            const active = i === Math.min(sel, days.length - 1);
            return (
              <button
                key={day.key}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className="wxs-tab"
                data-active={active}
                onClick={() => setSel(i)}
              >
                {active && <motion.span layoutId="wxs-pill" className="wxs-pill" transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 38 }} aria-hidden />}
                <span className="wxs-tab-ic" aria-hidden><Glyph g={day.glyph} size={16} /></span>
                <span className="wxs-tab-day">{day.dayShort}</span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </section>
  );
}

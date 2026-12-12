"use client";

// CompactOverlay — the Hub-sized treatment: the weather information laid over the
// live atmosphere. Mirrors the shipped card's anatomy (location · hero temp + glyph
// · condition · hi/lo/rain/wind · daily outlook) so it drops into the Hub column.
// All text carries a scrim + shadow so it stays legible over any sky.

import { MapPinSimple, ArrowUp, ArrowDown, Drop, Wind } from "@phosphor-icons/react";
import type { TimeOfDay } from "../types";
import type { LabForecast } from "../fixtures";
import { WeatherGlyph } from "./glyph";

export function CompactOverlay({ forecast, time }: { forecast: LabForecast; time: TimeOfDay }) {
  const isDay = time !== "night";
  const c = forecast.current;
  return (
    <div className="wl-ov wl-ov-compact">
      <div className="wl-ov-scrim" aria-hidden />
      <div className="wl-ov-body">
        <div className="wl-ov-top">
          <span className="wl-ov-loc"><MapPinSimple size={13} weight="fill" aria-hidden /> {forecast.location}</span>
          <span className="wl-ov-now">Now</span>
        </div>

        <div className="wl-ov-hero">
          <div className="wl-ov-temp">{Math.round(c.tempC)}<span className="wl-ov-deg">°</span></div>
          <div className="wl-ov-glyph"><WeatherGlyph kind={c.kind} isDay={isDay} size={52} /></div>
        </div>

        <div className="wl-ov-cond">{c.conditionText}</div>

        <div className="wl-ov-meta">
          <span className="wl-ov-m"><ArrowUp size={12} weight="bold" aria-hidden />{c.highC}°</span>
          <span className="wl-ov-m"><ArrowDown size={12} weight="bold" aria-hidden />{c.lowC}°</span>
          <span className="wl-ov-m"><Drop size={13} weight="fill" aria-hidden />{c.rainChance}%</span>
          <span className="wl-ov-m"><Wind size={13} aria-hidden />{Math.round(c.windMph)} mph</span>
        </div>
      </div>

      <div className="wl-ov-days">
        {forecast.daily.map((d) => (
          <div key={d.label} className="wl-ov-day">
            <span className="wl-ov-day-l">{d.label}</span>
            <span className="wl-ov-day-ic"><WeatherGlyph kind={d.kind} isDay size={18} weight="fill" /></span>
            <span className="wl-ov-day-h">{d.maxC}°</span>
          </div>
        ))}
      </div>
    </div>
  );
}

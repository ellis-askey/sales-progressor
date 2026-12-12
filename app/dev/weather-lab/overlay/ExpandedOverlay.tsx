"use client";

// ExpandedOverlay — the premium forecast treatment. Left: current conditions + a
// details grid. Right: a metric-switchable 24h chart (temperature / precipitation /
// wind) above a 7-day outlook with temperature-range bars. Legible over any sky.

import { useState } from "react";
import { MapPinSimple, Drop, Wind, Sun, ThermometerSimple, ArrowUp, ArrowDown, SunHorizon } from "@phosphor-icons/react";
import type { TimeOfDay } from "../types";
import type { LabForecast } from "../fixtures";
import { WeatherGlyph } from "./glyph";
import { HourlyChart, type Metric } from "./ForecastCharts";

const METRICS: { id: Metric; label: string }[] = [
  { id: "temp", label: "Temperature" },
  { id: "precip", label: "Precipitation" },
  { id: "wind", label: "Wind" },
];

export function ExpandedOverlay({ forecast, time }: { forecast: LabForecast; time: TimeOfDay }) {
  const [metric, setMetric] = useState<Metric>("temp");
  const isDay = time !== "night";
  const c = forecast.current;

  const weekMin = Math.min(...forecast.daily.map((d) => d.minC));
  const weekMax = Math.max(...forecast.daily.map((d) => d.maxC));
  const span = Math.max(1, weekMax - weekMin);

  const detail = (icon: React.ReactNode, label: string, value: string) => (
    <div className="wl-xd">
      <span className="wl-xd-ic" aria-hidden>{icon}</span>
      <span className="wl-xd-l">{label}</span>
      <span className="wl-xd-v">{value}</span>
    </div>
  );

  return (
    <div className="wl-ov wl-ov-expanded">
      <div className="wl-ov-scrim wl-ov-scrim-x" aria-hidden />
      <div className="wl-xcol wl-xcol-left">
        <div className="wl-ov-top">
          <span className="wl-ov-loc"><MapPinSimple size={14} weight="fill" aria-hidden /> {forecast.location}</span>
          <span className="wl-ov-now">Now</span>
        </div>
        <div className="wl-xhero">
          <div className="wl-xtemp">{Math.round(c.tempC)}<span className="wl-ov-deg">°</span></div>
          <div className="wl-xglyph"><WeatherGlyph kind={c.kind} isDay={isDay} size={64} /></div>
        </div>
        <div className="wl-xcond">{c.conditionText}</div>
        <div className="wl-xrange"><ArrowUp size={13} weight="bold" aria-hidden />{c.highC}° &nbsp;·&nbsp; <ArrowDown size={13} weight="bold" aria-hidden />{c.lowC}° &nbsp;·&nbsp; Feels {Math.round(c.feelsC)}°</div>

        <div className="wl-xdetails">
          {detail(<ThermometerSimple size={15} weight="fill" />, "Feels like", `${Math.round(c.feelsC)}°`)}
          {detail(<Drop size={15} weight="fill" />, "Rain", `${c.rainChance}%`)}
          {detail(<Wind size={15} />, "Wind", `${Math.round(c.windMph)} mph`)}
          {detail(<Drop size={15} />, "Humidity", `${c.humidity}%`)}
          {detail(<Sun size={15} weight="fill" />, "UV index", `${c.uvIndex}`)}
          {detail(<SunHorizon size={15} weight="fill" />, "Sunrise", c.sunrise)}
          {detail(<SunHorizon size={15} weight="fill" style={{ transform: "scaleX(-1)" }} />, "Sunset", c.sunset)}
        </div>
      </div>

      <div className="wl-xcol wl-xcol-right">
        <div className="wl-xtabs" role="tablist" aria-label="Forecast metric">
          {METRICS.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={metric === m.id} className="wl-xtab" data-active={metric === m.id} onClick={() => setMetric(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="wl-xchart"><HourlyChart hours={forecast.hourly} metric={metric} /></div>

        <div className="wl-xweek">
          {forecast.daily.map((d, i) => {
            const left = ((d.minC - weekMin) / span) * 100;
            const width = ((d.maxC - d.minC) / span) * 100;
            return (
              <div key={d.label} className="wl-xrow">
                <span className="wl-xrow-day">{i === 0 ? "Today" : d.label}</span>
                <span className="wl-xrow-ic"><WeatherGlyph kind={d.kind} isDay size={20} weight="fill" /></span>
                <span className="wl-xrow-rain"><Drop size={11} weight="fill" aria-hidden />{d.rainChance}%</span>
                <span className="wl-xrow-lo">{d.minC}°</span>
                <span className="wl-xrow-bar"><span className="wl-xrow-fill" style={{ left: `${left}%`, width: `${Math.max(8, width)}%` }} /></span>
                <span className="wl-xrow-hi">{d.maxC}°</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

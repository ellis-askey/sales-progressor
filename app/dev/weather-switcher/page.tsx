"use client";

// /dev/weather-switcher — THROWAWAY preview (Law 22). Purpose: verify the unified
// WeatherDaySwitcher across every condition + night, both themes, with ISOLATED
// fixtures only (never the provider). Deletion trigger: once the weather day
// switcher is signed off on the Hub, remove this page.

import { useEffect, useState } from "react";
import { WeatherDaySwitcher } from "@/app/dev/components/align/hub/WeatherDaySwitcher";
import type { WeatherData, WeatherKind } from "@/lib/weather/types";

function mk(label: string, kind: WeatherKind, isDay: boolean, text: string, d: Partial<WeatherData["current"]> = {}): WeatherData {
  return {
    locationLabel: label,
    current: { tempC: 12, kind, isDay, conditionText: text, highC: 14, lowC: 6, rainChance: 20, windMph: 10, ...d },
    forecast: [
      { dateISO: "2026-12-07", label: "Today", kind, conditionText: text, maxC: 14, minC: 6 },
      { dateISO: "2026-12-08", label: "Mon", kind: "partly", conditionText: "Partly cloudy", maxC: 11, minC: 5 },
      { dateISO: "2026-12-09", label: "Tue", kind: "rain", conditionText: "Light rain", maxC: 9, minC: 4 },
    ],
    asOfISO: "2026-12-07T09:00:00Z",
  };
}

const CASES: { id: string; data: WeatherData }[] = [
  { id: "Sunny (day)", data: mk("Bath", "clear", true, "Sunny", { tempC: 13, rainChance: 10, windMph: 9 }) },
  { id: "Clear night", data: mk("Bath", "clear", false, "Clear", { tempC: 6, rainChance: 5, windMph: 7 }) },
  { id: "Partly cloudy", data: mk("York", "partly", true, "Partly cloudy", { tempC: 11 }) },
  { id: "Overcast", data: mk("Leeds", "cloudy", true, "Overcast", { tempC: 9, rainChance: 30 }) },
  { id: "Fog", data: mk("Bristol", "fog", true, "Fog", { tempC: 7, windMph: 4 }) },
  { id: "Rain", data: mk("Manchester", "rain", true, "Moderate rain", { tempC: 8, rainChance: 85, windMph: 24 }) },
  { id: "Snow", data: mk("Aviemore", "snow", true, "Light snow", { tempC: 0, lowC: -3, rainChance: 70 }) },
  { id: "Thunderstorm", data: mk("Birmingham", "thunder", true, "Thundery showers", { tempC: 15, rainChance: 90, windMph: 20 }) },
];

export default function WeatherSwitcherPreview() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); };
  }, [dark]);

  return (
    <div style={{ padding: 24, background: dark ? "#111113" : "#eef0f3", minHeight: "100vh" }}>
      <header style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: dark ? "#ecedef" : "#1a1d21" }}>Weather day switcher — conditions</h1>
        <button type="button" onClick={() => setDark((d) => !d)} style={{ height: 30, padding: "0 12px", borderRadius: 999, border: "1px solid rgba(128,128,128,0.4)", background: "transparent", color: dark ? "#ecedef" : "#1a1d21", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>{dark ? "Light theme" : "Dark theme"}</button>
        <span style={{ fontSize: 12.5, color: dark ? "#a6a9ad" : "#5b6168" }}>Isolated fixtures only. Switch days to see the sky/glyph/temperature transition.</span>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20, alignItems: "start" }}>
        {CASES.map((c) => (
          <div key={c.id}>
            <div style={{ fontSize: 12, fontWeight: 600, margin: "0 2px 8px", color: dark ? "#a6a9ad" : "#5b6168" }}>{c.id}</div>
            <WeatherDaySwitcher data={c.data} onEdit={() => {}} />
          </div>
        ))}
      </div>
    </div>
  );
}

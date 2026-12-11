"use client";

// /dev/weather-switcher — THROWAWAY preview (Law 22). Purpose: verify the unified
// WeatherDaySwitcher across every condition + night, both themes, AND the real
// operational-workspace grid recomposition (3 -> 2 -> 1 col) with the postcode
// entry / loading / populated states — with ISOLATED fixtures only (never the
// provider). Deletion trigger: once the weather day switcher + grid are signed off
// on the Hub, remove this page.

import { useEffect, useState } from "react";
import { WeatherDaySwitcher } from "@/app/dev/components/align/hub/WeatherDaySwitcher";
import { WeatherColumn } from "@/app/dev/components/align/hub/WeatherCard";
import { Donut } from "@/components/ui/Donut";
import type { WeatherData, WeatherKind, WeatherViewState } from "@/lib/weather/types";
import "@/app/dev/components/align/hub/hub.css";
import "@/app/dev/components/align/hub/lower/lower.css";

function CalTile() {
  return (
    <div className="hw-cal" data-size="md">
      <div className="hw-cal-face">
        <div className="hw-cal-month">Dec</div>
        <div className="hw-cal-day">8</div>
        <div className="hw-cal-wd">Tue</div>
      </div>
    </div>
  );
}

function ClipRepro() {
  return (
    <div style={{ display: "flex", gap: 28, alignItems: "flex-start", marginBottom: 36, flexWrap: "wrap" }}>
      <div>
        <div style={{ fontSize: 11, marginBottom: 6, color: "#888" }}>bare tile (reference)</div>
        <div style={{ padding: 20 }}><CalTile /></div>
      </div>
      <div>
        <div style={{ fontSize: 11, marginBottom: 6, color: "#c0371b" }}>diary UNFIXED (.hw-card only)</div>
        <section className="hw-card fg-surface" style={{ width: 240 }}>
          <div className="hw-card-head hw-card-head-tight">
            <div className="hw-diary-head"><CalTile /><div className="hw-diary-head-text"><h3 className="hw-card-title">Today&apos;s diary</h3></div></div>
          </div>
          <div className="hw-card-body"><div style={{ height: 60, borderRadius: 10, background: "#fff" }} /></div>
        </section>
      </div>
      <div>
        <div style={{ fontSize: 11, marginBottom: 6, color: "#0a7d3b" }}>diary FIXED (.hw-diary)</div>
        <section className="hw-card fg-surface hw-diary" style={{ width: 240 }}>
          <div className="hw-card-head hw-card-head-tight">
            <div className="hw-diary-head"><CalTile /><div className="hw-diary-head-text"><h3 className="hw-card-title">Today&apos;s diary</h3></div></div>
          </div>
          <div className="hw-card-body"><div style={{ height: 60, borderRadius: 10, background: "#fff" }} /></div>
        </section>
      </div>
      <div>
        <div style={{ fontSize: 11, marginBottom: 6, color: "#888" }}>REAL donut (size 120, lw-split)</div>
        <section className="hw-card fg-surface lw-split" style={{ width: 300 }}>
          <div className="hw-card-body lw-split-body">
            <div className="lw-split-chart" style={{ outline: "1px dashed rgba(0,0,0,0.25)" }}>
              <Donut segments={[{ value: 233, color: "var(--agent-coral-deep,#c0371b)" }, { value: 60, color: "var(--agent-info,#4E8CC4)" }]} size={120} thickness={14}
                center={<span className="lw-split-center"><span className="lw-split-total" style={{ color: "#111" }}>233</span><span className="lw-split-total-l">active</span></span>} />
            </div>
            <div style={{ fontSize: 12, color: "#888" }}>dashed box = chart bounds</div>
          </div>
        </section>
      </div>
    </div>
  );
}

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

const BATH = mk("Bath", "clear", true, "Sunny", { tempC: 13, rainChance: 10, windMph: 9 });

const CASES: { id: string; data: WeatherData }[] = [
  { id: "Sunny (day)", data: BATH },
  { id: "Clear night", data: mk("Bath", "clear", false, "Clear", { tempC: 6, rainChance: 5, windMph: 7 }) },
  { id: "Partly cloudy", data: mk("York", "partly", true, "Partly cloudy", { tempC: 11 }) },
  { id: "Overcast", data: mk("Leeds", "cloudy", true, "Overcast", { tempC: 9, rainChance: 30 }) },
  { id: "Fog", data: mk("Bristol", "fog", true, "Fog", { tempC: 7, windMph: 4 }) },
  { id: "Rain", data: mk("Manchester", "rain", true, "Moderate rain", { tempC: 8, rainChance: 85, windMph: 24 }) },
  { id: "Snow", data: mk("Aviemore", "snow", true, "Light snow", { tempC: 0, lowC: -3, rainChance: 70 }) },
  { id: "Thunderstorm", data: mk("Birmingham", "thunder", true, "Thundery showers", { tempC: 15, rainChance: 90, windMph: 20 }) },
];

function MockCard({ title, lines }: { title: string; lines: number }) {
  return (
    <div className="hw-card fg-surface" style={{ padding: 16, borderRadius: 16, background: "var(--agent-surface-elevated,#fff)", border: "1px solid var(--agent-border-subtle,rgba(0,0,0,0.08))" }}>
      <div style={{ fontSize: 15, fontWeight: 650, marginBottom: 12, color: "var(--agent-text-primary,#111)" }}>{title}</div>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} style={{ height: 44, borderRadius: 10, background: "var(--agent-surface-sunken,rgba(0,0,0,0.04))", marginBottom: 8 }} />
      ))}
    </div>
  );
}

const WX_STATES: Record<string, WeatherViewState> = {
  populated: { status: "ok", data: BATH },
  "no-location": { status: "no-location" },
  loading: { status: "loading" },
};

export default function WeatherSwitcherPreview() {
  const [dark, setDark] = useState(false);
  const [wx, setWx] = useState<keyof typeof WX_STATES>("populated");
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); };
  }, [dark]);

  // Mock save: returns ok immediately (like the real action) and delivers the new
  // state a tick later — mimicking router.refresh so the post-save skeleton bridges
  // to the arriving data, which is the real flow the WeatherColumn is built for.
  const onSaveLocation = async (pc: string | null) => {
    setTimeout(() => setWx(pc ? "populated" : "no-location"), 250);
    return { ok: true as const };
  };

  const btn = (on: boolean): React.CSSProperties => ({ height: 30, padding: "0 12px", borderRadius: 999, border: "1px solid rgba(128,128,128,0.4)", background: on ? "var(--agent-coral,#ff6b4a)" : "transparent", color: on ? "#fff" : (dark ? "#ecedef" : "#1a1d21"), fontSize: 12.5, fontWeight: 600, cursor: "pointer" });

  return (
    <div style={{ padding: 24, background: dark ? "#111113" : "#eef0f3", minHeight: "100vh" }}>
      <header style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: dark ? "#ecedef" : "#1a1d21" }}>Weather day switcher</h1>
        <button type="button" onClick={() => setDark((d) => !d)} style={btn(false)}>{dark ? "Light theme" : "Dark theme"}</button>
      </header>

      <h2 style={{ fontSize: 14, fontWeight: 600, color: dark ? "#a6a9ad" : "#5b6168", margin: "0 0 10px" }}>Clipping + centring repro (tile shadow · donut centre)</h2>
      <ClipRepro />

      <h2 style={{ fontSize: 14, fontWeight: 600, color: dark ? "#a6a9ad" : "#5b6168", margin: "0 0 10px" }}>Operational workspace grid (resize viewport: 3 → 2 → 1 col)</h2>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        {(Object.keys(WX_STATES) as (keyof typeof WX_STATES)[]).map((k) => (
          <button key={k} type="button" onClick={() => setWx(k)} style={btn(wx === k)}>{k}</button>
        ))}
      </div>
      <div className="hw-ws" style={{ marginBottom: 36 }}>
        <div className="hw-workspace">
          <div className="hw-col-main"><MockCard title="Needs your attention" lines={5} /></div>
          <div className="hw-col-diary"><MockCard title="Today's diary" lines={3} /></div>
          <div className="hw-col-weather">
            <WeatherColumn state={WX_STATES[wx]} onSaveLocation={onSaveLocation} currentPostcode={wx === "populated" ? "BA1 1AA" : null} />
          </div>
        </div>
      </div>

      <h2 style={{ fontSize: 14, fontWeight: 600, color: dark ? "#a6a9ad" : "#5b6168", margin: "0 0 10px" }}>Conditions — switch days to see the transition</h2>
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

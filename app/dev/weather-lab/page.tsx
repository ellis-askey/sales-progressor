"use client";

// /dev/weather-lab — THROWAWAY lab (Law 22). A premium procedural-weather
// environment prototype, fully isolated from the app. The atmosphere (WeatherSky,
// WebGL) is decoupled from the weather overlay (compact / expanded) so each can be
// refined on its own. Compares the proposed shader card against the shipped CSS card
// (WeatherDaySwitcher). Nothing here is wired to the Hub or the provider — all
// fixture data. Deletion trigger: once the environments + composition are approved
// and migrated into the Future Glass Hub, remove app/dev/weather-lab/*.

import { useCallback, useEffect, useState } from "react";
import { WeatherSky } from "./engine/WeatherSky";
import { CompactOverlay } from "./overlay/CompactOverlay";
import { ExpandedOverlay } from "./overlay/ExpandedOverlay";
import { ControlPanel } from "./controls/ControlPanel";
import { labForecast } from "./fixtures";
import { SIZES, type LabState } from "./types";
import { WeatherDaySwitcher } from "@/app/dev/components/align/hub/WeatherDaySwitcher";
import { toWeatherData } from "./fixtures";
import "./weather-lab.css";

const INITIAL: LabState = {
  condition: "clear",
  time: "midday",
  intensity: 0.7,
  approach: "shader",
  size: "standard",
  paused: false,
  quality: 1,
  compare: false,
};

function ProposedCard({ state, replayKey }: { state: LabState; replayKey: number }) {
  const size = SIZES.find((s) => s.id === state.size) ?? SIZES[1];
  const forecast = labForecast(state.condition);
  return (
    <div className="wl-card" style={{ width: size.w, height: size.h }}>
      <WeatherSky
        condition={state.condition}
        time={state.time}
        intensity={state.intensity}
        paused={state.paused}
        quality={state.quality}
        replayKey={replayKey}
      />
      {state.size === "expanded" ? (
        <ExpandedOverlay forecast={forecast} time={state.time} />
      ) : (
        <CompactOverlay forecast={forecast} time={state.time} />
      )}
    </div>
  );
}

function LegacyCard({ state }: { state: LabState }) {
  const isDay = state.time !== "night";
  // The shipped card is compact-only + brings its own CSS sky. agent-shell-root lets
  // its dark tokens resolve under the lab's data-theme.
  return (
    <div className="agent-shell-root" style={{ width: 300 }}>
      <WeatherDaySwitcher data={toWeatherData(state.condition, isDay)} onEdit={() => {}} />
    </div>
  );
}

function Framed({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="wl-framed">
      <div className="wl-framed-t">{title}</div>
      {children}
    </div>
  );
}

export default function WeatherLab() {
  const [state, setState] = useState<LabState>(INITIAL);
  const [dark, setDark] = useState(true);
  const [replayKey, setReplayKey] = useState(0);

  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => {
      if (prev) document.documentElement.setAttribute("data-theme", prev);
      else document.documentElement.removeAttribute("data-theme");
    };
  }, [dark]);

  const onChange = useCallback((patch: Partial<LabState>) => setState((s) => ({ ...s, ...patch })), []);
  const onReplay = useCallback(() => setReplayKey((k) => k + 1), []);

  return (
    <div className="wl-root" data-dark={dark ? "" : undefined}>
      <ControlPanel state={state} onChange={onChange} onReplay={onReplay} dark={dark} onToggleTheme={() => setDark((d) => !d)} />

      <main className="wl-stage">
        {state.compare ? (
          <div className="wl-compare">
            <Framed title="Proposed — procedural WebGL"><ProposedCard state={state} replayKey={replayKey} /></Framed>
            <Framed title="Shipped — CSS living sky"><LegacyCard state={state} /></Framed>
          </div>
        ) : state.approach === "shader" ? (
          <ProposedCard state={state} replayKey={replayKey} />
        ) : (
          <LegacyCard state={state} />
        )}
      </main>
    </div>
  );
}

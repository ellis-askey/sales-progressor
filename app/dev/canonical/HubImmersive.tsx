"use client";

// Faithful immersive Hub — the REAL page composition, not the review gallery.
// It assembles the exact same components the live Hub renders (hub-view.tsx →
// Future Glass mode), in the same order, on sample data:
//   1. OperationalWorkspace  — attention + surveys + enquiries + diary + weather
//   2. HubChecksPipelineLayout — the checks card above the pipeline
//   3. LowerWorkspace (cards) — wins / forecast / service split / activity
// Because these are the production components (OperationalWorkspace is what the
// live HubWorkspaceLive wraps; LowerWorkspace is imported straight from the app
// path), editing them here changes the real app too — the canonical promise.
//
// Its own state controls register with the dock (via StatePicker), so the dock
// drives THIS layout. It mounts only in immersive mode (PageImmersiveSwitch), so
// its controls are the only ones in the dock then — no clash with the gallery.

import { useState } from "react";
import { OperationalWorkspace } from "@/app/dev/components/align/hub/OperationalWorkspace";
import { HubChecksPipelineLayout, HubOperationalSection, ORDER, type Queue, type Availability } from "@/components/hub/HubOperationalSection";
import { LowerWorkspace } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_STATES, LOWER_BY_ID } from "@/app/dev/components/align/hub/lower/fixtures";
import { DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";
import { WEATHER_BY_ID } from "@/app/dev/components/align/hub/weather-fixtures";
import { CHECK_FILES, fixtureRows } from "./HubOperationalSpecimens";
import { StatePicker } from "./HubCardSpecimens";
import { useCanonicalEnv } from "./dock-context";

const anchor = "#hub-card-attention";
const DATE_ISO = "2026-12-14T12:00:00Z";

const WORKSPACE_STATES = ["Populated", "Loading", "Error"] as const;
const CHECKS_STATES = ["Populated", "All clear", "Many items", "Loading", "Unavailable"] as const;
const WEATHER_OPTIONS: { label: string; id: string }[] = [
  { label: "Clear", id: "clear" }, { label: "Wet", id: "wet" }, { label: "Stale", id: "stale" }, { label: "No location", id: "no-location" },
];

export function HubImmersive() {
  const { role } = useCanonicalEnv();
  const [workspace, setWorkspace] = useState<string>("Populated");
  const [checks, setChecks] = useState<string>("Populated");
  const [weather, setWeather] = useState<string>("Clear");
  const [lower, setLower] = useState<string>(LOWER_STATES[0]?.label ?? "Populated");

  // Role gate (real path): agency negotiators can't assign, so the workspace hides
  // its unassigned queue for them, exactly as the live app does.
  const canAssign = role !== "negotiator";
  const base = makeSimCallbacks({ mode: "succeed" });
  const cb = { ...base, can: { ...base.can, assign: canAssign } };

  const allSections = { attention: true, surveys: true, enquiries: true, diary: true } as const;
  const wsLoading = workspace === "Loading" ? allSections : undefined;
  const wsError = workspace === "Error" ? allSections : undefined;

  const checkTotal = (queue: Queue) =>
    checks === "All clear" ? 0 : checks === "Many items" ? 24 : queue === "quiet" ? 2 : 3;
  const checkAvailability: Availability = checks === "Loading" ? "loading" : checks === "Unavailable" ? "unavailable" : "ready";
  const checksQueues = ORDER.map((queue: Queue, index) => ({
    queue,
    availability: checkAvailability,
    rows: fixtureRows(queue, checkTotal(queue)),
    initiallyOpen: index === 0 && checkAvailability === "ready",
  }));

  const weatherId = WEATHER_OPTIONS.find((w) => w.label === weather)?.id ?? "clear";
  const lowerData = LOWER_STATES.find((s) => s.label === lower)?.data ?? LOWER_BY_ID[LOWER_STATES[0]?.id];

  return (
    <div className="space-y-5">
      {/* Controls — rendered via StatePicker, so they appear in the dock, not here. */}
      <StatePicker label="Workspace" options={WORKSPACE_STATES} value={workspace} onChange={setWorkspace} />
      <StatePicker label="Operational checks" options={CHECKS_STATES} value={checks} onChange={setChecks} />
      <StatePicker label="Weather" options={WEATHER_OPTIONS.map((w) => w.label)} value={weather} onChange={setWeather} />
      <StatePicker label="Pipeline & lower cards" options={LOWER_STATES.map((s) => s.label)} value={lower} onChange={setLower} />

      <OperationalWorkspace
        attention={REMINDERS.map((row) => ({ ...row, href: anchor }))}
        surveys={SURVEYS.map((row) => ({ ...row, href: anchor }))}
        enquiries={ENQUIRIES.map((row) => ({ ...row, href: anchor }))}
        diary={DIARY.map((row) => ({ ...row, href: anchor }))}
        weather={WEATHER_BY_ID[weatherId]}
        dateISO={DATE_ISO}
        cb={cb}
        loading={wsLoading}
        error={wsError}
      />
      <HubChecksPipelineLayout
        pipeline={<LowerWorkspace data={lowerData} part="pipeline" />}
        checks={
          <HubOperationalSection files={CHECK_FILES}
            simulateNavigation
            key={checks}
            queues={checksQueues}
            onAction={async () => ({ ok: true })}
            onRetry={() => setChecks("Populated")}
          />
        }
      />
      <LowerWorkspace data={lowerData} part="cards" />
    </div>
  );
}

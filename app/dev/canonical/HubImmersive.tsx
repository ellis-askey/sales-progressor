"use client";

// Faithful immersive Hub — the REAL page composition, not the review gallery.
// It assembles the exact same components the live Hub renders (hub-view.tsx →
// Future Glass mode), in the same order, on sample data:
//   1. OperationalWorkspace  — attention + surveys + enquiries + diary + weather
//   2. HubChecksPipelineLayout — checks, pipeline, recent activity and wins
// Because these are the production components (OperationalWorkspace is what the
// live HubWorkspaceLive wraps; LowerWorkspace is imported straight from the app
// path), editing them here changes the real app too — the canonical promise.
//
// EVERY card has its own control, registered with the dock (via StatePicker), so
// the dock drives THIS layout card-by-card. It mounts only in immersive mode
// (PageImmersiveSwitch), so its controls are the only ones in the dock then.

import { activityStates, pipelineStates, sampleActivity, samplePipeline } from "./hub-lower-fixtures";
import { PipelineLoading } from "@/app/dev/components/align/hub/lower/PipelinePerformance";
import { SectionSkeleton } from "@/components/loading/PageSkeletons";
import { useContext, useState } from "react";
import { OperationalWorkspace } from "@/app/dev/components/align/hub/OperationalWorkspace";
import { HubChecksPipelineLayout, HubOperationalSection, ORDER, type Queue, type Availability } from "@/components/hub/HubOperationalSection";
import { LowerWorkspace } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_POPULATED } from "@/app/dev/components/align/hub/lower/fixtures";
import type { LowerWorkspaceData } from "@/app/dev/components/align/hub/lower/types";
import { DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";
import { WEATHER_BY_ID } from "@/app/dev/components/align/hub/weather-fixtures";
import { CHECK_FILES, fixtureRows } from "./HubOperationalSpecimens";
import { SampleCare, careStates } from "./HubCareSpecimen";
import { PreviewPhoto, SampleWork, chainStates, workStates } from "./HubWorkSpecimens";
import { StatePicker } from "./HubCardSpecimens";
import { useCanonicalEnv } from "./dock-context";

const anchor = "#hub-card-attention";
const DATE_ISO = "2026-12-14T12:00:00Z";

// Per-card state vocabularies.
const SECTION_STATES = ["Populated", "Empty", "Loading", "Error"] as const; // workspace sections
const CHECKS_STATES = ["Populated", "All clear", "Many items", "Loading", "Unavailable"] as const;
const CARD_STATES = ["Populated", "Empty"] as const; // lower cards (the real layout has no per-card loading)
const WEATHER_OPTIONS: { label: string; id: string }[] = [
  { label: "Clear", id: "clear" }, { label: "Wet", id: "wet" }, { label: "Stale", id: "stale" }, { label: "No location", id: "no-location" },
];

export function HubImmersive() {
  const image = useContext(PreviewPhoto);
  const { role } = useCanonicalEnv();
  // Workspace — one control per section.
  const [attention, setAttention] = useState<string>("Populated");
  const [surveys, setSurveys] = useState<string>("Populated");
  const [enquiries, setEnquiries] = useState<string>("Populated");
  const [diary, setDiary] = useState<string>("Populated");
  const [weather, setWeather] = useState<string>("Clear");
  // Checks card.
  const [agenda,setAgenda]=useState("Populated");
  const [care,setCare]=useState("Populated");
  const [chain,setChain]=useState("Populated");
  const [checks, setChecks] = useState<string>("Populated");
  // Lower — one control per card.
  const [pipeline, setPipeline] = useState<string>("Populated");
  const [wins, setWins] = useState<string>("Populated");
  const [activity, setActivity] = useState<string>("Populated");

  // Role gate (real path): agency negotiators can't assign, so the workspace hides
  // its unassigned queue for them, exactly as the live app does.
  const canAssign = role !== "negotiator";
  const base = makeSimCallbacks({ mode: "succeed" });
  const cb = { ...base, can: { ...base.can, assign: canAssign } };

  // Workspace section data + loading/error, driven per control.
  const rows = <T,>(state: string, full: readonly T[]) => (state === "Empty" ? [] : full.map((row) => ({ ...row, href: anchor })));
  const loading = { attention: attention === "Loading", surveys: surveys === "Loading", enquiries: enquiries === "Loading", diary: diary === "Loading" };
  const error = { attention: attention === "Error", surveys: surveys === "Error", enquiries: enquiries === "Error", diary: diary === "Error" };
  const weatherId = WEATHER_OPTIONS.find((w) => w.label === weather)?.id ?? "clear";

  // Checks queues, driven by the one checks control.
  const checkTotal = (queue: Queue) =>
    checks === "All clear" ? 0 : checks === "Many items" ? 24 : queue === "quiet" ? 2 : 3;
  const checkAvailability: Availability = checks === "Loading" ? "loading" : checks === "Unavailable" ? "unavailable" : "ready";
  const checksQueues = ORDER.map((queue: Queue, index) => ({
    queue,
    availability: checkAvailability,
    rows: fixtureRows(queue, checkTotal(queue)),
    initiallyOpen: index === 0 && checkAvailability === "ready",
  }));

  // Lower data, composed field-by-field from the populated base so each card is
  // independently reviewable, including the live loading and retry components.
  const lowerData: LowerWorkspaceData = {
    pipeline: samplePipeline(pipeline, role === "tsp"),
    forecast: null,
    wins: wins === "Empty" ? null : LOWER_POPULATED.wins,
    insight: null,
    activity: sampleActivity(activity, image),
  };

  return (
    <div className="space-y-5">
      {/* Controls — rendered via StatePicker, so they appear in the dock, not here. */}
      <StatePicker label="Attention" options={SECTION_STATES} value={attention} onChange={setAttention} />
      <StatePicker label="Surveys" options={SECTION_STATES} value={surveys} onChange={setSurveys} />
      <StatePicker label="Enquiries" options={SECTION_STATES} value={enquiries} onChange={setEnquiries} />
      <StatePicker label="Diary" options={SECTION_STATES} value={diary} onChange={setDiary} />
      <StatePicker label="Weather" options={WEATHER_OPTIONS.map((w) => w.label)} value={weather} onChange={setWeather} />
      <StatePicker label="Client care" options={careStates} value={care} onChange={setCare} />
      <StatePicker label="Operational checks" options={CHECKS_STATES} value={checks} onChange={setChecks} />
      <StatePicker label="Pipeline" options={pipelineStates} value={pipeline} onChange={setPipeline} />
      <StatePicker label="Today’s to-dos" value={agenda} options={workStates} onChange={setAgenda}/>
      <StatePicker label="Chain actions" value={chain} options={chainStates} onChange={setChain}/>
      <StatePicker label="Wins" options={CARD_STATES} value={wins} onChange={setWins} />
      <StatePicker label="Recent activity" options={activityStates} value={activity} onChange={setActivity} />

      <OperationalWorkspace
        attention={rows(attention, REMINDERS)}
        surveys={rows(surveys, SURVEYS)}
        enquiries={rows(enquiries, ENQUIRIES)}
        diary={rows(diary, DIARY)}
        weather={WEATHER_BY_ID[weatherId]}
        dateISO={DATE_ISO}
        cb={cb}
        loading={loading}
        error={error}
      />
      <SampleCare key={care} state={care} retry={()=>setCare("Populated")}/>
      <HubChecksPipelineLayout
        agenda={<SampleWork key={agenda+role} state={agenda} agent={role==="director"||role==="negotiator"}/>}
        chains={<SampleWork key={chain+role} state={chain} agent={role==="director"||role==="negotiator"} chain/>}
        pipeline={pipeline === "Loading" ? <PipelineLoading /> : <LowerWorkspace key={pipeline} data={lowerData} part="pipeline" showUnavailableCharts retry={() => setPipeline("Populated")} />}
        activity={activity === "Loading" ? <SectionSkeleton minHeight={300} rows={5} label="Loading recent activity" /> : <LowerWorkspace data={lowerData} part="activity" showUnavailableCharts retry={() => setActivity("Populated")} />}
        wins={lowerData.wins && <LowerWorkspace data={lowerData} part="wins" />}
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
    </div>
  );
}

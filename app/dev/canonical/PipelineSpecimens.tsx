"use client";

import { useState } from "react";
import { PipelineBand, PipelineExchangeTrend, PipelineStages } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { WeeklyExchanges, PipelineLoading } from "@/app/dev/components/align/hub/lower/PipelinePerformance";
import { SAMPLE_EXCHANGE_HEALTH, LOWER_EMPTY, LOWER_STATES } from "@/app/dev/components/align/hub/lower/fixtures";
import { pipelineStates as hubStates, samplePipeline } from "./hub-lower-fixtures";
import { StatePicker } from "./HubCardSpecimens";
import { ReplayPreview } from "./ReplayPreview";

const pipelineStates = LOWER_STATES.flatMap(({ id, label, data }) => (
  data.pipeline ? [{ id, label: id === "progressor" ? "Progressor" : id === "populated" ? "Populated" : label, pipeline: samplePipeline(label, id === "populated")! }] : []
));
const populatedPipeline = pipelineStates.find(({ id }) => id === "populated")!.pipeline;
const emptyPipeline = LOWER_EMPTY.pipeline!;
const previewStates = [
  ...pipelineStates,
  ...hubStates.filter(label => !["Populated", "Empty", "Loading", "Error", "No upcoming dates", "Missing prices", "Completed only", "Zero-count stage"].includes(label))
    .map(label => ({ label, id: label, pipeline: samplePipeline(label, true) })),
  { id: "zero-count", label: "Zero-count stage", pipeline: {
    ...populatedPipeline, stages: populatedPipeline.stages.map((stage) => stage.id === "ready" ? { ...stage, count: 0, note: null } : stage),
  } },
  { id: "zero-activity", label: "No upcoming activity", pipeline: { ...populatedPipeline, vitals: { ...populatedPipeline.vitals, exchangingSoon: 0, upcoming: { exchanging: 0, completing: 0, closingValue: "£0", closingUnpriced: 0, closingCount: 0 } } } },
  { id: "unpriced", label: "Closing value unavailable", pipeline: { ...populatedPipeline, vitals: { ...populatedPipeline.vitals, upcoming: { ...populatedPipeline.vitals.upcoming!, exchanging: 2, completing: 1, closingValue: null, closingUnpriced: 3 } } } },
  { id: "loading", label: "Loading", pipeline: null },
  {
    id: "history-only", label: "Completed only", pipeline: {
      stages: emptyPipeline.stages.map((stage) => stage.id === "completed" ? { ...stage, count: 18 } : stage),
      vitals: emptyPipeline.vitals,
    },
  },
  { id: "unavailable", label: "Unavailable", pipeline: null },
];

export function PipelineStagesSpecimen() {
  return <div className="lw"><PipelineStages activeFiles={populatedPipeline.vitals.activeFiles} stages={populatedPipeline.stages.map((stage) => ({ ...stage, href: "#pipeline-stage-chart" }))} /></div>;
}

export function PipelineExchangeTrendSpecimen() {
  return <PipelineExchangeTrend values={SAMPLE_EXCHANGE_HEALTH.weeklyExchanges} />;
}

export function WeeklyExchangesSpecimen() {
  const { weeklyExchanges, weeklyExchangesAsOf } = SAMPLE_EXCHANGE_HEALTH;
  return <div className="lw" style={{ maxWidth: 400 }}><WeeklyExchanges values={weeklyExchanges} asOf={weeklyExchangesAsOf} /></div>;
}

export function FullPipelineSpecimen() {
  const [label, setLabel] = useState("Populated");
  const [width, setWidth] = useState("Available width");
  const [updated, setUpdated] = useState(false);
  const selected = previewStates.find((state) => state.label === label) ?? previewStates[0];
  const pipeline = selected.pipeline && {
    ...selected.pipeline,
    vitals: updated && label === "Populated" ? { ...selected.pipeline.vitals, activeFiles: selected.pipeline.vitals.activeFiles + 18 } : selected.pipeline.vitals,
    stages: selected.pipeline.stages.map((stage) => ({
      ...stage,
      count: updated && label === "Populated" ? stage.count + 3 : stage.count,
      href: "#hub-card-pipeline",
    })),
  };
  return (
    <div className="space-y-3">
      <StatePicker label="Pipeline state" options={previewStates.map((state) => state.label)} value={label} onChange={setLabel} />
      <StatePicker label="Pipeline width" options={["Available width", "Compact width"]} value={width} onChange={setWidth} />
      {label === "Populated" && <StatePicker label="Pipeline data" options={["Initial counts", "Updated counts"]} value={updated ? "Updated counts" : "Initial counts"} onChange={(value) => setUpdated(value === "Updated counts")} />}
      <ReplayPreview><div className="lw" style={width === "Compact width" ? { maxWidth: 400 } : undefined}>{selected.id === "loading" ? <PipelineLoading /> : <PipelineBand key={selected.id} p={pipeline} onRetry={selected.id === "unavailable" ? () => setLabel("Populated") : undefined} />}</div></ReplayPreview>
    </div>
  );
}

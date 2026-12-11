"use client";

import { useState } from "react";
import { PipelineBand, PipelineExchangeTrend, PipelineStages } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_EMPTY, LOWER_STATES } from "@/app/dev/components/align/hub/lower/fixtures";
import { StatePicker } from "./HubCardSpecimens";
import { ReplayPreview } from "./ReplayPreview";

const pipelineStates = LOWER_STATES.flatMap(({ id, label, data }) => (
  data.pipeline ? [{ id, label: id === "progressor" ? "Progressor" : id === "populated" ? "Populated" : label, pipeline: data.pipeline }] : []
));
const populatedPipeline = pipelineStates.find(({ id }) => id === "populated")!.pipeline;
const overviewPipeline = {
  ...populatedPipeline,
  vitals: {
    ...populatedPipeline.vitals,
    weeklyExchanges: [],
    medianDaysToExchange: null,
    within12WeekPct: null,
    comingUp: null,
    pipelineValueSub: null,
  },
};
const emptyPipeline = LOWER_EMPTY.pipeline!;
const previewStates = [
  ...pipelineStates,
  { id: "no-history", label: "No exchange history", pipeline: overviewPipeline },
  {
    id: "history-only", label: "Completed and history only", pipeline: {
      stages: emptyPipeline.stages.map((stage) => stage.id === "completed" ? { ...stage, count: 18 } : stage),
      vitals: { ...emptyPipeline.vitals, weeklyExchanges: populatedPipeline.vitals.weeklyExchanges },
    },
  },
  { id: "unavailable", label: "Unavailable", pipeline: null },
];

export function PipelineStagesSpecimen() {
  return <div className="lw"><PipelineStages stages={populatedPipeline.stages.map((stage) => ({ ...stage, href: "#pipeline-stage-chart" }))} /></div>;
}

export function PipelineExchangeTrendSpecimen() {
  return <PipelineExchangeTrend values={populatedPipeline.vitals.weeklyExchanges} />;
}

export function FullPipelineSpecimen() {
  const [label, setLabel] = useState("Populated");
  const selected = previewStates.find((state) => state.label === label) ?? previewStates[0];
  return (
    <div className="space-y-3">
      <StatePicker label="Pipeline state" options={previewStates.map((state) => state.label)} value={label} onChange={setLabel} />
      <ReplayPreview><div className="lw"><PipelineBand p={selected.pipeline && { ...selected.pipeline, stages: selected.pipeline.stages.map((stage) => ({ ...stage, href: "#hub-card-pipeline" })) }} /></div></ReplayPreview>
    </div>
  );
}

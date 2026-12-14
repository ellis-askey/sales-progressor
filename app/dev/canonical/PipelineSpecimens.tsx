"use client";

import { useState } from "react";
import { PipelineBand, PipelineExchangeTrend, PipelineStages } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { ExchangePaceRuler, PipelineLoading } from "@/app/dev/components/align/hub/lower/PipelinePerformance";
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
  { id: "zero-count", label: "Zero-count stage", pipeline: {
    ...populatedPipeline, stages: populatedPipeline.stages.map((stage) => stage.id === "ready" ? { ...stage, count: 0, note: null } : stage),
  } },
  { id: "faster", label: "Faster exchange pace", pipeline: { ...populatedPipeline, vitals: { ...populatedPipeline.vitals, medianDaysToExchange: 21, within12WeekPct: 89 } } },
  { id: "slower", label: "Beyond 12 weeks", pipeline: { ...populatedPipeline, vitals: { ...populatedPipeline.vitals, medianDaysToExchange: 115, within12WeekPct: 32 } } },
  { id: "zero-activity", label: "No follow-up or upcoming activity", pipeline: { ...populatedPipeline, vitals: { ...populatedPipeline.vitals, needAttention: 0, exchangingSoon: 0, weeklyExchanges: Array(8).fill(0), upcoming: { exchanging: 0, completing: 0, closingValue: "£0", closingUnpriced: 0 } } } },
  { id: "unpriced", label: "Closing value unavailable", pipeline: { ...populatedPipeline, vitals: { ...populatedPipeline.vitals, upcoming: { exchanging: 2, completing: 1, closingValue: null, closingUnpriced: 3 } } } },
  { id: "loading", label: "Loading", pipeline: null },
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

export function ExchangePaceRulerSpecimen() {
  const [label, setLabel] = useState("Within 12 weeks");
  return <div style={{ maxWidth: 400 }}>
    <StatePicker label="Ruler state" options={["Within 12 weeks", "Beyond 12 weeks", "Unavailable"]} value={label} onChange={setLabel} />
    <ExchangePaceRuler days={label === "Within 12 weeks" ? 51 : label === "Beyond 12 weeks" ? 115 : null} />
  </div>;
}

export function FullPipelineSpecimen() {
  const [label, setLabel] = useState("Populated");
  const [width, setWidth] = useState("Available width");
  const [updated, setUpdated] = useState(false);
  const selected = previewStates.find((state) => state.label === label) ?? previewStates[0];
  const pipeline = selected.pipeline && {
    ...selected.pipeline,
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
      <ReplayPreview><div className="lw" style={width === "Compact width" ? { maxWidth: 400 } : undefined}>{selected.id === "loading" ? <PipelineLoading /> : <PipelineBand p={pipeline} onRetry={selected.id === "unavailable" ? () => setLabel("Populated") : undefined} />}</div></ReplayPreview>
    </div>
  );
}

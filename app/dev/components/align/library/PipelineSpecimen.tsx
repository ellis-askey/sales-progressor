"use client";

import { useState } from "react";
import { DISPLAY_STAGES, type DisplayStageKey } from "@/lib/milestones/display-stages";
import { PipelinePropertyCard, PipelineStageCollection, PipelineStageOverview, type PipelineRow } from "@/components/transactions/PipelineBoard";

const file: PipelineRow = {
  id: "example-fern", propertyAddress: "17 Fern Lane, Exampleton, EX1 3AA", status: "active",
  expectedExchangeDate: new Date("2026-12-17T12:00:00Z"), createdAt: new Date("2026-10-01T12:00:00Z"),
  purchasePrice: 28500000, feePence: 185000, tenure: "freehold",
  agentUser: { id: "example-agent", name: "Jamie Patel" }, assignedUser: null,
  agency: { id: "example-agency", name: "Fern & Co" },
};

const stages = DISPLAY_STAGES.map(({ key, name }) => ({
  key, name, files: key === "enquiries" ? [file] : [],
  feeTotal: key === "enquiries" ? file.feePence ?? 0 : 0, atRisk: 0,
}));

export function PipelineSpecimen({ kind }: { kind: "overview" | "stage" | "property" | "empty" }) {
  const [selected, select] = useState<DisplayStageKey>("enquiries");
  const stage = stages.find((item) => item.key === (kind === "empty" ? "completion" : "enquiries"))!;
  return <div className="fg-pipeline fg-workspace-content" style={{ display: "block" }}>
    {kind === "overview" ? <PipelineStageOverview stages={stages} selected={selected} onSelect={select} />
      : kind === "stage" || kind === "empty" ? <PipelineStageCollection stage={stage} basePath="/dev/components/align" showAgency />
      : <PipelinePropertyCard file={file} basePath="/dev/components/align" showAgency />}
  </div>;
}

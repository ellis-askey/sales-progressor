"use client";

import { useState } from "react";
import { buildForecast, ForecastChart, ForecastMonthOutlook, ForecastPropertyCollection, ForecastSummary } from "@/components/transactions/ForecastView";
import type { PipelineRow } from "@/components/transactions/PipelineBoard";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";

const rows: PipelineRow[] = Array.from({ length: 11 }, (_, index) => ({
  id: `sample-forecast-${index}`,
  propertyAddress: `${index + 1} Fern Lane, Exampleton, EX1 3AA`,
  status: "active",
  createdAt: new Date(2026, 9, 4),
  expectedExchangeDate: index < 10 ? new Date(2026, index < 7 ? 11 : 12, 8 + index) : null,
  boardStage: index % 3 ? "contracts" : "searches",
  assignedUser: index % 2 ? { id: "sample-progressor", name: "Jamie Patel" } : null,
  feePence: 230525 + index * 120000,
}));

const buckets = buildForecast(rows, 2026, 12);

export function ForecastSpecimen({ kind }: { kind: "summary" | "chart" | "outlook" | "properties" | "empty" }) {
  const [selected, select] = useState(buckets[0].key);
  const [mode, setMode] = useState<"fees" | "files">("fees");
  const [horizon, setHorizon] = useState<"monthly" | "cumulative">("monthly");
  return <div className="fg-forecast fg-workspace-content">
    {kind === "summary" && <ForecastSummary buckets={buckets} withoutPrediction={1} outsideHorizon={0} />}
    {kind === "chart" && <section className="fg-surface fg-forecast-visual">
      <div className="fg-forecast-controls">
        <GlassTabs futureGlass value={mode} onValueChange={setMode} aria-label="Forecast basis" options={[{ value: "fees", label: "Fees" }, { value: "files", label: "Files" }]} />
        <GlassTabs futureGlass value={horizon} onValueChange={setHorizon} aria-label="Forecast period display" options={[{ value: "monthly", label: "Monthly" }, { value: "cumulative", label: "Cumulative" }]} />
      </div>
      <ForecastChart buckets={buckets} mode={mode} horizon={horizon} selected={selected} onSelect={select} target={null} />
    </section>}
    {kind === "outlook" && <ForecastMonthOutlook buckets={buckets} selected={selected} onSelect={select} target={3000000} />}
    {(kind === "properties" || kind === "empty") && <ForecastPropertyCollection bucket={buckets[kind === "empty" ? 3 : 0]} basePath="/dev/components/align" />}
  </div>;
}

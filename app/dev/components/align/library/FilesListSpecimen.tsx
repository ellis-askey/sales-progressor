"use client";

import { useState } from "react";
import { FilterMenu } from "@/components/transactions/FilterMenu";
import { FilesStatStrip } from "@/components/transactions/FilesStatStrip";
import { TransactionTable } from "@/components/transactions/TransactionTable";
import { TransactionListWithSearch } from "@/components/transactions/TransactionListWithSearch";
import type { PipelineRow } from "@/components/transactions/PipelineBoard";
import type { FilterKey } from "@/components/transactions/segments";

const active: PipelineRow[] = [
  { id: "sample-fern", propertyAddress: "17 Fern Lane, Exampleton, EX1 3AA", status: "active", boardStage: "enquiries", expectedExchangeDate: new Date("2026-12-17T12:00:00Z"), createdAt: new Date("2026-10-01T12:00:00Z"), feePence: 182500,
    health: { escalatedTasks: 2, pendingOverdueTasks: 3, onTrack: "off_track", daysStuckOnMilestone: 32,
      lastActivityAt: new Date("2026-11-18T12:00:00Z"), nextActionLabel: null, nextMilestoneLabel: null },
    assignedUser: { id: "sample-progressor", name: "Jamie Patel" }, agentUser: { id: "sample-agent", name: "Casey Shah" }, agency: { id: "sample-agency", name: "Fern & Co" } },
  { id: "sample-willow", propertyAddress: "24 Willow Close, Exampleton, EX2 4AA", status: "active", boardStage: "searches", expectedExchangeDate: null, createdAt: new Date("2026-11-01T12:00:00Z"), feePence: 125000, assignedUser: null },
];
const rows: PipelineRow[] = [
  ...active,
  { ...active[0], id: "sample-elm", propertyAddress: "9 Elm Road, Exampleton, EX3 5AA", status: "completed", health: undefined, boardStage: undefined, expectedExchangeDate: null, completionDate: new Date("2026-12-02T12:00:00Z"), purchasePrice: 285000 },
  { ...active[1], id: "sample-ash", propertyAddress: "4 Ash Drive, Exampleton, EX4 6AA", status: "on_hold", boardStage: undefined },
  { ...active[1], id: "sample-birch", propertyAddress: "2 Birch Lane, Exampleton, EX5 7AA", status: "withdrawn", boardStage: undefined },
];

export function FilesListSpecimen({ kind }: { kind: "summary" | "table" | "collection" | "filters" }) {
  const [selected, setSelected] = useState(new Set<FilterKey>());
  const basePath = "/dev/components/align";
  const toggle = (key: FilterKey) => setSelected((previous) => {
    const next = new Set(previous);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const filters = <FilterMenu futureGlass selected={selected} onToggle={toggle} onClear={() => setSelected(new Set())}
    sections={[{ title: "Needs attention", items: [{ key: "risk", label: "At risk" }, { key: "stalled", label: "Stalled" }] },
      { title: "Agency", items: [{ key: "agency:example", label: "Fern & Co Residential Sales and Progression" }] }]}
    counts={{ risk: 3, stalled: 12, "agency:example": 21 }} />;
  return <div className="fg-files fg-workspace-content">
    {kind === "filters" ? filters : kind === "summary" ? <FilesStatStrip futureGlass active={active} goneQuietIds={new Set(["sample-willow"])} monthKey="2026-12" basePath={basePath}
      selected={selected} onToggle={(key) => setSelected((previous) => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
      })} />
      : kind === "table" ? <TransactionTable futureGlass transactions={rows} basePath={basePath} showAgencyColumn />
      : <TransactionListWithSearch futureGlass transactions={rows} basePath={basePath} showAgencyColumn />}
  </div>;
}

export { rows as filesFixtureRows };

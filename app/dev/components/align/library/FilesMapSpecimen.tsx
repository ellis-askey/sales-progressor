"use client";

import { useState } from "react";
import { groupByOutcode, toMapFile } from "@/lib/services/map-data";
import { MapAreaDetail, MapAreaRanking, MapLegend, MapPortfolioSummary, MapPropertyInspection } from "@/components/transactions/map/MapView";
import type { PipelineRow } from "@/components/transactions/PipelineBoard";

const rows: PipelineRow[] = [
  { id: "map-example-one", propertyAddress: "5 Fern Lane, Exampleton, EX1 3AA", createdAt: new Date(2026, 9, 12), status: "completed", expectedExchangeDate: null, purchasePrice: 32400000, feePence: 325000, assignedUser: { id: "example-progressor", name: "Jamie Patel" } },
  { id: "map-example-two", propertyAddress: "9 Willow Close, Exampleton, EX2 4AA", createdAt: new Date(2026, 9, 18), status: "active", boardStage: "enquiries", expectedExchangeDate: null, purchasePrice: 42700000, feePence: 425000, assignedUser: null },
];
const patches = groupByOutcode(rows.map((row) => toMapFile({ ...row, feePence: row.feePence ?? 0 })));
const basePath = "/dev/components/align";

export function FilesMapSpecimen({ kind }: { kind: "overview" | "legend" | "ranking" | "area" | "property" }) {
  const [district, setDistrict] = useState(patches[0].outcode);
  const [property, setProperty] = useState<string>();
  return <div className="fg-map fg-workspace-content">
    {kind === "overview" && <MapPortfolioSummary sales={2} areas={2} completed={1} value={75100000} unmapped={1} />}
    {kind === "legend" && <MapLegend mode="heat" shade="sales" unavailable />}
    {kind === "ranking" && <MapAreaRanking patches={patches} selected={district} onSelect={setDistrict} />}
    {kind === "area" && <MapAreaDetail patch={patches[0]} rows={rows} totalSales={2} basePath={basePath} onInspect={setProperty}
      completed={1} months={12} marketComparable marketLoading={false} registered={120} />}
    {(kind === "property" || property) && <MapPropertyInspection row={rows[0]} basePath={basePath} />}
  </div>;
}

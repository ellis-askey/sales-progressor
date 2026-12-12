"use client";

import { useState } from "react";
import { AnalyticsActivity, AnalyticsComparison, AnalyticsMetrics, AnalyticsPanel, AnalyticsRisk, AnalyticsSolicitors } from "@/components/analytics/FutureGlassAnalytics";
import { MissingFeesList } from "@/components/analytics/MissingFeesList";
import { StatePicker } from "./HubCardSpecimens";

export function AnalyticsMetricsSpecimen() {
  const [state, setState] = useState("Populated");
  return <div className="fg-analytics fg-analytics-stack">
    <StatePicker label="Metric state" value={state} onChange={setState} options={["Populated", "Zero", "Unavailable"]} />
    <AnalyticsPanel title="Sales performance" context="Sales submitted in the selected reporting window.">
      <AnalyticsMetrics items={[{ label: "Submitted", value: state === "Populated" ? 16 : state === "Zero" ? 0 : null }]} />
    </AnalyticsPanel>
  </div>;
}

export function AnalyticsComparisonSpecimen() {
  const [state, setState] = useState("Mixed counts");
  return <div className="fg-analytics fg-analytics-stack">
    <StatePicker label="Comparison state" value={state} onChange={setState} options={["Mixed counts", "All zero"]} />
    <AnalyticsPanel title="Progress of submitted sales">
      <AnalyticsComparison items={[{ label: "Submitted", value: state === "Mixed counts" ? 12 : 0 },
        { label: "Exchanged", value: state === "Mixed counts" ? 5 : 0 }, { label: "Completed", value: 0 }]} />
    </AnalyticsPanel>
  </div>;
}

export function AnalyticsActivitySpecimen() {
  const [state, setState] = useState("Populated");
  const count = state === "Populated" ? 12 : 0;
  return <div className="fg-analytics fg-analytics-stack">
    <StatePicker label="Activity state" value={state} onChange={setState} options={["Populated", "Zero activity"]} />
    <AnalyticsActivity volumeTitle="Monthly submissions" volume={[{ label: "Oct", count }, { label: "Nov", count: 0 }]}
      history={[{ month: "Oct", created: count, exchanged: count / 2 }, { month: "Nov", created: 0, exchanged: 0 }]} />
  </div>;
}

export function AnalyticsSolicitorsSpecimen() {
  const [state, setState] = useState("Multiple firms");
  const firms = Array.from({ length: state === "Empty" ? 0 : state === "Small sample" ? 1 : 8 }, (_, index) => ({
    firmId: `fixture-firm-${index}`, firmName: `Example Solicitors ${index + 1}`, exchangeCount: index + 1, avgDaysToExchange: 65 + index * 7,
  }));
  return <div className="fg-analytics fg-analytics-stack">
    <StatePicker label="Solicitor performance state" value={state} onChange={setState} options={["Multiple firms", "Small sample", "Empty"]} />
    <AnalyticsSolicitors firms={firms} />
  </div>;
}


export function AnalyticsRiskSpecimen() {
  const [state, setState] = useState("Populated");
  const [destination, setDestination] = useState("");
  const populated = state === "Populated";
  return <div className="fg-analytics fg-analytics-stack">
    <StatePicker label="Risk overview state" value={state} onChange={setState} options={["Populated", "All clear", "Unavailable"]} />
    <AnalyticsRisk onPreviewNavigate={setDestination} onRetry={() => setState("Populated")} data={state === "Unavailable" ? null : {
      overdueChases: { count: populated ? 2 : 0, transactionIds: populated ? ["one", "two"] : [] },
      stalled: { count: populated ? 1 : 0, transactionIds: populated ? ["two"] : [] },
      missingEventDate: { count: 0, transactionIds: [] },
    }} />
    {destination && <p role="status">Preview destination for {destination.toLowerCase()}.</p>}
  </div>;
}

export function AnalyticsMissingFeesSpecimen() {
  const [state, setState] = useState("Editable");
  const [message, setMessage] = useState("");
  return <div className="fg-analytics fg-analytics-stack">
    <StatePicker label="Missing fee state" value={state} onChange={setState} options={["Editable", "Read only", "Many files", "No missing fees", "Save fails"]} />
    <AnalyticsPanel title="Files missing a fee">
      <MissingFeesList key={state} futureGlass canEdit={state !== "Read only"} txBasePath=""
        files={Array.from({ length: state === "No missing fees" ? 0 : state === "Many files" ? 8 : 1 }, (_, index) => ({
          id: `fee-fixture-${index}`, propertyAddress: `${index + 4} Example Lane`, ownerLine: "Casey Morgan", awaitingAssignment: false,
        }))}
        preview={{ save: async () => {
          if (state === "Save fails") throw new Error("Simulated failure");
          setMessage("Fixture fee saved.");
        }, openFile: () => setMessage("Fixture file selected.") }} />
      {message && <p role="status">{message}</p>}
    </AnalyticsPanel>
  </div>;
}

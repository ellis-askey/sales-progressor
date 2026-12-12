"use client";

import { useState, type ComponentProps } from "react";
import { AutomationCompositionSpecimen, type AutomationScenario } from "@/app/dev/components/align/library/AutomationSpecimen";
import { AutomationDestinationTabs, ConfiguredChaseRuns } from "@/components/automated-emails/FutureGlassAutomation";
import { AutomationChecklistFilters } from "@/app/agent/automated-emails/AutomatedEmailsListView";
import { SearchField } from "@/components/ui/SearchField";
import { StatePicker } from "./HubCardSpecimens";

type CardKind = ComponentProps<typeof AutomationCompositionSpecimen>["kind"];
const basic = ["Completed", "Empty", "Loading", "Unavailable"] as const;
const collections = ["Completed", "Many", "Filtered", "Empty", "Loading", "Unavailable"] as const;

function AutomationCard({ kind, label, options = basic }: {
  kind: CardKind; label: string; options?: readonly AutomationScenario[];
}) {
  const [state, setState] = useState<AutomationScenario>(options[0]);
  return <div className="space-y-3">
    <StatePicker label={label} options={options} value={state} onChange={value => setState(value as AutomationScenario)} />
    <AutomationCompositionSpecimen key={state} kind={kind} scenario={state} />
  </div>;
}

export function AutomationTabsExample() {
  const [tab, setTab] = useState<ComponentProps<typeof AutomationDestinationTabs>["tab"]>("outbox");
  const [showBySale, setShowBySale] = useState(true);
  return <div className="space-y-3">
    <StatePicker label="Automated emails audience" value={showBySale ? "By sale available" : "By sale unavailable"}
      options={["By sale available", "By sale unavailable"]}
      onChange={value => { const available = value === "By sale available"; setShowBySale(available); if (!available && tab === "sale") setTab("outbox"); }} />
    <div className="fgae-destinations"><AutomationDestinationTabs tab={tab} showBySale={showBySale} onTab={setTab} /></div>
  </div>;
}

export function AutomationSearchExample() {
  const [query, setQuery] = useState("");
  return <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search emails" placeholder="Search address, recipient or subject" />;
}

export function AutomationFilterExample() {
  const [cats, setCats] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  return <div className="fgae-workspace"><div className="flex flex-wrap gap-2" data-fg-form="">
    <AutomationChecklistFilters futureGlass cats={cats} roles={roles} statuses={statuses}
      onCategory={setCats} onRole={setRoles} onStatus={setStatuses} />
  </div></div>;
}

export function AutomationRunsExample() {
  return <div className="fgae-workspace"><ConfiguredChaseRuns configuredChases={[
    { label: "Client chase", at: "2026-12-14T10:00:00Z" },
    { label: "Solicitor chase", at: "2026-12-14T14:00:00Z" },
  ]} /></div>;
}

export function AutomationRowSpecimen() { return <AutomationCard kind="auto-email-row" label="Email row state" options={["Completed", "Before run", "Paused", "Delivered", "Deferred", "Bounced", "Blocked", "Errored", "Undated"]} />; }
export function AutomationInspectionSpecimen() { return <AutomationCompositionSpecimen kind="auto-email-drawer" />; }
export function AutomationStatusCard() { return <AutomationCard kind="auto-email-status" label="Automation status state" options={["Completed", "Before run", "Started", "Failed", "Paused", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationUpcomingCard() { return <AutomationCard kind="auto-email-schedule-summary" label="Upcoming automation state" options={["Completed", "Paused", "Partial", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationAttentionCard() { return <AutomationCard kind="auto-email-attention" label="Attention card state" />; }
export function AutomationBySaleCard() { return <AutomationCard kind="auto-email-sales" label="By sale state" options={["Completed", "Paused", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationDispatchCard() { return <AutomationCard kind="auto-email-dispatches" label="Dispatch state" options={collections} />; }
export function AutomationEstimatesCard() { return <AutomationCard kind="auto-email-estimates" label="Chase estimates state" options={["Completed", "Paused", "Many", "Filtered", "Partial", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationPastCard() { return <AutomationCard kind="auto-email-past" label="Past scheduled time state" options={collections} />; }
export function AutomationUndatedCard() { return <AutomationCard kind="auto-email-undated" label="Undated pending state" options={collections} />; }
export function AutomationSentTodayCard() { return <AutomationCard kind="auto-email-sent-today" label="Sent today state" options={collections} />; }
export function AutomationHistoryCard() { return <AutomationCard kind="auto-email-history" label="History state" options={["Completed", "Delivered", "Many", "Filtered", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationProblemsCard() { return <AutomationCard kind="auto-email-problems" label="Issues state" />; }
export function AutomationDeliveryCard() { return <AutomationCard kind="auto-email-delivery-problems" label="Delivery problems state" options={["Bounced", "Blocked", "Deferred", "Errored", "Many", "Filtered", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationActivityCard() { return <AutomationCard kind="auto-email-activity" label="Email activity state" />; }
export function AutomationCoverageSpecimen() { return <AutomationCard kind="auto-email-coverage" label="Automation coverage state" />; }
export function AutomationFilesCard() { return <AutomationCard kind="auto-email-files" label="Files state" options={["Completed", "Paused", "Empty", "Loading", "Unavailable"]} />; }
export function AutomationPerformanceCard() { return <AutomationCard kind="auto-email-performance" label="Chase performance state" />; }
export function AutomationHealthCard() { return <AutomationCard kind="auto-email-health" label="Email health state" />; }

"use client";

import { useState, type ComponentProps, type MouseEvent } from "react";
import { FilesAddressSearch, FilesStatusTabs, TransactionListWithSearch } from "@/components/transactions/TransactionListWithSearch";
import { FilesViewTabs } from "@/components/transactions/FilesWorkspace";
import { FilesStatStrip } from "@/components/transactions/FilesStatStrip";
import { FilterMenu, type FilterSection } from "@/components/transactions/FilterMenu";
import { riskLevelForRow } from "@/components/transactions/TransactionRowView";
import type { FilterKey } from "@/components/transactions/segments";
import { ErrorState, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { filesFixtureRows } from "@/app/dev/components/align/library/FilesListSpecimen";
import { StatePicker } from "./HubCardSpecimens";

const fixturePath = "/dev/canonical";
const statusCounts = { all: 89, active: 35, on_hold: 3, completed: 41, withdrawn: 10 };
const filterSections: FilterSection[] = [{
  title: "Needs attention",
  items: [{ key: "risk", label: "At risk" }, { key: "quiet", label: "Gone quiet" }],
}];

export function FilesSearchExample() {
  const [value, onChange] = useState("");
  return <FilesAddressSearch value={value} onChange={onChange} />;
}

export function FilesTabsExample() {
  const [view, onView] = useState<ComponentProps<typeof FilesViewTabs>["view"]>("list");
  const [status, onStatus] = useState<ComponentProps<typeof FilesStatusTabs>["status"]>("active");
  return <div className="fg-files space-y-3">
    <FilesViewTabs view={view} onView={onView} />
    {view === "list" && <FilesStatusTabs status={status} statusCounts={statusCounts} onStatus={onStatus} />}
  </div>;
}

function preventFixtureLink(event: MouseEvent) {
  if ((event.target as Element).closest("a[href]")) event.preventDefault();
}

const summaryStates = ["Populated", "Risk selected", "Quiet selected", "Empty", "Loading", "Unavailable"] as const;

export function FilesPortfolioCardSpecimen() {
  const [state, setState] = useState<string>(summaryStates[0]);
  return <div className="space-y-3">
    <StatePicker label="Files portfolio summary states" options={summaryStates} value={state} onChange={setState} />
    <div key={state} className="fg-files" onClickCapture={preventFixtureLink}>
      {state === "Loading" ? <div className="fg-surface" aria-busy="true"><RowSkeleton rows={2} /></div>
        : state === "Unavailable" ? <div className="fg-surface"><ErrorState onRetry={() => setState("Populated")} /></div>
        : <Summary state={state} />}
    </div>
  </div>;
}

function Summary({ state }: { state: string }) {
  const [selected, setSelected] = useState<Set<FilterKey>>(() => new Set(state === "Risk selected" ? ["risk"] : state === "Quiet selected" ? ["quiet"] : []));
  const [monthSelected, setMonthSelected] = useState(false);
  return <div onClickCapture={event => {
    if ((event.target as Element).closest("a[href]")) setMonthSelected(true);
  }}>
    <FilesStatStrip futureGlass active={state === "Empty" ? [] : filesFixtureRows.filter(row => row.status === "active")}
      goneQuietIds={new Set(["sample-willow"])} monthKey="2026-12" basePath={fixturePath} selected={selected}
      onToggle={key => setSelected(previous => toggle(previous, key))} />
    {monthSelected && <p role="status" className="text-xs">December exchange filter selected for the fixture.</p>}
  </div>;
}

function toggle(previous: Set<FilterKey>, key: FilterKey) {
  const next = new Set(previous);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

const tableStates = ["All", "Active", "On hold", "Completed", "Withdrawn", "All files", "My files", "Many files", "Compact", "Empty", "Loading", "Unavailable"] as const;
const statusByState = { Active: "active", "On hold": "on_hold", Completed: "completed", Withdrawn: "withdrawn" } as const;

export function FilesTableCardSpecimen() {
  const [state, setState] = useState<string>(tableStates[0]);
  return <div className="space-y-3">
    <StatePicker label="Files table states" options={tableStates} value={state} onChange={setState} />
    {state === "Loading" ? <div className="fg-surface" aria-busy="true"><RowSkeleton rows={5} /></div>
      : state === "Unavailable" ? <div className="fg-surface"><ErrorState onRetry={() => setState("All")} /></div>
      : <FilesCollection key={state} state={state} />}
  </div>;
}

function FilesCollection({ state }: { state: string }) {
  const [selected, setSelected] = useState(new Set<FilterKey>());
  const rows = state === "Empty" ? [] : state === "My files"
    ? filesFixtureRows.filter(row => row.agentUser?.id === "sample-agent")
    : state === "Many files" ? Array.from({ length: 30 }, (_, index) => {
      const row = filesFixtureRows[index % filesFixtureRows.length];
      return { ...row, id: row.id + "-" + index };
    }) : filesFixtureRows;
  const matchRisk = (row: typeof rows[number]) => riskLevelForRow(row) === "high";
  const matchQuiet = (row: typeof rows[number]) => row.id.startsWith("sample-willow");
  const scoped = selected.size ? rows.filter(row => (selected.has("risk") && matchRisk(row)) || (selected.has("quiet") && matchQuiet(row))) : rows;
  return <div className="fg-files fg-workspace-content" style={{ maxWidth: state === "Compact" ? 390 : undefined }}
    onClickCapture={preventFixtureLink}>
    <TransactionListWithSearch futureGlass specimen transactions={scoped} basePath={fixturePath} showAgencyColumn={state !== "My files"}
      initialStatus={statusByState[state as keyof typeof statusByState] ?? "all"}
      hasFilters={selected.size > 0}
      filterControl={<FilterMenu futureGlass sections={filterSections} selected={selected}
        counts={{ risk: rows.filter(matchRisk).length, quiet: rows.filter(matchQuiet).length }}
        onToggle={key => setSelected(previous => toggle(previous, key))} onClear={() => setSelected(new Set())} />} />
  </div>;
}

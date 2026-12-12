"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { CommsActivityFeed, type UpdateRow } from "@/components/comms/CommsActivityFeed";
import {
  UpdateEvent, UpdatesDayDisclosure, UpdatesGroupingTabs, UpdatesLoading,
  UpdatesProgressionDrawer, UpdatesPropertyCard,
} from "@/components/comms/UpdatesWorkspace";
import { SearchField } from "@/components/ui/SearchField";
import { updatesFixtureDays } from "@/app/dev/components/align/library/UpdatesSpecimen";
import { StatePicker } from "./HubCardSpecimens";

const reference = Date.parse("2026-12-09T12:00:00Z");
const [willow, park] = updatesFixtureDays[0].txGroups;
const types = [
  { label: "Milestones", kind: "milestone" }, { label: "Price changes", kind: "price" },
  { label: "Notes", kind: "note" }, { label: "Replies", kind: "reply" },
  { label: "Documents", kind: "document" }, { label: "Alerts", kind: "notification" },
] satisfies { label: string; kind: UpdateRow["kind"] }[];
const events = [...willow.updates, ...park.updates];

function keepFixtureNavigation(event: MouseEvent) {
  const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
  if (link?.getAttribute("href")?.startsWith("/agent/transactions/sample-")) event.preventDefault();
}

function UpdateSurface({ children }: { children: ReactNode }) {
  return <div className="upd-shell !pb-0" data-appearance="futureglass" onClickCapture={keepFixtureNavigation}>{children}</div>;
}

export function UpdatesSearchExample() {
  const [query, setQuery] = useState("");
  return <SearchField futureGlass value={query} onChange={setQuery} ariaLabel="Search updates by address" placeholder="Search by address" />;
}

export function UpdatesGroupingExample() {
  const [mode, setMode] = useState<"chronology" | "property">("chronology");
  return <UpdatesGroupingTabs mode={mode} setMode={setMode} />;
}

export function UpdatesFilterExample() {
  const [layout, setLayout] = useState("Filter rail");
  return <div className="space-y-3">
    <StatePicker label="Updates filter layout" options={["Filter rail", "Compact popover"]} value={layout} onChange={setLayout} />
    <CommsActivityFeed key={layout} appearance="futureglass" days={updatesFixtureDays} reference={reference}
      preview previewFilterPanel={layout === "Filter rail" ? "rail" : "compact"} />
  </div>;
}

export function UpdatesDateDisclosureSpecimen() {
  const [open, setOpen] = useState(true);
  const reduced = !!useReducedMotion();
  return <UpdateSurface>
    <UpdatesDayDisclosure label="Yesterday" count={1} open={open} reduced={reduced} onToggle={() => setOpen(previous => !previous)}>
      <div className="upd-groups" inert={!open || undefined}><UpdatesEvent kind="note" yesterday /></div>
    </UpdatesDayDisclosure>
  </UpdateSurface>;
}

function UpdatesEvent({ kind, yesterday = false }: { kind: UpdateRow["kind"]; yesterday?: boolean }) {
  const reduced = !!useReducedMotion();
  const event = yesterday ? updatesFixtureDays[1].txGroups[0].updates[0] : events.find(row => row.kind === kind);
  if (!event) return null;
  return <ol className="upd-timeline">
    <UpdateEvent event={event} transactionId={willow.transactionId} reduced={reduced} entranceDelay={0} groupDocumentAction={false} />
  </ol>;
}

export function UpdatesEventSpecimen() {
  const [state, setState] = useState(types[0].label);
  return <div className="space-y-3">
    <StatePicker label="Update event type" options={types.map(item => item.label)} value={state} onChange={setState} />
    <UpdateSurface><UpdatesEvent kind={types.find(item => item.label === state)?.kind ?? "milestone"} /></UpdateSurface>
  </div>;
}

const cardStates = ["Mixed activity", "Single milestone", "Milestones", "Price changes", "Notes", "Replies", "Documents", "Alerts",
  "Progress details", "Unavailable progression", "Compact", "Empty feed", "Loading", "Feed unavailable"] as const;

export function UpdatesPropertyCardSpecimen() {
  const [state, setState] = useState<string>(cardStates[0]);
  return <div className="space-y-3">
    <StatePicker label="Property updates card states" options={cardStates} value={state} onChange={setState} />
    <div key={state} style={state === "Compact" ? { maxWidth: 390 } : undefined}>
      <UpdateSurface>
        {state === "Loading" ? <UpdatesLoading /> : state === "Empty feed" || state === "Feed unavailable"
          ? <CommsActivityFeed appearance="futureglass" preview days={[]} reference={reference}
              failed={state === "Feed unavailable"} previewRetry={() => setState("Mixed activity")} />
          : <PropertyCard state={state} />}
      </UpdateSurface>
    </div>
  </div>;
}

function PropertyCard({ state }: { state: string }) {
  const [open, setOpen] = useState(state === "Progress details" || state === "Unavailable progression");
  const [selectedLink, setSelectedLink] = useState("");
  const reduced = !!useReducedMotion();
  const type = types.find(item => item.label === state)?.kind;
  const property = type === "document" || type === "note" || type === "notification" ? park : willow;
  const rows = state === "Single milestone" ? willow.updates.slice(0, 1) : type ? property.updates.filter(item => item.kind === type)
    : property.updates;
  const tx = state === "Unavailable progression" ? { ...property, snapshot: null, expectedExchangeIso: null } : property;
  return <div onClickCapture={event => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (link?.getAttribute("href")?.startsWith("/agent/transactions/sample-")) setSelectedLink(link.textContent?.trim() ?? "");
  }}>
    <UpdatesPropertyCard tx={tx} events={rows} selected={open} reduced={reduced} open
      change={{ duration: reduced ? 0 : 0.15 }} onSelect={() => setOpen(true)} />
    <UpdatesProgressionDrawer open={open} drawerProperty={tx} reduced={reduced} reference={reference}
      onClose={() => setOpen(false)} onAfterClose={() => {}} />
    {selectedLink && <p className="text-xs" role="status">{selectedLink} selected for this fixture.</p>}
  </div>;
}

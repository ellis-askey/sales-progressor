"use client";

import { useState } from "react";
import { Button } from "@/components/arc/button/button";
import { HubChecksPipelineLayout, HubOperationalSection, ORDER, TITLES, type Queue, type QueueHandler, type Item, type Availability } from "@/components/hub/HubOperationalSection";
import { OperationalWorkspace } from "@/app/dev/components/align/hub/OperationalWorkspace";
import { PipelineBand } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_POPULATED } from "@/app/dev/components/align/hub/lower/fixtures";
import { DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";
import { WEATHER_BY_ID } from "@/app/dev/components/align/hub/weather-fixtures";
import { StatePicker } from "./HubCardSpecimens";

type Viewer = "TSP team" | "Self-managed agency" | "External progressor" | "Limited access fixture" | "No categories fixture";
const simulate = (fail: boolean): QueueHandler => async () => fail ? { ok: false } : { ok: true };

const STATES = ["Populated", "Empty", "Many items", "Collapsed", "Expanded", "Loading", "Unavailable", "Action fails"] as const;
const ADDRESSES = [
  ["14 Maple Court", "Pinner, HA5 3QP"], ["8 Harbour View", "Maldon, CM9 5HA"],
  ["Rose Cottage", "Dedham, CO7 6AD"], ["The Old Granary", "Coggeshall, CO6 1AA"],
];
export const CHECK_FILES = ADDRESSES.map(([label],i)=>({ id:String(i),label }));
const EMAILS = ["Signed fixtures and fittings form", "Updated draft contract pack", "Search results", "Revised memorandum of sale"];

export function fixtureRows(queue: Queue, length: number, viewer: Viewer = "TSP team"): Item[] {
  return Array.from({ length }, (_, index) => {
    const [address, location] = ADDRESSES[index % ADDRESSES.length];
    const title = index < ADDRESSES.length ? address : `${index + 1} Station Road`;
    const photo = ["a", "b", "", "c"][index];
    const identity = { fileDetails:"Active sale\nProgressor · Ellis", photoUrl: photo ? "/dev/workspace-lab/house-"+photo+".jpg" : null, id: queue + "-" + index, title, secondary: location };
    switch (queue) {
      case "searches": return {...identity,reason:"Search results outstanding",timing:"Ordered 15 Nov",duration:(29+index)+" days waiting",timingTone:"warning"};
      case "risk": return { ...identity, reason: "", duration: `${16 + index} days without progress`, timing: "Ready to exchange since 24 Nov" };
      case "mortgage": return {
        ...identity, reason: index % 2 ? "Seller’s onward mortgage offer" : "Buyer’s mortgage offer",
        timing: index % 3 === 2 || index % 2 ? "Estimated expiry 22 Dec" : "Expires 18 Dec",
        exchange: index % 3 === 1 ? "Exchange date unknown" : "Expected exchange 23 Dec",
        duration: index % 3 === 2 || index % 2 ? "11 days to estimate" : "7 days left", timingTone: index % 2 ? "muted" : "warning",
        conflict: index % 3 === 2 ? "potential" : index % 2 ? undefined : "confirmed",
      };
      case "filing": return {
        ...identity, title: EMAILS[index % EMAILS.length], secondary: "From Alex Morgan, solicitor",
        reason: index % 3 === 2 ? "No suggested file" : `Suggested file: ${title}`, timing: "Received today at 09:14",
        filing: { ids: [`email-${index}`], preview: "Please find the documents attached for the sale.",
          candidates: index % 3 === 2 ? [] : index % 3 === 1 ? [CHECK_FILES[1], CHECK_FILES[2]] : [{ id: String(index), label: title }] },
      };
      case "reviews": return {
        ...identity, reason: index % 2 ? "Check for the updated contract pack." : "Waiting for the seller’s onward purchase.",
        timing: index % 2 ? "Review due today" : "Hold review due 10 Dec", signal: index % 2 ? "Manual review" : "On hold", hold: index % 2 === 0,
      };
      case "quiet": {
        const contactGap = index % 3 === 1 && viewer !== "Self-managed agency";
        const neverOpened = index % 3 === 2 && viewer === "TSP team";
        return {
          ...identity,
          reason: neverOpened ? "No client has opened the portal." : contactGap ? "No recent contact has been recorded." : "Paulette was keeping up with the portal, then went quiet.",
          duration: neverOpened ? "35 days ago" : contactGap ? "21 days ago" : "17 days ago",
          timing: neverOpened ? "Portal set up 6 Nov" : contactGap ? "Last contact 20 Nov" : "Last opened 24 Nov",
        };
      }
    }
  });
}

function IndividualProposal({ queue }: { queue: Queue }) {
  const [state, setState] = useState<string>("Populated");
  const [retry, setRetry] = useState(false);

  const availability = state === "Loading" ? "loading" : state === "Unavailable" && !retry ? "unavailable" : "ready";
  return <>
    <StatePicker label={TITLES[queue] + " state"} options={STATES} value={state}
      onChange={(value) => { setState(value); setRetry(false); }} />
    <div className="hop-specimen">
      <HubOperationalSection files={CHECK_FILES} key={state} queues={[{ queue, availability, initiallyOpen:state !== "Collapsed",
        rows:fixtureRows(queue, state === "Empty" ? 0 : state === "Many items" ? 24 : 3) }]}
        simulateNavigation onAction={simulate(state === "Action fails")} onRetry={() => setRetry(true)} />
    </div>
  </>;
}

export function RiskOperationalSpecimen() { return <IndividualProposal queue="risk" />; }
export function MortgageOperationalSpecimen() { return <IndividualProposal queue="mortgage" />; }
export function FilingOperationalSpecimen() { return <IndividualProposal queue="filing" />; }
export function ReviewsOperationalSpecimen() { return <IndividualProposal queue="reviews" />; }
export function QuietOperationalSpecimen() { return <IndividualProposal queue="quiet" />; }

const SECTION_STATES = ["Mixed workload", "Mixed loading", "All clear", "Many items", "First row collapsed", "All populated", "Loading", "Partly unavailable", "Unavailable", "Action fails"] as const;
const VIEWERS: Viewer[] = ["TSP team", "Self-managed agency", "External progressor", "Limited access fixture", "No categories fixture"];

export function HubOperationalSectionSpecimen() {
  const [state, setState] = useState<string>("Mixed workload");
  const [viewer, setViewer] = useState<Viewer>("TSP team");
  const [recovered, setRecovered] = useState<Set<Queue>>(new Set());
  const [categoryCount, setCategoryCount] = useState("6");
  const allowed:Queue[] = viewer === "TSP team" ? ["risk","searches","mortgage","filing","reviews","quiet"] : viewer === "No categories fixture" ? []
    : viewer === "Limited access fixture" ? ORDER.filter((queue) => queue !== "filing" && queue !== "reviews") : ORDER;
  const queues = allowed.slice(0, Number(categoryCount));
  const total = (queue: Queue) => state === "All clear" ? 0 : state === "Many items" ? 24 : queue === "quiet" && state !== "All populated" ? 0 : 3;
  const availability = (queue: Queue): Availability => recovered.has(queue) ? "ready" : state === "Loading" || (state === "Mixed loading" && queue === "reviews") ? "loading"
    : state === "Unavailable" || ((state === "Partly unavailable" || state === "Mixed loading") && queue === "mortgage") ? "unavailable" : "ready";
  const firstPopulated = queues.find((queue) => availability(queue) === "ready" && total(queue) > 0);
  const [context, setContext] = useState(false);
  const [width, setWidth] = useState("Available width");
  const previewCallbacks = makeSimCallbacks({ mode: "succeed" });
  const anchor = "#hub-operational-section";
  const pipeline = LOWER_POPULATED.pipeline;
  return <>
    <div className="hop-controls">
      <StatePicker label="Operational section state" options={SECTION_STATES} value={state} onChange={(value) => { setState(value); setRecovered(new Set()); }} />
      <StatePicker label="Example viewer" options={VIEWERS} value={viewer} onChange={(value) => { setViewer(value as Viewer); setRecovered(new Set()); }} />
      <StatePicker label="Authorised category count" options={["1", "2", "3", "4", "5", "6"]} value={categoryCount}
        onChange={(value) => { setCategoryCount(value); setRecovered(new Set()); }} />
      <StatePicker label="Composition width" options={["Available width", "Narrow preview"]} value={width} onChange={setWidth} />
      <Button variant="ghost" size="sm" aria-pressed={context} onClick={() => setContext((value) => !value)}>Show Hub context</Button>
    </div>
    <div className="hop-context" style={{ maxWidth: width === "Narrow preview" ? 760 : undefined }}>
      {context && <div inert><OperationalWorkspace
        attention={REMINDERS.map((row) => ({ ...row, href: anchor }))}
        surveys={SURVEYS.map((row) => ({ ...row, href: anchor }))}
        enquiries={ENQUIRIES.map((row) => ({ ...row, href: anchor }))}
        diary={DIARY.map((row) => ({ ...row, href: anchor }))}
        weather={WEATHER_BY_ID.wet} dateISO="2026-12-10T12:00:00Z" cb={previewCallbacks} /></div>}
      <HubChecksPipelineLayout
        pipeline={pipeline && <div className="lw" inert><PipelineBand p={{ ...pipeline, stages: pipeline.stages.map((stage) => ({ ...stage, href: anchor })) }} /></div>}
        checks={
          <HubOperationalSection files={CHECK_FILES} simulateNavigation key={state + viewer + categoryCount}
            queues={queues.map((queue) => ({
              queue, availability: availability(queue), rows: fixtureRows(queue, total(queue), viewer),
              title: queue === "quiet" && viewer === "Self-managed agency" ? "Worth a nudge" : undefined,
              initiallyOpen: state === "All populated" || (state !== "First row collapsed" && queue === firstPopulated),
            }))}
            onAction={simulate(state === "Action fails")}
            onRetry={(queue) => setRecovered((current) => new Set([...current, queue]))}
          />
        }
      />
    </div>
  </>;
}

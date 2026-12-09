"use client";

import { formatFutureGlassMilestone } from "@/lib/future-glass-milestone-update";
import { useState } from "react";
import { CommsActivityFeed, type DayBucket, type TxGroup, type UpdateRow } from "@/components/comms/CommsActivityFeed";
import { UpdatesLoading } from "@/components/comms/UpdatesWorkspace";

const stamp = (hour: string, day = "09") => `2026-12-${day}T${hour}:00Z`;
const moment = new Date(stamp("12:00")).getTime();
const base = { who: "agent", side: null } as const;
function milestone(id: string, hour: string, input: Parameters<typeof formatFutureGlassMilestone>[0]): UpdateRow {
  const who = input.source === "automatic" || input.source === "broker" ? "agent" : input.source;
  return { ...base, id, atIso: stamp(hour), kind: "milestone", code: input.code, side: input.side,
    stageKey: null, sentence: input.milestoneName, byName: null, byImage: null, who,
    actorRole: input.source === "client" || input.source === "helper" ? input.side : input.source,
    presentation: formatFutureGlassMilestone(input) };
}

const willow: TxGroup = {
  transactionId: "sample-willow", transactionAddress: "17 Willow Road, Richmond, TW9 2AP", photoUrl: null,
  expectedExchangeIso: "2027-01-27T12:00:00Z", status: "active",
  snapshot: { percent: 62, stage: "Enquiries", nextAction: "Receive replies to outstanding enquiries" },
  updates: [
    milestone("sample-milestone", "11:42", { code: "PM14", side: "purchaser", source: "agent",
      actorName: "Morgan Avery", parties: ["James Smith", "Olivia Smith"], milestoneName: "Initial enquiries raised" }),
    milestone("sample-solicitor", "11:33", { code: "PM23", side: "purchaser", source: "solicitor",
      recordedFirm: "Northumberland Residential Conveyancing and Property Law Partnership",
      parties: ["James Smith", "Olivia Smith"], milestoneName: "Signed contract returned" }),
    milestone("sample-helper", "11:22", { code: "PM11", side: "purchaser", source: "helper",
      actorName: "Sam Patel", parties: ["James Smith", "Olivia Smith"], milestoneName: "Mortgage offer received" }),
    milestone("sample-automatic", "11:10", { code: "VM10", side: "vendor", source: "automatic",
      milestoneName: "Initial enquiries received" }),
    milestone("sample-client", "10:35", { code: "PM4", side: "purchaser", source: "client",
      actorName: "Olivia Smith", milestoneName: "Money on account paid" }),
    { ...base, id: "sample-price", atIso: stamp("10:07"), kind: "price", oldPrice: 45000000, newPrice: 44500000, byName: "Alex Morgan", actorRole: "director", reason: "The seller accepted the revised offer after discussing the survey." },
    { ...base, id: "sample-reply", atIso: stamp("08:53"), kind: "reply", who: "solicitor", content: "The managing agent has supplied the service charge accounts. We are reviewing the final pack and will confirm once the outstanding points are resolved." },
  ],
};
const park: TxGroup = {
  transactionId: "sample-park", transactionAddress: "Flat 4, 62 Park Road, Twickenham, TW1 3DP", photoUrl: null,
  expectedExchangeIso: null, status: "on_hold",
  snapshot: { percent: 29, stage: "Getting started", nextAction: "Confirm buyer’s solicitor details" },
  updates: [
    { ...base, id: "sample-alert", atIso: stamp("10:54"), kind: "notification", sentence: "The property has been placed on hold.", pill: "On hold" },
    { ...base, id: "sample-note", atIso: stamp("09:36"), kind: "note", who: "client", side: "vendor", actorRole: "vendor", byName: "Jamie Patel", byImage: null, content: "Please wait until Friday before arranging the valuation. I’ll confirm when the keys are available." },
    { ...base, id: "sample-doc", atIso: stamp("08:05"), kind: "document", filename: "Management information pack.pdf", mimeType: "application/pdf", docUrl: null, byName: "Taylor Sutton" },
    { ...base, id: "sample-second-doc", atIso: stamp("08:03"), kind: "document", filename: "Leasehold accounts.pdf", mimeType: "application/pdf", docUrl: null, byName: "Taylor Sutton" },
    { ...base, id: "sample-photo", atIso: stamp("08:00"), kind: "document", filename: "Property exterior and access photograph.jpg", mimeType: "image/jpeg", docUrl: "/dev/workspace-lab/house-a.jpg", byName: "Taylor Sutton" },
  ],
};
const earlier: UpdateRow = { ...base, id: "sample-older", atIso: stamp("16:02", "08"), kind: "note", byName: "Alex Morgan", byImage: null, content: "The buyer received the updated memorandum of sale." };
const feed: DayBucket[] = [
  { id: "2026-12-09", label: "Today", txGroups: [willow, park], defaultOpen: true },
  { id: "2026-12-08", label: "Yesterday", txGroups: [{ ...willow, updates: [earlier] }], defaultOpen: true },
];
const large: DayBucket[] = [{ ...feed[0], txGroups: [willow, park].map(tx => ({
  ...tx, updates: Array.from({ length: 45 }, (_, index) => ({ ...tx.updates[index % tx.updates.length], id: tx.transactionId + "-" + index })),
})) }, feed[1]];

export function UpdatesSpecimen({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const [scenario, setScenario] = useState("portfolio");
  const [width, setWidth] = useState("none");
  const days = scenario === "large" ? large : scenario === "agency" ? [{ ...feed[0], txGroups: [willow] }, feed[1]] : scenario === "portfolio" || scenario === "partial" ? feed : [];
  return <div className="agent-shell-root fgsh-root" data-theme="custom" data-appearance="futureglass" style={{ minHeight: 0 }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingBlock: 12 }}>
      <label>Updates scenario <select className="agent-input" value={scenario} onChange={event => setScenario(event.target.value)}>
        <option value="portfolio">Progression portfolio</option><option value="agency">Agency portfolio</option><option value="large">Large activity feed</option>
        <option value="empty">Empty activity</option><option value="loading">Loading</option><option value="error">Feed error</option><option value="partial">Partial property details</option>
      </select></label>
      <label>Updates width <select className="agent-input" value={width} onChange={event => setWidth(event.target.value)}>
        <option value="none">Available width</option><option value="390px">Compact</option><option value="1050px">Standard</option><option value="1440px">Wide</option>
      </select></label>
    </div>
    <div style={{ maxWidth: width }}>
      {scenario === "loading" ? <UpdatesLoading /> : <CommsActivityFeed key={scenario} days={days} appearance="futureglass" reference={moment} failed={scenario === "error"} partial={scenario === "partial"} preview previewReducedMotion={reducedMotion} />}
    </div>
  </div>;
}

export { feed as updatesFixtureDays };

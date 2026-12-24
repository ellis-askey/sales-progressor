"use client";

import { WorkCards } from "./WorkCards";
import { useState } from "react";
import { CaretDown, ArrowCounterClockwise, Sun, MoonStars, ListChecks } from "@phosphor-icons/react";
import { HubOperationalSection, ORDER, type Item } from "@/components/hub/HubOperationalSection";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";

const homes = [
  ["14 Maple Court", "Pinner, HA5 3QP", "a"],
  ["8 Harbour View", "Maldon, CM9 5HA", "b"],
  ["Rose Cottage", "Dedham, CO7 6AD", ""],
  ["The Old Granary", "Coggeshall, CO6 1AA", "c"],
  ["5 Weavers Lane", "Braintree, CM7 1AA", "d"],
  ["27 Kingfisher Road", "Witham, CM8 2AA", "e"],
];
type Entry = {
  group: number; home: number; status: string; detail: string; note: string;
  subject?: string; sender?: string; hold?: boolean; urgent?: boolean;
};
const examples: Entry[] = [
  { group: 0, home: 0, status: "18 days stalled", detail: "Ready to exchange since 24 Nov", note: "Both sides are ready. The buyer’s solicitor is still waiting for a proposed exchange date.", urgent: true },
  { group: 0, home: 1, status: "17 days stalled", detail: "Enquiries outstanding since 25 Nov", note: "The seller’s solicitor has yet to reply to the final two enquiries." },
  { group: 0, home: 2, status: "16 days stalled", detail: "Waiting for searches since 26 Nov", note: "The local authority search is outstanding. All other searches are back." },
  { group: 1, home: 3, status: "6 days left", detail: "Buyer’s offer expires before exchange", note: "Offer expires 18 Dec · Expected exchange 23 Dec. Check whether the lender has agreed an extension.", urgent: true },
  { group: 1, home: 4, status: "10 days left", detail: "Seller’s onward mortgage offer", note: "Expires 22 Dec. No exchange date has been recorded." },
  { group: 1, home: 1, status: "Est. 12 days left", detail: "Buyer’s mortgage offer", note: "Estimated expiry 24 Dec · Expected exchange 20 Dec. Check the exact date with the broker." },
  { group: 2, home: 0, status: "09:14", subject: "Signed fixtures and fittings form", sender: "Alex Morgan · Oakfield Law", detail: "Please find the signed fixtures and fittings form attached for 14 Maple Court.", note: "" },
  { group: 2, home: 1, status: "08:32", subject: "Revised draft contract pack", sender: "Jo Patel · Bishop & Co", detail: "We have updated the contract pack for 8 Harbour View. Please refer to the attached copy.", note: "" },
  { group: 2, home: -1, status: "Yesterday", subject: "Search results", sender: "Sam Green · Curwens", detail: "The search results are now available. Please let us know if you require a further copy.", note: "" },
  { group: 3, home: 5, status: "2 days overdue", detail: "Review the hold", note: "The seller was waiting for an onward purchase. Check whether they’re ready to proceed.", hold: true, urgent: true },
  { group: 3, home: 2, status: "Due today", detail: "Updated contract pack", note: "Check the draft contract includes the amended title plan." },
  { group: 3, home: 3, status: "Due today", detail: "Review the chain", note: "Confirm whether the top of the chain has found a property." },
  { group: 4, home: 4, status: "21 days quiet", detail: "No recent contact recorded", note: "Last contact on 21 Nov. The buyer was waiting for an update from their broker." },
  { group: 4, home: 1, status: "17 days quiet", detail: "Portal activity has stopped", note: "Paulette last opened the portal on 25 Nov after checking in regularly." },
];
const states = ["Populated", "Many items", "Last check", "First use", "All clear", "Loading", "Unavailable"];

const files = homes.map(([label], i) => ({ id:String(i), label }));
function Checks({ scenario }: { scenario: string }) {
  const [failed, setFailed] = useState(scenario === "Unavailable");
  const entries = scenario === "Many items" ? Array.from({length: 14}, (_, i) => ({
    ...examples[i%3], home:i%homes.length, status:(28-i)+" days stalled",
  })) : examples.slice(0, scenario === "Last check" ? 1 : ["First use", "All clear"].includes(scenario) ? 0 : examples.length);
  return <HubOperationalSection simulateNavigation files={files} onRetry={() => setFailed(false)}
    onAction={async () => ({ok:true})} queues={ORDER.map((queue, group) => ({
      queue, availability:failed ? "unavailable" : scenario === "Loading" ? "loading" : "ready",
      rows:entries.filter(e => e.group === group).map((e,i): Item => {
        const home = homes[e.home];
        return { id:String(i), title:scenario==="Many items" && i>=homes.length ? (i+1)+" Station Road" : e.subject ?? home[0], secondary:e.sender ?? home[1],
          timing:e.status, reason:e.detail, note:e.note, urgent:e.urgent, hold:e.hold,
          fileDetails:home ? "Active sale\n"+(e.home%2?"Buyer’s solicitor · Alex Morgan":"Seller’s solicitor · Jo Patel") : undefined,
          photoUrl:home?.[2] ? "/dev/workspace-lab/house-"+home[2]+".jpg" : null,
          filing:e.subject ? {ids:[String(i)], preview:e.detail, candidates:home ? [files[e.home]] : []} : undefined };
      }),
    }))} />;
}

export default function ChecksPreview(){
  const [dark,setDark]=useState(false);
  const [scenario,setScenario]=useState(states[0]);
  const [viewer,setViewer]=useState("Progressor");
  const [width,setWidth]=useState("Wide");
  const [version,reset]=useState(0);
  return <main className="agent-shell-root oc-page" data-theme={dark?"dark":"custom"} data-appearance="futureglass">
    <div className="oc-stage" data-size={width}>
      <div className="oc-bar">
        <span><ListChecks size={18}/>Hub preview</span>
        <div className="oc-tools">
          <span className="oc-choice"><select aria-label="Sample workload" value={viewer} onChange={e=>setViewer(e.target.value)}>{["Progressor","Agent"].map(v=><option key={v}>{v}</option>)}</select><CaretDown size={12}/></span>
          <span className="oc-choice"><select aria-label="Preview width" value={width} onChange={e=>setWidth(e.target.value)}>{["Wide","Medium","Compact","320px"].map(w=><option key={w}>{w}</option>)}</select><CaretDown size={12}/></span>
          <span className="oc-choice"><select aria-label="Preview state" value={scenario} onChange={e=>setScenario(e.target.value)}>{states.map(s=><option key={s}>{s}</option>)}</select><CaretDown size={12}/></span>
          <button title="Reset preview" aria-label="Reset preview" onClick={()=>reset(version+1)}><ArrowCounterClockwise/></button>
          <button aria-label={dark?"Light mode":"Dark mode"} title={dark?"Light mode":"Dark mode"} onClick={()=>setDark(!dark)}>{dark?<Sun/>:<MoonStars/>}</button>
        </div>
      </div>
      <ShellFeedbackProvider key={scenario+viewer+version}>
        <div className="oc-preview-pill"><ShellFeedbackIsland/></div>
        <Checks scenario={scenario}/>
        <WorkCards scenario={scenario} homes={homes} agent={viewer==="Agent"}/>
      </ShellFeedbackProvider>
      <p className="oc-caption">Sample files only · Actions reset when you reload</p>
    </div>
  </main>;
}

'use client';

import { useEffect, useState } from "react";
import { ReviewsSection } from "@/components/agent/ReviewsSection";
import type { ReviewItem } from "@/lib/services/reviews";
import { FutureGlassTodo, TodoLoading } from "@/components/todos/FutureGlassTodo";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import type { ManualTaskWithRelations } from "@/lib/services/manual-tasks";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";

const files = [
  { id: "fixture-house", propertyAddress: "17 Willow Road, Richmond" },
  { id: "fixture-flat", propertyAddress: "Flat 4, 62 Park Road, Twickenham" },
  { id: "fixture-terrace", propertyAddress: "28 Hampton Terrace, Teddington" },
];
const linked = (index: number) => ({
  transactionId: files[index].id,
  transaction: { propertyAddress: files[index].propertyAddress, photoStoragePath: null },
});
function due(offset: number) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}
function task(id: string, title: string, offset: number | null, overrides: Partial<ManualTaskWithRelations> = {}): ManualTaskWithRelations {
  return {
    id, title, notes: null, status: "open", dueDate: offset === null ? null : due(offset), createdAt: due(-12),
    isAgentRequest: false, isInternalSelfAssigned: false, isReview: false, isPossible: false,
    transactionId: null, transaction: null, createdBy: { id: "viewer", name: "Alex Morgan" }, assignedTo: null,
    progressorNote: null, progressorNoteAt: null, ...overrides,
  };
}
const tasks = [
  task("survey", "Review the survey before speaking to the buyer", -2, { transactionId: files[0].id, transaction: { propertyAddress: files[0].propertyAddress, photoStoragePath: null }, notes: "Check the roof recommendation and agree the next step.", progressorNote: "The surveyor has confirmed the recommendation.", progressorNoteAt: due(-1), assignedTo: { id: "viewer", name: "Alex Morgan" }, isInternalSelfAssigned: true }),
  task("call", "Confirm the proposed exchange date", -1, { isAgentRequest: true }),
  task("prep", "Prepare for the morning pipeline review", 0),
  task("team", "Send the agency its weekly progress summary", 3, { isInternalSelfAssigned: true, assignedTo: { id: "sam", name: "Sam Okafor", role: "sales_progressor" } }),
  task("inbox", "Put together the checklist for the next agency onboarding", null),
  task("done", "Follow up on the buyer’s mortgage offer", -3, { status: "done", completedAt: due(0) }),
  task("pack", "Confirm the managing agent has supplied the leasehold pack", -3, { ...linked(1), notes: "Ask for the complete pack and record the date received." }),
  task("reply", "Call the seller with a chain update", 0, { ...linked(2), isAgentRequest: true, createdBy: { id: "agent", name: "Jamie Patel" } }),
  task("keys", "Agree Friday’s key handover arrangements", 0, linked(0)),
  task("terms", "Check the solicitor’s proposed completion arrangements", 1, linked(1)),
  task("search", "Review the local authority search", 3, linked(2)),
  task("followup", "Ask the agent for the revised sales memorandum", 7, linked(0)),
  task("meeting", "Prepare questions for the next agency meeting", null),
  task("inbox-team", "Draft the team’s updated handover checklist", null, { isInternalSelfAssigned: true, assignedTo: { id: "sam", name: "Sam Okafor", role: "sales_progressor" } }),
  task("energy", "Log the updated energy certificate", -5, { ...linked(2), status: "done", completedAt: due(-3) }),
  task("memo", "Send the revised sale memorandum to the buyer’s solicitor", -4, { ...linked(1), status: "done", completedAt: due(-4), isAgentRequest: true }),
];

const reviewFixtures: ReviewItem[] = [
  { kind: "manual", key: "review-manual", id: "review-manual", transactionId: files[1].id, address: files[1].propertyAddress,
    photoStoragePath: null, title: "Check whether the leasehold replies have arrived", notes: "The solicitor expects the outstanding replies this week.", reviewDate: due(0), status: "open" },
  { kind: "hold", key: "review-hold", transactionId: files[2].id, address: files[2].propertyAddress,
    photoStoragePath: null, reviewDate: due(3), reason: "Waiting for the chain to reform", origin: "chain_wait", startedAt: due(-5), placedByName: "Sam Okafor" },
];

export function TodoReviewsSpecimen({ empty = false, completed = false }: { empty?: boolean; completed?: boolean }) {
  return <ShellFeedbackProvider>
    <ReviewsSection futureGlass preview attachableFiles={files} initialItems={empty || completed ? [] : reviewFixtures} initialDone={completed ? reviewFixtures.flatMap(item => item.kind === "manual" ? [{ ...item, status: "done" as const }] : []) : []} />
  </ShellFeedbackProvider>;
}

export function TodoSpecimen({ standalone = false }: { standalone?: boolean }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (!standalone) return;
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", dark ? "dark" : "sunset");
    return () => { if (previous) root.setAttribute("data-theme", previous); else root.removeAttribute("data-theme"); };
  }, [dark, standalone]);
  const [scenario, setScenario] = useState("progression");
  const [width, setWidth] = useState("available");
  const firstLook = scenario === "first";
  const empty = firstLook || scenario === "empty";
  const fixture = empty ? [] : scenario === "completed-day" ? tasks.filter(item => item.id === "done") : scenario === "one" ? tasks.slice(0, 1) : scenario === "five" ? tasks.slice(0, 5) : scenario === "large" ? Array.from({ length: 121 }, (_, index) =>
    task(String(index), "Review outstanding file details and check the next recorded milestone " + (index + 1), index % 5 === 0 ? 2 : 0, { notes: index % 8 === 0 ? "Check the latest messages and documents. Confirm what each party still needs before agreeing a realistic date for the next milestone." : null })) :
    scenario === "agency" ? tasks.filter(item => !item.isInternalSelfAssigned) : tasks;
  return <ShellFeedbackProvider>
    <div className="agent-shell-root fgsh-root" data-theme="custom" data-appearance="futureglass" style={standalone ? { minHeight: "100vh", background: dark ? "#151517" : "#eef0f3" } : undefined}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: 12, position: "relative" }}>
        <select className="agent-input" aria-label="Preview scenario" value={scenario} onChange={event => setScenario(event.target.value)}>
          <option value="progression">Progression business</option><option value="agency">Estate agency</option>
          <option value="first">First look</option><option value="empty">Empty collections</option><option value="loading">Loading workspace</option><option value="completed-day">Scheduled work complete</option><option value="one">One task</option><option value="five">Five tasks</option><option value="large">Large collection</option><option value="failure">Failed save</option>
        </select>
        <select className="agent-input" aria-label="Preview content width" value={width} onChange={event => setWidth(event.target.value)}>
          <option value="available">Available width</option>
          <option value="390px">Compact · 390px</option>
          <option value="1050px">Standard · 1050px</option>
          <option value="1440px">Wide · 1440px</option>
        </select>
        {standalone && <button className="hw-quiet" onClick={() => setDark(!dark)}>{dark ? "Light preview" : "Dark preview"}</button>}
        <ShellFeedbackIsland />
      </div>
      <div style={{ maxWidth: width === "available" ? undefined : width }}>
      {scenario === "loading" ? <TodoLoading /> : <FutureGlassTodo key={scenario} tasks={fixture} files={files} viewerId="viewer" firstUse={firstLook} internal={!firstLook && scenario !== "agency"} canRequest={firstLook || scenario === "agency"} preview previewAssignees={[
          { id: "viewer", name: "Alex Morgan", image: null, role: firstLook || scenario === "agency" ? "director" : "sales_progressor" },
          { id: "sam", name: "Sam Okafor", image: null, role: "sales_progressor" },
        ]} failPreview={scenario === "failure"} reviewCount={empty ? 0 : 1}
        reviews={<ReviewsSection key={scenario} futureGlass preview attachableFiles={files} initialItems={empty ? [] : reviewFixtures} initialDone={[]} />} />}
      </div>
    </div>
  </ShellFeedbackProvider>;
}

export { tasks as todoFixtureTasks };

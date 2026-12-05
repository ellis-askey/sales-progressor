// /dev harness — preview of the agent "See a preview" affordance for the weekly
// brief (critique 2026-11-25). Server-builds a representative sample email with
// the real buildWeeklyBrief, then hands the HTML to the client demo. Sample data
// only — not wired to production; the live version builds from the signed-in
// user's own pipeline.

import { buildWeeklyBrief } from "@/lib/emails/weekly-brief";
import { WeeklyBriefPreviewDemo } from "./Demo";

export const dynamic = "force-dynamic";

// A fictional pipeline that exercises every file state: needs-attention, a
// softly-handled outsourced file (on track), a slow one, and exchange-approaching,
// plus a "+N more" tail. Addresses are invented for the harness.
const SAMPLE = buildWeeklyBrief({
  firstName: "Alex",
  weekOf: "Monday 1 December",
  activeSales: 9,
  milestonesThisWeek: 6,
  needsAttention: 2,
  files: [
    { address: "14 Maple Avenue, Berkhamsted", url: "#", state: "attention", stageLabel: "Enquiries with the buyer's solicitor", completed: 11, total: 27, reason: "No reply to two chases on the outstanding enquiries." },
    { address: "3 Canal Wharf, Apsley", url: "#", state: "exchange", stageLabel: "Both sides ready to exchange", completed: 24, total: 27 },
    { address: "87 Shootersway, Berkhamsted", url: "#", state: "ontrack", stageLabel: "Searches ordered", completed: 9, total: 27 },
    { address: "2 Gossoms End", url: "#", state: "slow", stageLabel: "Awaiting the management pack", completed: 7, total: 29, reason: "Management pack requested three weeks ago; we've chased the freeholder." },
  ],
  moreCount: 5,
  pipelineUrl: "#",
  unsubscribeUrl: "#",
});

export default function WeeklyBriefPreviewDevPage() {
  return <WeeklyBriefPreviewDemo html={SAMPLE.html} subject={SAMPLE.subject} />;
}

import { LOWER_EMPTY, LOWER_POPULATED } from "@/app/dev/components/align/hub/lower/fixtures";
import type { ActivityGlyph, ActivityView, PipelineView, PipelineVitals } from "@/app/dev/components/align/hub/lower/types";
import { homes, places, photo } from "./hub-chain-fixtures";

const groups: Record<string, PipelineVitals["initialGroup"]> = {
  "Exchanging soon": "soon", "Exchanges in 7 days": "exchanging",
  "Completions in 7 days": "completing", "Exchange value this month": "closing",
  "Many properties": "soon", "No photos": "soon", "Missing prices": "closing",
};
export const pipelineStates = ["Populated", ...Object.keys(groups), "No upcoming dates", "No previews", "Zero-count stage", "Completed only", "Empty", "Loading", "Error"];
export const activityStates = ["Populated", "One update", "Short", "Many items", "New activity", "Initials only", "Automated", "No actor", "Long text", "Empty", "Loading", "Error"];

export function samplePipeline(state: string, admin: boolean): PipelineView | null {
  if (state === "Error") return null;
  if (state === "Empty") return LOWER_EMPTY.pipeline;
  const base = LOWER_POPULATED.pipeline!;
  if (state === "Completed only") return {
    stages: base.stages.map(stage => stage.id === "completed" ? stage : { ...stage, count: 0, note: null }),
    vitals: { ...LOWER_EMPTY.pipeline!.vitals, upcoming: { exchanging: 0, completing: 0, closingCount: 0, closingValue: "£0", closingUnpriced: 0 } },
  };
  const stages = state === "Zero-count stage" ? base.stages.map(stage =>
    stage.id === "ready" ? { ...stage, count: 0, note: null } : stage.id === "enquiries" ? { ...stage, count: stage.count + 5 } : stage
  ) : base.stages;
  const offsets = state === "No upcoming dates" ? [] : state === "Many properties"
    ? [1, 4, 9, 10, 12, 13, 15, 16, 18, 19, 21, 23] : [1, 4, 9, 18, 21, 23];
  const file = (offset: number, i: number) => ({
    id: "tx-" + (i + 1), address: (homes[i] ?? (i + 10) + " Station Road") + ", " + places[i % homes.length],
    photoUrl: state === "No photos" ? null : photo(i % homes.length),
    date: new Date(Date.UTC(2026, 11, 14 + offset, 12)).toISOString(),
  });
  const soon = offsets.map(file);
  const exchanging = soon.filter((_, i) => offsets[i] <= 7);
  const closing = soon.filter((_, i) => offsets[i] <= 17);
  const completing = soon.length ? [file(3, 12)] : [];
  const closingValue = !closing.length || state === "Missing prices" ? null : closing.length > 3 ? "£2.4m" : "£525k";
  return { stages, vitals: {
    ...base.vitals, initialGroup: groups[state], exchangingSoon: soon.length,
    pipelineValueSub: admin ? base.vitals.pipelineValueSub : closingValue ? closingValue + " expected to exchange this month" : null,
    upcoming: { exchanging: exchanging.length, completing: completing.length, closingValue,
      closingCount: closing.length, closingUnpriced: closingValue ? 2 : closing.length,
      previews: state === "No previews" ? undefined : { soon, exchanging, completing, closing } },
  } };
}

const events: [ActivityGlyph, string][] = [
  ["milestone", "Searches received"], ["whatsapp", "Update sent to the buyer"],
  ["email", "Chased the seller’s solicitor"], ["call", "Call with the seller"],
  ["sms", "Reminder sent to the buyer"], ["milestone", "Mortgage offer received"],
];
export function sampleActivity(state: string, image: string | null): ActivityView | null {
  if (state === "Error") return null;
  const count = state === "Empty" ? 0 : state === "One update" ? 1 : state === "Short" ? 3 : state === "Many items" ? 12 : 6;
  return { items: Array.from({ length: count }, (_, n) => {
    const fresh = state === "New activity" && !n;
    const i = state === "New activity" ? n - 1 : n;
    const j = fresh ? 5 : i % events.length;
    const automated = state === "Automated" || (state !== "No actor" && j === 4);
    const [glyph, description] = events[automated ? 4 : j];
    const hours = fresh ? 0 : [2, 5, 24, 27, 33, 48][j] + (i >= 6 ? 72 : 0);
    return {
      id: "event-" + i, glyph, automated, href: "#hub-card-activity",
      description: state === "Long text" && !n ? "Sent the amended memorandum of sale to the buyer’s solicitor" : description,
      context: state === "Long text" && !n ? "Apartment 14, The Old Coach House, Royal Leamington Spa" : homes[j] + ", " + places[j].split(",")[0],
      actor: automated || state === "No actor" || j === 3 ? null : j % 2
        ? { name: "Jo Patel", role: "negotiator", image: null }
        : { name: "Alex Morgan", role: "sales_progressor", image: state === "Initials only" ? null : image },
      at: new Date(Date.UTC(2026, 11, 14, 12 - hours)).toISOString(),
      timeAgo: fresh ? "Now" : hours < 24 ? hours + "h" : Math.floor(hours / 24) + "d",
    };
  }) };
}

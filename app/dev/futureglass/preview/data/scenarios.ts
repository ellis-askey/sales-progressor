// scenarios.ts — the review scenarios (§16). Each is a pure transform over the
// base dataset, NOT a separate visual implementation: same shell, same pages,
// same components — only the simulated data and a couple of environment flags
// change. This is how we expose layout, density, scrolling and edge-case
// behaviour under realistic working conditions.

import { FILES, type PropertyFile } from "./fixtures";

export type ScenarioId =
  | "normal" | "busy" | "at_risk" | "new_agency" | "completion_heavy"
  | "loading" | "concurrent" | "long_content";

export type Scenario = {
  id: ScenarioId;
  label: string;
  blurb: string;
  files: PropertyFile[];
  flags: { loading?: boolean; autoConcurrent?: boolean };
};

const clone = (f: PropertyFile): PropertyFile => ({ ...f, health: { ...f.health, nextStep: { ...f.health.nextStep } } });

function withRisk(files: PropertyFile[]): PropertyFile[] {
  // push a realistic share of files into trouble
  return files.map((f, i) => {
    const c = clone(f);
    if (f.status !== "active") return c;
    if (i % 3 === 0) { c.health = { ...c.health, risk: "at_risk", onTrack: false, overdueTasks: 2, escalatedTasks: 1, pace: "slipping", nextStep: { text: "Overdue reply from the other side — escalate today", tone: "risk" } }; }
    else if (i % 4 === 0) { c.health = { ...c.health, risk: "gone_quiet", onTrack: false, overdueTasks: 1, pace: "stalled", nextStep: { text: "No contact for 10+ days — call directly", tone: "risk" } }; }
    return c;
  });
}

function completionHeavy(files: PropertyFile[]): PropertyFile[] {
  const DAY = 86400000;
  const anchor = Date.parse("2026-12-07T09:00:00.000Z");
  return files.map((f, i) => {
    const c = clone(f);
    if (f.status === "active" && i % 2 === 0) {
      c.stage = "exchange"; c.stageLabel = "Ready to exchange"; c.progress = 90;
      c.expectedExchange = new Date(anchor + ((i % 4) + 1) * DAY).toISOString().slice(0, 10);
      c.completionDate = new Date(anchor + ((i % 4) + 8) * DAY).toISOString().slice(0, 10);
      c.health = { ...c.health, risk: "none", onTrack: true, pace: "ahead", nextStep: { text: "Confirm completion funds and keys handover", tone: "ok" } };
    }
    return c;
  });
}

const LONG = "The Old Rectory, Fitzmaurice-Kellerman Lane, Little Chalfont-under-Lyne";
function longContent(files: PropertyFile[]): PropertyFile[] {
  return files.map((f, i) => {
    const c = clone(f);
    if (i === 0) {
      c.line1 = LONG; c.town = "Buckinghamshire"; c.postcode = "HP7 9ZZ"; c.pricePence = 2_750_000_00;
      c.vendors = [{ name: "Dr Alexandra Featherstonehaugh-Montgomery", isPrincipal: true }];
      c.purchasers = [{ name: "Mr & Mrs Christopher Wotherspoon-Davenport", isPrincipal: true }];
      c.health = { ...c.health, nextStep: { text: "Awaiting the freeholder's licence to assign and the deed of covenant before enquiries on the management pack can be concluded", tone: "warn" } };
    }
    return c;
  });
}

export function makeScenario(id: ScenarioId): Scenario {
  const base = FILES.map(clone);
  switch (id) {
    case "busy":
      return { id, label: "Busy agency", blurb: "A large pipeline, dense lists, multiple chains and heavy activity.", files: base, flags: {} };
    case "at_risk":
      return { id, label: "At-risk transactions", blurb: "Stalled sales, overdue replies, escalations and impending completions.", files: withRisk(base), flags: {} };
    case "new_agency":
      return { id, label: "New agency", blurb: "Empty states, initial setup and the first sale.", files: [], flags: {} };
    case "completion_heavy":
      return { id, label: "Completion-heavy day", blurb: "Multiple exchanges and completions needing contextual actions.", files: completionHeavy(base), flags: {} };
    case "loading":
      return { id, label: "Loading & recovery", blurb: "Initial loading, background refresh, a simulated failure and recovery.", files: base, flags: { loading: true } };
    case "concurrent":
      return { id, label: "Concurrent activity", blurb: "Several background operations and incoming messages at once.", files: base, flags: { autoConcurrent: true } };
    case "long_content":
      return { id, label: "Long & difficult content", blurb: "Very long addresses and names, large amounts, multi-line messages.", files: longContent(base), flags: {} };
    case "normal":
    default:
      // a healthy, calmer subset
      return { id: "normal", label: "Normal working day", blurb: "A healthy pipeline, routine reminders and ordinary messages.", files: base.filter((_, i) => i % 5 !== 0).slice(0, 16), flags: {} };
  }
}

export const SCENARIO_ORDER: ScenarioId[] = ["normal", "busy", "at_risk", "completion_heavy", "concurrent", "loading", "long_content", "new_agency"];

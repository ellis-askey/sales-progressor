// streams.ts — data DERIVED from the files: the reminder queue, the activity /
// communications feed, enquiries and documents. Generated deterministically so
// the preview is reproducible, then held (and mutated) in the preview store.
// Also the aggregate SELECTORS the Hub, Analytics and chains pages read.

import {
  FILES, AGENTS, TODAY, displayAddress,
  type PropertyFile, type Reminder, type ActivityItem, type Enquiry, type Doc, type ReminderState, type RiskLevel,
} from "./fixtures";

const DAY = 86400000;
const T0 = Date.parse(TODAY);
const iso = (d: number) => new Date(T0 + d * DAY).toISOString();

// ── Reminders ────────────────────────────────────────────────────────────────
// One or two reminders per active file, keyed off its current milestone + risk.
function stateFor(risk: RiskLevel, offsetDays: number): ReminderState {
  if (risk === "at_risk") return "escalated";
  if (risk === "gone_quiet") return "overdue";
  if (offsetDays <= 0) return "due_today";
  return "upcoming";
}

export function buildReminders(files: PropertyFile[]): Reminder[] {
  const out: Reminder[] = [];
  files.filter((f) => f.status === "active").forEach((f, i) => {
    const current = f.milestones.find((m) => m.state === "current") ?? f.milestones[0];
    const offset = f.health.risk === "at_risk" ? -3 : f.health.risk === "gone_quiet" ? -2 : (i % 4) - 1;
    const st = stateFor(f.health.risk, offset);
    out.push({
      id: `rem-${f.ref}-a`,
      fileId: f.id,
      name: current.name,
      milestoneCode: current.code,
      side: current.side,
      due: iso(offset),
      state: st,
      responsible: current.responsible ?? "solicitor",
      chased: f.health.risk === "at_risk" ? 2 : f.health.risk === "gone_quiet" ? 1 : 0,
      autopilot: f.health.risk === "none" && i % 3 === 0,
      snoozedUntil: null,
    });
    // a second, upcoming reminder for busier files
    if (i % 3 === 1) {
      const nxt = f.milestones.find((m) => m.state === "todo");
      if (nxt) out.push({
        id: `rem-${f.ref}-b`, fileId: f.id, name: nxt.name, milestoneCode: nxt.code, side: nxt.side,
        due: iso(3 + (i % 5)), state: "upcoming", responsible: nxt.responsible ?? "client", chased: 0, autopilot: false, snoozedUntil: null,
      });
    }
  });
  // one snoozed example
  if (out[4]) out[4] = { ...out[4], state: "upcoming", snoozedUntil: iso(2) };
  return out;
}

// ── Activity / communications feed ────────────────────────────────────────────
export function buildActivity(files: PropertyFile[]): ActivityItem[] {
  const out: ActivityItem[] = [];
  files.forEach((f, i) => {
    const done = f.milestones.filter((m) => m.state === "done");
    const last = done[done.length - 1];
    if (last) out.push({ id: `act-${f.ref}-m`, fileId: f.id, kind: "milestone", who: "system", side: last.side, title: `${last.name} completed`, at: iso(-(i % 6) - 1) });
    if (i % 2 === 0) out.push({ id: `act-${f.ref}-u`, fileId: f.id, kind: "update", who: "agent", side: "purchaser", title: "Update sent to buyer", body: "Confirmed searches are back and enquiries are with the seller's solicitor.", at: iso(-(i % 4)), visibleToClient: true });
    if (f.health.risk === "watch" || f.health.risk === "at_risk") out.push({ id: `act-${f.ref}-r`, fileId: f.id, kind: "reply", who: "solicitor", side: "vendor", title: `${f.solicitors.vendorFirm} replied`, body: "We expect to return enquiries by the end of the week.", at: iso(-(i % 3)), unread: f.health.risk === "at_risk" });
    if (i % 4 === 0) out.push({ id: `act-${f.ref}-n`, fileId: f.id, kind: "note", who: "agent", side: null, title: "Internal note", body: "Vendor keen to exchange before Christmas — keep the pressure on.", at: iso(-(i % 5) - 2) });
    if (i % 5 === 0) out.push({ id: `act-${f.ref}-a`, fileId: f.id, kind: "audit", who: "system", side: null, title: "Purchase price updated", body: `Set to ${new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(f.pricePence / 100)}`, at: iso(-(i % 7) - 3) });
  });
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export function buildEnquiries(files: PropertyFile[]): Enquiry[] {
  return files
    .filter((f) => f.status === "active" && (f.stage === "enquiries" || f.stage === "searches"))
    .slice(0, 6)
    .map((f, i) => ({ id: `enq-${f.ref}`, fileId: f.id, summary: `Enquiries on ${displayAddress(f)}`, raised: i % 3 !== 0, replied: i % 4 === 0, ageDays: 2 + i * 2 }));
}

export function buildDocs(files: PropertyFile[]): Doc[] {
  const kinds: { name: string; kind: string; side: Doc["side"] }[] = [
    { name: "Memorandum of sale.pdf", kind: "Memo", side: "shared" },
    { name: "Draft contract.pdf", kind: "Contract", side: "vendor" },
    { name: "Local search.pdf", kind: "Search", side: "purchaser" },
    { name: "Management pack.pdf", kind: "Pack", side: "vendor" },
  ];
  const out: Doc[] = [];
  files.forEach((f, i) => kinds.slice(0, (i % 4) + 1).forEach((k, j) => out.push({ id: `doc-${f.ref}-${j}`, fileId: f.id, name: k.name, kind: k.kind, side: k.side, at: iso(-(i + j)) })));
  return out;
}

// ── Aggregate selectors (Hub / Analytics) ─────────────────────────────────────
export type PipelineStats = {
  activeFiles: number;
  newThisMonth: number;
  exchangingThisWeek: number;
  completingThisMonth: number;
  pipelineValuePence: number;
  pipelineFeesPence: number;
};

export function pipelineStats(files: PropertyFile[]): PipelineStats {
  const active = files.filter((f) => f.status === "active");
  const T = Date.parse(TODAY);
  const within = (dstr: string | null | undefined, days: number) => !!dstr && Date.parse(dstr) - T <= days * DAY && Date.parse(dstr) >= T;
  return {
    activeFiles: active.length,
    newThisMonth: files.filter((f) => Date.parse(f.createdAt) > T - 30 * DAY).length,
    exchangingThisWeek: active.filter((f) => within(f.expectedExchange, 7)).length,
    completingThisMonth: active.filter((f) => within(f.completionDate, 31)).length,
    pipelineValuePence: active.reduce((s, f) => s + f.pricePence, 0),
    pipelineFeesPence: active.reduce((s, f) => s + f.feePence, 0),
  };
}

export const STAGE_ORDER = ["offer", "legals", "enquiries", "searches", "report", "exchange", "completion"] as const;
export function pipelineByStage(files: PropertyFile[]) {
  const active = files.filter((f) => f.status === "active");
  return STAGE_ORDER.map((stage) => ({ stage, count: active.filter((f) => f.stage === stage).length }));
}

export function riskBuckets(files: PropertyFile[]) {
  const active = files.filter((f) => f.status === "active");
  return {
    atRisk: active.filter((f) => f.health.risk === "at_risk"),
    goneQuiet: active.filter((f) => f.health.risk === "gone_quiet"),
    watch: active.filter((f) => f.health.risk === "watch"),
  };
}

export type AnalyticsSummary = {
  submitted: number; exchanged: number; completed: number;
  exchangeRate: number; completionRate: number;
  pipelineValuePence: number; valueExchangedPence: number;
  feePipelinePence: number; lockedFeesPence: number; avgFeePence: number;
  avgDaysToExchange: number;
  monthly: { label: string; created: number; exchanged: number }[];
  leaderboard: { agent: string; submitted: number; exchanged: number; conversion: number; lockedPence: number }[];
};

export function analyticsSummary(files: PropertyFile[]): AnalyticsSummary {
  const submitted = files.length;
  const exchangedFiles = files.filter((f) => f.exchangedAt || f.status === "completed");
  const completedFiles = files.filter((f) => f.status === "completed");
  const active = files.filter((f) => f.status === "active");
  const feeOf = (f: PropertyFile) => f.feePence;
  const lockedPence = exchangedFiles.reduce((s, f) => s + feeOf(f), 0);
  const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthly = months.map((label, i) => ({ label, created: 6 + ((i * 5) % 7), exchanged: 3 + ((i * 3) % 5) }));
  const leaderboard = AGENTS.filter((a) => a.role !== "progressor").map((a) => {
    const mine = files.filter((f) => f.assignedTo === a.id);
    const ex = mine.filter((f) => f.exchangedAt || f.status === "completed");
    return { agent: a.name, submitted: mine.length, exchanged: ex.length, conversion: mine.length ? Math.round((ex.length / mine.length) * 100) : 0, lockedPence: ex.reduce((s, f) => s + feeOf(f), 0) };
  });
  return {
    submitted, exchanged: exchangedFiles.length, completed: completedFiles.length,
    exchangeRate: submitted ? Math.round((exchangedFiles.length / submitted) * 100) : 0,
    completionRate: exchangedFiles.length ? Math.round((completedFiles.length / exchangedFiles.length) * 100) : 0,
    pipelineValuePence: active.reduce((s, f) => s + f.pricePence, 0),
    valueExchangedPence: exchangedFiles.reduce((s, f) => s + (f.soldForPence ?? f.pricePence), 0),
    feePipelinePence: active.reduce((s, f) => s + feeOf(f), 0),
    lockedFeesPence: lockedPence,
    avgFeePence: exchangedFiles.length ? Math.round(lockedPence / exchangedFiles.length) : 0,
    avgDaysToExchange: 84,
    monthly,
    leaderboard,
  };
}

// Convenience default streams for the default (busy) dataset.
export const REMINDERS = buildReminders(FILES);
export const ACTIVITY = buildActivity(FILES);
export const ENQUIRIES = buildEnquiries(FILES);
export const DOCS = buildDocs(FILES);

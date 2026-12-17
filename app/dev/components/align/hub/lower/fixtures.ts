// fixtures.ts — isolated data for the lower-workspace dev inspector. Same shape as the
// real adapter output; never hits a service. Deterministic.

import type { LowerWorkspaceData, PipelineStageView, Tone } from "./types";

const stage = (id: string, label: string, count: number, note: string | null = null, noteTone: Tone = "ok"): PipelineStageView => ({ id, label, count, note, noteTone, href: "/agent/transactions", sampleAddress: null, samplePhotoUrl: null, more: [] });

const sampleFiles = ["14 Maple Court, Pinner", "8 Harbour View, Maldon", "Rose Cottage, Dedham"].map((address, index) => ({
  id: "tx-" + (index + 1), address, date: "2026-12-" + (15 + index) + "T12:00:00Z",
}));

export const LOWER_POPULATED: LowerWorkspaceData = {
  pipeline: {
    stages: [
      stage("new", "Just in", 6, "2 quiet"),
      stage("onboarding", "Onboarding", 9, "3 awaiting pack"),
      stage("searches", "Searches", 7, "4 awaiting results"),
      stage("enquiries", "Enquiries", 11, "5 open"),
      stage("ready", "Ready", 5, "2 overdue", "warn"),
      stage("exchanging", "Exchanging", 4, "1 completing"),
      stage("completed", "Completed", 18),
    ],
    vitals: { activeFiles: 42, exchangingSoon: 6, needAttention: 3, pipelineValue: "£14.6m", pipelineValueSub: "£41,200 expected fees", medianDaysToExchange: 76, within12WeekPct: 68, weeklyExchanges: [2, 1, 3, 0, 4, 2, 5, 3], weeklyExchangesAsOf: "2026-12-14T12:00:00Z",
      upcoming: { exchanging: 2, completing: 1, closingValue: "£525k", closingUnpriced: 2, closingCount: 3,
        previews: { soon: sampleFiles, exchanging: sampleFiles.slice(0, 2), completing: sampleFiles.slice(2), closing: sampleFiles } },
      closingLinks: [
        { label: "2 exchanging this week", href: "/agent/transactions?filter=exchanging-this-week" },
        { label: "1 completing this week", href: "/agent/transactions?filter=completing-this-week" },
        { label: "£525k closing this month", href: "/agent/transactions?filter=closing-this-month" },
      ], comingUp: "2 exchanging · 1 completing this week" },
  },
  forecast: {
    weeks: [
      { label: "This wk", count: 3, isCurrent: true, feeLabel: "£4,200.50", compactFeeLabel: "£4.2k", files: [{ address: "12 Oak Lane", feeLabel: "£1,500.50" }] },
      { label: "+1w", count: 5, isCurrent: false, feeLabel: "£6,800", compactFeeLabel: "£6.8k", files: [{ address: "21 Birch Way", feeLabel: "£1,300" }] },
      { label: "+2w", count: 2, isCurrent: false, feeLabel: "£2,100", compactFeeLabel: "£2.1k", files: [] },
      { label: "+3w", count: 0, isCurrent: false, feeLabel: null, files: [] },
      { label: "+4w", count: 4, isCurrent: false, feeLabel: "£5,000", compactFeeLabel: "£5k", files: [] },
    ], forecastTotal: 14, busiest: "+1w", showFee: true,
  },
  wins: {
    stats: [
      { key: "ex", big: "7", count: 7, label: "exchanges this month", sub: "£3.1m exchanged", deltaPct: 17 },
      { key: "co", big: "4", count: 4, label: "completions this month", sub: "3 last month", deltaPct: null },
      { key: "st", big: "23", count: 23, label: "steps confirmed in the past 7 days", sub: "across 11 files", deltaPct: null },
      { key: "fa", big: "41d", count: null, label: "fastest exchange this month", sub: "Oak Lane", deltaPct: null },
    ], empty: false,
  },
  insight: { kind: "service-split", selfManaged: 28, outsourced: 14, feeSelfPence: 2_200_000, feeOutPence: 1_900_000, topAgencies: [{ name: "Meldone", count: 9 }, { name: "Akeman", count: 6 }], savedHours: 35 },
  activity: {
    items: [
      { id: "a1", glyph: "milestone", description: "Searches received", context: "12 Oak Lane, Bath", timeAgo: "2h", href: "/agent/transactions/x/milestones?activity=a1" },
      { id: "a2", glyph: "whatsapp", description: "Update sent to the buyer", context: "4 Mill Road, Bristol", timeAgo: "5h", href: "/agent/transactions/y/milestones?activity=a2" },
      { id: "a3", glyph: "email", description: "Chased the seller's solicitor", context: "9 Elm Street, Wells", timeAgo: "1d", href: "/agent/transactions/z/milestones?activity=a3" },
    ],
  },
};

// A plain-progressor view: no second insight card (single column), fees hidden.
export const LOWER_PROGRESSOR: LowerWorkspaceData = {
  ...LOWER_POPULATED,
  pipeline: LOWER_POPULATED.pipeline && { ...LOWER_POPULATED.pipeline, vitals: { ...LOWER_POPULATED.pipeline.vitals, pipelineValueSub: "£1.1m closing" } },
  forecast: LOWER_POPULATED.forecast && { ...LOWER_POPULATED.forecast, showFee: false, weeks: LOWER_POPULATED.forecast.weeks.map((w) => ({ ...w, feeLabel: null })) },
  insight: null,
};

export const LOWER_EMPTY: LowerWorkspaceData = {
  pipeline: { stages: LOWER_POPULATED.pipeline!.stages.map((s) => ({ ...s, count: 0, note: null })), vitals: { activeFiles: 0, exchangingSoon: 0, needAttention: 0, pipelineValue: "£0", pipelineValueSub: null, medianDaysToExchange: null, within12WeekPct: null, weeklyExchanges: [0, 0, 0, 0, 0, 0, 0, 0], comingUp: null } },
  forecast: { weeks: LOWER_POPULATED.forecast!.weeks.map((w) => ({ ...w, count: 0, feeLabel: null, files: [] })), forecastTotal: 0, busiest: null, showFee: true },
  wins: { stats: [], empty: true },
  insight: { kind: "service-split", selfManaged: 0, outsourced: 0, feeSelfPence: null, feeOutPence: null, topAgencies: null, savedHours: 0 },
  activity: { items: [] },
};

export const LOWER_STATES: { id: string; label: string; data: LowerWorkspaceData }[] = [
  { id: "populated", label: "Populated (admin)", data: LOWER_POPULATED },
  { id: "progressor", label: "Progressor (1-col)", data: LOWER_PROGRESSOR },
  { id: "empty", label: "Empty", data: LOWER_EMPTY },
];
export const LOWER_BY_ID = Object.fromEntries(LOWER_STATES.map((s) => [s.id, s.data])) as Record<string, LowerWorkspaceData>;

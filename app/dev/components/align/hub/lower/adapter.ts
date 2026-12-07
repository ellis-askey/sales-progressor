// lower/adapter.ts — PURE mappers from the real hub service results to the lower
// workspace presentation types. No business logic, no data fetching: it reshapes +
// formats what the services already computed, and preserves the exact role / fee
// visibility the current Hub applies (fees admin-only; forecast fee gated; service
// split vs clients vs neither). Fed by the server slot; the dev inspector feeds
// fixtures of the same shape.

import type {
  HubPipelineStages, WeekBucket, HubWins, RecentActivityItem,
} from "@/lib/services/hub";
import type { LowerWorkspaceData, PipelineStageView, Tone, WinStat, ActivityGlyph, InsightView } from "./types";
import { moneyFull, moneyCompact } from "@/lib/format/money";

// Shared formatters. `money` = compact (pipeline value in the millions, where compact
// is genuinely appropriate); `moneyFull` = exact with separators (fees in the hundreds/
// thousands, where the real figure is known and should be shown accurately).
export const money = moneyCompact;
export { moneyFull };

// Natural relative wording (desktop has the space). Chart-axis labels keep their own
// compact forms elsewhere; this is for the activity feed.
export function timeAgo(at: Date): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60); if (m < 60) return `${m} ${m === 1 ? "minute" : "minutes"} ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  const d = Math.floor(h / 24); if (d < 7) return `${d} ${d === 1 ? "day" : "days"} ago`;
  const w = Math.floor(d / 7); return `${w} ${w === 1 ? "week" : "weeks"} ago`;
}
function glyphFor(kind: "comm" | "milestone", description: string): ActivityGlyph {
  if (kind === "milestone") return "milestone";
  const d = description.toLowerCase();
  if (d.includes("whatsapp")) return "whatsapp";
  if (d.includes("call") || d.includes("phone")) return "call";
  if (d.includes("text") || d.includes("sms")) return "sms";
  return "email";
}

const TX = "/agent/transactions";

type StageDef = { id: keyof HubPipelineStages; label: string; note: (s: HubPipelineStages[keyof HubPipelineStages]) => { text: string | null; tone: Tone }; href: string };
const STAGE_DEFS: StageDef[] = [
  { id: "new", label: "Just in", href: TX, note: (s) => { const q = (s as HubPipelineStages["new"]).quietFiles; return { text: q ? `${q} quiet` : null, tone: "ok" }; } },
  { id: "onboarding", label: "Onboarding", href: TX, note: (s) => { const a = (s as HubPipelineStages["onboarding"]).awaitingDraftPack; return { text: a ? `${a} awaiting pack` : null, tone: "ok" }; } },
  { id: "searches", label: "Searches", href: TX, note: (s) => { const a = (s as HubPipelineStages["searches"]).awaitingResults; return { text: a ? `${a} awaiting results` : null, tone: "ok" }; } },
  { id: "enquiries", label: "Enquiries", href: TX, note: (s) => { const o = (s as HubPipelineStages["enquiries"]).openLoops; return { text: o ? `${o} open` : null, tone: "ok" }; } },
  { id: "ready", label: "Ready", href: TX, note: (s) => { const o = (s as HubPipelineStages["ready"]).overdueToExchange; return { text: o ? `${o} overdue` : null, tone: o ? "warn" : "ok" }; } },
  { id: "exchanging", label: "Exchanging", href: TX, note: (s) => { const c = (s as HubPipelineStages["exchanging"]).completingThisWeek; return { text: c ? `${c} completing` : null, tone: "ok" }; } },
  { id: "completed", label: "Completed", href: `${TX}?filter=completed`, note: () => ({ text: null, tone: "ok" }) },
];

export type LowerRaw = {
  stages: HubPipelineStages;
  stats: { activeFiles: number; exchangingSoon: number; pipelineValuePence: number; pipelineFeesPence: number; comingUp: { exchangingThisWeek: number; completingThisWeek: number; closingThisMonth: { total: number } } };
  health: { medianDaysToExchange: number | null; within12WeekPct: number | null; weeklyExchanges: number[] };
  needAttention: number;
  wins: HubWins;
  forecast: WeekBucket[];
  serviceSplit: { selfManaged: number; outsourced: number; feeSelfPence?: number; feeOutsourcedPence?: number; topAgencies?: { name: string; count: number }[] } | null;
  clients: { agencyName: string; activeSales: number; pipelinePence: number; feePence: number; feeSet: boolean }[] | null;
  activity: RecentActivityItem[];
  signedSamplePhotos: Record<string, string>;
};
export type LowerFlags = { isAdmin: boolean; isExternalProgressor: boolean; isBusinessOwner: boolean; showServiceSplit: boolean; showClients: boolean };

export function buildLowerData(raw: LowerRaw, flags: LowerFlags): LowerWorkspaceData {
  const stages: PipelineStageView[] = STAGE_DEFS.map((def) => {
    const s = raw.stages[def.id];
    const n = def.note(s);
    const sample = (s as { sample?: { id: string; propertyAddress: string; photoStoragePath: string | null } }).sample ?? null;
    const more = (s as { more?: { propertyAddress: string }[] }).more ?? [];
    return {
      id: def.id, label: def.label, count: s.count, note: n.text, noteTone: n.tone, href: def.href,
      sampleAddress: sample?.propertyAddress ?? null,
      samplePhotoUrl: sample?.photoStoragePath ? raw.signedSamplePhotos[sample.photoStoragePath] ?? null : null,
      more: more.slice(0, 5).map((m) => ({ address: m.propertyAddress })),
    };
  });

  const comingBits: string[] = [];
  if (raw.stats.comingUp.exchangingThisWeek) comingBits.push(`${raw.stats.comingUp.exchangingThisWeek} exchanging`);
  if (raw.stats.comingUp.completingThisWeek) comingBits.push(`${raw.stats.comingUp.completingThisWeek} completing`);

  const pipeline = {
    stages,
    vitals: {
      activeFiles: raw.stats.activeFiles,
      exchangingSoon: raw.stats.exchangingSoon,
      needAttention: raw.needAttention,
      pipelineValue: money(raw.stats.pipelineValuePence),
      // Exact expected-fee figure (known calculation, shown accurately — no "≈"); the
      // "expected" label makes clear it's forecast fees, not money already earned.
      pipelineValueSub: flags.isAdmin ? `${moneyFull(raw.stats.pipelineFeesPence)} expected fees` : (raw.stats.comingUp.closingThisMonth.total ? `${money(raw.stats.comingUp.closingThisMonth.total)} closing` : null),
      medianDaysToExchange: raw.health.medianDaysToExchange,
      within12WeekPct: raw.health.within12WeekPct,
      weeklyExchanges: raw.health.weeklyExchanges ?? [],
      comingUp: comingBits.length ? `${comingBits.join(" · ")} this week` : null,
    },
  };

  const showFee = !flags.isExternalProgressor || flags.isBusinessOwner;
  const total30 = raw.forecast.reduce((s, w) => s + w.count, 0);
  const busiest = raw.forecast.filter((w) => w.count > 0).sort((a, b) => b.count - a.count)[0];
  const forecast = {
    weeks: raw.forecast.map((w) => ({ label: w.label, count: w.count, isCurrent: w.isCurrentWeek, feeLabel: showFee && w.feesPence > 0 ? money(w.feesPence) : null, files: w.files.map((f) => ({ address: f.address, feeLabel: showFee && f.feePence > 0 ? money(f.feePence) : null })) })),
    total30,
    busiest: busiest ? busiest.label : null,
    showFee,
  };

  const w = raw.wins;
  const winStats: WinStat[] = [];
  if (w.exchangesThisMonth > 0) winStats.push({ key: "ex", big: `${w.exchangesThisMonth}`, count: w.exchangesThisMonth, label: w.exchangesThisMonth === 1 ? "exchange this month" : "exchanges this month", sub: w.valueExchangedPence ? `${money(w.valueExchangedPence)} exchanged` : null, deltaPct: w.exchangesLastMonth ? Math.round(((w.exchangesThisMonth - w.exchangesLastMonth) / w.exchangesLastMonth) * 100) : null });
  if (w.completionsThisMonth > 0) winStats.push({ key: "co", big: `${w.completionsThisMonth}`, count: w.completionsThisMonth, label: w.completionsThisMonth === 1 ? "completion this month" : "completions this month", sub: w.completionsLastMonth ? `${w.completionsLastMonth} last month` : null, deltaPct: null });
  if (w.stepsConfirmedThisWeek > 0) winStats.push({ key: "st", big: `${w.stepsConfirmedThisWeek}`, count: w.stepsConfirmedThisWeek, label: "steps confirmed this week", sub: w.stepsFilesThisWeek ? `across ${w.stepsFilesThisWeek} ${w.stepsFilesThisWeek === 1 ? "file" : "files"}` : null, deltaPct: null });
  if (w.fastestExchangeDays != null && w.fastestExchangeAddress) winStats.push({ key: "fa", big: `${w.fastestExchangeDays}d`, count: null, label: "fastest exchange this month", sub: w.fastestExchangeAddress.split(",")[0], deltaPct: null });
  if (w.newFilesThisMonth > 0 && winStats.length < 4) winStats.push({ key: "nf", big: `${w.newFilesThisMonth}`, count: w.newFilesThisMonth, label: "new files this month", sub: null, deltaPct: null });
  const wins = { stats: winStats.slice(0, 4), empty: winStats.length === 0 };

  let insight: InsightView = null;
  if (flags.showClients && raw.clients) {
    insight = { kind: "clients", rows: raw.clients.map((c) => ({ agencyName: c.agencyName, activeSales: c.activeSales, pipeline: money(c.pipelinePence), fee: c.feeSet || flags.isBusinessOwner ? money(c.feePence) : null, feeSet: c.feeSet })) };
  } else if (flags.showServiceSplit && raw.serviceSplit) {
    const ss = raw.serviceSplit;
    insight = { kind: "service-split", selfManaged: ss.selfManaged, outsourced: ss.outsourced, feeSelf: flags.isAdmin && ss.feeSelfPence != null ? money(ss.feeSelfPence) : null, feeOut: flags.isAdmin && ss.feeOutsourcedPence != null ? money(ss.feeOutsourcedPence) : null, topAgencies: flags.isAdmin && ss.topAgencies ? ss.topAgencies : null, savedHours: Math.round(ss.outsourced * 2.5) };
  }

  const activity = { items: raw.activity.map((a) => ({ id: a.id, glyph: glyphFor(a.kind, a.description), description: a.description, context: a.context, timeAgo: timeAgo(a.at), href: `/agent/transactions/${a.transactionId}/milestones?activity=${a.id}` })) };

  return { pipeline, forecast, wins, insight, activity };
}

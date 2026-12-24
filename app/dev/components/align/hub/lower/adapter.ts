// lower/adapter.ts — PURE mappers from the real hub service results to the lower
// workspace presentation types. No business logic, no data fetching: it reshapes +
// formats what the services already computed, and preserves the exact role / fee
// visibility the current Hub applies (fees admin-only; forecast fee gated; service
// split vs clients vs neither). Fed by the server slot; the dev inspector feeds
// fixtures of the same shape.

import type {
  HubPipelineStages, WeekBucket, HubWins, RecentActivityItem,
} from "@/lib/services/hub";
import type { ExchangeHealth, LowerWorkspaceData, PipelineStageView, Tone, WinStat, ActivityGlyph, InsightView } from "./types";
import { moneyFull, moneyCompact } from "@/lib/format/money";
import { estimateChaseHoursSaved } from "@/lib/hub-estimates";

// Shared formatters. `money` = compact (pipeline value in the millions, where compact
// is genuinely appropriate); `moneyFull` = exact with separators (fees in the hundreds/
// thousands, where the real figure is known and should be shown accurately).
const forecastPounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const forecastPence = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
function forecastMoney(pence: number) {
  return (pence % 100 === 0 ? forecastPounds : forecastPence).format(pence / 100);
}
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
  { id: "completed", label: "Completed YTD", href: `${TX}?filter=completed`, note: () => ({ text: null, tone: "ok" }) },
];

export type LowerRaw = {
  stages: HubPipelineStages | null;
  stats: { activeFiles: number; exchangingSoon: number; pipelineValuePence: number; pipelineFeesPence: number; pipelineUnpricedCount: number; comingUp: { previews?: NonNullable<import("./types").PipelineVitals["upcoming"]>["previews"]; closingCount?: number; exchangingThisWeek: number; completingThisWeek: number; closingThisMonth: { total: number; unpricedCount?: number } } } | null;
  health: ExchangeHealth | null;
  wins: HubWins | null;
  forecast: WeekBucket[] | null;
  serviceSplit: { selfManaged: number; outsourced: number; feeSelfPence?: number; feeOutsourcedPence?: number; feeOutsourcedUnknownCount?: number; topAgencies?: { name: string; count: number }[] } | null;
  activity: RecentActivityItem[] | null;
  signedSamplePhotos: Record<string, string>;
};
export type LowerFlags = { isAdmin: boolean; isExternalProgressor: boolean; isBusinessOwner: boolean; showServiceSplit: boolean };

export function buildPipelineReports(
  raw: Pick<LowerRaw, "forecast" | "serviceSplit" | "health">, flags: LowerFlags,
) {
  const showFee = !flags.isExternalProgressor || flags.isBusinessOwner;
  // Sum across every forecast week (currently 5 buckets ≈ 35 days — the window is
  // week-based, so the on-screen label is derived from weeks.length, not this name).
  const forecastTotal = raw.forecast?.reduce((s, w) => s + w.count, 0) ?? 0;
  const busiest = raw.forecast?.filter((w) => w.count > 0).sort((a, b) => b.count - a.count)[0];
  const forecast: LowerWorkspaceData["forecast"] = raw.forecast?.length ? {
    weeks: raw.forecast.map((w) => ({ label: w.label, count: w.count, isCurrent: w.isCurrentWeek, feeLabel: showFee && w.feesPence > 0 ? forecastMoney(w.feesPence) : null, compactFeeLabel: showFee && w.feesPence > 0 ? money(w.feesPence) : undefined, feeUnknownCount: w.feeUnknownCount ?? 0, files: w.files.map((f) => ({ address: f.address, feeLabel: showFee && f.feePence > 0 ? forecastMoney(f.feePence) : null })) })),
    forecastTotal,
    busiest: busiest ? busiest.label : null,
    showFee,
  } : null;

  let insight: InsightView = null;
  if (flags.showServiceSplit && raw.serviceSplit) {
    const ss = raw.serviceSplit;
    insight = { kind: "service-split", selfManaged: ss.selfManaged, outsourced: ss.outsourced, feeSelfPence: flags.isAdmin ? ss.feeSelfPence ?? null : null, feeOutPence: flags.isAdmin ? ss.feeOutsourcedPence ?? null : null, feeOutUnknownCount: flags.isAdmin ? ss.feeOutsourcedUnknownCount ?? 0 : 0, topAgencies: flags.isAdmin && ss.topAgencies ? ss.topAgencies : null, savedHours: estimateChaseHoursSaved(ss.outsourced) };
  }

  return { forecast, insight, health: raw.health, showServiceSplit: flags.showServiceSplit };
}

export function buildLowerData(raw: Pick<LowerRaw, "stages" | "stats" | "wins" | "activity" | "signedSamplePhotos">, flags: Pick<LowerFlags, "isAdmin">): LowerWorkspaceData {
  const pipeline = raw.stages && raw.stats
    ? buildPipeline(raw.stages, raw.stats, raw.signedSamplePhotos, flags)
    : null;

  const w = raw.wins;
  const winStats: WinStat[] = [];
  if (w && w.exchangesThisMonth > 0) winStats.push({ key: "ex", big: `${w.exchangesThisMonth}`, count: w.exchangesThisMonth, label: w.exchangesThisMonth === 1 ? "exchange this month" : "exchanges this month", sub: w.valueExchangedPence ? `${money(w.valueExchangedPence)} exchanged${w.valueExchangedUnpricedCount > 0 ? `, ${w.valueExchangedUnpricedCount} without a price` : ""}` : null, deltaPct: w.exchangesLastMonth ? Math.round(((w.exchangesThisMonth - w.exchangesLastMonth) / w.exchangesLastMonth) * 100) : null });
  if (w && w.completionsThisMonth > 0) winStats.push({ key: "co", big: `${w.completionsThisMonth}`, count: w.completionsThisMonth, label: w.completionsThisMonth === 1 ? "completion this month" : "completions this month", sub: w.completionsLastMonth ? `${w.completionsLastMonth} last month` : null, deltaPct: null });
  if (w && w.stepsConfirmedThisWeek > 0) winStats.push({ key: "st", big: `${w.stepsConfirmedThisWeek}`, count: w.stepsConfirmedThisWeek, label: "steps confirmed in the past 7 days", sub: w.stepsFilesThisWeek ? `across ${w.stepsFilesThisWeek} ${w.stepsFilesThisWeek === 1 ? "file" : "files"}` : null, deltaPct: null });
  if (w && w.fastestExchangeDays != null && w.fastestExchangeAddress) winStats.push({ key: "fa", big: `${w.fastestExchangeDays}d`, count: null, label: "fastest exchange this month", sub: w.fastestExchangeAddress.split(",")[0], deltaPct: null });
  if (w && w.newFilesThisMonth > 0 && winStats.length < 4) winStats.push({ key: "nf", big: `${w.newFilesThisMonth}`, count: w.newFilesThisMonth, label: "new files this month", sub: null, deltaPct: null });
  const wins = w ? { stats: winStats.slice(0, 4), empty: winStats.length === 0 } : null;

  const activity = raw.activity ? { items: raw.activity.map((a) => ({ id: a.id, at: new Date(a.at).toISOString(), actor: a.actor, automated: a.automated, glyph: glyphFor(a.kind, a.description), description: a.description, context: a.context, timeAgo: timeAgo(a.at), href: `/agent/transactions/${a.transactionId}/milestones?activity=${a.id}` })) } : null;

  return { pipeline, forecast: null, wins, insight: null, activity };
}


function buildPipeline(rawStages: HubPipelineStages, stats: NonNullable<LowerRaw["stats"]>, photos: LowerRaw["signedSamplePhotos"], flags: Pick<LowerFlags, "isAdmin">): NonNullable<LowerWorkspaceData["pipeline"]> {
  const stages: PipelineStageView[] = STAGE_DEFS.map((def) => {
    const s = rawStages[def.id];
    const n = def.note(s);
    const sample = (s as { sample?: { id: string; propertyAddress: string; photoStoragePath: string | null } }).sample ?? null;
    const more = (s as { more?: { propertyAddress: string }[] }).more ?? [];
    return {
      id: def.id, label: def.label, count: s.count, note: n.text, noteTone: n.tone, href: def.href,
      sampleAddress: sample?.propertyAddress ?? null,
      samplePhotoUrl: sample?.photoStoragePath ? photos[sample.photoStoragePath] ?? null : null,
      more: more.slice(0, 5).map((m) => ({ address: m.propertyAddress })),
    };
  });

  const files = stats.comingUp.previews;
  function preview(rows: (import("./types").UpcomingFile & { photoStoragePath?: string | null })[]) {
    return rows.map(({ id, address, date, photoStoragePath, photoUrl }) => ({
      id, address, date, photoUrl: photoStoragePath ? photos[photoStoragePath] ?? null : photoUrl ?? null,
    }));
  }
  const comingBits: string[] = [];
  if (stats.comingUp.exchangingThisWeek) comingBits.push(`${stats.comingUp.exchangingThisWeek} exchanging`);
  if (stats.comingUp.completingThisWeek) comingBits.push(`${stats.comingUp.completingThisWeek} completing`);

  return {
    stages,
    vitals: {
      activeFiles: stats.activeFiles,
      exchangingSoon: stats.exchangingSoon,
      exactValue: forecastMoney(stats.pipelineValuePence),
      asOf: new Date().toISOString(),
      pipelineValue: money(stats.pipelineValuePence),
      // Exact expected-fee figure (known calculation, shown accurately — no "≈"); the
      // "expected" label makes clear it's forecast fees, not money already earned.
      // Financial honesty: append "N without a price" (only when > 0) so the value /
      // expected-fee total never reads as complete when some files have no price yet.
      pipelineValueSub: (() => {
        const base = flags.isAdmin ? `${moneyFull(stats.pipelineFeesPence)} expected fees` : (stats.comingUp.closingThisMonth.total ? `${money(stats.comingUp.closingThisMonth.total)} expected to exchange this month` : null);
        const missing = stats.pipelineUnpricedCount > 0 ? `${stats.pipelineUnpricedCount} without a price` : null;
        return [base, missing].filter(Boolean).join(", ") || null;
      })(),
      upcoming: {
        exchanging: stats.comingUp.exchangingThisWeek,
        completing: stats.comingUp.completingThisWeek,
        closingValue: stats.comingUp.closingThisMonth.total > 0 || stats.comingUp.closingThisMonth.unpricedCount === 0
          ? money(stats.comingUp.closingThisMonth.total) : null,
        closingUnpriced: stats.comingUp.closingThisMonth.unpricedCount ?? 0,
        previews: files && {
          soon: preview(files.soon), exchanging: preview(files.exchanging),
          completing: preview(files.completing), closing: preview(files.closing),
        },
        closingCount: stats.comingUp.closingCount,
      },
      closingLinks: [
        { label: `${stats.comingUp.exchangingThisWeek} exchanging this week`, href: `${TX}?filter=exchanging-this-week` },
        { label: `${stats.comingUp.completingThisWeek} completing this week`, href: `${TX}?filter=completing-this-week` },
        { label: `${money(stats.comingUp.closingThisMonth.total)} closing this month`, href: `${TX}?filter=closing-this-month` },
      ],
      comingUp: comingBits.length ? `${comingBits.join(" · ")} this week` : null,
    },
  };
}

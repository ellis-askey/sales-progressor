// lower/types.ts — presentation types for the redesigned lower Hub (pipeline,
// performance, insight bands). Serializable: real data is mapped into these by the
// server adapter (lib-side), fixtures feed the dev inspector. The components reuse
// canonical components/ui dataviz primitives; only the COMPOSITION is redesigned.
// Role-conditionality + fee visibility are preserved via explicit flags, never
// re-derived in the presentation layer.

export type Tone = "neutral" | "accent" | "warn" | "attention" | "ok";

// ── Pipeline band (7 stages + health vital signs) ──
export type PipelineStageView = {
  id: string;
  label: string;
  count: number;
  note: string | null;   // one supporting stat, already worded ("3 overdue", "2 quiet")
  noteTone: Tone;         // tone for the note only (genuine states), not the stage
  href: string;
  sampleAddress: string | null;
  samplePhotoUrl: string | null;
  more: { address: string }[]; // next few, addresses only
};
export type UpcomingFile = { id: string; address: string; date: string; photoUrl?: string | null };
export type ExchangeHealth = {
  medianDaysToExchange: number | null;
  within12WeekPct: number | null;
  weeklyExchanges: number[];    // 8-week trend for the sparkline
  weeklyExchangesAsOf?: string;
};
export type PipelineVitals = {
  activeFiles: number;
  exactValue?: string;
  asOf?: string;
  initialGroup?: "soon" | "exchanging" | "completing" | "closing";
  exchangingSoon: number;
  pipelineValue: string;        // "£4.2m" preformatted
  pipelineValueSub: string | null; // "≈ £38k our fees" (admin) | "£1.1m closing"
  closingLinks?: { label: string; href: string }[];
  upcoming?: {
    exchanging: number;
    completing: number;
    closingValue: string | null;
    closingUnpriced: number;
    closingCount?: number;
    previews?: Record<"soon" | "exchanging" | "completing" | "closing", UpcomingFile[]>;
  };
  comingUp: string | null;      // "2 exchanging · 1 completing this week"
};
export type PipelineView = { stages: PipelineStageView[]; vitals: PipelineVitals };

// ── Exchange forecast ──
export type ForecastWeekView = { label: string; count: number; isCurrent: boolean; feeLabel: string | null; compactFeeLabel?: string; feeUnknownCount?: number; files: { address: string; feeLabel: string | null }[] };
export type ForecastView = { weeks: ForecastWeekView[]; forecastTotal: number; busiest: string | null; showFee: boolean };

// ── Wins this month ──
export type WinStat = { key: string; big: string; count: number | null; label: string; sub: string | null; deltaPct: number | null };
export type WinsView = { stats: WinStat[]; empty: boolean };

// ── Service split / clients breakdown (role-conditional) ──
export type ServiceSplitView = {
  kind: "service-split";
  selfManaged: number; outsourced: number;
  feeSelfPence: number | null; feeOutPence: number | null;   // admin-only
  feeOutUnknownCount?: number; // outsourced files with no computable fee (admin-only honesty)
  topAgencies: { name: string; count: number }[] | null; // admin-only
  savedHours: number;
};
export type ClientsView = {
  kind: "clients";
  connectedAgencyCount: number;
  agenciesHref?: string;
  rows: ClientPortfolioRow[];
};
export type ClientPortfolioRow = {
  agencyId: string;
  agencyName: string;
  logoUrl: string | null;
  logoTileColor: string | null;
  brandColor: string | null;
  activeSales: number;
  pipelinePence: number;
  pricedSales: number;
  filesHref: string;
  fee?: { kind: "missing"; href?: string } | { kind: "estimated"; pence: number; calculatedSales: number };
};
export type InsightView = ServiceSplitView | ClientsView | null; // null = neither (plain progressor)

// ── Recent activity ──
export type ActivityGlyph = "milestone" | "whatsapp" | "call" | "sms" | "email";
export type ActivityItemView = {
  actor?: { name: string; role: string; image: string | null } | null;
  automated?: boolean;
  at?: string;
  id: string; glyph: ActivityGlyph; description: string; context: string; timeAgo: string; href: string };
export type ActivityView = { items: ActivityItemView[] };

export type LowerWorkspaceData = {
  pipeline: PipelineView | null;
  forecast: ForecastView | null;
  wins: WinsView | null;
  insight: InsightView;
  activity: ActivityView | null;
};

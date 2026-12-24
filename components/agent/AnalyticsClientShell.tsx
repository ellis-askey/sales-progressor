"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { FutureGlassSelect } from "@/components/ui/Select";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { AnalyticsActivity, AnalyticsComparison, AnalyticsMetrics, AnalyticsPanel, AnalyticsRisk, AnalyticsSolicitors } from "@/components/analytics/FutureGlassAnalytics";
import { GlassCard } from "@/components/glass/GlassCard";
import { TodoTabs, type TodoTab } from "@/components/agent/TodoTabs";
import { BloomStage } from "@/components/agent/BloomStage";
import { LinkArrow } from "@/components/ui/LinkArrow";
import { VolumeBarChart, MonthlyMixChart } from "@/components/analytics/AnalyticsCharts";
import { DeltaPill } from "@/components/analytics/DeltaPill";
import { KpiSparkline } from "@/components/analytics/KpiSparkline";
import { SubmissionFunnel } from "@/components/analytics/SubmissionFunnel";
import { FilesAtRiskPanel } from "@/components/analytics/FilesAtRiskPanel";
import { AnalyticsNotifCta } from "@/components/analytics/AnalyticsNotifCta";
import { ValueHeatTiles } from "@/components/analytics/ValueHeatTiles";
import { SpeedGauge } from "@/components/analytics/SpeedGauge";
import { MissingFeesList } from "@/components/analytics/MissingFeesList";
import { LeaderboardTable, SALES_COLUMNS, PROGRESSION_COLUMNS, type LeaderboardRow } from "@/components/analytics/LeaderboardTable";
import type { VolumeEntry } from "@/components/analytics/AnalyticsCharts";
import type {
  SolicitorExchangeStat,
  MonthlyActivityBucket,
  KpiSparklines,
  FilesAtRiskData,
  ReferralStat,
  BrokerReferralStat,
} from "@/lib/services/analytics";

// ── Types ─────────────────────────────────────────────────────────────────────

type Tx = {
  id: string;
  propertyAddress: string;
  status: string;
  serviceType: string | null;
  purchasePrice: number | null;
  expectedExchangeDate: string | Date | null;
  completionDate: string | Date | null;
  assignedUser: { id: string; name: string; role: string } | null;
  agentUser: { id: string; name: string; role: string } | null;
  hasExchanged: boolean;
  hasCompleted: boolean;
  vendors: string[];
  purchasers: string[];
  createdAt: string | Date;
  agentFeeAmount: number | null;
  agentFeePercent: string | number | null;
  agentFeeIsVatInclusive: boolean | null;
  referredFirmId: string | null;
  referralFee: number | null;
  exchangedAt: string | Date | null;
};

type TeamMember = { id: string; name: string; role: string };

type NoFeeFile = { id: string; propertyAddress: string; ownerLine: string | null; awaitingAssignment: boolean };

export type AnalyticsClientShellProps = {
  outlook?: React.ReactNode;
  futureGlass?: boolean;
  canEditFees?: boolean;
  transactions: Tx[];
  team: TeamMember[];
  solicitorStats: SolicitorExchangeStat[] | null;
  referralStats: ReferralStat[];
  brokerReferralStats: BrokerReferralStat[];
  monthlyActivity: MonthlyActivityBucket[];
  kpiSparklines: KpiSparklines;
  filesAtRisk: FilesAtRiskData | null;
  noFeeFiles: NoFeeFile[];
  isDirector: boolean;
  currentUserId: string;
  filterUserId: string | null;
  selectedName: string;
  initialPeriod: string;
};

// ── Constants ─────────────────────────────────────────────────────────────────

const PERIODS = [
  { key: "week",  label: "This week" },
  { key: "month", label: "This month" },
  { key: "year",  label: "This year" },
  { key: "all",   label: "All time" },
] as const;

const DAYS_FAST = 70;
const DAYS_SLOW = 100;

// ── Pure helpers ──────────────────────────────────────────────────────────────

function getPeriodStart(p: string): Date | null {
  const now = new Date();
  if (p === "week")  { const d = new Date(now); d.setDate(d.getDate() - 7); return d; }
  if (p === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  if (p === "year")  return new Date(now.getFullYear(), 0, 1);
  return null;
}

function getPrevPeriodBounds(p: string): { start: Date; end: Date } | null {
  const now = new Date();
  if (p === "week") {
    const end   = new Date(now); end.setDate(end.getDate() - 7); end.setHours(0, 0, 0, 0);
    const start = new Date(end); start.setDate(start.getDate() - 7);
    return { start, end };
  }
  if (p === "month") {
    const end   = new Date(now.getFullYear(), now.getMonth(), 1);
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return { start, end };
  }
  if (p === "year") {
    const end   = new Date(now.getFullYear(), 0, 1);
    const start = new Date(now.getFullYear() - 1, 0, 1);
    return { start, end };
  }
  return null;
}

function speedBadge(days: number) {
  if (days <= DAYS_FAST) return { label: "Fast", color: "var(--agent-success)", bg: "var(--agent-success-bg)", border: "var(--agent-success-border)" };
  if (days <= DAYS_SLOW) return { label: "Typical", color: "var(--agent-warning)", bg: "var(--agent-warning-bg)", border: "var(--agent-warning-border)" };
  return { label: "Slow", color: "var(--agent-danger)", bg: "var(--agent-danger-bg)", border: "var(--agent-danger-border)" };
}

function fmtGBP(pence: number) {
  const p = pence / 100;
  if (p >= 1_000_000) return `£${(p / 1_000_000).toFixed(2)}m`;
  return `£${Math.round(p).toLocaleString("en-GB")}`;
}

function calcFeeIncVat(t: Tx): number | null {
  let feeEx: number | null = null;
  if (t.agentFeeAmount != null) {
    feeEx = t.agentFeeAmount;
  } else if (t.agentFeePercent != null && t.purchasePrice != null) {
    feeEx = Math.round(t.purchasePrice * Number(t.agentFeePercent) / 100);
  }
  if (feeEx == null) return null;
  return t.agentFeeIsVatInclusive ? feeEx : Math.round(feeEx * 1.2);
}

function buildFunnel(submitted: number, exchanged: number, completed: number) {
  return {
    stages: [
      { key: "submitted", label: "Submitted", count: submitted },
      { key: "exchanged", label: "Exchanged", count: exchanged },
      { key: "completed", label: "Completed", count: completed },
    ],
    conversions: [
      { from: "submitted", to: "exchanged", percent: submitted > 0 ? Math.round((exchanged / submitted) * 100) : 0 },
      { from: "exchanged", to: "completed", percent: exchanged > 0 ? Math.round((completed / exchanged) * 100) : 0 },
    ],
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AnalyticsClientShell({
  transactions,
  team,
  solicitorStats,
  referralStats,
  brokerReferralStats,
  monthlyActivity,
  kpiSparklines,
  filesAtRisk,
  noFeeFiles,
  currentUserId,
  filterUserId,
  selectedName,
  initialPeriod,
  outlook,
  futureGlass = false,
  canEditFees = true,
}: AnalyticsClientShellProps) {
  const [period, setPeriod] = useState(initialPeriod);
  // Periods reuse the To-Do segmented control (TodoTabs). No count → no count badge.
  const periodTabs: TodoTab[] = PERIODS.map(({ key, label }) => ({ key, label }));

  function handlePeriodChange(newPeriod: string) {
    setPeriod(newPeriod);
    const params = new URLSearchParams(window.location.search);
    if (newPeriod !== "month") params.set("period", newPeriod);
    else params.delete("period");
    const qs = params.toString();
    window.history.replaceState(null, "", `/agent/analytics${qs ? `?${qs}` : ""}`);
  }

  const stats = useMemo(() => {
    const now = new Date();
    const since = getPeriodStart(period);
    const periodTx = since ? transactions.filter(t => new Date(t.createdAt) >= since) : transactions;
    const exchanged  = periodTx.filter(t => t.hasExchanged);
    const completed  = periodTx.filter(t => t.hasCompleted);

    const prevBounds    = getPrevPeriodBounds(period);
    const prevPeriodTx  = prevBounds
      ? transactions.filter(t => { const c = new Date(t.createdAt); return c >= prevBounds.start && c < prevBounds.end; })
      : [];
    const prevExchanged = prevPeriodTx.filter(t => t.hasExchanged);
    const prevCompleted = prevPeriodTx.filter(t => t.hasCompleted);
    const prevExchangedValuePence = prevExchanged.reduce((s, t) => s + (t.purchasePrice ?? 0), 0);
    const hasHistory = !!since && transactions.some(t => new Date(t.createdAt) < since);
    const showDelta  = period !== "all" && hasHistory;

    const pipelineValuePence  = periodTx.reduce((s, t) => s + (t.purchasePrice ?? 0), 0);
    const exchangedValuePence = exchanged.reduce((s, t) => s + (t.purchasePrice ?? 0), 0);

    const feesAll       = periodTx.map(calcFeeIncVat).filter((f): f is number => f !== null);
    const feeExchanged  = exchanged.map(calcFeeIncVat).filter((f): f is number => f !== null);
    const totalFeePence = feesAll.reduce((a, b) => a + b, 0);
    const lockedFeePence= feeExchanged.reduce((a, b) => a + b, 0);
    const avgFeePence   = feesAll.length > 0 ? Math.round(totalFeePence / feesAll.length) : 0;

    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    const thisMonthLabel = now.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const thisMonthForecastTx = transactions.filter(t =>
      !t.hasExchanged && !t.hasCompleted &&
      t.expectedExchangeDate &&
      new Date(t.expectedExchangeDate) >= thisMonthStart &&
      new Date(t.expectedExchangeDate) <= thisMonthEnd
    );
    const thisMonthFees     = thisMonthForecastTx.map(calcFeeIncVat).filter((f): f is number => f !== null);
    const thisMonthFeePence = thisMonthFees.reduce((a, b) => a + b, 0);

    const referredTxs     = periodTx.filter(t => t.referredFirmId);
    const inPipelineTxs   = referredTxs.filter(t => !t.hasExchanged && !t.hasCompleted);
    const dueTxs          = referredTxs.filter(t => t.hasExchanged || t.hasCompleted);
    const inPipelinePence = inPipelineTxs.reduce((s, t) => s + (t.referralFee ?? 0), 0);
    const duePence        = dueTxs.reduce((s, t) => s + (t.referralFee ?? 0), 0);
    const noFeeReferralCount = referredTxs.filter(t => !t.referralFee).length;

    // Speed to exchange (client-side equivalent of getAvgDaysToExchange)
    const relevantForSpeed = transactions.filter(t => {
      if (!t.hasExchanged || !t.exchangedAt) return false;
      const exchDate = new Date(t.exchangedAt);
      return (!since || exchDate >= since) && exchDate < now;
    });
    const speedToExchange = relevantForSpeed.length === 0
      ? { avgDays: null as number | null, count: 0 }
      : {
          avgDays: Math.round(
            relevantForSpeed.reduce((sum, t) => sum + (new Date(t.exchangedAt!).getTime() - new Date(t.createdAt).getTime()) / 86400000, 0)
            / relevantForSpeed.length
          ),
          count: relevantForSpeed.length,
        };

    // Bar chart
    const today = now;
    const barEntries: VolumeEntry[] = [];
    if (period === "week") {
      for (let i = 6; i >= 0; i--) {
        const dd = new Date(today); dd.setDate(today.getDate() - i); dd.setHours(0, 0, 0, 0);
        const next = new Date(dd); next.setDate(dd.getDate() + 1);
        const label = dd.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });
        const count = transactions.filter(t => { const c = new Date(t.createdAt); return c >= dd && c < next; }).length;
        barEntries.push({ label, count });
      }
    } else {
      const months = period === "month" ? 6 : 12;
      for (let i = months - 1; i >= 0; i--) {
        const dd  = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const end = new Date(dd.getFullYear(), dd.getMonth() + 1, 1);
        const label = dd.toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
        const count = transactions.filter(t => { const c = new Date(t.createdAt); return c >= dd && c < end; }).length;
        barEntries.push({ label, count });
      }
    }

    const chartTitle =
      period === "week"  ? "Files submitted: last 7 days" :
      period === "month" ? "Files submitted: last 6 months" :
      period === "year"  ? "Files submitted: last 12 months" :
                           "Files submitted: all time (last 12 months)";

    const periodLabel = PERIODS.find(p2 => p2.key === period)?.label ?? "Month";
    const periodWord  = period === "week" ? "week" : period === "month" ? "month" : "year";
    const exchangeRate   = periodTx.length > 0 ? Math.round((exchanged.length / periodTx.length) * 100) : null;
    const completionRate = exchanged.length  > 0 ? Math.round((completed.length / exchanged.length) * 100) : null;
    const funnelData = buildFunnel(periodTx.length, exchanged.length, completed.length);

    // Leaderboards moved to their own memo (boardStats) with an independent time
    // filter — they no longer key off the page period. See below.

    return {
      periodTx, exchanged, completed,
      prevPeriodTx, prevExchanged, prevCompleted, prevExchangedValuePence,
      showDelta, pipelineValuePence, exchangedValuePence,
      feesAll, feeExchanged, totalFeePence, lockedFeePence, avgFeePence,
      thisMonthForecastTx, thisMonthFees, thisMonthFeePence, thisMonthLabel,
      referredTxs, inPipelineTxs, dueTxs, inPipelinePence, duePence, noFeeReferralCount,
      speedToExchange, barEntries, chartTitle, periodLabel, periodWord,
      exchangeRate, completionRate, funnelData,
    };
  }, [transactions, team, period, filterUserId]);

  const {
    periodTx, exchanged, completed,
    prevPeriodTx, prevExchanged, prevCompleted, prevExchangedValuePence,
    showDelta, pipelineValuePence, exchangedValuePence,
    feesAll, feeExchanged, totalFeePence, lockedFeePence, avgFeePence,
    thisMonthForecastTx, thisMonthFees, thisMonthFeePence, thisMonthLabel,
    referredTxs, inPipelineTxs, dueTxs, inPipelinePence, duePence, noFeeReferralCount,
    speedToExchange, barEntries, chartTitle, periodLabel, periodWord,
    exchangeRate, completionRate, funnelData,
  } = stats;

  // ── Leaderboards — independent of the page period ────────────────────────
  // The table has its OWN time filter (boardPeriod). It windows only the flow
  // columns (Submitted / Exchanged / Completed and their rates/fees). The
  // live-book columns — "Progressing" and current Pipeline — always reflect the
  // book right now, so the filter never touches them. Sales credits whoever
  // agreed the file (agentUser); Progression credits whoever is progressing it
  // (assignedUser). Default window: all time.
  const [boardView, setBoardView] = useState<"sales" | "progression">("sales");
  const [boardPeriod, setBoardPeriod] = useState<"all" | "year" | "month">("all");
  const boardPeriodLabel = boardPeriod === "all" ? "all time" : boardPeriod === "year" ? "this year" : "this month";

  const boardStats = useMemo(() => {
    const since = getPeriodStart(boardPeriod);               // "all" → null (no window)
    const flowTx = since ? transactions.filter(t => new Date(t.createdAt) >= since) : transactions;

    // Sales board — one row per agency team member.
    const salesRows: LeaderboardRow[] = team.length > 1 ? (() => {
      const flowByUser = new Map<string, Tx[]>();
      for (const t of flowTx) { const uid = t.agentUser?.id; if (uid) { if (!flowByUser.has(uid)) flowByUser.set(uid, []); flowByUser.get(uid)!.push(t); } }
      const liveByUser = new Map<string, Tx[]>();
      for (const t of transactions) { const uid = t.agentUser?.id; if (uid) { if (!liveByUser.has(uid)) liveByUser.set(uid, []); liveByUser.get(uid)!.push(t); } }
      return team.map((member) => {
        const flow = flowByUser.get(member.id) ?? [];
        const live = liveByUser.get(member.id) ?? [];
        const flowExchanged = flow.filter(t => t.hasExchanged);
        const userFees   = flow.map(calcFeeIncVat).filter((f): f is number => f !== null);
        const userFeeEx  = flowExchanged.map(calcFeeIncVat).filter((f): f is number => f !== null);
        const submitted  = flow.length;
        const exc        = flowExchanged.length;
        return {
          id: member.id, name: member.name, role: member.role,
          values: {
            submitted,
            exchanged:     exc,
            conversion:    submitted > 0 ? Math.round((exc / submitted) * 100) : null,
            // Live: current pipeline (active, not yet exchanged/completed), not windowed.
            pipelineValue: live.filter(t => !t.hasExchanged && !t.hasCompleted).reduce((s, t) => s + (t.purchasePrice ?? 0), 0),
            avgFee:        userFees.length > 0 ? Math.round(userFees.reduce((a, b) => a + b, 0) / userFees.length) : null,
            lockedFees:    userFeeEx.length  > 0 ? userFeeEx.reduce((a, b) => a + b, 0) : null,
          },
        };
      });
    })() : [];

    // Progression roster — distinct people any visible file is assigned to. This
    // is how in-house (CM ≠ progressor) and external progression businesses see
    // their own team, independent of the agency negotiator list.
    const progressorRoster = (() => {
      const m = new Map<string, { id: string; name: string; role: string }>();
      for (const t of transactions) if (t.assignedUser) m.set(t.assignedUser.id, t.assignedUser);
      return [...m.values()];
    })();

    // Progression board — one row per progressor.
    const progressionRows: LeaderboardRow[] = progressorRoster.length > 1 ? (() => {
      const flowByUser = new Map<string, Tx[]>();
      for (const t of flowTx) { const uid = t.assignedUser?.id; if (uid) { if (!flowByUser.has(uid)) flowByUser.set(uid, []); flowByUser.get(uid)!.push(t); } }
      const liveByUser = new Map<string, Tx[]>();
      for (const t of transactions) { const uid = t.assignedUser?.id; if (uid) { if (!liveByUser.has(uid)) liveByUser.set(uid, []); liveByUser.get(uid)!.push(t); } }
      return progressorRoster.map((p) => {
        const flow = flowByUser.get(p.id) ?? [];
        const live = liveByUser.get(p.id) ?? [];
        const flowExchanged = flow.filter(t => t.hasExchanged);
        const exc        = flowExchanged.length;
        // Success = exchanged out of files that reached a settled outcome
        // (exchanged, or withdrawn without ever exchanging). Still-live files
        // don't count against the rate.
        const withdrawn  = flow.filter(t => t.status === "withdrawn" && !t.hasExchanged).length;
        const settled    = exc + withdrawn;
        // Speed = avg days from file created to exchange, for this person's
        // exchanged files in the window.
        const speedPool  = flowExchanged.filter(t => t.exchangedAt);
        const speedDays  = speedPool.length > 0
          ? Math.round(speedPool.reduce((s, t) => s + (new Date(t.exchangedAt!).getTime() - new Date(t.createdAt).getTime()) / 86400000, 0) / speedPool.length)
          : null;
        return {
          id: p.id, name: p.name, role: p.role,
          values: {
            // Live: the book this person is holding right now — never windowed.
            progressing:   live.filter(t => t.status === "active").length,
            exchanged:     exc,
            completed:     flow.filter(t => t.hasCompleted).length,
            speedDays,
            successRate:   settled > 0 ? Math.round((exc / settled) * 100) : null,
            // Live: current pipeline value.
            pipelineValue: live.filter(t => t.status === "active").reduce((s, t) => s + (t.purchasePrice ?? 0), 0),
          },
        };
      });
    })() : [];

    return {
      salesRows, progressionRows,
      salesAvailable: salesRows.length > 1,
      progressionAvailable: progressionRows.length > 1,
    };
  }, [transactions, team, boardPeriod]);
  const { salesRows, progressionRows, salesAvailable, progressionAvailable } = boardStats;
  const boardViewEffective: "sales" | "progression" =
    boardView === "progression" && progressionAvailable ? "progression"
    : salesAvailable ? "sales"
    : "progression";
  const showLeaderboard = !filterUserId && (salesAvailable || progressionAvailable);
  const showBoardToggle = salesAvailable && progressionAvailable;
  const noFeeTransactionCount = noFeeFiles.length;

  const supportingSections = <>
      {referralStats.length > 0 && (
        <GlassCard glassId="analytics-list-card" label="Analytics · List card" defaultVariant="v05" data-bloom style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "0.5px solid var(--agent-border-subtle)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>Referral income · Conveyancers</p>
              <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>All-time solicitor referral fees by firm</p>
            </div>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--agent-success)" }}>
              {fmtGBP(referralStats.reduce((s, r) => s + r.feeReceivedPence, 0))}
            </p>
          </div>
          {referralStats.map((r, i) => {
            const pending = r.feeExpectedPence - r.feeReceivedPence;
            return (
              <div
                key={r.firmId}
                className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                style={{ padding: "11px 20px", borderTop: i > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined }}
              >
                <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>{r.firmName}</p>
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{r.referralCount} referral{r.referralCount !== 1 ? "s" : ""}</span>
                  {r.feeReceivedPence > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-success)" }}>{fmtGBP(r.feeReceivedPence)} received</span>}
                  {pending > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-warning)" }}>{fmtGBP(pending)} pending</span>}
                </div>
              </div>
            );
          })}
        </GlassCard>
      )}

      {/* ── Broker referral income by firm ────────────────────────────────── */}
      {brokerReferralStats.length > 0 && (
        <GlassCard glassId="analytics-list-card" label="Analytics · List card" defaultVariant="v05" data-bloom style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "0.5px solid var(--agent-border-subtle)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>Referral income · Brokers</p>
              <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>All-time mortgage broker referral fees</p>
            </div>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--agent-success)" }}>
              {fmtGBP(brokerReferralStats.reduce((s, r) => s + r.feeReceivedPence, 0))}
            </p>
          </div>
          {brokerReferralStats.map((r, i) => {
            const pending = r.feeExpectedPence - r.feeReceivedPence;
            return (
              <div
                key={r.firmId}
                className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                style={{ padding: "11px 20px", borderTop: i > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined }}
              >
                <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>{r.firmName}</p>
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{r.referralCount} referral{r.referralCount !== 1 ? "s" : ""}</span>
                  {r.feeReceivedPence > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-success)" }}>{fmtGBP(r.feeReceivedPence)} received</span>}
                  {pending > 0 && <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-warning)" }}>{fmtGBP(pending)} pending</span>}
                </div>
              </div>
            );
          })}
        </GlassCard>
      )}

      {/* ── Referral income ────────────────────────────────────────────────── */}
      {referredTxs.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <p className="agent-eyebrow" style={{ paddingLeft: 2 }}>Referral income: {periodLabel.toLowerCase()}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "18px 22px", borderRadius: "var(--agent-radius-xl)" }}>
              <p className="agent-eyebrow" style={{ marginBottom: 2 }}>In pipeline</p>
              <p style={{ margin: "0 0 8px", fontSize: 11, color: "var(--agent-text-muted)" }}>Active, pre-exchange</p>
              <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: "var(--agent-text-primary)", letterSpacing: "-0.02em" }}>{inPipelinePence > 0 ? fmtGBP(inPipelinePence) : "—"}</p>
              <p style={{ margin: "4px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>{inPipelineTxs.length} file{inPipelineTxs.length !== 1 ? "s" : ""}{noFeeReferralCount > 0 && ` · ${noFeeReferralCount} without a fee recorded`}</p>
            </GlassCard>
            <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "18px 22px", borderRadius: "var(--agent-radius-xl)" }}>
              <p className="agent-eyebrow" style={{ marginBottom: 2 }}>Exchanged, due</p>
              <p style={{ margin: "0 0 8px", fontSize: 11, color: "var(--agent-text-muted)" }}>Payable on/after completion</p>
              <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: "var(--agent-warning)", letterSpacing: "-0.02em" }}>{duePence > 0 ? fmtGBP(duePence) : "—"}</p>
              <p style={{ margin: "4px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>{dueTxs.length} file{dueTxs.length !== 1 ? "s" : ""}</p>
            </GlassCard>
          </div>
        </div>
      )}

      {/* ── Files missing a fee ────────────────────────────────────────────── */}
      <GlassCard glassId="analytics-list-card" label="Analytics · List card" defaultVariant="v05" id="missing-fees" data-bloom style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
        <div style={{ padding: "14px 20px", borderBottom: noFeeFiles.length > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>Files missing a fee</p>
          {noFeeFiles.length > 0 && (
            <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>Set the agent fee to include these files in your pipeline total.</p>
          )}
        </div>
        <MissingFeesList files={noFeeFiles} txBasePath="/agent/transactions" futureGlass={futureGlass} canEdit={!futureGlass || canEditFees} />
      </GlassCard>

      {/* ── Files at risk ──────────────────────────────────────────────────── */}
      {!futureGlass && filesAtRisk && <div data-bloom><FilesAtRiskPanel data={filesAtRisk} /></div>}

      {/* ── Team leaderboard ───────────────────────────────────────────────── */}
      {showLeaderboard && (
        <GlassCard glassId="analytics-list-card" label="Analytics · List card" defaultVariant="v05" data-bloom style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "0.5px solid var(--agent-border-subtle)", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>Team leaderboard</p>
              <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>
                {boardViewEffective === "progression"
                  ? "Live book now, with exchanges and completions"
                  : "Live pipeline now, with submissions and exchanges"}
                {boardPeriod !== "all" ? ` over ${boardPeriodLabel}` : ""}
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", flexShrink: 0 }}>
              {/* The board's OWN time filter — independent of the page period.
                  Windows the flow columns only; live-book columns ignore it. */}
              <div role="tablist" aria-label="Leaderboard period" style={{ display: "inline-flex", padding: 2, borderRadius: 10, background: "var(--agent-surface-glass)", border: "0.5px solid var(--agent-border-default)" }}>
                {([
                  { key: "all", label: "All time" },
                  { key: "year", label: "Year" },
                  { key: "month", label: "Month" },
                ] as const).map(({ key, label }) => {
                  const active = boardPeriod === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setBoardPeriod(key)}
                      style={{
                        padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                        fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
                        transition: "background 0.12s, color 0.12s",
                        background: active ? "var(--agent-coral)" : "transparent",
                        color: active ? "#fff" : "var(--agent-text-muted)",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              {showBoardToggle && (
                <div role="tablist" aria-label="Leaderboard view" style={{ display: "inline-flex", padding: 2, borderRadius: 10, background: "var(--agent-surface-glass)", border: "0.5px solid var(--agent-border-default)" }}>
                  {([
                    { key: "sales", label: "Sales" },
                    { key: "progression", label: "Progression" },
                  ] as const).map(({ key, label }) => {
                    const active = boardViewEffective === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setBoardView(key)}
                        style={{
                          padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                          fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
                          transition: "background 0.12s, color 0.12s",
                          background: active ? "var(--agent-coral)" : "transparent",
                          color: active ? "#fff" : "var(--agent-text-muted)",
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          <LeaderboardTable
            futureGlass={futureGlass}
            rows={boardViewEffective === "progression" ? progressionRows : salesRows}
            columns={boardViewEffective === "progression" ? PROGRESSION_COLUMNS : SALES_COLUMNS}
            nameHeader={boardViewEffective === "progression" ? "Progressor" : "Negotiator"}
            defaultSortKey="exchanged"
            currentUserId={currentUserId}
            period={period}
          />
        </GlassCard>
      )}

  </>;

  if (futureGlass) {
    const activity = [
      { label: "Submitted", value: periodTx.length },
      { label: "Exchanged", value: exchanged.length },
      { label: "Completed", value: completed.length },
    ];
    const feeCoverage = (known: number, total: number) =>
      total === 0 ? "No eligible files" : `${known} of ${total} files have a fee${known < total ? ". Total is incomplete." : "."}`;
    const knownValue = (files: Tx[]) => files.filter(file => file.purchasePrice != null).length;

    return <div className="fg-analytics px-4 pb-6 sm:px-8">
      <div className="fg-analytics-stack">
        <div className="fg-analytics-toolbar">
          <div className="fg-report-tabs"><GlassTabs futureGlass aria-label="Reporting period" value={period} onValueChange={handlePeriodChange}
            options={PERIODS.map(({ key, label }) => ({ value: key, label }))} /></div>
          <FutureGlassSelect className="fg-report-select" density="compact" subtle label="Reporting period"
            value={period} onChange={handlePeriodChange} options={PERIODS.map(({ key, label }) => ({ value: key, label }))} />
          <div className="md:hidden"><AnalyticsNotifCta /></div>
        </div>
        {filterUserId && <p>Showing results for {selectedName}</p>}
        <AnalyticsPanel title="Sales performance" context={`${periodLabel}. Counts follow files submitted in this window and their status today.`}>
          <AnalyticsMetrics items={activity} />
          {periodTx.length === 0 && period !== "all" && <p>No sales were submitted in this period.</p>}
          {showDelta && <div className="mt-4 grid gap-2">
            <p>Compared with the previous full {periodWord}. The current window may still be in progress.</p>
            {activity.map(({ label, value }, index) => <div key={label} className="flex flex-wrap items-center gap-2">
              <span>{label}</span>
              <DeltaPill current={value} previous={[prevPeriodTx.length, prevExchanged.length, prevCompleted.length][index]} periodWord={periodWord} />
            </div>)}
          </div>}
        </AnalyticsPanel>
        <div className="fg-analytics-grid fg-analytics-grid--weighted">
          <AnalyticsPanel title="Progress of submitted sales" context="Current outcomes for files submitted in the reporting window.">
            <AnalyticsComparison items={activity} />
            <p className="mt-3">
              {exchangeRate == null ? "No submissions to compare." : `${exchangeRate}% of submitted sales exchanged.`}
              {completionRate != null && ` ${completionRate}% of exchanged sales completed.`}
            </p>
          </AnalyticsPanel>
          <AnalyticsPanel title="Speed to exchange" context="Exchanges dated within the selected reporting window.">
            <AnalyticsMetrics items={[{ label: "Average from instruction", value: speedToExchange.avgDays,
              format: value => `${Math.round(value)} days`,
              detail: speedToExchange.count ? `Based on ${speedToExchange.count} exchanges. ${speedBadge(speedToExchange.avgDays!).label}` : "No dated exchanges in this window." }]} />
            {speedToExchange.avgDays != null && <SpeedGauge avgDays={speedToExchange.avgDays} />}
          </AnalyticsPanel>
        </div>
        <AnalyticsPanel title="Property value" context="Agreed prices for files submitted in the selected reporting window.">
          <AnalyticsMetrics items={[
            { label: "Submitted property value", value: knownValue(periodTx) ? pipelineValuePence : null, detail: `${knownValue(periodTx)} of ${periodTx.length} prices known`, format: fmtGBP },
            { label: "Exchanged property value", value: knownValue(exchanged) ? exchangedValuePence : null, detail: `${knownValue(exchanged)} of ${exchanged.length} prices known`, format: fmtGBP },
          ]} />
          {showDelta && <p className="mt-3">Previous reporting window, exchanged property value: {fmtGBP(prevExchangedValuePence)}.</p>}
        </AnalyticsPanel>
        <div className="fg-analytics-grid fg-analytics-grid--weighted">
          <AnalyticsPanel title="Estate agency fees" context="Recorded agency fees including VAT, for files submitted in the selected reporting window.">
            <AnalyticsMetrics items={[
              { label: "Recorded fees", value: feesAll.length ? totalFeePence : null, format: fmtGBP, detail: feeCoverage(feesAll.length, periodTx.length) },
              { label: "Fees on exchanged sales", value: feeExchanged.length ? lockedFeePence : null, format: fmtGBP, detail: feeCoverage(feeExchanged.length, exchanged.length) },
              { label: "Average recorded fee", value: feesAll.length ? avgFeePence : null, format: fmtGBP, detail: feeCoverage(feesAll.length, periodTx.length) },
            ]} />
            {noFeeTransactionCount > 0 && <a className="mt-3 inline-block underline" href="#missing-fees">Review files missing a fee <LinkArrow /></a>}
          </AnalyticsPanel>
          <AnalyticsPanel title="Fee forecast" context={`Expected exchanges in ${thisMonthLabel}, independent of the reporting selection.`}>
            <AnalyticsMetrics items={[{ label: "Forecast agency fees", value: thisMonthFees.length ? thisMonthFeePence : null,
              format: fmtGBP, detail: feeCoverage(thisMonthFees.length, thisMonthForecastTx.length) }]} />
            {thisMonthForecastTx.length > thisMonthFees.length && noFeeTransactionCount > 0 && <a className="mt-3 inline-block underline" href="#missing-fees">Review missing fees <LinkArrow /></a>}
          </AnalyticsPanel>
        </div>
        {outlook}
        <AnalyticsActivity volume={barEntries} history={monthlyActivity} volumeTitle={chartTitle} />
        <div className="fg-analytics-grid">
          <AnalyticsSolicitors firms={solicitorStats} />
          <AnalyticsRisk data={filesAtRisk} />
        </div>
        {supportingSections}
      </div>
    </div>;
  }

  return (
    <BloomStage className="px-4 py-5 sm:px-8">

      {/* ── Period tabs — the shared To-Do segmented control: sliding pill with
          the spring overshoot, and the panel cross-fades on period change. The
          mobile notif CTA rides the tab row as the right-aligned action. ── */}
      <TodoTabs
        tabs={periodTabs}
        active={period}
        onChange={handlePeriodChange}
        action={<div className="md:hidden"><AnalyticsNotifCta /></div>}
        glassId="analytics-period-tabs"
        glassLabel="Analytics · period tabs"
        glassBaseline={{ light: "cs-501d00e5", dark: "cs-501d00f6" }}
        glassPillBaseline={{ light: "cs-501d00a1", dark: "cs-501d00d4" }}
      >
      <div className="flex flex-col gap-[18px]">

      {/* ── Partial empty state banner ─────────────────────────────────────── */}
      {periodTx.length === 0 && period !== "all" && (
        <div style={{ background: "rgba(var(--agent-coral-base-rgb),0.06)", border: "1px solid rgba(var(--agent-coral-base-rgb),0.20)", borderRadius: 10, padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-secondary)" }}>
            No activity {period === "week" ? "this week" : period === "month" ? "this month" : "this year"}. Try changing the period.
          </p>
          <button
            type="button"
            onClick={() => handlePeriodChange("all")}
            style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-coral-deep)", background: "none", border: "none", cursor: "pointer", flexShrink: 0 }}
          >
            All time <LinkArrow />
          </button>
        </div>
      )}

      {/* ── Counts ────────────────────────────────────────────────────────── */}
      {/* Design Lab: `analytics-counts` — the top Submitted/Exchanged/
          Completed card. Ellis wants ONLY this one at v27; every other
          analytics card is v05. Split out of the shared stat-card family
          for that reason, 2026-08-09. */}
      <GlassCard glassId="analytics-counts" label="Analytics · Counts (top)" defaultVariant="v27" data-bloom style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 4 }}>Submitted</p>
            <p style={{ margin: 0, fontSize: 26, fontWeight: 700, lineHeight: 1, color: "var(--agent-coral)", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
              {periodTx.length}
            </p>
            <KpiSparkline data={kpiSparklines.submitted} labels={kpiSparklines.labels} color="var(--agent-coral)" />
            {showDelta && <DeltaPill current={periodTx.length} previous={prevPeriodTx.length} periodWord={periodWord} />}
          </div>
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 4 }}>Exchanged</p>
            <p style={{ margin: 0, fontSize: 26, fontWeight: 700, lineHeight: 1, color: "var(--agent-success)", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
              {exchanged.length}
            </p>
            {exchangeRate !== null && (
              <p style={{ margin: "3px 0 0", fontSize: 10, color: "var(--agent-text-muted)" }}>{exchangeRate}% of submitted</p>
            )}
            <KpiSparkline data={kpiSparklines.exchanged} labels={kpiSparklines.labels} color="var(--agent-success)" />
            {showDelta && <DeltaPill current={exchanged.length} previous={prevExchanged.length} periodWord={periodWord} />}
          </div>
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 4 }}>Completed</p>
            <p style={{ margin: 0, fontSize: 26, fontWeight: 700, lineHeight: 1, color: "var(--agent-text-primary)", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
              {completed.length}
            </p>
            {completionRate !== null && (
              <p style={{ margin: "3px 0 0", fontSize: 10, color: "var(--agent-text-muted)" }}>{completionRate}% of exchanged</p>
            )}
            <KpiSparkline data={kpiSparklines.completed} labels={kpiSparklines.labels} color="var(--agent-text-secondary)" />
            {showDelta && <DeltaPill current={completed.length} previous={prevCompleted.length} periodWord={periodWord} />}
          </div>
        </div>
      </GlassCard>

      {/* ── Funnel + Speed ────────────────────────────────────────────────── */}
      {periodTx.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-xl)" }}>
            <p className="agent-eyebrow" style={{ marginBottom: 12 }}>Conversion funnel: {periodLabel.toLowerCase()}</p>
            <SubmissionFunnel data={funnelData} />
          </GlassCard>
          <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-xl)" }}>
            <p className="agent-eyebrow" style={{ marginBottom: 12 }}>Speed to exchange</p>
            {speedToExchange.avgDays !== null ? (() => {
              const badge = speedBadge(speedToExchange.avgDays);
              return (
                <>
                  <p style={{ margin: 0, fontSize: 26, fontWeight: 700, lineHeight: 1, color: "var(--agent-text-primary)", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}>
                    {speedToExchange.avgDays} days
                  </p>
                  <p style={{ margin: "4px 0 8px", fontSize: 10, color: "var(--agent-text-muted)" }}>
                    avg from instruction · {speedToExchange.count} file{speedToExchange.count !== 1 ? "s" : ""} exchanged
                  </p>
                  <span style={{ display: "inline-block", fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 99, color: badge.color, background: badge.bg, border: `1px solid ${badge.border}` }}>
                    {badge.label}
                  </span>
                  <SpeedGauge avgDays={speedToExchange.avgDays} />
                </>
              );
            })() : (
              <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-muted)" }}>
                No exchanges {periodLabel.toLowerCase()}
              </p>
            )}
          </GlassCard>
        </div>
      )}

      {/* ── Values ────────────────────────────────────────────────────────── */}
      <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 4 }}>Pipeline value</p>
            <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "var(--agent-text-primary)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
              {fmtGBP(pipelineValuePence)}
            </p>
            <p style={{ margin: "3px 0 0", fontSize: 10, color: "var(--agent-text-muted)" }}>Purchase prices</p>
            <ValueHeatTiles data={kpiSparklines.submittedValue} labels={kpiSparklines.labels} />
          </div>
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 4 }}>Value exchanged</p>
            <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "var(--agent-success)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
              {fmtGBP(exchangedValuePence)}
            </p>
            <p style={{ margin: "3px 0 0", fontSize: 10, color: "var(--agent-text-muted)" }}>Exchanged files</p>
            {showDelta && (() => {
              const diff = exchangedValuePence - prevExchangedValuePence;
              const arrow = diff > 0 ? "↑" : diff < 0 ? "↓" : "·";
              const color = diff > 0 ? "var(--agent-success)" : diff < 0 ? "var(--agent-warning)" : "var(--agent-text-muted)";
              return (
                <p style={{ margin: "8px 0 0", fontSize: 14, fontWeight: 700, color }}>
                  {arrow} {diff !== 0 ? `${fmtGBP(Math.abs(diff))} vs last ${periodWord}` : "no change"}
                </p>
              );
            })()}
          </div>
        </div>
      </GlassCard>

      {/* ── Fees ──────────────────────────────────────────────────────────── */}
      <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-xl)" }}>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 3 }}>Fee pipeline</p>
            <p style={{ margin: "0 0 3px", fontSize: 10, color: "var(--agent-text-muted)" }}>Inc. VAT where set</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--agent-text-primary)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
              {feesAll.length > 0 ? fmtGBP(totalFeePence) : "—"}
            </p>
            {noFeeTransactionCount > 0 && (
              <a href="#missing-fees" style={{ display: "inline-block", marginTop: 4, fontSize: 10, fontWeight: 600, color: "var(--agent-coral-deep)", textDecoration: "none" }}>
                {noFeeTransactionCount} need fee <LinkArrow />
              </a>
            )}
          </div>
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 3 }}>Locked in</p>
            <p style={{ margin: "0 0 3px", fontSize: 10, color: "var(--agent-text-muted)" }}>Exchanged files</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--agent-success)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
              {feeExchanged.length > 0 ? fmtGBP(lockedFeePence) : "—"}
            </p>
          </div>
          <div>
            <p className="agent-eyebrow" style={{ marginBottom: 3 }}>Average fee</p>
            <p style={{ margin: "0 0 3px", fontSize: 10, color: "var(--agent-text-muted)" }}>Inc. VAT per file</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "var(--agent-text-primary)", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
              {feesAll.length > 0 ? fmtGBP(avgFeePence) : "—"}
            </p>
          </div>
        </div>
      </GlassCard>

      {/* ── Fee forecast ──────────────────────────────────────────────────── */}
      <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "18px 22px", borderRadius: "var(--agent-radius-xl)" }}>
        <p className="agent-eyebrow" style={{ marginBottom: 12 }}>Fee forecast</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p style={{ margin: "0 0 4px", fontSize: 11, color: "var(--agent-text-muted)" }}>Predicted for {thisMonthLabel}</p>
            {thisMonthForecastTx.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-muted)" }}>No exchanges predicted this month</p>
            ) : thisMonthFees.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-muted)" }}>
                {thisMonthForecastTx.length} file{thisMonthForecastTx.length !== 1 ? "s" : ""} predicted:{" "}
                <a href="#missing-fees" style={{ color: "var(--agent-coral-deep)", textDecoration: "none", fontWeight: 600 }}>set fees to see amount</a>
              </p>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "var(--agent-text-primary)", letterSpacing: "-0.02em" }}>
                  {fmtGBP(thisMonthFeePence)}
                </p>
                <p style={{ margin: "3px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>
                  {thisMonthForecastTx.length} file{thisMonthForecastTx.length !== 1 ? "s" : ""} · inc. VAT where set
                </p>
              </>
            )}
          </div>
          <div>
            <p style={{ margin: "0 0 4px", fontSize: 11, color: "var(--agent-text-muted)" }}>Locked in already</p>
            <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "var(--agent-success)", letterSpacing: "-0.02em" }}>
              {lockedFeePence > 0 ? fmtGBP(lockedFeePence) : "—"}
            </p>
            <p style={{ margin: "3px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>from exchanged files</p>
          </div>
        </div>
      </GlassCard>

      {outlook}

      {/* ── Charts ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "18px 22px", borderRadius: "var(--agent-radius-xl)" }}>
          <p className="agent-eyebrow" style={{ marginBottom: 14 }}>{chartTitle}</p>
          <VolumeBarChart data={barEntries} />
        </GlassCard>
        <GlassCard glassId="analytics-stat-card" label="Analytics · Stat card" defaultVariant="v05" data-bloom style={{ padding: "18px 22px", borderRadius: "var(--agent-radius-xl)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <p className="agent-eyebrow">Monthly activity: last 12 months</p>
            <div style={{ display: "flex", gap: 12 }}>
              {[{ label: "Created", color: "var(--agent-coral)" }, { label: "Exchanged", color: "var(--agent-warning)" }].map(({ label, color }) => (
                <span key={label} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--agent-text-muted)" }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: color, display: "inline-block" }} />
                  {label}
                </span>
              ))}
            </div>
          </div>
          <MonthlyMixChart data={monthlyActivity} />
        </GlassCard>
      </div>

      {/* ── Solicitor exchange performance ─────────────────────────────────── */}
      {!!solicitorStats?.length && (
        <GlassCard glassId="analytics-list-card" label="Analytics · List card" defaultVariant="v05" data-bloom style={{ borderRadius: "var(--agent-radius-xl)", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "0.5px solid var(--agent-border-subtle)" }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>Solicitor exchange performance</p>
            <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>Average days from instruction to exchange · fastest first</p>
          </div>
          {solicitorStats.map((s, i) => {
            const badge = speedBadge(s.avgDaysToExchange);
            return (
              <div
                key={s.firmId}
                className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
                style={{ padding: "11px 20px", borderTop: i > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined }}
              >
                <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)" }}>{s.firmName}</p>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{s.exchangeCount} {s.exchangeCount === 1 ? "exchange" : "exchanges"}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-primary)", minWidth: 64, textAlign: "right" }}>{s.avgDaysToExchange} days</span>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 9px", borderRadius: 99, background: badge.bg, color: badge.color, border: `1px solid ${badge.border}` }}>{badge.label}</span>
                </div>
              </div>
            );
          })}
        </GlassCard>
      )}

      {/* ── Solicitor referral income by firm ─────────────────────────────── */}
      {supportingSections}
      </div>
      </TodoTabs>
    </BloomStage>
  );
}

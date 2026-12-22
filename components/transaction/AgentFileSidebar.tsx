"use client";

// Overview restyle 2026-07-03 — new agent-side sidebar for the file
// detail page. Renders 5 stacked cards matching the mock:
//
//   1. Sale health   - status glyph + progress bar + time on file +
//                      current stage + risk level + "View health details"
//   2. Key dates     - exchange forecast + completion forecast + weeks
//                      to exchange + "View full forecast"
//   3. Agent         - owner name + firm + email + "Message agent"
//                      button (hidden when the viewer IS the agent)
//   4. Fees          - purchase price + agent fee + progressor fee +
//                      total. Edit link if allowed.
//   5. Quick links   - Open in client portal / View file documents /
//                      Send secure message
//
// The old TransactionSidebar.tsx remains in place for the internal
// dashboard file page (/transactions/[id]) to avoid churning that
// surface. The two implementations will converge later.

import { useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { buildCheckInMessage, type DueStep } from "@/lib/chase/step-questions";
import { markStepsChasedAction } from "@/app/actions/tasks";
import { formatPrice, formatFee, calculateOurFee, feeExVat, feeVatPortion } from "@/lib/services/fees";
import { sendQuoteLinkToBuyerAction } from "@/app/actions/send-quote-link";
import { formatWeekCommencing } from "@/lib/utils/format-predicted-band";
import { formatTimeToExchange } from "@/lib/utils/format-time-to-exchange";
import { AgentFeeInline } from "@/components/transaction/AgentFeeInline";
import { PreviousSalesCard } from "@/components/transaction/PreviousSalesCard";
import type { PreviousSale } from "@/lib/services/previous-sales";
import { StampDutyQuickAction } from "@/components/transaction/StampDutyDrawer";
import { CompletionDateInline } from "@/components/transaction/CompletionDateInline";
import { useTabContext } from "@/components/transaction/TabContext";
import { calculateRiskScore, RISK_CONFIG, type RiskInput } from "@/lib/services/risk";
import { Heartbeat, CalendarBlank, Storefront, CurrencyGbp, EnvelopeSimple, Wrench, CopySimple, Check, ArrowClockwise } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/GlassCard";
import { PropertyFlagsCard } from "@/components/transaction/PropertyFlagsCard";
import { LinkArrow } from "@/components/ui/LinkArrow";
import { UserAvatar } from "@/components/ui/Avatar";
import type { ProgressResult } from "@/lib/services/fees";
import type { ClientType, Tenure, PurchaseType, FeeVatTreatment } from "@prisma/client";

type KeyDate = { name: string; code?: string; eventDate: Date };

// Concise labels for the compact "Milestone dates" list — the full milestone
// names (e.g. "Buyer has booked a Level 2 or Level 3 survey") are too long for
// a sidebar row. Only the four event-date milestones ever appear here. Falls
// back to the full name if an unmapped code shows up.
const KEY_DATE_LABEL: Record<string, string> = {
  PM6: "Lender valuation booked",
  PM9: "Level 2/3 survey booked",
  PM26: "Contracts exchanged",
  PM27: "Sale completed",
};

type Props = {
  transaction: {
    id: string;
    propertyAddress: string;
    purchasePrice: number | null;
    tenure: Tenure | null;
    purchaseType: PurchaseType | null;
    isShareOfFreehold: boolean;
    hasManagementPack: boolean;
    isSharedOwnership: boolean;
    chainLinkId?: string | null;
    overridePredictedDate: Date | null;
    completionDate: Date | null;
    agentFeeAmount: number | null;
    agentFeePercent: number | null;
    agentFeeIsVatInclusive: boolean | null;
    referralFee?: number | null;
    referralFeeVat?: FeeVatTreatment | null;
    referredFirmName?: string | null;
    referredFirmId?: string | null;
    brokerReferralFee?: number | null;
    brokerReferralFeeVat?: FeeVatTreatment | null;
    brokerFirmName?: string | null;
    onwardBrokerReferralFee?: number | null;
    onwardBrokerReferralFeeVat?: FeeVatTreatment | null;
    onwardBrokerFirmName?: string | null;
    serviceType?: "self_managed" | "outsourced" | null;
    freeOnExchange?: boolean | null;
    firstOutsourcedFree?: boolean | null;
  };
  recommendedFirms?: { id: string; name: string; defaultReferralFeePence: number | null }[] | null;
  assignedUser: {
    clientType: ClientType;
    legacyFee: number | null;
    name?: string | null;
    image?: string | null;
  } | null;
  agencyFeeOverride?: { feeTier: ClientType; legacyOutsourcedFeePence: number | null } | null;
  agentUser?: { id: string; name: string; email: string; firmName: string | null; image?: string | null; role?: string | null } | null;
  // The ORIGINAL adder, present only when the file's been reassigned (differs from
  // agentUser). Shows as "Added by" above the current "Assigned to" owner.
  originalAgentUser?: { id: string; name: string; image?: string | null; role?: string | null } | null;
  // In-house progression: show the Client manager + Progressor as two entries
  // (Option B — the Progressor entry shows even when empty, as "Not assigned yet").
  inHouseProgressor?: boolean;
  inHouseProgressorName?: string | null;
  inHouseProgressorImage?: string | null;
  progress: ProgressResult;
  keyDates?: KeyDate[];
  exchangeConfirmed?: boolean;
  // The actual exchange date — once exchanged, the key-dates "Exchange forecast"
  // row is replaced by an "Exchanged on {date}" row.
  exchangedOn?: Date | null;
  // Sale has completed (status completed / VM20 / PM27). With exchangeConfirmed,
  // drives the Sale-health label to a terminal "Exchanged" / "Completed" instead
  // of a pace word (critique 2026-10-02).
  completed?: boolean;
  showOurFee?: boolean;
  // Externally-progressed file: the managing progression business's name. When
  // set, the "Progressor fee" deduction uses that business's rate card (below)
  // instead of TSP's fee, the time-split's team row names this business, and the
  // TSP free-trial copy is suppressed. Null for TSP/self files (unchanged).
  progressorName?: string | null;
  progressorRateCardFeePence?: number | null;
  // When true (the viewer is the external progression-business owner), show a
  // "Your fee" row with their own rate-card earnings on this file. Distinct from
  // the agency's income waterfall, which stays agency-facing.
  showOwnProgressorEarnings?: boolean;
  fileTime?: { agentSeconds: number; teamSeconds: number; totalSeconds: number; lastActiveAt: Date | null; hasLiveSession: boolean };
  // Internal staff (SP/admin/superadmin) see the agent vs our-team time split.
  isInternal?: boolean;
  canEditSaleDetails?: boolean;
  hideCommercialFields?: boolean;
  agentSlot?: React.ReactNode;
  // Optional risk input; when supplied the Sale health card renders the
  // Low / Medium / High badge. When not supplied that row is hidden.
  riskInput?: RiskInput | null;
  // Session viewer id used to hide the "Message agent" button when the
  // viewer IS the owner agent (self-mail is a no-op).
  currentUserId?: string | null;
  // 2026-07-06 mock: Last activity timestamp on the file, shown as a
  // relative-time row in the Sale health card.
  lastActivityAt?: Date | null;
  // Fallen-through sales (critique #12) — renders the "Previous sales" card
  // between Fees and Quick links. Empty → card hidden.
  previousSales?: PreviousSale[];
  // 2026-08-19: WhatsApp check-in copy (quick links). Each side carries
  // its outstanding-step questions (firm name pre-interpolated) plus the
  // client headcount for the group greeting; the message itself is built
  // at click time so the greeting matches the agent's clock. A side with
  // no due steps hides its row. transactionId feeds the one-tap
  // mark-as-chased follow-up.
  checkIn?: {
    transactionId: string;
    seller: CheckInSide;
    buyer: CheckInSide;
  };
  // The TSP vetted-surveyor quote flow (the "Send survey quote link" quick action)
  // is for TSP-progressed files only. External-business-outsourced and self-managed
  // files don't get it, so the button is hidden.
  offersTspProviders?: boolean;
};

type CheckInSide = { steps: DueStep[]; clientCount: number };

const PHASE_LABELS: Record<string, string> = {
  onboarding:   "Onboarding",
  conveyancing: "Conveyancing",
  pre_exchange: "Exchange",
  post_exchange: "Exchanged",
};

// Local Risk-level labels for the Sale-health row.
// RISK_CONFIG.low.label = "On track" globally (used by RiskScoreWidget and
// RiskBadgeWithPopover), but here we want the risk level to read Low /
// Medium / High so it doesn't duplicate the file's on-track pill at the
// top of the same card. Scoped override, no global change.
const RISK_LEVEL_LABEL: Record<string, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const TRACK_HEALTH: Record<string, { label: string; blurb: string; color: string; bg: string }> = {
  on_track:  { label: "On track",   blurb: "Everything looks good.",                       color: "#047857", bg: "rgba(16, 185, 129, 0.14)" },
  at_risk:   { label: "At risk",    blurb: "Behind the 12-week pace.",                     color: "#b45309", bg: "rgba(245, 158, 11, 0.14)" },
  off_track: { label: "Off track",  blurb: "Well behind the 12-week pace.",                color: "#b91c1c", bg: "rgba(220, 38, 38, 0.14)"  },
  unknown:   { label: "Just started", blurb: "Not enough activity yet to score.",          color: "#1d4ed8", bg: "rgba(59, 130, 246, 0.12)" },
  on_hold:   { label: "On hold",    blurb: "Frozen, no signals accumulating.",             color: "#475569", bg: "rgba(100, 116, 139, 0.14)" },
};

function fmtLastActivity(at: Date | null | undefined): string | null {
  if (!at) return null;
  const now = new Date();
  const d = new Date(at);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfEvent = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((startOfToday.getTime() - startOfEvent.getTime()) / 86400000);
  const timeText = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (diffDays <= 0) return `Today, ${timeText}`;
  if (diffDays === 1) return `Yesterday, ${timeText}`;
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function fmtTime(seconds: number): string {
  if (seconds < 60) return "Under a minute";
  if (seconds < 120) return "1 min";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} mins`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (seconds < 86400) {
    if (m === 0) return h === 1 ? "1 hour" : `${h} hours`;
    return `${h}h ${m}m`;
  }
  const d = Math.floor(seconds / 86400);
  if (d < 7) return d === 1 ? "1 day" : `${d} days`;
  const w = Math.floor(d / 7);
  if (d < 30) return w === 1 ? "1 week" : `${w} weeks`;
  const mo = Math.floor(d / 30);
  return mo <= 1 ? "over a month" : `${mo} months`;
}

// The agent's job title for the self-managed Agent card. Agency agents are
// directors or negotiators; internal/other roles fall back to "Agent".
function agentRoleLabel(role: string | null | undefined): string {
  switch (role) {
    case "director": return "Director";
    case "negotiator": return "Negotiator";
    case "sales_progressor": return "Progressor";
    case "admin":
    case "superadmin": return "Admin";
    default: return "Agent";
  }
}

// One person on the self-managed Agent card: job title + avatar + name, with an
// optional light "(Added)" / "(Assigned)" marker once the file's changed hands.
function AgentPersonRow({ role, name, image, marker }: {
  role: string | null | undefined;
  name: string;
  image: string | null | undefined;
  marker?: "Added" | "Assigned";
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ flexShrink: 0 }}>
        <UserAvatar user={{ name, image: image ?? null }} size={32} />
      </span>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 10.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted)" }}>{agentRoleLabel(role)}</p>
        <p style={{ margin: "1px 0 0", fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {name}
          {marker && <span style={{ fontWeight: 400, color: "var(--agent-text-muted)", marginLeft: 6 }}>({marker})</span>}
        </p>
      </div>
    </div>
  );
}

export function AgentFileSidebar({
  transaction,
  assignedUser,
  agencyFeeOverride,
  agentUser,
  originalAgentUser,
  inHouseProgressor,
  inHouseProgressorName,
  inHouseProgressorImage,
  progress,
  keyDates = [],
  exchangeConfirmed = false,
  exchangedOn = null,
  completed = false,
  showOurFee = true,
  progressorName = null,
  progressorRateCardFeePence = null,
  showOwnProgressorEarnings = false,
  recommendedFirms,
  fileTime,
  isInternal = false,
  hideCommercialFields = false,
  canEditSaleDetails = false,
  agentSlot,
  riskInput,
  currentUserId,
  lastActivityAt,
  previousSales = [],
  checkIn,
  offersTspProviders = false,
}: Props) {
  const { setActiveTab } = useTabContext();

  const health = TRACK_HEALTH[progress.onTrack] ?? TRACK_HEALTH.unknown;
  const risk = riskInput ? calculateRiskScore(riskInput) : null;
  const riskConfig = risk && risk.level !== "no_data" ? RISK_CONFIG[risk.level] : null;

  // Once a sale exchanges (then completes) the pace words "On track / Off track"
  // are moot — it's over the line. The Sale-health label reads the terminal
  // state instead, in a settled green (critique 2026-10-02). Completed wins over
  // exchanged. The pace-driven glyph/label colour is swapped for the same green.
  const terminalLabel = completed ? "Completed" : exchangeConfirmed ? "Exchanged" : null;
  const healthLabel = terminalLabel ?? health.label;
  const healthColor = terminalLabel ? "#047857" : health.color;

  // Externally-progressed file (managed by a non-TSP progression business): the
  // agency pays the progressor, not us, so the deduction is that business's own
  // rate-card fee and TSP's billing rules (free-on-exchange, first-outsourced-
  // free trial, free-plan agency) don't apply.
  const isProgressorManaged = !!progressorName && transaction.serviceType === "outsourced";

  // Fee arithmetic — self-progress is free (2026-08 model); outsourced honours
  // SP override → agency legacy → sliding scale via calculateOurFee. An
  // externally-progressed file uses the progressor's rate card instead.
  const ourFee = isProgressorManaged
    ? { fee: progressorRateCardFeePence, label: progressorRateCardFeePence != null ? formatFee(progressorRateCardFeePence) : "" }
    : transaction.serviceType === "self_managed"
      ? { fee: 0, label: "Free" }
      : assignedUser
        ? calculateOurFee(assignedUser.clientType, assignedUser.legacyFee, transaction.purchasePrice, agencyFeeOverride ?? null)
        : agencyFeeOverride?.feeTier === "legacy" && agencyFeeOverride.legacyOutsourcedFeePence != null
          ? { fee: agencyFeeOverride.legacyOutsourcedFeePence, label: formatFee(agencyFeeOverride.legacyOutsourcedFeePence) }
          : { fee: null, label: "" };

  const agentFeeCalcPence: number | null =
    transaction.agentFeeAmount != null
      ? transaction.agentFeeAmount
      : transaction.agentFeePercent != null && transaction.purchasePrice != null
        ? Math.round(transaction.purchasePrice * Number(transaction.agentFeePercent) / 100)
        : null;

  // Free-plan agencies (Agency.feeTier === "free") are never charged the
  // progressor fee, on any file — hide the row and keep it out of net income,
  // even on files that pre-date the plan flip (whose freeOnExchange may still
  // be false until the retroactive stamp runs).
  const agencyIsFree = agencyFeeOverride?.feeTier === "free";
  const progressorFeePence = isProgressorManaged
    ? (showOurFee && ourFee.fee != null ? ourFee.fee : 0)
    : (showOurFee && ourFee.fee != null && !transaction.freeOnExchange && !transaction.firstOutsourcedFree && !agencyIsFree ? ourFee.fee : 0);
  // Whether to surface a progressor-fee line at all (charged or "Free"). On an
  // externally-progressed file the TSP free-plan rule doesn't gate it.
  const showProgressorRow = isProgressorManaged
    ? (showOurFee && ourFee.fee != null)
    : (showOurFee && ourFee.fee != null && !agencyIsFree);
  const hasTotal = agentFeeCalcPence != null;

  const agentFeeValue = transaction.agentFeeAmount
    ? `${formatFee(transaction.agentFeeAmount)}${transaction.agentFeeIsVatInclusive === false ? " + VAT" : transaction.agentFeeIsVatInclusive === true ? " inc VAT" : ""}`
    : transaction.agentFeePercent
      ? `${Number(transaction.agentFeePercent).toFixed(2)}%${transaction.agentFeeIsVatInclusive === false ? " + VAT" : ""}${transaction.purchasePrice ? ` = ${formatFee(Math.round(transaction.purchasePrice * Number(transaction.agentFeePercent) / 100))}` : ""}`
      : "–";

  const VAT = 1.2;

  // Referral income, each stated ex VAT per its own treatment. feeExVat /
  // feeVatPortion are the shared helpers in fees.ts so this card and every
  // income report agree exactly.
  const referralsExVat =
    feeExVat(transaction.referralFee, transaction.referralFeeVat)
    + feeExVat(transaction.brokerReferralFee, transaction.brokerReferralFeeVat)
    + feeExVat(transaction.onwardBrokerReferralFee, transaction.onwardBrokerReferralFeeVat);

  // Agent fee ex VAT. It's always "+ VAT" at the end of the day — the VAT is
  // collected for HMRC, never the agency's income — so income is stated ex VAT.
  // A null flag is treated as exclusive.
  const agentFeeExVatPence: number | null =
    agentFeeCalcPence == null
      ? null
      : transaction.agentFeeIsVatInclusive === true
        ? Math.round(agentFeeCalcPence / VAT)
        : agentFeeCalcPence;

  // Gross = fee income ex VAT (+ referrals). Net = gross less the progressor fee
  // (a flat charge, no VAT applied yet). So gross − progressor = net, exactly.
  const grossIncomePence: number | null =
    agentFeeExVatPence != null ? agentFeeExVatPence + referralsExVat : null;
  const netTotalPence: number = (grossIncomePence ?? 0) - progressorFeePence;

  // Output VAT collected across the agent fee + any VATable referrals. Money
  // held for HMRC, not income — surfaced as a muted footnote only.
  const agentFeeVatPence =
    agentFeeCalcPence == null || agentFeeExVatPence == null
      ? 0
      : transaction.agentFeeIsVatInclusive === true
        ? agentFeeCalcPence - agentFeeExVatPence
        : Math.round(agentFeeCalcPence * VAT) - agentFeeCalcPence;
  const vatToCollectPence =
    agentFeeVatPence
    + feeVatPortion(transaction.referralFee, transaction.referralFeeVat)
    + feeVatPortion(transaction.brokerReferralFee, transaction.brokerReferralFeeVat)
    + feeVatPortion(transaction.onwardBrokerReferralFee, transaction.onwardBrokerReferralFeeVat);

  const showMessageAgent = !!(agentUser && agentUser.email && currentUserId !== agentUser.id);

  return (
    <div className="agent-bloom-stagger" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* ─── 1. Sale health ────────────────────────────────────────────── */}
      <GlassCard glassId="sidebar-sale-health" label="Sidebar · Sale health" defaultVariant="v06" style={{ padding: "14px 16px", borderRadius: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <span style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 26, height: 26,
            color: healthColor,
          }}>
            <Heartbeat size={24} weight="regular" />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)" }}>Sale health</p>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: healthColor }}>{healthLabel}</p>
          </div>
        </div>

        {/* 2026-07-06 audit fix: blurb line dropped (redundant with the
            pill above), Progress bar dropped (redundant with hero ring
            + stats strip). Card is now pill + rows + link. */}
        <div style={{ marginTop: 4 }}>
          {/* Always the real time spent on the file (session tracking), floored to
              "Under a minute" so it never reads 0. The sale's calendar age lives
              elsewhere (hero + health details) — this row is effort, not age. */}
          {/* Withheld (fileTime undefined) when a progression business hides the
              effort figure from the agencies it progresses for — see SidebarPanel. */}
          {fileTime && <SidebarRow label="Time on file" value={fmtTime(fileTime.totalSeconds)} />}
          {(isInternal || isProgressorManaged) && fileTime && fileTime.totalSeconds > 0 && (
            <>
              <SidebarRow label="Agent" labelStyle={{ paddingLeft: 12 }} value={fileTime.agentSeconds > 0 ? fmtTime(fileTime.agentSeconds) : "–"} />
              <SidebarRow label={isProgressorManaged ? `${progressorName} team` : "Our team"} labelStyle={{ paddingLeft: 12 }} value={fileTime.teamSeconds > 0 ? fmtTime(fileTime.teamSeconds) : "–"} />
            </>
          )}
          {progress.fileLevelPhase && (
            <SidebarRow label="Stage" value={PHASE_LABELS[progress.fileLevelPhase] ?? progress.fileLevelPhase} />
          )}
          {riskConfig && !exchangeConfirmed && (
            <SidebarRow
              label="Risk level"
              value={<span style={{
                fontSize: 12, fontWeight: 600, color: riskConfig.color,
              }}>
                {RISK_LEVEL_LABEL[risk!.level] ?? riskConfig.label}
              </span>}
            />
          )}
          {fmtLastActivity(lastActivityAt) && (
            <SidebarRow label="Last activity" value={fmtLastActivity(lastActivityAt)!} />
          )}
        </div>

        {/* Health meter + "View health details" link. Both are a fall-through
            health readout, so once contracts exchange they go — the sale is
            committed and there's nothing left to assess. The Overview risk card
            they linked to is hidden at the same point (critique 2026-10-02). */}
        {!exchangeConfirmed && (
          <>
            {/* Health meter - subtle bar at the bottom of the card, tinted by
                onTrack. Not a duplicate of the hero ring (that's the number
                reading); this is a color-coded visual health indicator for
                the whole card. 2026-07-06 mock addition. */}
            <div style={{
              marginTop: 12,
              height: 4,
              background: "rgba(15, 23, 42, 0.05)",
              borderRadius: 999,
              overflow: "hidden",
            }}>
              <div style={{
                height: "100%",
                width: `${Math.max(progress.percent, 4)}%`,
                background: progress.onTrack === "on_track" ? "var(--agent-success, #10b981)"
                  : progress.onTrack === "at_risk" ? "var(--agent-warning, #f59e0b)"
                  : progress.onTrack === "off_track" ? "var(--agent-danger, #ef4444)"
                  : "rgba(15, 23, 42, 0.2)",
                borderRadius: 999,
                transition: "width 700ms ease-out",
              }} />
            </div>

            <button
              type="button"
              onClick={() => {
                // Scroll to the risk score widget on the Overview tab.
                const el = document.getElementById("risk-score");
                if (el) {
                  el.scrollIntoView({ behavior: "smooth", block: "start" });
                } else {
                  setActiveTab("overview");
                }
              }}
              className="agent-link"
              style={{
                fontSize: 11,
                marginTop: 10,
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              View health details <LinkArrow />
            </button>
          </>
        )}
      </GlassCard>

      {/* ─── 2. Key dates ─────────────────────────────────────────────── */}
      <GlassCard glassId="sidebar-key-dates" label="Sidebar · Key dates" defaultVariant="v06" style={{ padding: "14px 16px", borderRadius: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <span style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 26, height: 26,
            color: "var(--agent-coral-deep)",
          }}>
            <CalendarBlank size={20} weight="regular" />
          </span>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)" }}>Key dates</p>
        </div>

        {/* 12-week target — always shown now (was hidden during onboarding). */}
        <SidebarRow
          label="12-week target"
          value={progress.twelveWeekTarget
            ? progress.twelveWeekTarget.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
            : "–"}
        />
        {exchangeConfirmed ? (
          <SidebarRow
            label="Exchanged on"
            value={<span style={{ color: "var(--agent-text-primary)" }}>
              {exchangedOn
                ? new Date(exchangedOn).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
                : "–"}
            </span>}
          />
        ) : (
          // Forecast is now always shown agent-side (the model already drives
          // the countdown below). A manual override renders as an exact blue
          // date; otherwise the median prediction as a "W/C" week. Portal stays
          // gated separately — this is agent-only.
          <SidebarRow
            label="Est. ready to exchange"
            value={<span style={{ color: transaction.overridePredictedDate ? "#1d4ed8" : "var(--agent-text-primary)" }}>
              {progress.predictedExchangeDate
                ? transaction.overridePredictedDate
                  ? progress.predictedExchangeDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
                  : formatWeekCommencing(progress.predictedExchangeDate)
                : "–"}
            </span>}
          />
        )}
        <CompletionDateInline
          transactionId={transaction.id}
          completionDate={transaction.completionDate ?? null}
          exchangeConfirmed={exchangeConfirmed}
        />
        {progress.weeksRemaining !== null && !exchangeConfirmed && (() => {
          // Companion countdown to the same predicted date, rounded to whole
          // weeks and read as "Approx N weeks". formatTimeToExchange still
          // carries the amber threshold + the "Any day now" edge.
          const t = formatTimeToExchange(progress.predictedExchangeDate ?? null, progress.weeksRemaining);
          const days = progress.predictedExchangeDate
            ? Math.ceil((progress.predictedExchangeDate.getTime() - Date.now()) / 86400000)
            : progress.weeksRemaining * 7;
          const wk = Math.round(days / 7);
          const text = t.text === "Any day now"
            ? t.text
            : wk < 1
              ? `Approx ${Math.max(days, 1)} day${days === 1 ? "" : "s"}`
              : `Approx ${wk} week${wk === 1 ? "" : "s"}`;
          return (
            <SidebarRow
              label="Time to exchange"
              value={<span style={{ color: t.amber ? "#b45309" : "var(--agent-text-primary)" }}>{text}</span>}
            />
          );
        })()}
        {transaction.chainLinkId && !exchangeConfirmed && (
          <p style={{ fontSize: 10, color: "var(--agent-text-muted)", fontStyle: "italic", marginTop: 8 }}>
            Estimated ready-to-exchange date for this sale only. Chain not included.
          </p>
        )}

        {keyDates.length > 0 && (
          <div style={{ borderTop: "0.5px solid var(--agent-border-default)", paddingTop: 10, marginTop: 10 }}>
            <p style={{
              margin: "0 0 6px",
              fontSize: 10,
              fontWeight: 600,
              color: "var(--agent-text-muted)",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}>Milestone dates</p>
            {keyDates.map((kd, i) => {
              const isPast = kd.eventDate < new Date();
              const label = (kd.code && KEY_DATE_LABEL[kd.code]) || kd.name;
              const day = kd.eventDate.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
              const year = kd.eventDate.getFullYear();
              // Date-led calendar row (artifact option C): the date leads in a
              // fixed column, step name to the right. Past reads muted; no
              // repeated "(past)" tag.
              return (
                <div
                  key={kd.code ?? kd.name}
                  style={{
                    display: "flex", alignItems: "center", gap: 11, padding: "6px 0",
                    borderTop: i > 0 ? "0.5px solid var(--agent-border-subtle)" : undefined,
                  }}
                >
                  <div style={{ flexShrink: 0, width: 48, textAlign: "center" }}>
                    <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "-0.01em", lineHeight: 1, fontVariantNumeric: "tabular-nums", color: isPast ? "var(--agent-text-muted)" : "var(--agent-text-primary)" }}>{day}</div>
                    <div style={{ fontSize: 9.5, marginTop: 2, color: "var(--agent-text-muted)", fontVariantNumeric: "tabular-nums" }}>{year}</div>
                  </div>
                  <div style={{ width: 1, alignSelf: "stretch", background: "var(--agent-border-default)", flexShrink: 0 }} />
                  <span style={{ fontSize: 12, lineHeight: 1.3, color: isPast ? "var(--agent-text-secondary)" : "var(--agent-text-primary)" }}>{label}</span>
                </div>
              );
            })}
          </div>
        )}

      </GlassCard>

      {/* ─── 3. Agent ─────────────────────────────────────────────────── */}
      {agentUser && (
        <GlassCard glassId="sidebar-agent" label="Sidebar · Agent" defaultVariant="v06" style={{ padding: "14px 16px", borderRadius: 10 }}>
          {inHouseProgressor ? (
            <>
              {/* Client manager (the agency person who agreed the sale). */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ flexShrink: 0 }}>
                  <UserAvatar user={{ name: agentUser.name, image: agentUser.image ?? null }} size={32} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 10.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted)" }}>Client manager</p>
                  <p style={{ margin: "1px 0 0", fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{agentUser.name}</p>
                </div>
              </div>

              {/* Progressor (the in-house progressor running the file). Shows even
                  when none is set yet, so the gap is visible. */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, paddingTop: 14, borderTop: "0.5px solid var(--agent-border-subtle)" }}>
                <span style={{ flexShrink: 0 }}>
                  {inHouseProgressorName ? (
                    <UserAvatar user={{ name: inHouseProgressorName, image: inHouseProgressorImage ?? null }} size={32} />
                  ) : (
                    <span style={{ width: 32, height: 32, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--agent-surface-elevated)", border: "0.5px dashed var(--agent-border-default)", color: "var(--agent-text-muted)", fontSize: 14, fontWeight: 600 }}>?</span>
                  )}
                </span>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 10.5, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--agent-text-muted)" }}>Progressor</p>
                  <p style={{ margin: "1px 0 0", fontSize: 13, fontWeight: 600, color: inHouseProgressorName ? "var(--agent-text-primary)" : "var(--agent-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {inHouseProgressorName ?? "Not assigned yet"}
                  </p>
                </div>
              </div>

              {agentSlot && <div style={{ marginTop: 12 }}>{agentSlot}</div>}
            </>
          ) : transaction.serviceType === "outsourced" ? (
            <>
              {/* Outsourced: the agent is an EXTERNAL estate-agency contact, so the
                  storefront + firm + email + Message agent all earn their place. */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <span style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  width: 26, height: 26,
                  color: "var(--agent-text-secondary)",
                }}>
                  <Storefront size={20} weight="regular" />
                </span>
                <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)" }}>Agent</p>
              </div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>{agentUser.name}</p>
              {agentUser.firmName && (
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--agent-text-secondary)" }}>{agentUser.firmName}</p>
              )}
              <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--agent-text-muted)" }}>{agentUser.email}</p>

              {showMessageAgent && (
                <a
                  href={`mailto:${agentUser.email}?subject=${encodeURIComponent(`Update on ${transaction.propertyAddress}`)}`}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    marginTop: 12,
                    padding: "7px 12px",
                    fontSize: 12, fontWeight: 600,
                    color: "var(--agent-text-primary)",
                    background: "var(--agent-surface-elevated)",
                    border: "0.5px solid var(--agent-border-default)",
                    borderRadius: 8,
                    textDecoration: "none",
                  }}
                  className="agent-hover-row"
                >
                  <EnvelopeSimple size={13} weight="regular" />
                  Message agent
                </a>
              )}

              {agentSlot && <div style={{ marginTop: 12 }}>{agentSlot}</div>}
            </>
          ) : (
            <>
              {/* Self-managed: colleague(s) in the viewer's own agency. Once a file
                  has changed hands, the ORIGINAL adder stays on top ("Added") and
                  the current owner sits underneath ("Assigned"); a fresh file shows
                  just the one person. */}
              {originalAgentUser ? (
                <>
                  <AgentPersonRow role={originalAgentUser.role} name={originalAgentUser.name} image={originalAgentUser.image} marker="Added" />
                  <div style={{ marginTop: 14, paddingTop: 14, borderTop: "0.5px solid var(--agent-border-subtle)" }}>
                    <AgentPersonRow role={agentUser.role} name={agentUser.name} image={agentUser.image} marker="Assigned" />
                  </div>
                </>
              ) : (
                <AgentPersonRow role={agentUser.role} name={agentUser.name} image={agentUser.image} />
              )}

              {agentSlot && <div style={{ marginTop: 12 }}>{agentSlot}</div>}
            </>
          )}
        </GlassCard>
      )}

      {/* ─── 4. Fees ──────────────────────────────────────────────────── */}
      <GlassCard glassId="sidebar-fees" label="Sidebar · Fees" defaultVariant="v06" style={{ padding: "14px 16px", borderRadius: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              width: 26, height: 26,
              color: "var(--agent-text-secondary)",
            }}>
              <CurrencyGbp size={20} weight="regular" />
            </span>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--agent-text-secondary)" }}>Fees</p>
          </div>
        </div>

        <SidebarRow label="Purchase price" value={formatPrice(transaction.purchasePrice) ?? "–"} />
        {hideCommercialFields ? (
          <SidebarRow label="Agent fee" value={agentFeeValue} />
        ) : (
          <AgentFeeInline
            transactionId={transaction.id}
            agentFeeAmount={transaction.agentFeeAmount}
            agentFeePercent={transaction.agentFeePercent}
            agentFeeIsVatInclusive={transaction.agentFeeIsVatInclusive}
            purchasePrice={transaction.purchasePrice}
          />
        )}
        {((recommendedFirms != null && recommendedFirms.length > 0) || transaction.referredFirmName) && (
          <SidebarRow
            label="Solicitor referral"
            value={transaction.referredFirmName
              ? (transaction.referralFee != null ? formatFee(transaction.referralFee) : "–")
              : "–"}
          />
        )}
        {transaction.brokerFirmName && (
          <SidebarRow
            label="Broker referral"
            value={transaction.brokerReferralFee != null ? formatFee(transaction.brokerReferralFee) : "–"}
          />
        )}
        {transaction.onwardBrokerFirmName && (
          <SidebarRow
            label="Seller broker referral"
            value={transaction.onwardBrokerReferralFee != null ? formatFee(transaction.onwardBrokerReferralFee) : "–"}
          />
        )}
        {/* Progression-business owner's own earnings on this file (their rate
            card for the agency). Shown only to the owner; kept separate from the
            agency income waterfall below, which stays agency-facing. */}
        {showOwnProgressorEarnings && progressorRateCardFeePence != null && (
          <div style={{ borderTop: "0.5px solid var(--agent-border-default)", marginTop: 10, paddingTop: 10 }}>
            <SidebarRow
              label="Your fee"
              value={<span style={{ fontSize: 14, fontWeight: 700, color: "var(--agent-coral-deep)", fontVariantNumeric: "tabular-nums" }}>{formatFee(progressorRateCardFeePence)}</span>}
            />
          </div>
        )}
        {hasTotal && (
          <div style={{ borderTop: "0.5px solid var(--agent-border-default)", marginTop: 10, paddingTop: 10 }}>
            {/* A charged progressor fee shows the ex-VAT gross, the fee coming
                off as a deduction, then net — so the cost is visible and the
                three numbers reconcile (gross − fee = net). When it's free (or
                hidden), gross == net, so a single Net income line is enough. */}
            {progressorFeePence > 0 && grossIncomePence != null ? (
              <>
                <SidebarRow label="Gross income (ex VAT)" value={<span style={{ color: "var(--agent-text-muted)" }}>{formatFee(grossIncomePence)}</span>} />
                <SidebarRow
                  label="Progressor fee"
                  value={<span style={{ color: "var(--agent-coral)", fontVariantNumeric: "tabular-nums" }}>{"−"}{formatFee(progressorFeePence)}</span>}
                />
              </>
            ) : (
              showProgressorRow && (
                <SidebarRow
                  label="Progressor fee"
                  value={<span style={{ color: "var(--agent-coral)" }} title={!isProgressorManaged && transaction.firstOutsourcedFree ? "Your agency's first outsourced sale is on us." : undefined}>
                    {!isProgressorManaged && transaction.firstOutsourcedFree ? "Free (first file on us)" : "Free"}
                  </span>}
                />
              )
            )}
            <SidebarRow
              label="Net income"
              value={<span style={{ fontSize: 14, fontWeight: 700, color: "#047857" }}>{formatFee(netTotalPence)}</span>}
            />
            {/* VAT sits apart from the income waterfall: net is already ex VAT,
                so this is a parallel fact, not a deduction. Money held for HMRC. */}
            {vatToCollectPence > 0 && (
              <p style={{ margin: "4px 0 0", fontSize: 11, color: "var(--agent-text-muted)", lineHeight: 1.4 }}>
                incl. {formatFee(vatToCollectPence)} VAT collected for HMRC
              </p>
            )}
          </div>
        )}
      </GlassCard>

      {/* ─── Property (niche tenure/scheme flags) ─────────────────────── */}
      <PropertyFlagsCard
        transactionId={transaction.id}
        tenure={transaction.tenure}
        purchaseType={transaction.purchaseType}
        isShareOfFreehold={transaction.isShareOfFreehold}
        hasManagementPack={transaction.hasManagementPack}
        isSharedOwnership={transaction.isSharedOwnership}
        canEdit={canEditSaleDetails}
      />

      {/* ─── Previous sales (fallen-through buyers) ───────────────────── */}
      <PreviousSalesCard transactionId={transaction.id} sales={previousSales} />

      {/* ─── 5. Quick links ──────────────────────────────────────────── */}
      <GlassCard glassId="sidebar-quick-links" label="Sidebar · Quick links" defaultVariant="v06" style={{ padding: "14px 16px", borderRadius: 14 }}>
        <p style={{
          margin: "0 0 8px",
          fontSize: 10,
          fontWeight: 600,
          color: "var(--agent-text-muted)",
          textTransform: "uppercase",
          letterSpacing: "0.06em",
        }}>Quick links</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {transaction.purchasePrice != null && transaction.purchasePrice > 0 && (
            <StampDutyQuickAction priceGBP={transaction.purchasePrice / 100} />
          )}
          {/* Outsourced-only agent tools: the SP progressor runs the surveyor
              network and does the client chasing, so the survey-quote nudge and
              the WhatsApp check-in copies are hidden on self-managed files. */}
          {transaction.serviceType === "outsourced" && (
            <>
              {/* Survey-quote link is the TSP provider network — TSP-progressed
                  files only, not external-business-outsourced ones. */}
              {offersTspProviders && <SendQuoteLinkQuickAction transactionId={transaction.id} />}
              {checkIn && checkIn.seller.steps.length > 0 && (
                <CheckInQuickAction label="Copy seller check-in" side={checkIn.seller} transactionId={checkIn.transactionId} />
              )}
              {checkIn && checkIn.buyer.steps.length > 0 && (
                <CheckInQuickAction label="Copy buyer check-in" side={checkIn.buyer} transactionId={checkIn.transactionId} />
              )}
            </>
          )}
        </div>
      </GlassCard>

    </div>
  );
}

function SidebarRow({
  label, value, labelStyle,
}: {
  label: string;
  value: React.ReactNode;
  labelStyle?: React.CSSProperties;
}) {
  return (
    <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      gap: 12,
      padding: "4px 0",
    }}>
      <span style={{ fontSize: 12, color: "var(--agent-text-muted)", ...labelStyle }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--agent-text-primary)", fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{value}</span>
    </div>
  );
}

function SendQuoteLinkQuickAction({ transactionId }: { transactionId: string }) {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<
    | { kind: "idle" }
    | { kind: "ok"; email: string }
    | { kind: "err"; msg: string }
  >({ kind: "idle" });

  function fire() {
    if (pending) return;
    startTransition(async () => {
      const r = await sendQuoteLinkToBuyerAction(transactionId);
      if (r.ok) {
        setStatus({ kind: "ok", email: r.recipientEmail });
        setTimeout(() => setStatus({ kind: "idle" }), 4000);
      } else {
        setStatus({ kind: "err", msg: r.error });
        setTimeout(() => setStatus({ kind: "idle" }), 6000);
      }
    });
  }

  return (
    <>
      <QuickLinkButton
        label={pending ? "Sending…" : "Send survey quote link to buyer"}
        Icon={Wrench}
        onClick={fire}
      />
      {status.kind === "ok" && (
        <p style={{ fontSize: 11, color: "var(--agent-success, #16a34a)", margin: "2px 0 0 34px" }}>
          Sent to {status.email}
        </p>
      )}
      {status.kind === "err" && (
        <p style={{ fontSize: 11, color: "var(--agent-danger, #dc2626)", margin: "2px 0 0 34px" }}>
          {status.msg}
        </p>
      )}
    </>
  );
}

// WhatsApp check-in copy (2026-08-19, upgraded 2026-08-21). Builds the full
// message at click time (greeting matches the agent's clock), copies it, then
// offers a one-tap "mark as chased" follow-up that stamps a manual chase on
// every copied step's open task — same effect as the ↻ Chased button per row.
function CheckInQuickAction({
  label, side, transactionId,
}: {
  label: string;
  side: CheckInSide;
  transactionId: string;
}) {
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);
  const [offerMark, setOfferMark] = useState(false);
  const [markState, setMarkState] = useState<"idle" | "working" | { marked: number }>("idle");

  function copy() {
    const text = buildCheckInMessage({ steps: side.steps, clientCount: side.clientCount });
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setOfferMark(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  function markChased() {
    if (markState !== "idle") return;
    setMarkState("working");
    markStepsChasedAction(transactionId, side.steps.map((s) => s.code), pathname)
      .then((result) => setMarkState({ marked: result.marked }))
      .catch(() => setMarkState("idle"));
  }

  const stepWord = side.steps.length === 1 ? "step" : "steps";
  const markLabel =
    markState === "idle" ? `Mark ${side.steps.length} ${stepWord} as chased`
    : markState === "working" ? "Marking as chased..."
    : markState.marked > 0 ? `${markState.marked} marked as chased`
    : "No open chases to mark";

  return (
    <>
      <QuickLinkButton
        onClick={copy}
        label={copied ? "Copied. Paste into WhatsApp" : label}
        Icon={copied ? Check : CopySimple}
      />
      {offerMark && (
        <QuickLinkButton
          onClick={markChased}
          label={markLabel}
          Icon={typeof markState === "object" ? Check : ArrowClockwise}
        />
      )}
    </>
  );
}

function QuickLinkButton({
  onClick, label, Icon,
}: {
  onClick: () => void;
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Icon: any;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        padding: "8px 6px",
        borderRadius: 8,
        background: "transparent",
        border: "none",
        cursor: "pointer",
        textAlign: "left",
        width: "100%",
        fontFamily: "inherit",
        transition: "background 140ms ease",
      }}
      className="agent-hover-row"
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
        <span style={{
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          width: 26, height: 26,
          color: "var(--agent-text-secondary)",
        }}>
          <Icon size={17} weight="regular" />
        </span>
        <span style={{ fontSize: 13, color: "var(--agent-text-primary)", fontWeight: 500 }}>{label}</span>
      </span>
    </button>
  );
}

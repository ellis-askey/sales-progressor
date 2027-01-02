// Async server component for the Overview tab on the file detail page.
// This is the heaviest tab: it pulls milestones, reminders, activity,
// the broker row and a couple of user records, then composes the file-
// health banner, contacts, next-step, reminders widget, recent activity
// widget, chain summary, solicitor + broker sections, risk widget,
// property intel card, and internal notes.
//
// Why so much in one panel: Overview is what most agents land on when
// they open a file. The grouping mirrors the existing page structure
// so swapping the panel in is a like-for-like move. The Suspense
// boundary lives at the page level — the panel streams in once its
// fan-out resolves.
//
// All shared fetchers go through React.cache() so the milestone,
// reminder-log and activity queries are de-duped with the sidebar and
// the other tabs.

import { prisma } from "@/lib/prisma";
import {
  getMilestonesCached,
  getReminderLogsCached,
  getActivityTimelineCached,
  getAutomatedEmailCountsCached,
  getLastContactedByContactCached,
  getPortalLinkSentByContactCached,
} from "@/lib/services/cached-fetchers";
import { calculateProgress, computeEffectiveStartDate, detectPhase } from "@/lib/services/fees";
import { totalHoldMs } from "@/lib/services/hold-duration";
import { countActionable, countOverdue } from "@/lib/reminders/classify";
import { toUKDateStr } from "@/lib/utils";
import type { ActivityEntry } from "@/lib/services/comms";
import { FileHealthBanner } from "@/components/transaction/FileHealthBanner";
import { ChainReconnectPrompt } from "@/components/transaction/ChainReconnectPrompt";
import { exchangeBlockerLabel } from "@/lib/milestones/exchange-blocker-label";
import { isTerminalSale } from "@/lib/transactions/status";
import { ContactsSection } from "@/components/contacts/ContactsSection";
import type { MilestoneSideState } from "@/components/transaction/NextMilestoneWidget";
import { NextActionCardConsumer } from "@/components/transaction/NextActionCardConsumer";
import { ActivityNotesCard } from "@/components/transaction/ActivityNotesCard";
import { CheckpointsCard } from "@/components/transaction/CheckpointsCard";
import { Suspense, type ReactNode } from "react";
import { PropertyChainCard } from "@/components/transaction/PropertyChainCard";
import { ExchangePushPanel } from "@/components/transaction/ExchangePushPanel";
import { getOnwardTrackerView, getOnwardSignalForFile, getRelatedSaleSignalForFile } from "@/lib/services/onward";
import { resolveDisplayStages } from "@/lib/milestones/display-stages";
import { SolicitorSection } from "@/components/solicitors/SolicitorSection";
import { ClientOwnBrokerRow } from "@/components/transaction/ClientOwnBrokerRow";
import { BrokerContactsList } from "@/components/transaction/BrokerContactsList";
import { ProfessionalsList } from "@/components/transaction/ProfessionalsList";
import { PeoplePanel } from "@/components/transaction/PeoplePanel";
import { WhatsAppGroupControl } from "@/components/contacts/WhatsAppGroupControl";
import { BrokersSection } from "@/components/brokers/BrokersSection";
import { HousingAssociationSection } from "@/components/transaction/HousingAssociationSection";
import { RiskScoreWidget } from "@/components/transaction/RiskScoreWidget";
import { PropertyIntelCard } from "@/components/property/PropertyIntelCard";
import { AiSummaryCard } from "@/components/transaction/AiSummaryCard";
import { Card } from "@/components/ui/Card";
import type { PurchaseType, Tenure, TransactionStatus } from "@prisma/client";

// Match the canonical Prisma include shape used by getTransaction +
// the props ContactsSection requires (phone/email are nullable but not
// optional).
type Contact = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  roleType: string;
  portalToken: string | null;
  createdAt: Date;
  lastVisitedPortalAt?: Date | null;
  unsubscribedAt?: Date | null;
  isPrincipal?: boolean;
  portalEligible?: boolean;
};

type SolicitorContact = { id: string; name: string; phone: string | null; email: string | null; secondaryEmail?: string | null };
type SolicitorFirm = { id: string; name: string };

type Props = {
  transaction: {
    id: string;
    propertyAddress: string;
    purchaseType: PurchaseType | null;
    tenure: Tenure | null;
    isShareOfFreehold: boolean;
    isSharedOwnership: boolean;
    housingAssociationName: string | null;
    housingAssociationContactName: string | null;
    housingAssociationEmail: string | null;
    housingAssociationPhone: string | null;
    status: TransactionStatus;
    createdAt: Date;
    overridePredictedDate: Date | null;
    expectedExchangeDate: Date | null;
    completionDate: Date | null;
    clientEmailsPaused: boolean;
    chainLinkId?: string | null;
    noChainNeededAt?: Date | null;
    chainReconnectPending?: boolean;
    referredFirmId: string | null;
    referralFee: number | null;
    holdPeriods: Array<{ startedAt: Date; endedAt: Date | null }>;
    contacts: Contact[];
    whatsappGroupInviteUrl?: string | null;
    whatsappSellerGroupUrl?: string | null;
    whatsappBuyerGroupUrl?: string | null;
    // Storage path (from the DB row). OverviewPanel signs a fresh URL
    // internally per render for the ContactsSection preview.
    photoStoragePath?: string | null;
    vendorSolicitorFirm?: SolicitorFirm | null;
    vendorSolicitorContact?: SolicitorContact | null;
    purchaserSolicitorFirm?: SolicitorFirm | null;
    purchaserSolicitorContact?: SolicitorContact | null;
  };
  agencyId: string;
  isInternalStaff: boolean;
  // Whether the viewer may run the client intro call. Internal staff always;
  // the agency on a fully in-house (self-managed) sale too. Forwarded to the
  // ContactsSection intro-call gate.
  allowIntroCall?: boolean;
  appointments?: import("@/lib/services/appointments/direct").DirectView[];
  isDirectorRole: boolean;
  currentUserId: string;
  // Session role string — passed to the chain drawer so internal staff can edit
  // chains on outsourced files (the chain rule keys on the exact role, which
  // isInternalStaff can't stand in for: it excludes superadmin, includes viewer).
  currentUserRole?: string | null;
  currentUserName: string;
  currentUserImage?: string | null;
  recommendedFirms?: Array<{ id: string; name: string; defaultReferralFeePence: number | null }> | null;
  // Ellis-only AI summary prototype toggle. When true, the AiSummaryCard
  // renders below the reminders widget on the Overview tab.
  isEllis?: boolean;
  // True when the viewer is an EXTERNAL progression-business progressor (role
  // sales_progressor WITH a progressionBusinessId). Lets them attach a broker on
  // a file they run, while the referral FEE stays agency-only (canEditFee below).
  viewerIsExternalProgressor?: boolean;
  // Always-visible enquiries row (critique #295): rendered above the contacts while
  // the file is at the enquiries stage. Null/absent otherwise. Passed in from the
  // Overview page (it fetches the single-file enquiry row server-side).
  enquiriesSlot?: ReactNode;
};

const EXCHANGE_MILESTONES = new Set(["VM19", "PM26"]);
const COMPLETION_MILESTONES = new Set(["VM20", "PM27"]);
const EXCHANGE_GATES = new Set(["VM18", "PM25"]);

function makeComputeMilestoneSideState(
  completionDate: Date | null,
  todayUKStr: string,
): (milestones: Array<{ id: string; name: string; code: string; isComplete: boolean; isNotRequired: boolean; isAvailable: boolean; eventDateRequired: boolean }>) => MilestoneSideState {
  return (milestones) => {
    const next = milestones.find(
      (m) => !m.isComplete && !m.isNotRequired && m.isAvailable
        && !EXCHANGE_MILESTONES.has(m.code) && !EXCHANGE_GATES.has(m.code) && !COMPLETION_MILESTONES.has(m.code),
    );
    if (next) return { state: "hasNext", milestone: { id: next.id, name: next.name, code: next.code, eventDateRequired: next.eventDateRequired } };

    const hasGatePending = milestones.some((m) => !m.isComplete && !m.isNotRequired && EXCHANGE_GATES.has(m.code));
    if (hasGatePending) return { state: "gatePending", gateType: "exchange_gate" };

    const hasExchangePending = milestones.some((m) => !m.isComplete && !m.isNotRequired && EXCHANGE_MILESTONES.has(m.code));
    if (hasExchangePending) return { state: "gatePending", gateType: "post_exchange" };

    const completionMilestone = milestones.find(
      (m) => COMPLETION_MILESTONES.has(m.code) && !m.isComplete && !m.isNotRequired && m.isAvailable,
    );
    if (completionMilestone) {
      if (completionDate) {
        const cd = new Date(completionDate);
        if (toUKDateStr(cd) > todayUKStr) return { state: "completionPending", completionDate: cd };
      }
      return { state: "hasNext", milestone: { id: completionMilestone.id, name: completionMilestone.name, code: completionMilestone.code, eventDateRequired: completionMilestone.eventDateRequired } };
    }
    return { state: "allComplete" };
  };
}

export async function OverviewPanel({
  transaction,
  agencyId,
  isInternalStaff,
  allowIntroCall = false,
  appointments,
  isDirectorRole,
  currentUserId,
  currentUserRole,
  currentUserName,
  currentUserImage,
  recommendedFirms,
  isEllis = false,
  viewerIsExternalProgressor = false,
  enquiriesSlot,
}: Props) {
  // Pass 3c: pre-load the active round's createdAt so progress + risk
  // calculations can anchor on the active sale's start. Without this the
  // Overview right-rail reads "off track / 8 weeks elapsed" on a freshly-
  // relisted file (the Pass 3b page-level fix isn't enough — Overview
  // recomputes progress in this component using its own anchor).
  //
  // 2026-08-08 perf: activeRound + photo signed-URL moved INTO the
  // Promise.all below. Both used to await serially before the main fan-out
  // (activeRound = 1 DB round-trip; getSignedUrl = 1 Supabase Storage
  // network call). Neither controls flow into the fan-out; both results
  // are read only after the Promise.all resolves.
  const [
    activeRound,
    photoUrl,
    milestoneData,
    reminderLogs,
    activityEntries,
    automatedEmailCounts,
    lastContactedByContactId,
    linkSentByContactId,
    brokerRow,
    emailConn,
  ] = await Promise.all([
    prisma.propertyTransaction
      .findUnique({
        where: { id: transaction.id },
        select: { activeBuyerRound: { select: { id: true, createdAt: true } } },
      })
      .then((r) => r?.activeBuyerRound ?? null)
      .catch(() => null),

    // Sign the property-photo URL per render for the ContactsSection preview.
    // Signed URLs expire after an hour; re-signing each render keeps the
    // preview reliable across long-lived tabs. Null if no photo uploaded.
    transaction.photoStoragePath
      ? import("@/lib/supabase-storage")
          .then(({ getSignedUrl }) => getSignedUrl(transaction.photoStoragePath!, 3600))
          .catch((err) => {
            console.warn("[OverviewPanel] failed to sign property-photo URL", err);
            return null as string | null;
          })
      : Promise.resolve(null as string | null),

    getMilestonesCached(transaction.id, agencyId).catch(() => null),
    getReminderLogsCached(transaction.id, agencyId).catch(() => []),
    getActivityTimelineCached(transaction.id, agencyId).catch(() => []),
    getAutomatedEmailCountsCached(transaction.id).catch(() => ({} as Record<string, number>)),
    getLastContactedByContactCached(transaction.id).catch(() => ({} as Record<string, string>)),
    getPortalLinkSentByContactCached(transaction.id).catch(() => ({} as Record<string, boolean>)),

    prisma.propertyTransaction.findFirst({
      where: isInternalStaff ? { id: transaction.id } : { id: transaction.id, agencyId },
      select: {
        brokerFirmId: true,
        brokerContactId: true,
        brokerReferralFee: true,
        brokerReferralFeeReceived: true,
        purchaserBrokerReferral: true,
        brokerFirm: { select: { id: true, name: true } },
        brokerContact: { select: { id: true, name: true, phone: true, email: true } },
        onwardBrokerFirmId: true,
        onwardBrokerContactId: true,
        onwardBrokerReferralFee: true,
        onwardBrokerReferralFeeReceived: true,
        onwardBrokerReferral: true,
        onwardBrokerFirm: { select: { id: true, name: true } },
        onwardBrokerContact: { select: { id: true, name: true, phone: true, email: true } },
      },
    }).catch(() => null),

    // Mailbox connected? Then sent email is ingested automatically, so the
    // composer's manual "Log an email" option is hidden (critique #6 — the
    // Overview composer is the same CommsEntry as the Activity tab).
    prisma.imapConnection.findFirst({ where: { userId: currentUserId }, select: { id: true } }).catch(() => null),
  ]);

  const activeRoundCreatedAt = activeRound?.createdAt ?? null;
  const progressAnchor = activeRoundCreatedAt ?? transaction.createdAt;

  // ── Progress + on-track signal (driven by milestones + holds) ──────────
  const allMilestones = [
    ...(milestoneData?.vendor ?? []),
    ...(milestoneData?.purchaser ?? []),
  ];
  const completedMilestoneCodes = allMilestones.filter((m) => m.isComplete).map((m) => m.code);
  const allCompletions = allMilestones
    .map((m) => m.completion)
    .filter((c): c is NonNullable<typeof c> => c != null);
  const effectiveStartDate = computeEffectiveStartDate(progressAnchor, allCompletions);
  const holdInput = { status: transaction.status, holdPeriods: transaction.holdPeriods };
  const progress = calculateProgress(
    (milestoneData?.vendor ?? []).map((m) => ({ weight: Number(m.weight), isComplete: m.isComplete, isNotRequired: m.isNotRequired })),
    (milestoneData?.purchaser ?? []).map((m) => ({ weight: Number(m.weight), isComplete: m.isComplete, isNotRequired: m.isNotRequired })),
    progressAnchor,
    transaction.overridePredictedDate ?? null,
    milestoneData ? {
      completedMilestoneCodes,
      purchaseType: transaction.purchaseType ?? null,
      tenure: transaction.tenure ?? null,
      isShareOfFreehold: transaction.isShareOfFreehold,
      effectiveStartDate,
    } : undefined,
    { status: transaction.status, holdMs: totalHoldMs(holdInput) },
  );
  if (milestoneData) {
    progress.fileLevelPhase = detectPhase(new Set(completedMilestoneCodes)).fileLevelPhase;
  }

  // ── "Running late" slip warning (C1) ───────────────────────────────────
  // Fire only when the system predicts exchange more than two weeks past the
  // 12-week target, the estimate is trustworthy (past the onboarding phase),
  // and the file is still live (not on hold, not already exchanged/completed).
  // Name the current blocker: the earliest incomplete exchange-gating step that
  // is unlocked (waiting on someone), else the earliest incomplete one.
  const isExchangedOrDone = completedMilestoneCodes.some(
    (c) => c === "VM19" || c === "PM26" || c === "VM20" || c === "PM27",
  );
  const slipDays = progress.predictedExchangeDate && progress.twelveWeekTarget
    ? Math.round((new Date(progress.predictedExchangeDate).getTime() - new Date(progress.twelveWeekTarget).getTime()) / 86400000)
    : 0;
  const isSlipping =
    !progress.isEarlyEstimate && slipDays > 14 && transaction.status !== "on_hold" && !isTerminalSale(transaction.status) && !isExchangedOrDone;
  const slipBlocker = isSlipping
    ? (() => {
        const blockers = allMilestones
          .filter((m) => !m.isComplete && !m.isNotRequired && m.blocksExchange)
          .sort((a, b) => a.orderIndex - b.orderIndex);
        return blockers.find((m) => m.isAvailable) ?? blockers[0] ?? null;
      })()
    : null;
  const slip = isSlipping && progress.predictedExchangeDate
    ? {
        predictedDateLabel: progress.predictedExchangeDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
        // Friendly "Waiting on ___" fragment rather than the raw step name
        // (critique #8) — e.g. "the deposit transfer", not "Buyer has
        // transferred the deposit".
        bottleneckName: exchangeBlockerLabel(slipBlocker?.code, slipBlocker?.name ?? null),
      }
    : null;

  // ── Reminder summaries ─────────────────────────────────────────────────
  const now = new Date();
  const todayUKStr = toUKDateStr(now);
  const onHold = transaction.status === "on_hold";
  // Terminal files (withdrawn / completed) mute the actionable counts the same
  // way on-hold does — surviving vendor-side reminders must not nag (critique 291).
  const mutedCounts = onHold || isTerminalSale(transaction.status);
  const actionableCount = mutedCounts ? 0 : countActionable(reminderLogs, now);
  const overdueCount = mutedCounts ? 0 : countOverdue(reminderLogs, now);
  const activeReminders = reminderLogs.filter((l) => l.status === "active");

  // NextActionCard input — top non-snoozed reminder + its earliest pending
  // chase task ID. The card falls back to the next milestone if no reminder
  // is active. Kept to a single call-to-action per file, not one per side.
  const topActiveReminder = activeReminders
    .filter((l) => !l.snoozedUntil || new Date(l.snoozedUntil) <= now)
    .sort((a, b) => new Date(a.nextDueDate).getTime() - new Date(b.nextDueDate).getTime())[0] ?? null;
  // When nothing is live, fall back to the soonest-waking SNOOZED reminder so the
  // hero reads "Snoozed until <date>" rather than wrongly claiming "No reminder
  // yet" — the step does have a reminder, it's just paused (and it's already
  // listed in Up-next right below).
  const topSnoozedReminder = topActiveReminder
    ? null
    : activeReminders
        .filter((l) => l.snoozedUntil && new Date(l.snoozedUntil) > now)
        .sort((a, b) => new Date(a.snoozedUntil!).getTime() - new Date(b.snoozedUntil!).getTime())[0] ?? null;
  const heroReminderLog = topActiveReminder ?? topSnoozedReminder;
  const topPendingTaskId = heroReminderLog
    ? heroReminderLog.chaseTasks.find((t: { status: string }) => t.status === "pending")?.id ?? null
    : null;
  // Escalated: the hero's pending chase task has been bumped to escalated
  // priority (same test as escalatedCount below). Free — no extra query.
  const heroEscalated = heroReminderLog
    ? heroReminderLog.chaseTasks.some((t: { status: string; priority: string }) => t.status === "pending" && t.priority === "escalated")
    : false;
  // Waiting on the chain: our side is ready (both solicitors confirmed) and the
  // chain link isn't confirmed ready yet. One indexed lookup for the last part.
  const chainLink = transaction.chainLinkId
    ? await prisma.chainLink.findUnique({ where: { id: transaction.chainLinkId }, select: { exchangeReadyConfirmedAt: true } })
    : null;
  const waitingOnChain = transaction.chainLinkId != null
    && completedMilestoneCodes.includes("VM18") && completedMilestoneCodes.includes("PM25")
    && !chainLink?.exchangeReadyConfirmedAt;
  const nextActionReminder = heroReminderLog
    ? {
        ruleName: heroReminderLog.reminderRule.name,
        topTaskId: topPendingTaskId,
        nextDueDate: heroReminderLog.nextDueDate,
        targetMilestoneCode: heroReminderLog.reminderRule.targetMilestoneCode ?? null,
        snoozedUntil: topSnoozedReminder ? topSnoozedReminder.snoozedUntil : null,
        escalated: heroEscalated,
        waitingOnChain,
      }
    : null;

  // "Up next" list for the merged card: the remaining active reminders (soonest
  // first), excluding the one already shown as the hero, so nothing repeats.
  const heroReminderId = heroReminderLog?.id ?? null;
  const otherReminders = [...activeReminders]
    .sort((a, b) => new Date(a.nextDueDate).getTime() - new Date(b.nextDueDate).getTime())
    .filter((l) => l.id !== heroReminderId)
    .slice(0, 3)
    .map((l) => ({ id: l.id, ruleName: l.reminderRule.name, nextDueDate: l.nextDueDate, snoozedUntil: l.snoozedUntil ?? null }));

  // Hold-pile confirmation (critique #280): a survey/valuation the client logged
  // on their portal that WE still owe a confirmation on (PM6/PM9,
  // awaitingBookingConfirmation). It's a concrete thing to action, so it outranks
  // any chase — the card shows it as the hero. Scoped to the active round so a
  // fallen-through buyer's stale row can't surface on a relisted file.
  //
  // Already-past bookings are deliberately NOT heroed here: the card has no
  // silent "Log it" path, so confirming one would email clients about a visit
  // that's already gone. Those stay on the hub's "Surveys & valuations to
  // confirm" card, which offers the correct past-date handling. The card only
  // heroes a booking still to come, or one with no date logged yet (the dateless
  // case still needs a confirmation). Day-granularity in UTC to match the hub.
  const startOfTodayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const pendingBookingConfirmation = await prisma.milestoneCompletion.findFirst({
    where: {
      transactionId: transaction.id,
      awaitingBookingConfirmation: true,
      state: "complete",
      milestoneDefinition: { code: { in: ["PM6", "PM9"] } },
      AND: [
        { OR: [{ eventDate: null }, { eventDate: { gte: startOfTodayUTC } }] },
        ...(activeRound?.id ? [{ OR: [{ buyerRoundId: activeRound.id }, { buyerRoundId: null }] }] : []),
      ],
    },
    orderBy: { eventDate: "asc" },
    select: { milestoneDefinitionId: true, eventDate: true, milestoneDefinition: { select: { code: true } } },
  });
  const nextActionConfirmation = pendingBookingConfirmation
    ? {
        milestoneDefinitionId: pendingBookingConfirmation.milestoneDefinitionId,
        kind: (pendingBookingConfirmation.milestoneDefinition.code === "PM6" ? "valuation" : "survey") as "valuation" | "survey",
        eventDateISO: pendingBookingConfirmation.eventDate ? pendingBookingConfirmation.eventDate.toISOString().slice(0, 10) : null,
      }
    : null;

  // ── Next-step computation per side ─────────────────────────────────────
  const computeSideState = makeComputeMilestoneSideState(transaction.completionDate, todayUKStr);
  const vendorSideState: MilestoneSideState = milestoneData
    ? computeSideState(milestoneData.vendor)
    : { state: "allComplete" };
  const purchaserSideState: MilestoneSideState = milestoneData
    ? computeSideState(milestoneData.purchaser)
    : { state: "allComplete" };

  // ── Risk widget inputs ─────────────────────────────────────────────────
  const escalatedCount = reminderLogs.flatMap((l) =>
    l.chaseTasks.filter((t: { status: string; priority: string }) => t.status === "pending" && t.priority === "escalated"),
  ).length;
  const lastMilestoneCompletion = allMilestones
    .filter((m) => m.isComplete && m.completion?.completedAt)
    .sort((a, b) => new Date(b.completion!.completedAt!).getTime() - new Date(a.completion!.completedAt!).getTime())[0];
  const lastMilestoneCompletedAt = lastMilestoneCompletion?.completion?.completedAt ?? null;
  // Pass 3c: clamp "days stuck on milestone" forward to the active round's
  // createdAt. A relist IS progress on the file — the surviving vendor
  // VM completedAts pre-date the new sale and would otherwise read e.g.
  // "stuck 52 days" the instant the new buyer walks in. Ellis-locked
  // 2026-06-05 after the courtyard relist surfaced the leak.
  const stuckReference = lastMilestoneCompletedAt && activeRoundCreatedAt
    ? new Date(Math.max(new Date(lastMilestoneCompletedAt).getTime(), activeRoundCreatedAt.getTime()))
    : lastMilestoneCompletedAt;
  const daysStuckOnMilestone = stuckReference
    ? Math.floor((Date.now() - new Date(stuckReference).getTime()) / 86400000)
    : null;
  const lastActivityMs = activityEntries.length > 0
    ? new Date((activityEntries[0] as { at: Date }).at).getTime()
    : null;
  const daysSinceLastActivity = lastActivityMs
    ? Math.floor((Date.now() - lastActivityMs) / 86400000)
    : null;
  // Critique #15: parked on the deposit — the buyer's first outstanding step is
  // the deposit transfer (PM24). When so, risk drops the deposit-driven signals
  // and shows a plain "waiting on chain/deposit" status instead.
  const awaitingDeposit = milestoneData
    ? milestoneData.purchaser.find((m) => !m.isComplete && !m.isNotRequired && m.isAvailable)?.code === "PM24"
    : false;
  const riskInput = {
    onTrack: progress.onTrack,
    escalatedTaskCount: escalatedCount,
    overdueTaskCount: overdueCount,
    daysSinceLastActivity,
    daysStuckOnMilestone,
    awaitingDeposit,
    inChain: transaction.chainLinkId != null,
  };

  // Milestone strip moved to page level (Zone 4 - always visible, above
  // the tab content grid). See app/agent/transactions/[id]/page.tsx.

  // Onward-purchase + related-sale reported trackers. Scope is already enforced
  // by the page loading this transaction; the service is scope-agnostic by
  // contract. A file can carry BOTH: the seller's onward (the link above) and the
  // buyer's related sale (the link below).
  const onwardView = await getOnwardTrackerView(transaction.id);
  const onwardSignal = await getOnwardSignalForFile(transaction.id);
  const relatedView = await getOnwardTrackerView(transaction.id, "related_sale");
  const relatedSignal = await getRelatedSaleSignalForFile(transaction.id);
  // Far sides (agent-only): the onward property's seller + the related sale's buyer.
  const onwardSellerView = await getOnwardTrackerView(transaction.id, "onward_purchase_seller");
  const relatedBuyerView = await getOnwardTrackerView(transaction.id, "related_sale_buyer");

  // Clients we can nudge to set up / update their OTHER move in their portal
  // (critique h3xwf6). Onward = the seller buying on, so the vendors; related =
  // the buyer selling, so the purchasers. Only those with a live portal + email
  // and not opted out — the send action re-checks all of this (Law 7).
  const canNudgeContact = (c: Contact) =>
    !!c.email && !!c.portalToken && !c.unsubscribedAt && c.portalEligible !== false;
  const onwardNudgeClients = transaction.contacts
    .filter((c) => c.roleType === "vendor" && canNudgeContact(c))
    .map((c) => ({ id: c.id, name: c.name }));
  const relatedNudgeClients = transaction.contacts
    .filter((c) => c.roleType === "purchaser" && canNudgeContact(c))
    .map((c) => ({ id: c.id, name: c.name }));

  // Current-sale status + a short "what's happening now" line for the chain
  // card's middle node. Status from the file status; the sub-line is the live
  // display stage (so it self-updates as the file moves).
  const chainStages = milestoneData
    ? resolveDisplayStages(
        [...milestoneData.vendor, ...milestoneData.purchaser],
        {
          expectedExchangeDate: transaction.expectedExchangeDate ?? null,
          overridePredictedDate: transaction.overridePredictedDate ?? null,
          targetCompletionDate: transaction.completionDate ?? null,
        },
      )
    : [];
  const activeStage =
    chainStages.find((s) => s.status === "in_progress") ??
    chainStages.find((s) => s.status === "up_next");
  let chainCurrentStatus: { label: string; tone: "active" | "hold" | "done" | "off" } = { label: "In progress", tone: "active" };
  // The subtext only earns its place when it ADDS to the status label: the next
  // step ("Finances up next") or the live stage name ("Finances"). It's dropped
  // for on-hold / completed / withdrawn, where it would just restate the label
  // ("Completed · Sale complete" etc.) — duplication critique, 2026-11-08.
  let chainCurrentSubtext = activeStage
    ? (activeStage.status === "in_progress" ? activeStage.name : `${activeStage.name} up next`)
    : "Getting started";
  if (transaction.status === "on_hold") { chainCurrentStatus = { label: "On hold", tone: "hold" }; chainCurrentSubtext = ""; }
  else if (transaction.status === "completed") { chainCurrentStatus = { label: "Completed", tone: "done" }; chainCurrentSubtext = ""; }
  else if (transaction.status === "withdrawn") { chainCurrentStatus = { label: "Withdrawn", tone: "off" }; chainCurrentSubtext = ""; }

  // Client's own broker (portal-entered), shown in the Professionals tab beside
  // the solicitors. Both sides: purchaser for buyers, vendor for a seller's onward.
  const ownBrokerRows = await prisma.clientMoveInfo.findMany({
    where: { transactionId: transaction.id, ownBrokerName: { not: null } },
    select: { side: true, ownBrokerName: true, ownBrokerContactName: true, ownBrokerContact: true, ownBrokerAddedByName: true },
  });
  const ownBrokers = ownBrokerRows.map((r) => ({
    side: r.side as "vendor" | "purchaser",
    name: r.ownBrokerName!,
    contactName: r.ownBrokerContactName,
    contact: r.ownBrokerContact,
    addedByName: r.ownBrokerAddedByName,
  }));

  // Other professionals (free-form: surveyor, managing agent...). Gated to the
  // founder while being checked — ungate by dropping the role condition here
  // AND at the render site below (nothing else to flip).
  const showOtherProfessionals = currentUserRole === "superadmin";
  const professionalRows = showOtherProfessionals
    ? await prisma.transactionProfessional.findMany({
        where: { transactionId: transaction.id },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, firmName: true, role: true, email: true, phone: true },
      })
    : [];

  // Brokers are professionals, not clients: the Clients tab shows vendor /
  // purchaser / other contacts; any legacy "broker" contacts move to the
  // Professionals tab (read-only). New brokers are attached via BrokerSection.
  const clientContacts = transaction.contacts.filter((c) => c.roleType !== "broker");
  const brokerContacts = transaction.contacts
    .filter((c) => c.roleType === "broker")
    .map((c) => ({ name: c.name, phone: c.phone ?? null, email: c.email ?? null }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <FileHealthBanner transactionId={transaction.id} actionableCount={actionableCount} overdueCount={overdueCount} onTrack={progress.onTrack} slip={slip} />

      {transaction.chainReconnectPending && (
        <ChainReconnectPrompt transactionId={transaction.id} />
      )}

      {/* Enquiries (critique #295): the always-visible enquiries row, sitting above
          the contacts while the file is at the enquiries stage. Null when there's
          no open loop, so it simply disappears off-stage. */}
      {enquiriesSlot}

      {/* People: Clients (contacts) + Professionals (solicitors) in one card
          with a header toggle, so the solicitor is one tap away. The id anchors
          the jump from the Client settings drawer footer ("update these settings
          anytime" -> here). */}
      <div id="clients-section" data-bloom style={{ scrollMarginTop: 84 }}>
      <PeoplePanel
        headerAction={
          <WhatsAppGroupControl
            transactionId={transaction.id}
            address={transaction.propertyAddress}
            contacts={clientContacts.map((c) => ({ id: c.id, name: c.name, phone: c.phone ?? null, roleType: c.roleType }))}
            sellerUrl={transaction.whatsappSellerGroupUrl ?? transaction.whatsappGroupInviteUrl ?? null}
            buyerUrl={transaction.whatsappBuyerGroupUrl ?? null}
          />
        }
        clients={
          <ContactsSection
            transactionId={transaction.id}
            contacts={clientContacts}
            isInternalStaff={isInternalStaff}
            allowIntroCall={allowIntroCall}
            appointments={appointments}
            address={transaction.propertyAddress}
            portalViewDates={Object.fromEntries(
              clientContacts
                .filter((c) => c.lastVisitedPortalAt)
                .map((c) => [c.id, c.lastVisitedPortalAt as Date]),
            )}
            automatedEmailCounts={automatedEmailCounts}
            lastContactedByContactId={lastContactedByContactId}
            linkSentByContactId={linkSentByContactId}
            photoUrl={photoUrl}
            embedded
          />
        }
        professionals={
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <SolicitorSection
              transactionId={transaction.id}
              vendor={{
                firm: transaction.vendorSolicitorFirm ?? null,
                contact: transaction.vendorSolicitorContact ?? null,
              }}
              purchaser={{
                firm: transaction.purchaserSolicitorFirm ?? null,
                contact: transaction.purchaserSolicitorContact ?? null,
              }}
              recommendedFirms={recommendedFirms ?? undefined}
              referredFirmId={transaction.referredFirmId ?? null}
              referralFee={transaction.referralFee ?? null}
              address={transaction.propertyAddress}
              contacts={transaction.contacts.map((c) => ({ name: c.name, roleType: c.roleType }))}
              isInternalStaff={isInternalStaff}
              embedded
            />
            {/* Housing association — shared-ownership files only. Lightweight
                contact row so progressors can reach the association directly. */}
            {transaction.isSharedOwnership && (
              <HousingAssociationSection
                transactionId={transaction.id}
                name={transaction.housingAssociationName}
                contactName={transaction.housingAssociationContactName}
                email={transaction.housingAssociationEmail}
                phone={transaction.housingAssociationPhone}
                canEdit={currentUserRole !== "sales_progressor" || viewerIsExternalProgressor}
              />
            )}
            {/* Brokers — the referral broker(s) rendered in the same roster
                style as the solicitors above. Buyer's mortgage broker, plus the
                seller's onward broker when they're buying onward. The buyer slot
                shows whenever a broker's set or it's a mortgage file; the vendor
                slot when the seller's buying onward (or one's already set, in case
                the signal blips). An empty slot renders a "+ Add" row. */}
            <BrokersSection
              transactionId={transaction.id}
              canEditFee={currentUserRole !== "sales_progressor"}
              slots={[
                ...((brokerRow?.brokerFirmId || transaction.purchaseType === "mortgage")
                  ? [{
                      side: "purchaser" as const,
                      firmId: brokerRow?.brokerFirmId ?? null,
                      contactId: brokerRow?.brokerContactId ?? null,
                      firmName: brokerRow?.brokerFirm?.name ?? null,
                      contactName: brokerRow?.brokerContact?.name ?? null,
                      phone: brokerRow?.brokerContact?.phone ?? null,
                      email: brokerRow?.brokerContact?.email ?? null,
                      referralFee: brokerRow?.brokerReferralFee ?? null,
                      received: brokerRow?.brokerReferralFeeReceived ?? false,
                      referred: brokerRow?.purchaserBrokerReferral ?? false,
                    }]
                  : []),
                ...((onwardSignal.buyingOnward || brokerRow?.onwardBrokerFirmId)
                  ? [{
                      side: "vendor" as const,
                      firmId: brokerRow?.onwardBrokerFirmId ?? null,
                      contactId: brokerRow?.onwardBrokerContactId ?? null,
                      firmName: brokerRow?.onwardBrokerFirm?.name ?? null,
                      contactName: brokerRow?.onwardBrokerContact?.name ?? null,
                      phone: brokerRow?.onwardBrokerContact?.phone ?? null,
                      email: brokerRow?.onwardBrokerContact?.email ?? null,
                      referralFee: brokerRow?.onwardBrokerReferralFee ?? null,
                      received: brokerRow?.onwardBrokerReferralFeeReceived ?? false,
                      referred: brokerRow?.onwardBrokerReferral ?? false,
                    }]
                  : []),
              ]}
            />
            <ClientOwnBrokerRow brokers={ownBrokers} />
            <BrokerContactsList contacts={brokerContacts} />
            {showOtherProfessionals && (
              <ProfessionalsList transactionId={transaction.id} professionals={professionalRows} />
            )}
          </div>
        }
      />
      </div>

      {/* NextActionCard — highest-priority-thing-to-do tile. Vendor +
          purchaser NextMilestoneWidget replaced here 2026-07-03: the
          new card surfaces ONE call-to-action from the top reminder
          (or a milestone fallback), matching the mock. Detailed per-
          side next-milestone view still lives on the Steps tab. */}
      {/* No next action on a terminal file — withdrawn files act through the
          Relist banner, completed files are done (critique 291). */}
      {!isTerminalSale(transaction.status) && (
      <div data-bloom>
      <NextActionCardConsumer
        transactionId={transaction.id}
        pathname={`/agent/transactions/${transaction.id}`}
        confirmation={nextActionConfirmation}
        reminder={nextActionReminder}
        fallbackMilestone={
          vendorSideState.state === "hasNext"
            ? { name: vendorSideState.milestone.name, code: vendorSideState.milestone.code }
            : purchaserSideState.state === "hasNext"
              ? { name: purchaserSideState.milestone.name, code: purchaserSideState.milestone.code }
              : null
        }
        otherReminders={otherReminders}
        totalActive={actionableCount}
      />
      </div>
      )}

      {/* AI summary hidden 2026-09-02 — not polished enough to show yet.
          Re-enable by removing the `false &&`. Tracked in docs/active/TODO.md. */}
      {false && isEllis && <AiSummaryCard transactionId={transaction.id} />}

      {/* Exchange-push: when this sale is ready on both sides but waiting on its
          chain, the "chase the chain to exchange" checklist leads the chain area
          (returns null otherwise). Critique 2026-10-02. */}
      <Suspense fallback={null}>
        <ExchangePushPanel transactionId={transaction.id} />
      </Suspense>

      {/* Chain spine card, moved up into the old AI-summary slot (2026-09-02):
          onward above, this sale in the middle, related below, neighbours nudge
          in the footer. The chain drawer itself is unchanged (ViewChainButton). */}
      <div data-bloom>
      <PropertyChainCard
        transactionId={transaction.id}
        thisSaleAddress={transaction.propertyAddress}
        photoUrl={photoUrl}
        currentStatus={chainCurrentStatus}
        currentSubtext={chainCurrentSubtext}
        currentPercent={progress.percent}
        onward={{ view: onwardView, farView: onwardSellerView, signalActive: onwardSignal.buyingOnward, address: onwardSignal.onwardAddress, nudgeClients: onwardNudgeClients }}
        related={{ view: relatedView, farView: relatedBuyerView, signalActive: relatedSignal.selling, address: relatedSignal.relatedAddress, nudgeClients: relatedNudgeClients }}
        showRelated={relatedView.exists || relatedSignal.selling}
        noChainConfirmed={transaction.noChainNeededAt != null}
      />
      </div>

      <div data-bloom><CheckpointsCard transactionId={transaction.id} /></div>

      <div data-bloom>
      <ActivityNotesCard
        transactionId={transaction.id}
        entries={activityEntries}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        currentUserImage={currentUserImage}
        currentUserRole={currentUserRole ?? undefined}
        // Critique #6: the Overview composer is the SAME <CommsEntry> as the
        // Activity tab. It needs clients + solicitors (who-it-was-with pills +
        // Draft-for-everyone), the paste-chat gate (internal staff), and the
        // mailbox-connected flag (hides manual "Log an email"). Same shapes
        // ActivityPanel feeds CommsEntry.
        contacts={clientContacts.map((c) => ({ id: c.id, name: c.name, roleType: c.roleType, phone: c.phone ?? null }))}
        solicitors={[
          ...(transaction.vendorSolicitorContact ? [{ id: transaction.vendorSolicitorContact.id, name: transaction.vendorSolicitorContact.name, role: "Vendor solicitor", phone: transaction.vendorSolicitorContact.phone ?? null }] : []),
          ...(transaction.purchaserSolicitorContact ? [{ id: transaction.purchaserSolicitorContact.id, name: transaction.purchaserSolicitorContact.name, role: "Purchaser solicitor", phone: transaction.purchaserSolicitorContact.phone ?? null }] : []),
        ]}
        canPasteChat={isInternalStaff}
        emailConnected={!!emailConn}
      />
      </div>

      {/* Chain spine card moved up into the AI-summary slot (2026-09-02). */}

      {/* Solicitors + broker now live in the PeoplePanel "Professionals" tab above. */}

      {/* Once contracts exchange the sale is legally committed — there's no
          fall-through left to assess, so the risk card simply goes rather than
          showing a stale pace reading (critique 2026-10-02). */}
      {!isExchangedOrDone && !isTerminalSale(transaction.status) && <div data-bloom><RiskScoreWidget input={riskInput} /></div>}
      <div data-bloom><PropertyIntelCard transactionId={transaction.id} /></div>

      {/* Email + hold controls moved off the Overview tail into the
          hero's email-settings drawer (EmailSettingsDrawer, 2026-08-11
          feedback item 1) — one home, per-contact pausing included. */}

      {/* isDirectorRole reserved for future director-only widgets in this tab. */}
      {isDirectorRole ? null : null}
    </div>
  );
}

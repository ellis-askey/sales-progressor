// Async server component for the file-detail sidebar (TransactionSidebar).
// Fetches the milestone-derived progress + a small fan-out of secondary
// queries (broker row, file-time sessions, assigned user, agent user,
// recommended firms) and hands them to TransactionSidebar.
//
// Mounted under <Suspense> by the page shell so the header paints
// immediately and the sidebar streams in over the next moment.
//
// All shared fetchers go through React.cache() so when the Overview
// panel, the Steps panel, etc. also ask for milestones, only ONE
// underlying query runs per request.

import { prisma } from "@/lib/prisma";
import { fileOffersTspProviders } from "@/lib/services/survey-providers";
import { buildDueSteps } from "@/lib/chase/step-questions";
import {
  getMilestonesCached,
  getReminderLogsCached,
  getActivityTimelineCached,
} from "@/lib/services/cached-fetchers";
import { calculateProgress, computeEffectiveStartDate, detectPhase } from "@/lib/services/fees";
import { totalHoldMs } from "@/lib/services/hold-duration";
import { countOverdue } from "@/lib/reminders/classify";
import { requireSession } from "@/lib/session";
import { getPreviousSales } from "@/lib/services/previous-sales";
import { fileProgressorLabel } from "@/lib/progression/identity";
import { calculateClientFee, parseFeeModel } from "@/lib/progression/client-fees";
import { AgentFileSidebar } from "@/components/transaction/AgentFileSidebar";
import type { ClientType, PurchaseType, Tenure, TransactionStatus } from "@prisma/client";

type SidebarTransaction = {
  id: string;
  propertyAddress: string;
  purchasePrice: number | null;
  tenure: Tenure | null;
  purchaseType: PurchaseType | null;
  isShareOfFreehold: boolean;
  hasManagementPack: boolean;
  isSharedOwnership: boolean;
  status: TransactionStatus;
  chainLinkId?: string | null;
  overridePredictedDate: Date | null;
  completionDate: Date | null;
  createdAt: Date;
  lastActivityAt?: Date | null;
  serviceType: "self_managed" | "outsourced" | null;
  progressionBusinessId?: string | null;
  progressionBusiness?: { name: string; shortName: string | null; isTsp: boolean } | null;
  freeOnExchange?: boolean | null;
  firstOutsourcedFree?: boolean | null;
  agentFeeAmount: number | null;
  agentFeePercent: number | null;
  agentFeeIsVatInclusive: boolean | null;
  referralFee?: number | null;
  referredFirmId?: string | null;
  referredFirm?: { name: string } | null;
  agentUserId?: string | null;
  originalAgentUserId?: string | null;
  assignedUserId?: string | null;
  agencyId: string;
  agency?: { feeTier: ClientType; legacyOutsourcedFeePence: number | null } | null;
  holdPeriods: Array<{ startedAt: Date; endedAt: Date | null }>;
};

type Props = {
  transaction: SidebarTransaction;
  isInternalStaff: boolean;
  isInternal: boolean;
  isDirectorRole: boolean;
  isProgressor: boolean;
  isAdminRole: boolean;
  // True when the viewer is the OWNER of the external progression business that
  // manages this file. Lets them see their own rate-card earnings (regular team
  // progressors don't). Always false for TSP staff / TSP files.
  isBusinessOwnerOfFile?: boolean;
  isAgentRole: boolean;
  agencyId: string;
  // Slot rendered at the bottom of the Agent card. Used by the page to
  // inject the director-only ReassignOwnerControl. SidebarPanel is
  // oblivious to what's in it — just forwards to TransactionSidebar.
  agentSlot?: React.ReactNode;
};

const INTERNAL_ROLES = ["superadmin", "admin", "sales_progressor"] as const;

export async function SidebarPanel({
  transaction,
  isInternalStaff,
  isInternal,
  isDirectorRole,
  isProgressor,
  isAdminRole,
  isBusinessOwnerOfFile = false,
  isAgentRole,
  agencyId,
  agentSlot,
}: Props) {
  // Pass 3c reverts B5: time-on-file stays universal across the whole file's
  // lifetime, not per-sale. Ellis-locked 2026-06-05 after the courtyard
  // relist surfaced the mistake — "nothing time-on-file-related should
  // change" at relist. The activeRound.createdAt fetch is still needed
  // below for the progress anchor (B3 file-detail), so kept the fetch but
  // dropped the FileTimeSession scope filter.
  //
  // 2026-08-08 perf: activeRound + session moved INTO the Promise.all below.
  // They used to await serially before the main fan-out (adding two full
  // round-trips to the panel's critical path). Neither controls flow into
  // the fan-out; activeRound.createdAt is only read after the Promise.all
  // resolves (progressAnchor + stuckReference), and session is only read
  // into currentUserId on the child props at line 311.
  const [
    activeRound,
    session,
    milestoneData,
    brokerRow,
    fileTimeSessions,
    assignedUser,
    agentUser,
    originalAgentUser,
    recommendedFirms,
    reminderLogs,
    activityEntries,
    checkInRow,
    previousSales,
  ] = await Promise.all([
    prisma.propertyTransaction
      .findUnique({
        where: { id: transaction.id },
        select: { activeBuyerRound: { select: { createdAt: true } } },
      })
      .then((r) => r?.activeBuyerRound ?? null)
      .catch(() => null),

    requireSession().catch(() => null),

    getMilestonesCached(transaction.id, agencyId).catch(() => null),

    prisma.propertyTransaction.findFirst({
      where: isInternalStaff ? { id: transaction.id } : { id: transaction.id, agencyId },
      select: {
        brokerFirmId: true,
        brokerContactId: true,
        brokerReferralFee: true,
        brokerReferralFeeReceived: true,
        purchaserBrokerReferral: true,
        brokerFirm: { select: { id: true, name: true } },
        brokerContact: { select: { id: true, name: true } },
        onwardBrokerReferralFee: true,
        onwardBrokerFirm: { select: { id: true, name: true } },
        // VAT treatment snapshots for the fees-card income + VAT-to-collect math.
        referralFeeVat: true,
        brokerReferralFeeVat: true,
        onwardBrokerReferralFeeVat: true,
      },
    }).catch(() => null),

    prisma.fileTimeSession.findMany({
      where: { transactionId: transaction.id },
      select: {
        totalEngagedSeconds: true,
        lastActivityAt: true,
        endedAt: true,
        user: { select: { role: true } },
      },
    }).catch(() => []),

    transaction.assignedUserId
      ? prisma.user.findUnique({
          where: { id: transaction.assignedUserId },
          select: { clientType: true, legacyFee: true, name: true, image: true },
        }).catch(() => null)
      : Promise.resolve(null),

    transaction.agentUserId
      ? prisma.user.findUnique({
          where: { id: transaction.agentUserId },
          select: { id: true, name: true, email: true, firmName: true, image: true, role: true },
        }).catch(() => null)
      : Promise.resolve(null),

    // Original adder — only when the file has been reassigned (original differs
    // from the current owner). Lets the Agent card show "Added by" + "Assigned to".
    transaction.originalAgentUserId && transaction.originalAgentUserId !== transaction.agentUserId
      ? prisma.user.findUnique({
          where: { id: transaction.originalAgentUserId },
          select: { id: true, name: true, image: true, role: true },
        }).catch(() => null)
      : Promise.resolve(null),

    isDirectorRole
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? (prisma as any).agencyRecommendedSolicitor.findMany({
          where: { agencyId },
          orderBy: { solicitorFirm: { name: "asc" } },
          select: { solicitorFirmId: true, defaultReferralFeePence: true, solicitorFirm: { select: { name: true } } },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        }).then((rows: any[]) => rows.map((r) => ({
          id: r.solicitorFirmId as string,
          name: r.solicitorFirm?.name as string,
          defaultReferralFeePence: r.defaultReferralFeePence as number | null,
        })).filter((r: { name: string }) => Boolean(r.name)))
        .catch(() => null as Array<{ id: string; name: string; defaultReferralFeePence: number | null }> | null)
      : Promise.resolve(null as Array<{ id: string; name: string; defaultReferralFeePence: number | null }> | null),

    // Cached fetchers — already used by OverviewPanel via React.cache so
    // these are effectively free here on the request.
    getReminderLogsCached(transaction.id, agencyId).catch(() => []),
    getActivityTimelineCached(transaction.id, agencyId).catch(() => []),

    // WhatsApp check-in ingredients: each side's solicitor firm name (for
    // "{firm}" in the questions) and client headcount (for "Good morning
    // both/all" in the greeting).
    prisma.propertyTransaction
      .findUnique({
        where: { id: transaction.id },
        select: {
          vendorSolicitorFirm: { select: { name: true } },
          purchaserSolicitorFirm: { select: { name: true } },
          contacts: {
            where: { roleType: { in: ["vendor", "purchaser"] } },
            select: { roleType: true },
          },
        },
      })
      .catch(() => null),

    getPreviousSales(transaction.id).catch(() => []),
  ]);

  const activeRoundCreatedAt = activeRound?.createdAt ?? null;

  // ── Progress + key dates (milestone-driven) ────────────────────────────
  const allMilestones = [
    ...(milestoneData?.vendor ?? []),
    ...(milestoneData?.purchaser ?? []),
  ];

  const completedMilestoneCodes = allMilestones.filter((m) => m.isComplete).map((m) => m.code);

  const allCompletions = allMilestones
    .map((m) => m.completion)
    .filter((c): c is NonNullable<typeof c> => c != null);
  // Pass 3b: anchor "weeks elapsed" / "off track" on the active sale's
  // start so the right-rail progress pill on a relisted file resets at
  // relist instead of inheriting the 8-week-old file createdAt. Reused
  // from B5's activeRoundCreatedAt fetch above.
  const progressAnchor = activeRoundCreatedAt ?? transaction.createdAt;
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

  const exchangeConfirmed = allMilestones.some(
    (m) => (m.code === "VM19" || m.code === "PM26") && m.isComplete,
  );
  // The actual exchange date — when VM19/PM26 was completed — for the key-dates
  // "Exchanged on" row that replaces the forecast once exchanged.
  const exchangedOn = allMilestones.find(
    (m) => (m.code === "VM19" || m.code === "PM26") && m.isComplete,
  )?.completion?.completedAt ?? null;
  // Sale completed — status flipped to completed, or the completion milestone
  // (VM20/PM27) is done. Drives the Sale-health label → "Completed" (critique
  // 2026-10-02).
  const saleCompleted = transaction.status === "completed" || allMilestones.some(
    (m) => (m.code === "VM20" || m.code === "PM27") && m.isComplete,
  );

  const keyDates = allMilestones
    .filter((m) => m.eventDateRequired && m.completion?.eventDate)
    .map((m) => ({ name: m.name, code: m.code, eventDate: m.completion!.eventDate as Date }))
    .sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime());

  // ── File-time tracker ──────────────────────────────────────────────────
  const liveCutoff = new Date(Date.now() - 5 * 60 * 1000);
  const closedSessions = fileTimeSessions.filter((s) => s.endedAt !== null && (s.totalEngagedSeconds ?? 0) > 0);
  const agentSeconds = closedSessions
    .filter((s) => !(INTERNAL_ROLES as readonly string[]).includes(s.user.role))
    .reduce((sum, s) => sum + (s.totalEngagedSeconds ?? 0), 0);
  const teamSeconds = closedSessions
    .filter((s) => (INTERNAL_ROLES as readonly string[]).includes(s.user.role))
    .reduce((sum, s) => sum + (s.totalEngagedSeconds ?? 0), 0);
  const mostRecentActivity = fileTimeSessions
    .map((s) => s.lastActivityAt)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null;
  const hasLiveSession = fileTimeSessions.some(
    (s) => s.endedAt === null && new Date(s.lastActivityAt) > liveCutoff,
  );
  const fileTime = {
    agentSeconds,
    teamSeconds,
    totalSeconds: agentSeconds + teamSeconds,
    lastActiveAt: mostRecentActivity,
    hasLiveSession,
  };

  // Progression-business visibility gate for "Time on file". The agencies a
  // business progresses for only see the effort figure when that business
  // allows it (ProgressionBusiness.showTimeOnFileToAgents, default true). The
  // business's own team and internal staff always see it; TSP's own book (null
  // progression business) reads the TSP row's flag. When withheld, fileTime is
  // omitted entirely so the seconds are never sent to the agency agent's browser
  // — not merely hidden in the DOM.
  let canSeeTimeOnFile = true;
  {
    const viewerBusinessId = session?.user?.progressionBusinessId ?? null;
    const viewerIsProgressorSide =
      isInternalStaff || (!!viewerBusinessId && viewerBusinessId === transaction.progressionBusinessId);
    if (transaction.serviceType === "outsourced" && !viewerIsProgressorSide) {
      const govBiz = transaction.progressionBusinessId
        ? await prisma.progressionBusiness
            .findUnique({ where: { id: transaction.progressionBusinessId }, select: { showTimeOnFileToAgents: true } })
            .catch(() => null)
        : await prisma.progressionBusiness
            .findFirst({ where: { isTsp: true }, select: { showTimeOnFileToAgents: true } })
            .catch(() => null);
      if (govBiz && govBiz.showTimeOnFileToAgents === false) canSeeTimeOnFile = false;
    }
  }

  // Risk input for the Sale-health row — mirrors the OverviewPanel
  // computation exactly. Reminder logs + activity are cached so this
  // pulls from the same request-scoped cache.
  const onHold = transaction.status === "on_hold";
  const overdueCount = onHold ? 0 : countOverdue(reminderLogs, new Date());
  const escalatedCount = reminderLogs.flatMap((l) =>
    l.chaseTasks.filter((t: { status: string; priority: string }) => t.status === "pending" && t.priority === "escalated"),
  ).length;
  const lastMilestoneCompletion = allMilestones
    .filter((m) => m.isComplete && m.completion?.completedAt)
    .sort((a, b) => new Date(b.completion!.completedAt!).getTime() - new Date(a.completion!.completedAt!).getTime())[0];
  const lastMilestoneCompletedAt = lastMilestoneCompletion?.completion?.completedAt ?? null;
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
  // Critique #15: parked on the deposit (buyer's first outstanding step is PM24).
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

  // Externally-progressed file: the fee the AGENT sees is what they owe their
  // progressor (that business's rate card for this agency), not TSP's fee, and
  // the "team" file-time belongs to the progressor's people. Null for TSP/self
  // files, which keep the unchanged behaviour.
  const fileProgressor = fileProgressorLabel(transaction.progressionBusiness ?? null);
  let progressorRateCardFeePence: number | null = null;
  if (fileProgressor && transaction.progressionBusinessId && transaction.serviceType === "outsourced") {
    const link = await prisma.progressionBusinessClient
      .findUnique({
        where: { progressionBusinessId_agencyId: { progressionBusinessId: transaction.progressionBusinessId, agencyId: transaction.agencyId } },
        select: { feeModel: true },
      })
      .catch(() => null);
    progressorRateCardFeePence = calculateClientFee(parseFeeModel(link?.feeModel), transaction.purchasePrice ?? null, transaction.tenure);
  }

  // In-house progression: show a second "Progressor" entry on the Agent card for a
  // self-managed file at an enabled agency (even when empty, per Option B).
  const inHouseAgency = agencyId
    ? await prisma.agency.findUnique({ where: { id: agencyId }, select: { inHouseProgressionEnabled: true } }).catch(() => null)
    : null;
  // Agency users only — internal staff (TSP / us) keep the unchanged single-agent
  // card. Gated to the agency's own self-managed in-house files.
  const showInHouseProgressor = !isInternalStaff && !!inHouseAgency?.inHouseProgressionEnabled && transaction.serviceType === "self_managed";

  return (
    <AgentFileSidebar
      transaction={{
        id: transaction.id,
        propertyAddress: transaction.propertyAddress,
        purchasePrice: transaction.purchasePrice ?? null,
        tenure: transaction.tenure ?? null,
        purchaseType: transaction.purchaseType ?? null,
        isShareOfFreehold: transaction.isShareOfFreehold,
        hasManagementPack: transaction.hasManagementPack,
        isSharedOwnership: transaction.isSharedOwnership,
        chainLinkId: transaction.chainLinkId ?? null,
        overridePredictedDate: transaction.overridePredictedDate ?? null,
        completionDate: transaction.completionDate ?? null,
        agentFeeAmount: transaction.agentFeeAmount ?? null,
        agentFeePercent: transaction.agentFeePercent ?? null,
        agentFeeIsVatInclusive: transaction.agentFeeIsVatInclusive ?? null,
        referralFee: transaction.referralFee ?? null,
        referredFirmName: transaction.referredFirm?.name ?? null,
        referredFirmId: transaction.referredFirmId ?? null,
        brokerReferralFee: brokerRow?.brokerReferralFee ?? null,
        brokerFirmName: brokerRow?.brokerFirm?.name ?? null,
        onwardBrokerReferralFee: brokerRow?.onwardBrokerReferralFee ?? null,
        onwardBrokerFirmName: brokerRow?.onwardBrokerFirm?.name ?? null,
        referralFeeVat: brokerRow?.referralFeeVat ?? null,
        brokerReferralFeeVat: brokerRow?.brokerReferralFeeVat ?? null,
        onwardBrokerReferralFeeVat: brokerRow?.onwardBrokerReferralFeeVat ?? null,
        serviceType: transaction.serviceType ?? null,
        freeOnExchange: transaction.freeOnExchange ?? null,
        firstOutsourcedFree: transaction.firstOutsourcedFree ?? null,
      }}
      offersTspProviders={!!transaction.serviceType && fileOffersTspProviders({
        serviceType: transaction.serviceType, progressionBusinessId: transaction.progressionBusinessId ?? null,
        isTsp: transaction.progressionBusiness?.isTsp ?? false,
      })}
      recommendedFirms={recommendedFirms}
      checkIn={{
        transactionId: transaction.id,
        seller: {
          steps: buildDueSteps(milestoneData?.vendor ?? [], checkInRow?.vendorSolicitorFirm?.name ?? null),
          clientCount: checkInRow?.contacts.filter((c) => c.roleType === "vendor").length ?? 1,
        },
        buyer: {
          steps: buildDueSteps(milestoneData?.purchaser ?? [], checkInRow?.purchaserSolicitorFirm?.name ?? null),
          clientCount: checkInRow?.contacts.filter((c) => c.roleType === "purchaser").length ?? 1,
        },
      }}
      showOurFee={isDirectorRole || isAdminRole}
      showOwnProgressorEarnings={isBusinessOwnerOfFile}
      progressorName={fileProgressor?.name ?? null}
      progressorRateCardFeePence={progressorRateCardFeePence}
      assignedUser={assignedUser}
      agencyFeeOverride={transaction.agency ? { feeTier: transaction.agency.feeTier, legacyOutsourcedFeePence: transaction.agency.legacyOutsourcedFeePence } : null}
      agentUser={agentUser}
      originalAgentUser={originalAgentUser}
      inHouseProgressor={showInHouseProgressor}
      inHouseProgressorName={assignedUser?.name ?? null}
      inHouseProgressorImage={assignedUser?.image ?? null}
      progress={progress}
      keyDates={keyDates}
      exchangeConfirmed={exchangeConfirmed}
      exchangedOn={exchangedOn}
      completed={saleCompleted}
      // Property-card flags are a sale-detail edit — editable by anyone who can
      // open the file (the server action scope-gates), locked after exchange to
      // mirror the hero's type/tenure cells. Without this the card defaulted to
      // read-only for everyone (the toggles wouldn't click).
      canEditSaleDetails={!exchangeConfirmed}
      fileTime={canSeeTimeOnFile ? fileTime : undefined}
      isInternal={isInternal}
      hideCommercialFields={isProgressor && !isAdminRole}
      agentSlot={agentSlot}
      riskInput={riskInput}
      currentUserId={session?.user?.id ?? null}
      lastActivityAt={transaction.lastActivityAt ?? null}
      previousSales={previousSales}
    />
  );
  // isAgentRole reserved for future variants; explicit reference here keeps
  // TS from flagging as unused.
  void isAgentRole;
}

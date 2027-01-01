import { formatFutureGlassMilestone, milestoneParties, type MilestoneUpdatePresentation } from "@/lib/future-glass-milestone-update";
import { prisma } from "@/lib/prisma";
import type { TransactionStatus, Prisma } from "@prisma/client";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { roundScopedOR, contactRoundScopedOR, loadActiveRoundIds } from "@/lib/services/round-scope";
import { detectPhase, feeExVat, calculateFileFeesPence, calculateProgressionFeePence } from "@/lib/services/fees";
import { calculateClientFee, parseFeeModel } from "@/lib/progression/client-fees";
import { assignedTransactionWhere, TSP_ONLY_TX_WHERE } from "@/lib/security/access-scope";
import { RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { confirmationSentence, resolveConfirmer, bellNotificationSentence, pillLabelForType, BELL_NOTIFICATION_TYPES } from "@/lib/updates-copy";
import { DISPLAY_STAGES, type DisplayStageKey } from "@/lib/milestones/display-stages";
import { londonDayBounds, toUKDateStr } from "@/lib/utils";

// "draft" is added to the TransactionStatus enum — type cast until Prisma client regenerates
const DRAFT = "draft" as TransactionStatus;

export type AgentVisibility = {
  userId: string;
  agencyId: string;
  seeAll: boolean;
  firmName: string | null;
  // Internal staff modes — undefined for all agent (director/negotiator) callers.
  // "admin_all": see every transaction on the platform (admin role).
  // "assigned": see only transactions where assignedUserId = userId (sales_progressor).
  internalMode?: "admin_all" | "assigned";
  // External progression-business member: their "assigned" mode is widened to the
  // whole business book (PropertyTransaction.progressionBusinessId), so every
  // member sees all the files their business progresses. Undefined for TSP staff.
  businessId?: string;
  assignedBusinessId?: string;
  // Whether this user is ALLOWED to see all the agency's files (director, or a
  // negotiator the director granted "All files"). When true the UI shows the
  // personal All/Mine view toggle; when false there's nothing to toggle.
  canToggleViewAll?: boolean;
  // The user's own persisted view choice. Only narrows when they've chosen "mine"
  // AND they're allowed to see all — see resolveAgentVisibility.
  viewMode?: "all" | "mine";
};

/** Per-user file view choice, stored on agentPreferences.fileViewMode. Defaults
 *  to "all" so an allowed member sees everything until they choose to focus. */
export function readFileViewMode(prefs: unknown): "all" | "mine" {
  if (prefs && typeof prefs === "object" && (prefs as Record<string, unknown>).fileViewMode === "mine") return "mine";
  return "all";
}

/** Resolve how much of the agency a user can see: the director-set ceiling
 *  (role / canViewAllFiles) narrowed by the user's own persisted view toggle. */
export async function resolveAgentVisibility(
  userId: string,
  agencyId: string
): Promise<AgentVisibility> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, canViewAllFiles: true, firmName: true, agentPreferences: true },
  });
  // Ceiling: allowed to see every agency file?
  const canToggleViewAll = user?.role === "director" || user?.canViewAllFiles === true;
  // Personal choice, persisted. "mine" narrows to own files even when allowed all.
  const viewMode = readFileViewMode(user?.agentPreferences);
  const seeAll = canToggleViewAll && viewMode !== "mine";
  return { userId, agencyId, seeAll, firmName: user?.firmName ?? null, canToggleViewAll, viewMode };
}

/**
 * Resolve visibility for internal staff (admin, sales_progressor, viewer).
 * Synchronous — reads only from the session, no DB query.
 * admin (or hybrid SP via hasAdminPowers) → "admin_all": sees every transaction across all agencies.
 * sales_progressor / viewer → "assigned": sees transactions where assignedUserId = userId.
 */
export function resolveInternalVisibility(
  userId: string,
  role: string,
  hasAdminPowers: boolean = false,
  progressionBusinessId?: string | null,
  progressionBusinessRole?: "owner" | "progressor" | null,
  canViewAllFiles?: boolean,
): AgentVisibility {
  const isAdmin = role === "admin" || hasAdminPowers;
  // A business member sees the whole book (businessId scope) only as OWNER, or
  // when the owner has granted see-all. Otherwise see-own: businessId stays
  // undefined and the "assigned" branch scopes to their own assignedUserId.
  // Fail-closed — anything other than owner/explicit-true is see-own.
  const businessSeeAll = progressionBusinessRole === "owner" || canViewAllFiles === true;
  return {
    userId,
    agencyId: "",
    seeAll: false,
    firmName: null,
    internalMode: isAdmin ? "admin_all" : "assigned",
    // A non-admin progression-business member with see-all: widen "assigned" to
    // the business book. TSP internal staff (null) keep per-user assigned scope.
    assignedBusinessId: !isAdmin && !businessSeeAll ? progressionBusinessId ?? undefined : undefined,
    businessId: !isAdmin && progressionBusinessId && businessSeeAll ? progressionBusinessId : undefined,
  };
}

export function agentAssignedTransactionWhere(vis: AgentVisibility): Prisma.PropertyTransactionWhereInput {
  return vis.businessId
    ? { progressionBusinessId: vis.businessId, isDemo: false }
    : assignedTransactionWhere({ userId: vis.userId, businessId: vis.assignedBusinessId });
}

/** Build the Prisma `where` clause for PropertyTransaction based on visibility. */
function txWhere(vis: AgentVisibility): Prisma.PropertyTransactionWhereInput {
  // Internal staff paths — checked first; agent callers have internalMode undefined.
  // admin_all = TSP founder/admin: only TSP's own outsourced files, never an
  // external progression business's (those live only in the Command Centre).
  if (vis.internalMode === "admin_all") return { serviceType: "outsourced", isDemo: false, ...TSP_ONLY_TX_WHERE }; // isDemo:false — finding A, paired with reminders.ts + work-queue.ts admin_all
  if (vis.internalMode === "assigned")  return agentAssignedTransactionWhere(vis);
  // Agent paths unchanged.
  if (vis.seeAll) {
    if (vis.firmName) {
      return { agencyId: vis.agencyId, agentUser: { firmName: vis.firmName } };
    }
    return { agencyId: vis.agencyId };
  }
  // "Mine": files I agreed/own (agentUserId) OR files assigned to me to progress
  // (assignedUserId). The second arm powers the in-house progression workflow so
  // a progressor's "Mine" view shows their assigned sales. Harmless elsewhere:
  // a normal agency's self-managed files have assignedUserId = null, and
  // outsourced files point assignedUserId at a TSP/business progressor, never an
  // agency user. See docs/active/in-house-progression/00-spec.md.
  // agencyId is ANDed so this branch can never escape the tenant even when `vis`
  // is built from an untrusted ?user= param (analytics drill-down): a foreign
  // userId then matches nothing within the caller's own agency. Law 7 backstop.
  return { agencyId: vis.agencyId, OR: [{ agentUserId: vis.userId }, { assignedUserId: vis.userId }] };
}

export async function getAgentTransactions(vis: AgentVisibility, restriction?: Prisma.PropertyTransactionWhereInput) {
  // An assistant grant can only narrow the page's own visibility. Apply the
  // intersection to both the file query and the current buyer round lookup.
  const visible=completionFileWhere(vis,restriction);
  const defs = await prisma.milestoneDefinition.findMany({
    where: { blocksExchange: true },
    select: { id: true },
  });
  const exchangeDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM19", "PM26"] } },
    select: { id: true },
  });
  const completionDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM20", "PM27"] } },
    select: { id: true },
  });

  const blockingDefIds = new Set(defs.map((d) => d.id));
  const exchangeIds = new Set(exchangeDefs.map((d) => d.id));
  const completionIds = new Set(completionDefs.map((d) => d.id));

  const transactions = await prisma.propertyTransaction.findMany({
    where: { ...visible, status: { not: DRAFT } },
    orderBy: { createdAt: "desc" },
    include: {
      assignedUser: { select: { id: true, name: true, role: true } },
      agentUser: { select: { id: true, name: true, role: true } },
      contacts: { select: { name: true, roleType: true } },
      // PHASE 1 (a)-CLASS resolved — Phase-3 OR scope below. Archived-
      // round PMs no longer inflate milestonePercent or hasExchanged on
      // a relisted file.
      milestoneCompletions: {
        where: { state: "complete", OR: roundScopedOR(await loadActiveRoundIds({ ...visible, status: { not: DRAFT } })) },
        select: { milestoneDefinitionId: true, completedAt: true },
      },
    },
  });

  return transactions.map((tx) => {
    const completedIds = new Set(tx.milestoneCompletions.map((c) => c.milestoneDefinitionId));
    const exchangeCompletion = tx.milestoneCompletions.find((c) => exchangeIds.has(c.milestoneDefinitionId));
    const blockingDone = [...blockingDefIds].filter((id) => completedIds.has(id)).length;
    const milestonePercent = blockingDefIds.size > 0
      ? Math.round((blockingDone / blockingDefIds.size) * 100)
      : 0;
    const hasExchanged = [...exchangeIds].some((id) => completedIds.has(id));
    const hasCompleted = [...completionIds].some((id) => completedIds.has(id));
    const vendors = tx.contacts.filter((c) => c.roleType === "vendor").map((c) => c.name);
    const purchasers = tx.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name);

    return {
      id: tx.id,
      propertyAddress: tx.propertyAddress,
      status: tx.status,
      serviceType: tx.serviceType,
      purchasePrice: tx.purchasePrice,
      expectedExchangeDate: tx.expectedExchangeDate,
      completionDate: tx.completionDate,
      assignedUser: tx.assignedUser,
      agentUser: tx.agentUser,
      milestonePercent,
      hasExchanged,
      hasCompleted,
      vendors,
      purchasers,
      createdAt: tx.createdAt,
      agentFeeAmount: tx.agentFeeAmount,
      agentFeePercent: tx.agentFeePercent,
      agentFeeIsVatInclusive: tx.agentFeeIsVatInclusive,
      referredFirmId: tx.referredFirmId,
      referralFee: tx.referralFee,
      referralFeeReceived: tx.referralFeeReceived,
      brokerReferralFee: tx.brokerReferralFee,
      brokerReferralFeeReceived: tx.brokerReferralFeeReceived,
      onwardBrokerReferralFee: tx.onwardBrokerReferralFee,
      onwardBrokerReferralFeeReceived: tx.onwardBrokerReferralFeeReceived,
      exchangedAt: exchangeCompletion?.completedAt ?? null,
    };
  });
}

export async function getAgentStats(vis: AgentVisibility) {
  const transactions = await getAgentTransactions(vis);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);

  return {
    total: transactions.length,
    active: transactions.filter((t) => t.status === "active" && !t.hasExchanged).length,
    exchanged: transactions.filter((t) => t.hasExchanged && !t.hasCompleted).length,
    completed: transactions.filter((t) => t.hasCompleted || t.status === "completed").length,
    thisMonth: transactions.filter((t) => new Date(t.createdAt) >= startOfMonth).length,
    thisYear: transactions.filter((t) => new Date(t.createdAt) >= startOfYear).length,
    selfManaged: transactions.filter((t) => t.serviceType === "self_managed").length,
    outsourced: transactions.filter((t) => t.serviceType === "outsourced").length,
  };
}

export function completionFileWhere(vis: AgentVisibility, restriction?: Prisma.PropertyTransactionWhereInput) {
  const base = txWhere(vis);
  return restriction ? { AND: [base, restriction] } : base;
}

export async function getAgentCompletions(vis: AgentVisibility, restriction?: Prisma.PropertyTransactionWhereInput) {
  const visible = completionFileWhere(vis, restriction);
  const defs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM19", "PM26", "VM20", "PM27"] } },
    select: { id: true, code: true },
  });

  const exchangeDefIds = defs.filter((d) => d.code === "VM19" || d.code === "PM26").map((d) => d.id);
  const completionDefIds = defs.filter((d) => d.code === "VM20" || d.code === "PM27").map((d) => d.id);

  const allPostExchangeDefIds = [...exchangeDefIds, ...completionDefIds];

  // Phase 4 (2026-09-18, PERF-12): computed once — this scan used to run
  // twice in this query with byte-identical arguments.
  const activeRoundIds = await loadActiveRoundIds({ ...visible, status: "active" as TransactionStatus });

  const candidates = await prisma.propertyTransaction.findMany({
    where: {
      ...visible,
      status: "active",
      // PHASE 1 (a)-CLASS resolved — Phase-3 OR scope below.
      milestoneCompletions: {
        some: {
          state: "complete",
          milestoneDefinitionId: { in: exchangeDefIds },
          OR: roundScopedOR(activeRoundIds),
        },
      },
    },
    select: {
      id: true,
      propertyAddress: true,
      completionDate: true,
      purchasePrice: true,
      tenure: true,
      agentFeeAmount: true,
      agentFeePercent: true,
      agentFeeIsVatInclusive: true,
      brokerReferralFee: true,
      brokerReferralFeeVat: true,
      onwardBrokerReferralFee: true,
      onwardBrokerReferralFeeVat: true,
      // Audience-aware fee inputs (same shape as calculateFileFeesPence /
      // calculateProgressionFeePence). Lets each viewer see only their own fee:
      // agency net, TSP progression fee, or an external business's rate card.
      agencyId: true,
      referralFee: true,
      referralFeeVat: true,
      serviceType: true,
      freeOnExchange: true,
      firstOutsourcedFree: true,
      photoStoragePath: true,
      // Journey anchors: instructed (file created) -> exchanged -> completing,
      // plus the 12-week target for the "on time" read.
      createdAt: true,
      twelveWeekTarget: true,
      // Buyer-entered portal context. Funds (in pence, despite the GBP name) are
      // gated to internal staff in the page; the non-financial signals are shown
      // to agencies too.
      clientFirstTimeBuyer: true,
      clientDepositGBP: true,
      clientMortgageGBP: true,
      clientOtherFundsSentGBP: true,
      clientCompletionFundsSent: true,
      clientMoveInfos: { where: { side: "purchaser" }, select: { mortgageOfferExpiry: true, sellingRelated: true, fundsInPlace: true } },
      agency:       { select: { name: true, feeTier: true, legacyOutsourcedFeePence: true, inHouseProgressionEnabled: true } },
      assignedUser: { select: { name: true, image: true, jobTitle: true, clientType: true, legacyFee: true } },
      agentUser:    { select: { name: true, image: true, jobTitle: true } },
      // Active-round contacts only — a relisted-then-completed file must not
      // list the previous buyer alongside the new one (2026-09-28).
      contacts: { where: { OR: contactRoundScopedOR(activeRoundIds) }, select: { name: true, roleType: true } },
      vendorSolicitorFirm:       { select: { name: true } },
      purchaserSolicitorFirm:    { select: { name: true } },
      // Fall back to the named handler when the firm slot is empty (matches
      // file-setup.ts), so a solicitor on the file isn't shown as "None on file".
      vendorSolicitorContact:    { select: { name: true } },
      purchaserSolicitorContact: { select: { name: true } },
      chainLink: { select: { chainId: true } },
      keysReleasedAt: true,
      // PHASE 1 (a)-CLASS resolved — Phase-3 OR scope below.
      milestoneCompletions: {
        where: {
          state: "complete",
          milestoneDefinitionId: { in: allPostExchangeDefIds },
          OR: roundScopedOR(activeRoundIds),
        },
        select: { milestoneDefinitionId: true, completedAt: true },
      },
    },
  });

  // Audience-aware fee: which fee THIS viewer earns per file. Mirrors
  // getHubWeeklyForecast's resolution so the two never drift:
  //  - external progression business → their rate-card fee (calculateClientFee),
  //    combined across every agency they run;
  //  - TSP internal staff → our progression fee (calculateProgressionFeePence);
  //  - agency → agency net income (calculateFileFeesPence).
  // Each viewer only ever loads their own files (txWhere), so there is nothing
  // from anyone else in scope to total — no cross-visibility (Law 7).
  let feeBusinessId: string | null = vis.businessId ?? null;
  if (!feeBusinessId && vis.internalMode) {
    const u = await prisma.user.findUnique({
      where: { id: vis.userId },
      select: { progressionBusinessId: true, progressionBusiness: { select: { isTsp: true } } },
    });
    if (u?.progressionBusinessId && u.progressionBusiness && !u.progressionBusiness.isTsp) {
      feeBusinessId = u.progressionBusinessId;
    }
  }
  const feeModelByAgency = feeBusinessId
    ? new Map(
        (await prisma.progressionBusinessClient.findMany({
          where: { progressionBusinessId: feeBusinessId },
          select: { agencyId: true, feeModel: true },
        })).map((l) => [l.agencyId, parseFeeModel(l.feeModel)]),
      )
    : null;
  const feeAudience: "agency" | "tsp" | "business" =
    feeBusinessId ? "business" : vis.internalMode ? "tsp" : "agency";

  const mapped = candidates
    .filter((tx) => !tx.milestoneCompletions.some((c) => completionDefIds.includes(c.milestoneDefinitionId)))
    .map((tx) => {
      const exchangeCompletion = tx.milestoneCompletions.find((c) => exchangeDefIds.includes(c.milestoneDefinitionId));
      const move = tx.clientMoveInfos[0];
      const viewerFeePence: number | null =
        feeAudience === "business"
          ? calculateClientFee(feeModelByAgency?.get(tx.agencyId) ?? null, tx.purchasePrice, tx.tenure)
          : (feeAudience === "tsp" ? calculateProgressionFeePence : calculateFileFeesPence)({
              purchasePrice: tx.purchasePrice,
              agentFeeAmount: tx.agentFeeAmount,
              agentFeePercent: tx.agentFeePercent,
              agentFeeIsVatInclusive: tx.agentFeeIsVatInclusive,
              referralFee: tx.referralFee,
              referralFeeVat: tx.referralFeeVat,
              brokerReferralFee: tx.brokerReferralFee,
              brokerReferralFeeVat: tx.brokerReferralFeeVat,
              onwardBrokerReferralFee: tx.onwardBrokerReferralFee,
              onwardBrokerReferralFeeVat: tx.onwardBrokerReferralFeeVat,
              serviceType: tx.serviceType === "outsourced" ? "outsourced" : "self_managed",
              freeOnExchange: tx.freeOnExchange ?? false,
              firstOutsourcedFree: tx.firstOutsourcedFree ?? false,
              assignedUser: tx.assignedUser,
              agencyOverride: tx.agency,
            });
      return {
        viewerFeePence,
        id: tx.id,
        propertyAddress: tx.propertyAddress,
        completionDate: tx.completionDate,
        purchasePrice: tx.purchasePrice,
        agentFeeAmount: tx.agentFeeAmount,
        agentFeePercent: tx.agentFeePercent != null ? Number(tx.agentFeePercent) : null,
        agentFeeIsVatInclusive: tx.agentFeeIsVatInclusive,
        // Broker income ex VAT (consistent with the fees card + net income).
        brokerFeeTotal: feeExVat(tx.brokerReferralFee, tx.brokerReferralFeeVat) + feeExVat(tx.onwardBrokerReferralFee, tx.onwardBrokerReferralFeeVat),
        photoStoragePath: tx.photoStoragePath,
        agencyName:       tx.agency?.name ?? null,
        agencyKey:        tx.agencyId,
        assignedUserName:     tx.assignedUser?.name ?? null,
        assignedUserImage:    getAvatarPublicUrl(tx.assignedUser?.image),
        assignedUserJobTitle: tx.assignedUser?.jobTitle ?? null,
        agentUserName:        tx.agentUser?.name ?? null,
        agentUserImage:       getAvatarPublicUrl(tx.agentUser?.image),
        agentUserJobTitle:    tx.agentUser?.jobTitle ?? null,
        serviceType:      tx.serviceType === "outsourced" ? "outsourced" : "self_managed",
        inHouseProgressionEnabled: tx.agency?.inHouseProgressionEnabled ?? false,
        purchasers: tx.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name),
        vendors:    tx.contacts.filter((c) => c.roleType === "vendor").map((c) => c.name),
        exchangedAt:           exchangeCompletion?.completedAt ?? null,
        vendorSolicitorName:    tx.vendorSolicitorFirm?.name ?? tx.vendorSolicitorContact?.name ?? null,
        purchaserSolicitorName: tx.purchaserSolicitorFirm?.name ?? tx.purchaserSolicitorContact?.name ?? null,
        // Journey
        instructedAt:    tx.createdAt,
        twelveWeekTarget: tx.twelveWeekTarget,
        // Buyer-entered portal context
        firstTimeBuyer:      tx.clientFirstTimeBuyer,
        sellingRelated:      move?.sellingRelated ?? null,
        mortgageOfferExpiry: move?.mortgageOfferExpiry ?? null,
        fundsInPlace:        move?.fundsInPlace ?? null,
        // Funds (pence) — page only forwards these to internal staff
        depositPence:        tx.clientDepositGBP,
        mortgagePence:       tx.clientMortgageGBP,
        otherFundsPence:     tx.clientOtherFundsSentGBP,
        completionFundsSent: tx.clientCompletionFundsSent,
        keysReleased:        !!tx.keysReleasedAt,
        chainId:             tx.chainLink?.chainId ?? null,
      };
    });

  // Chain size per file: how many managed files sit in the same chain (drives the
  // "part of a chain of N" line + the timeline's chain-day flag). One grouped read.
  const chainIds = [...new Set(mapped.map((r) => r.chainId).filter((x): x is string => !!x))];
  const chainCounts = chainIds.length
    ? await prisma.chainLink.groupBy({
        by: ["chainId"],
        where: { chainId: { in: chainIds }, transactionId: { not: null } },
        _count: { _all: true },
      })
    : [];
  const sizeByChain = new Map(chainCounts.map((c) => [c.chainId, c._count._all]));

  const files = mapped
    .map((r) => ({ ...r, chainSize: r.chainId ? sizeByChain.get(r.chainId) ?? 1 : 1 }))
    .sort((a, b) => {
      if (!a.completionDate) return 1;
      if (!b.completionDate) return -1;
      return new Date(a.completionDate).getTime() - new Date(b.completionDate).getTime();
    });
  return { files, feeAudience };
}

// The "finish line" momentum band for the completions page: deals landed in the
// last 30 days (count + value), the typical exchange -> completion turnaround,
// and how many completed on/before their 12-week target. Scoped by the viewer,
// so an agency sees its own numbers. Uses the exchangedAt stamp + completionDate.
export async function getCompletionsMomentum(vis: AgentVisibility, restriction?: Prisma.PropertyTransactionWhereInput): Promise<{
  completed30dCount: number;
  completed30dValuePence: number;
  completed30dUnpriced: number;
  completedTrend: { start: string; end: string; count: number }[] | null;
  avgExchangeToCompletionDays: number | null;
  avgSampleSize: number;      // audit 7.1: how many files the average is drawn from
  onTimePct: number | null;
  onTimeSampleSize: number;   // audit 7.1: how many files the 12-week % is drawn from
}> {
  const now = new Date();
  const d30 = new Date(now.getTime() - 30 * 86400000);
  const d180 = new Date(now.getTime() - 180 * 86400000);
  const rows = await prisma.propertyTransaction.findMany({
    where: { ...completionFileWhere(vis, restriction), status: "completed", completionDate: { gte: d180 } },
    select: { completionDate: true, exchangedAt: true, purchasePrice: true, twelveWeekTarget: true },
  });

  let completed30dCount = 0;
  let completed30dValuePence = 0;
  let completed30dUnpriced = 0;
  // 7.2: six non-overlapping whole-calendar-day periods of 5 days each, ending
  // today, so a completion lands in exactly one period (no shared time-of-day
  // boundary that put a date in two adjacent buckets).
  const msDay = 86400000;
  const ukMid = (d: Date) => Date.parse(toUKDateStr(d) + "T00:00:00.000Z");
  const windowStart = ukMid(now) - 29 * msDay; // 30 calendar days incl today
  const trend = Array.from({ length: 6 }, (_, i) => {
    const s = windowStart + i * 5 * msDay;
    return { start: new Date(s).toISOString(), end: new Date(s + 4 * msDay).toISOString(), count: 0 };
  });
  const durations: number[] = [];
  let slaEligible = 0;
  let slaHit = 0;

  for (const r of rows) {
    if (!r.completionDate) continue;
    if (r.completionDate >= d30) {
      completed30dCount++;
      completed30dValuePence += r.purchasePrice ?? 0;
      if (r.purchasePrice == null) completed30dUnpriced++;
      if (r.completionDate <= now) {
        const index = Math.floor((ukMid(r.completionDate) - windowStart) / (5 * msDay));
        trend[Math.max(0, Math.min(index, trend.length - 1))].count++;
      }
    }
    if (r.exchangedAt) durations.push(Math.max(0, Math.round((r.completionDate.getTime() - r.exchangedAt.getTime()) / 86400000)));
    if (r.twelveWeekTarget) { slaEligible++; if (r.completionDate <= r.twelveWeekTarget) slaHit++; }
  }

  const avgExchangeToCompletionDays = durations.length
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
    : null;
  const onTimePct = slaEligible > 0 ? Math.round((slaHit / slaEligible) * 100) : null;

  // Do not attribute a future-dated record to an earlier period.
  const completedTrend = trend.reduce((sum, bucket) => sum + bucket.count, 0) === completed30dCount ? trend : null;
  return { completed30dCount, completed30dValuePence, completed30dUnpriced, completedTrend, avgExchangeToCompletionDays, avgSampleSize: durations.length, onTimePct, onTimeSampleSize: slaEligible };
}

// Recently COMPLETED files (status flipped to "completed" when both VM20 + PM27
// were confirmed). Powers the collapsed "Completed" history on /agent/completions.
// Newest completion first, capped — the page shows the 3 most recent and lets
// the rest expand, so a busy agency never gets an endless page.
// The UTC instants for the start and end of "today" in Europe/London.
// Nav badge: files whose completion date is TODAY and not yet confirmed complete
// (still active). Drops to zero the moment completion is confirmed (status flips
// to "completed").
export async function countCompletionsToday(vis: AgentVisibility, now: Date = new Date(),
  restriction?: Prisma.PropertyTransactionWhereInput): Promise<number> {
  const { start, end } = londonDayBounds(now);
  return prisma.propertyTransaction.count({
    where: { ...completionFileWhere(vis, restriction), status: "active", completionDate: { gte: start, lt: end } },
  });
}

// audit 6: the completed archive is searchable across ALL accessible completed
// files (address / postcode / client + solicitor names), not just the latest 25.
function completedSearchWhere(search?: string) {
  const q = search?.trim();
  if (!q || q.length < 2) return {};
  const contains = { contains: q, mode: "insensitive" as const };
  return { OR: [
    { propertyAddress: contains },
    { contacts: { some: { name: contains } } },
    { vendorSolicitorFirm: { name: contains } },
    { purchaserSolicitorFirm: { name: contains } },
    { vendorSolicitorContact: { name: contains } },
    { purchaserSolicitorContact: { name: contains } },
  ] };
}

export async function countAgentCompletedFiles(vis: AgentVisibility, search?: string): Promise<number> {
  return prisma.propertyTransaction.count({ where: { ...txWhere(vis), status: "completed", ...completedSearchWhere(search) } });
}

export async function getAgentCompletedFiles(vis: AgentVisibility, limit = 25, search?: string) {
  // Active-round scope for the purchaser-name array below — otherwise a
  // relisted-then-completed file lists both the old and new buyer (2026-09-28).
  const activeRoundIds = await loadActiveRoundIds({ ...txWhere(vis), status: "completed" });
  const rows = await prisma.propertyTransaction.findMany({
    where: { ...txWhere(vis), status: "completed", ...completedSearchWhere(search) },
    select: {
      id: true,
      agencyId: true,
      createdAt: true,
      propertyAddress: true,
      completionDate: true,
      exchangedAt: true,
      purchasePrice: true,
      agentFeeAmount: true,
      agentFeePercent: true,
      agentFeeIsVatInclusive: true,
      brokerReferralFee: true,
      brokerReferralFeeVat: true,
      onwardBrokerReferralFee: true,
      onwardBrokerReferralFeeVat: true,
      photoStoragePath: true,
      serviceType: true,
      agency:       { select: { name: true, inHouseProgressionEnabled: true } },
      assignedUser: { select: { name: true, image: true, jobTitle: true } },
      agentUser:    { select: { name: true, image: true, jobTitle: true } },
      contacts: { where: { OR: contactRoundScopedOR(activeRoundIds) }, select: { name: true, roleType: true } },
      vendorSolicitorFirm:       { select: { name: true } },
      purchaserSolicitorFirm:    { select: { name: true } },
      vendorSolicitorContact:    { select: { name: true } },
      purchaserSolicitorContact: { select: { name: true } },
    },
    orderBy: { completionDate: "desc" },
    take: search && search.trim().length >= 2 ? 100 : limit,
  });
  return rows.map((tx) => ({
    id: tx.id,
    createdAt: tx.createdAt,
    propertyAddress: tx.propertyAddress,
    completionDate: tx.completionDate,
    exchangedAt: tx.exchangedAt,
    purchasePrice: tx.purchasePrice,
    agentFeeAmount: tx.agentFeeAmount,
    agentFeePercent: tx.agentFeePercent != null ? Number(tx.agentFeePercent) : null,
    agentFeeIsVatInclusive: tx.agentFeeIsVatInclusive,
    brokerFeeTotal: feeExVat(tx.brokerReferralFee, tx.brokerReferralFeeVat) + feeExVat(tx.onwardBrokerReferralFee, tx.onwardBrokerReferralFeeVat),
    photoStoragePath: tx.photoStoragePath,
    agencyName:        tx.agency?.name ?? null,
    agencyKey:         tx.agencyId,
    assignedUserName:     tx.assignedUser?.name ?? null,
    assignedUserImage:    getAvatarPublicUrl(tx.assignedUser?.image),
    assignedUserJobTitle: tx.assignedUser?.jobTitle ?? null,
    agentUserName:        tx.agentUser?.name ?? null,
    agentUserImage:       getAvatarPublicUrl(tx.agentUser?.image),
    agentUserJobTitle:    tx.agentUser?.jobTitle ?? null,
    serviceType:      tx.serviceType === "outsourced" ? "outsourced" : "self_managed",
    inHouseProgressionEnabled: tx.agency?.inHouseProgressionEnabled ?? false,
    purchasers: tx.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name),
    vendorSolicitorName:    tx.vendorSolicitorFirm?.name ?? tx.vendorSolicitorContact?.name ?? null,
    purchaserSolicitorName: tx.purchaserSolicitorFirm?.name ?? tx.purchaserSolicitorContact?.name ?? null,
  }));
}

// Use the same live file filter before each feed's per-source limit. An old
// notification belongs to the recipient but does not confer access to its file.
export function activityFileWhere(vis: AgentVisibility, restriction?: Prisma.PropertyTransactionWhereInput): Prisma.PropertyTransactionWhereInput {
  const base = { ...txWhere(vis), status: { not: DRAFT } };
  return restriction ? { AND: [base, restriction] } : base;
}

// PHASE 1 (a)-CLASS resolved — Phase-3 OR scope below.
// Comms dashboard activity feed: a relisted file's archived-round PM
// no longer appears as recent activity. The two-step pattern (load
// active round ids first, then filter MC.buyerRoundId IN that set OR
// NULL) replaces the prior cross-tx under-scope.
export async function getAgentMilestoneActivity(
  vis: AgentVisibility,
  portalOnly = false,
  restriction?: Prisma.PropertyTransactionWhereInput,
) {
  const txFilter = activityFileWhere(vis, restriction);
  const activeRoundIds = await loadActiveRoundIds(txFilter);
  return prisma.milestoneCompletion.findMany({
    where: {
      transaction: txFilter,
      state: "complete",
      // Enquiries rework: keep the retired granular enquiry steps out of the
      // agent activity feed (migrated files still carry their completed rows).
      // Also hide VM21 ("all enquiries satisfied", seller side): it's a pure
      // auto-mirror of the buyer's PM20, which is already in the feed, so showing
      // both would double-count the one "enquiries satisfied" event.
      milestoneDefinition: { code: { notIn: [...RETIRED_ENQUIRY_CODES, "VM21"] } },
      OR: roundScopedOR(activeRoundIds),
      ...(portalOnly ? { confirmedByPortal: true } : {}),
    },
    orderBy: { completedAt: "desc" },
    take: 150,
    include: {
      transaction: {
        select: {
          id: true, propertyAddress: true, photoStoragePath: true, expectedExchangeDate: true, status: true,
          activeBuyerRoundId: true,
          // id + image added for the client-confirmer avatar (audit #16 phase 2).
          // buyerRoundId so callers can scope buyer names to the active round.
          contacts: { select: { id: true, name: true, roleType: true, image: true, isPrincipal: true, buyerRoundId: true } },
        },
      },
      milestoneDefinition: { select: { code: true, name: true, side: true } },
      completedBy: { select: { name: true, image: true } },
      confirmedBySolicitorFirm: { select: { name: true } },
    },
  });
}

// ─── Updates feed (multi-type activity stream) ────────────────────────────────
// The cross-file Updates page (/agent/comms) reads this. Where
// getAgentMilestoneActivity (still used by the bell/notifications route) returns
// milestone confirmations only, this merges the five kinds of thing we actually
// record into one typed, date-sorted stream: milestone confirmations, price
// changes, client-shared notes, replies in, and document uploads. Everything is
// scoped through txWhere(vis) + the active-round OR, so multi-tenant + relist
// rules match the rest of the feed. Signing of photos and document links happens
// in the page (batched); this returns raw storage paths.

export type UpdateWho = "agent" | "client" | "helper" | "solicitor";
export type UpdateSide = "vendor" | "purchaser" | null;

export type UpdateFeedTx = {
  id: string;
  propertyAddress: string;
  photoStoragePath: string | null;
  expectedExchangeDate: Date | null;
  status: string;
};

export type UpdateFeedEntry = {
  id: string;
  at: Date;
  actorRole?: string | null;
  actorImage?: string | null;
  who: UpdateWho;
  side: UpdateSide;
  transaction: UpdateFeedTx;
} & (
  | { kind: "milestone"; presentation?: MilestoneUpdatePresentation; presentationImage?: string | null; presentationRole?: string; code: string; stageKey: DisplayStageKey | null; sentence: string; byName: string | null; byImage: string | null }
  | { kind: "price"; oldPrice: number | null; newPrice: number; reason: string | null; byName: string | null }
  | { kind: "note"; content: string; byName: string | null; byImage: string | null }
  | { kind: "reply"; content: string }
  | { kind: "document"; documentId: string; filename: string; mimeType: string; storagePath: string; byName: string | null }
  // Non-confirmation alerts (the same allowlist the bell surfaces), so the
  // Updates page is a superset of the bell rather than a dead-end for the item
  // that alerted you.
  | { kind: "notification"; sentence: string; pill: string | null }
);

const FEED_TX_SELECT = {
  id: true, propertyAddress: true, photoStoragePath: true, expectedExchangeDate: true, status: true,
} as const;

const sideFromRole = (roleType: string | null | undefined): UpdateSide =>
  roleType === "vendor" ? "vendor" : roleType === "purchaser" ? "purchaser" : null;

// Map every milestone code to one of the six journey stages shown on the file
// Overview strip, so the Updates filter can group step confirmations by stage.
// Partition by orderIndex: a code belongs to the latest stage whose entry code
// starts at or before it. Built once from the definitions table (~48 rows).
async function buildMilestoneStageMap(): Promise<Map<string, DisplayStageKey>> {
  const defs = await prisma.milestoneDefinition.findMany({
    select: { code: true, orderIndex: true },
    orderBy: { orderIndex: "asc" },
  });
  const orderOf = new Map(defs.map((d) => [d.code, d.orderIndex]));
  const starts = DISPLAY_STAGES
    .map((s) => ({ key: s.key, start: Math.min(...s.entryCodes.map((c) => orderOf.get(c) ?? Infinity)) }))
    .filter((s) => Number.isFinite(s.start))
    .sort((a, b) => a.start - b.start);
  const map = new Map<string, DisplayStageKey>();
  for (const d of defs) {
    let key: DisplayStageKey | null = starts[0]?.key ?? null;
    for (const s of starts) if (d.orderIndex >= s.start) key = s.key;
    if (key) map.set(d.code, key);
  }
  return map;
}

export async function getAgentUpdatesFeed(vis: AgentVisibility, futureGlass = false,
  restrictTo?: Prisma.PropertyTransactionWhereInput): Promise<UpdateFeedEntry[]> {
  // Optional callers may narrow this view further. Apply the same scope to
  // alerts too, before the individual limits and the combined feed limit.
  const txFilter = activityFileWhere(vis, restrictTo);
  const activeRoundIds = await loadActiveRoundIds(txFilter);
  const roundOR = roundScopedOR(activeRoundIds);

  const [stageMap, completions, priceRows, noteRows, replyRows, docRows] = await Promise.all([
    buildMilestoneStageMap(),
    prisma.milestoneCompletion.findMany({
      where: {
        transaction: txFilter,
        state: "complete",
        milestoneDefinition: { code: { notIn: [...RETIRED_ENQUIRY_CODES, "VM21"] } },
        OR: roundOR,
      },
      orderBy: { completedAt: "desc" },
      take: 120,
      include: {
        transaction: {
          select: { ...FEED_TX_SELECT, activeBuyerRoundId: true, contacts: { select: { id: true, name: true, roleType: true, image: true, isPrincipal: true, buyerRoundId: true, isBusiness: true, companyName: true, createdAt: true, updatedAt: true } } },
        },
        milestoneDefinition: { select: { code: true, name: true, side: true } },
        completedBy: { select: { name: true, image: true, role: true } },
        confirmedBySolicitorFirm: { select: { name: true } },
        confirmedByBrokerFirm: { select: { name: true } },
      },
    }),
    prisma.priceHistory.findMany({
      where: { transaction: txFilter, OR: roundOR },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { transaction: { select: FEED_TX_SELECT } },
    }),
    // Notes: ONLY those the agent ticked "share with client" (visibleToClient).
    // Internal jots — a bare internal_note, or the separate TransactionNote table
    // (which has no share flag) — deliberately never reach this feed.
    prisma.outboundMessage.findMany({
      where: { transaction: txFilter, type: "internal_note", visibleToClient: true, OR: roundOR },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { transaction: { select: FEED_TX_SELECT }, createdBy: { select: { name: true, image: true, role: true } } },
    }),
    // Replies in: a solicitor responding to one of our automatic chases with an
    // expected date or a free-text update. Both are recorded as an EnquiryMovement
    // (source solicitor_reply) carrying the actual text. A confirm is NOT a reply
    // — it completes the step and shows as a "Step confirmed" entry instead. We
    // deliberately do NOT read inbound comms here (those are historical WhatsApp /
    // email imports, unrelated to chases).
    prisma.enquiryMovement.findMany({
      where: { source: "solicitor_reply", tracker: { transaction: txFilter } },
      orderBy: { occurredAt: "desc" },
      take: 50,
      include: { tracker: { select: { transaction: { select: FEED_TX_SELECT } } } },
    }),
    prisma.transactionDocument.findMany({
      where: { transaction: txFilter, OR: roundOR },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { transaction: { select: FEED_TX_SELECT }, contact: { select: { name: true, roleType: true, image: true } }, uploadedBy: { select: { name: true, image: true, role: true } } },
    }),
  ]);

  // PriceHistory carries changedById but no User relation — resolve names once.
  const changerIds = [...new Set(priceRows.map((p) => p.changedById).filter((x): x is string => !!x))];
  const changers = new Map<string, { name: string | null; role: string; image: string | null }>();
  if (changerIds.length) {
    const users = await prisma.user.findMany({ where: { id: { in: changerIds } }, select: { id: true, name: true, role: true, image: true } });
    for (const u of users) changers.set(u.id, u);
  }

  const entries: UpdateFeedEntry[] = [];

  for (const m of completions) {
    const side = m.milestoneDefinition.side as "vendor" | "purchaser";
    // Scope buyer names to the ACTIVE round — after a relist the file still holds
    // the archived previous buyers, and naming them here mixed old + new (a
    // buyer added to a relisted file showed "Old Buyer and New Buyer"). Vendors
    // are file-level; a null round is kept (legacy / pre-rounds).
    const activeRoundId = m.transaction.activeBuyerRoundId ?? null;
    const sideContacts = (m.transaction.contacts ?? [])
      .filter((c) => c.roleType === side && (side !== "purchaser" || activeRoundId === null || c.buyerRoundId === null || c.buyerRoundId === activeRoundId))
      .map((c) => ({ id: c.id, name: c.name, isPrincipal: c.isPrincipal }));
    const resolved = resolveConfirmer(m, sideContacts);
    // A row with a completing user but no richer provenance attributes to that
    // user (or "A colleague" for a nameless legacy row). A row with NO
    // provenance at all is a twin close (the mirrored half of a paired step) —
    // confirmer stays null and the sentence renders as a plain fact.
    const confirmer = resolved.confirmer
      ?? (m.completedBy ? ({ kind: "agent", name: m.completedBy.name ?? "A colleague" } as const) : null);
    const principals = resolved.principals;
    // Avatar carries whoever actually confirmed — the helper if a helper did it,
    // the client if they did, else the completing user.
    const confirmingContact = confirmer?.kind === "client" || confirmer?.kind === "helper"
      ? (m.transaction.contacts ?? []).find((c) => c.id === m.confirmedByContactId)
        ?? (m.transaction.contacts ?? []).find((c) => c.roleType === side)
      : null;
    // Event-linked actors are authoritative. Current property assignments are
    // not evidence of who handled a historical milestone.
    const exactContact = m.confirmedByPortal
      ? m.transaction.contacts.find(contact => contact.id === m.confirmedByContactId)
      : undefined;
    const source = m.confirmedByPortal ? (exactContact && !exactContact.isPrincipal ? "helper" : "client")
      : m.confirmedBySolicitorFirmId ? "solicitor"
      : m.confirmedByBrokerFirmId ? "broker"
      : m.completedById ? "agent" : "automatic";
    const presentation = futureGlass ? formatFutureGlassMilestone({
      code: m.milestoneDefinition.code, side, source,
      actorName: exactContact?.name ?? (source === "agent" ? m.completedBy?.name
        : source === "broker" ? m.confirmedByBrokerFirm?.name : null),
      recordedFirm: m.confirmedBySolicitorFirm?.name,
      parties: milestoneParties(m.transaction.contacts, side, m.buyerRoundId, m.completedAt ?? m.createdAt),
      milestoneName: m.milestoneDefinition.name, desktopValuation: !m.eventDate,
      recordedSummary: m.summaryText,
    }) : undefined;
    const { contacts: _contacts, ...txCore } = m.transaction;
    entries.push({
      kind: "milestone",
      ...(presentation ? {
        presentation,
        presentationImage: source === "agent" ? m.completedBy?.image ?? null : exactContact?.image ?? null,
        presentationRole: source === "client" || source === "helper" ? side
          : source === "agent" ? m.completedBy?.role : source,
      } : {}),
      id: m.id,
      at: m.completedAt ?? m.createdAt,
      // Advisor confirms don't reach this agency timeline yet (resolveConfirmer
      // doesn't emit "advisor" until Phase 2b); coerce so the type stays sound.
      who: (confirmer?.kind === "advisor" ? "agent" : confirmer?.kind) ?? "agent",
      side,
      transaction: txCore,
      actorRole: confirmer?.kind === "agent" ? m.completedBy?.role : confirmingContact?.roleType,
      code: m.milestoneDefinition.code,
      stageKey: stageMap.get(m.milestoneDefinition.code) ?? null,
      sentence: confirmationSentence({ code: m.milestoneDefinition.code, side, confirmer, sideContacts: principals, milestoneName: m.milestoneDefinition.name, isDesktopValuation: m.milestoneDefinition.code === "PM6" && !m.eventDate }),
      byName: confirmer?.kind === "client" || confirmer?.kind === "helper" ? (confirmingContact?.name ?? null)
        : confirmer?.kind === "solicitor" ? (m.confirmedBySolicitorFirm?.name ?? null)
        : (m.completedBy?.name ?? null),
      byImage: confirmer?.kind === "client" || confirmer?.kind === "helper" ? (confirmingContact?.image ?? null) : (m.completedBy?.image ?? null),
    });
  }

  for (const p of priceRows) {
    if (!p.transaction) continue;
    entries.push({
      kind: "price",
      id: p.id,
      at: p.createdAt,
      who: "agent",
      side: null,
      transaction: p.transaction,
      actorRole: p.changedById ? changers.get(p.changedById)?.role : null,
      actorImage: p.changedById ? changers.get(p.changedById)?.image : null,
      oldPrice: p.oldPrice,
      newPrice: p.newPrice,
      reason: p.reason,
      byName: p.changedById ? (changers.get(p.changedById)?.name || null) : null,
    });
  }

  for (const n of noteRows) {
    if (!n.transaction) continue;
    entries.push({
      kind: "note",
      id: n.id,
      at: n.sentAt ?? n.createdAt,
      who: "agent",
      side: null,
      transaction: n.transaction,
      actorRole: n.createdBy?.role,
      content: n.content,
      byName: n.createdBy?.name ?? null,
      byImage: n.createdBy?.image ?? null,
    });
  }

  for (const mv of replyRows) {
    const t = mv.tracker?.transaction;
    if (!t) continue;
    entries.push({
      kind: "reply",
      id: mv.id,
      at: mv.occurredAt,
      who: "solicitor",
      side: null,
      transaction: t,
      content: mv.note,
    });
  }

  for (const d of docRows) {
    if (!d.transaction) continue;
    entries.push({
      kind: "document",
      id: d.id,
      at: d.createdAt,
      // No uploader contact = an agent / file-level upload (our own paperwork).
      who: d.contact ? (d.contact.roleType === "solicitor" ? "solicitor" : "client") : "agent",
      side: sideFromRole(d.contact?.roleType),
      transaction: d.transaction,
      actorRole: d.contact ? d.contact.roleType : d.uploadedBy?.role,
      actorImage: d.contact ? d.contact.image : d.uploadedBy?.image,
      documentId: d.id,
      filename: d.filename,
      mimeType: d.mimeType,
      storagePath: d.storagePath,
      // Client/portal uploads carry a contact; team uploads (memo of sale,
      // admin) carry the uploading user. Null only for legacy rows predating
      // the uploadedBy column — the feed shows a generic label then.
      byName: d.contact?.name ?? d.uploadedBy?.name ?? null,
    });
  }

  // Updates is grouped by file. Apply both recipient and current file access
  // before reading the address or limiting the list, including in TSP itself.
  const notifRows = await prisma.notification.findMany({
    where: { userId: vis.userId, type: { in: BELL_NOTIFICATION_TYPES }, transaction: txFilter },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { transaction: { select: FEED_TX_SELECT } },
  });
  for (const n of notifRows) {
    if (!n.transaction) continue;
    const payload = (n.payload ?? {}) as Record<string, unknown>;
    entries.push({
      kind: "notification",
      id: n.id,
      at: n.createdAt,
      who: "client",
      side: null,
      transaction: n.transaction,
      sentence: bellNotificationSentence(n.type, payload),
      pill: pillLabelForType(n.type),
    });
  }

  entries.sort((a, b) => b.at.getTime() - a.at.getTime());
  return entries.slice(0, 150);
}

// Per-file snapshot for the Updates feed's right column: weight-based
// completion %, the human stage, and the next available step. Round-scoped to
// each file's active buyer round (mirrors the file page), computed for all
// feed files in a couple of batched queries.
export type FileSnapshot = { percent: number; stage: string; nextAction: string | null };

const SNAPSHOT_STAGE_LABEL: Record<string, string> = {
  onboarding: "Onboarding",
  conveyancing: "Conveyancing",
  pre_exchange: "Nearing exchange",
  post_exchange: "Post-exchange",
};

export async function getFileSnapshots(
  vis: AgentVisibility,
  txIds: string[],
): Promise<Map<string, FileSnapshot>> {
  const result = new Map<string, FileSnapshot>();
  const ids = [...new Set(txIds)];
  if (ids.length === 0) return result;

  const activeRoundIds = await loadActiveRoundIds({ ...txWhere(vis), id: { in: ids } });
  const defs = await prisma.milestoneDefinition.findMany({
    // Enquiries rework: exclude retired steps so a stale "available" retired row
    // on a migrated file can't be surfaced as the file's next action.
    where: { code: { notIn: [...RETIRED_ENQUIRY_CODES] } },
    select: { id: true, code: true, name: true, side: true, weight: true, orderIndex: true },
    orderBy: [{ orderIndex: "asc" }],
  });
  const defById = new Map(defs.map((d) => [d.id, d]));
  const completions = await prisma.milestoneCompletion.findMany({
    where: { transactionId: { in: ids }, OR: roundScopedOR(activeRoundIds) },
    select: { transactionId: true, milestoneDefinitionId: true, state: true },
  });

  type Row = { code: string; name: string; side: string; weight: number; orderIndex: number; state: string };
  const byTx = new Map<string, Row[]>();
  for (const c of completions) {
    const d = defById.get(c.milestoneDefinitionId);
    if (!d) continue;
    const arr = byTx.get(c.transactionId) ?? [];
    arr.push({ code: d.code, name: d.name, side: d.side, weight: Number(d.weight), orderIndex: d.orderIndex, state: c.state });
    byTx.set(c.transactionId, arr);
  }

  const sidePercent = (rows: Row[]): number => {
    const applicable = rows.filter((r) => r.state !== "not_required");
    const total = applicable.reduce((s, r) => s + r.weight, 0);
    if (total === 0) return 0;
    const done = applicable.filter((r) => r.state === "complete").reduce((s, r) => s + r.weight, 0);
    return (done / total) * 100;
  };

  for (const id of ids) {
    const rows = byTx.get(id) ?? [];
    const percent = Math.round((sidePercent(rows.filter((r) => r.side === "vendor")) + sidePercent(rows.filter((r) => r.side === "purchaser"))) / 2);
    const completedCodes = new Set(rows.filter((r) => r.state === "complete").map((r) => r.code));
    const stage = SNAPSHOT_STAGE_LABEL[detectPhase(completedCodes).fileLevelPhase] ?? "In progress";
    const next = rows.filter((r) => r.state === "available").sort((a, b) => a.orderIndex - b.orderIndex)[0];
    result.set(id, { percent, stage, nextAction: next?.name ?? null });
  }
  return result;
}

export async function getDraftTransactions(vis: AgentVisibility) {
  return prisma.propertyTransaction.findMany({
    where: { ...txWhere(vis), status: DRAFT },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      propertyAddress: true,
      tenure: true,
      purchaseType: true,
      purchasePrice: true,
      updatedAt: true,
      contacts: { select: { name: true, phone: true, roleType: true } },
    },
  });
}

/** List all negotiators + director in an agency, scoped to firmName if provided. */
export async function getAgencyTeam(agencyId: string, firmName?: string | null) {
  // Excludes TSP oversight accounts (our own domain) — they're not operational
  // staff, so they never appear as an analytics filter option.
  const where: Record<string, unknown> = { agencyId, role: { in: ["director", "negotiator"] }, NOT: { email: { endsWith: "@thesalesprogressor.co.uk" } } };
  if (firmName) where.firmName = firmName;
  return prisma.user.findMany({
    where,
    select: { id: true, name: true, email: true, role: true, canViewAllFiles: true, createdAt: true },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

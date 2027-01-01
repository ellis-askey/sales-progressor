import { checkSaleSelections } from "@/lib/services/professional-selection";
import { saleAddressKey } from "@/lib/utils/address";
// lib/services/transactions.ts — Sprint 6: includes tenure/purchaseType/purchasePrice fields

import { prisma } from "@/lib/prisma";
import type { Prisma, Tenure, PurchaseType } from "@prisma/client";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { rollToBusinessDay, calculateProgressionFeePence } from "@/lib/services/fees";
import { parseFeeModel, calculateClientFee, type ClientFeeModel } from "@/lib/progression/client-fees";
import { resolveSolicitorReferralVat, resolveBrokerReferralVat } from "@/lib/services/referral-vat";
import { syncReferralRow } from "@/lib/services/referrals";
import { scopeTransactionWhere, scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { CLIENT_CHASE_ESCALATE_DEFAULT } from "@/lib/chase/chaseable-milestones";
import { toUKDateStr } from "@/lib/utils";
import { activeElapsedMs } from "@/lib/services/hold-duration";
import { stampTrialState } from "@/lib/services/trial";
import { assertCanCreateFile } from "@/lib/billing/payment-block";
import { isTspBusiness } from "@/lib/progression/business";
import { businessBillingActive, BillingSetupRequiredError } from "@/lib/progression/business-stripe";
import { readEnrolment, requireCardForAdditionalSale } from "@/lib/billing/welcome-offer";
import { WELCOME_EXCHANGE_VERSION } from "@/lib/billing/pricing-version";
import { progressionBillingCollectEnabled, outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { CURRENT_PRICING_VERSION, PRICING_VERSION_FLAT_FIFTY } from "@/lib/billing/pricing-version";
import { recordEvent } from "@/lib/command/events/write";
import { trackServerEvent } from "@/lib/analytics/posthog-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { roundScopedOR, contactRoundScopedOR, loadActiveRoundIds } from "@/lib/services/round-scope";
import { normaliseAddressString } from "@/lib/utils/address";
import { activeClientPortfolioWhere } from "@/lib/progression/client-portfolio";

// Outsourced handover readiness gate lives in its own dependency-free module
// so it is unit-testable in isolation. Re-exported here for service-layer
// callers that already import from this file.
export {
  checkOutsourcedHandoverReadiness,
  handoverReadinessMessage,
  type HandoverReadiness,
} from "@/lib/services/handover-readiness";

export async function listTransactions(
  agencyId: string,
  agentUserId?: string,
  opts?: { allAgentFiles?: boolean; firmName?: string | null },
  scope?: AccessScope,
  clientPortfolio?: { agencyId: string; showFees: boolean },
  restrictTo?: Prisma.PropertyTransactionWhereInput,
) {
  const now = new Date();
  const totalMilestones = await prisma.milestoneDefinition.count({ where: { code: { notIn: [...RETIRED_ENQUIRY_CODES] } } }); // exclude retired enquiry steps
  let whereClause: Record<string, unknown>;
  // Internal staff path: scope overrides all agencyId-based filtering. Internal
  // staff only ever work OUTSOURCED files on the agent surface — agencies'
  // self-managed sales belong in Command Centre, not here — so mirror the
  // outsourced-only rule every other internal tab applies (work-queue.ts,
  // analytics.ts, reminders.ts). Agent callers pass no scope, so this never
  // touches a director/negotiator, who legitimately see their own whole book.
  if (clientPortfolio && scope?.kind === "business") {
    whereClause = activeClientPortfolioWhere(scope.businessId, clientPortfolio.agencyId);
  } else if (scope) {
    const internal = scope.kind !== "agency";
    whereClause = { ...scopeTransactionWhere(scope), ...(internal ? { serviceType: "outsourced" } : {}), status: { not: "draft" } };
  } else if (opts?.allAgentFiles) {
    whereClause = opts.firmName
      ? { agencyId, agentUser: { firmName: opts.firmName } }
      : { agencyId, agentUserId: { not: null } };
    whereClause = { ...whereClause, status: { not: "draft" } };
  } else if (agentUserId) {
    // "Just mine" = files I agreed as the agency agent OR am assigned to progress,
    // matching the Hub + reminders.ts. Was agentUserId-only, so an in-house
    // progressor's files (owned via the progressor slot) never showed here.
    whereClause = { agencyId, OR: [{ agentUserId }, { assignedUserId: agentUserId }], status: { not: "draft" } };
  } else {
    whereClause = { agencyId, progressedBy: "progressor", status: { not: "draft" } };
  }
  // Phase-3 (a)-CLASS restructure: pre-load activeBuyerRoundId for every
  // in-scope tx. The OR clauses on the cross-tx aggregates below use
  // `buyerRoundId IN [activeRoundIds]` — which is equivalent to "row's
  // buyerRoundId === its own tx's activeBuyerRoundId" because BuyerRound
  // ids are globally unique cuids.
  if (restrictTo) whereClause = { AND: [whereClause, restrictTo] };
  const activeRoundIds = await loadActiveRoundIds(whereClause);

  // External progression business viewer: the workspace fee is their per-client
  // rate card (by the file's agency), not our progression scale (audit F1 + SP-4).
  // Owners / see-all members resolve to "business" scope; a SEE-OWN team member
  // resolves to "assigned" but is still an external member, so resolve their business
  // from the user too. Never TSP (isTsp stays on our progression scale).
  let feeBusinessId: string | null = scope?.kind === "business" ? scope.businessId : null;
  if (!feeBusinessId && scope?.kind === "assigned") {
    const u = await prisma.user.findUnique({
      where: { id: scope.userId },
      select: { progressionBusinessId: true, progressionBusiness: { select: { isTsp: true } } },
    });
    if (u?.progressionBusinessId && u.progressionBusiness && !u.progressionBusiness.isTsp) {
      feeBusinessId = u.progressionBusinessId;
    }
  }
  const businessFeeByAgency = feeBusinessId && clientPortfolio?.showFees !== false
    ? new Map<string, ClientFeeModel | null>(
        (await prisma.progressionBusinessClient.findMany({
          where: { progressionBusinessId: feeBusinessId },
          select: { agencyId: true, feeModel: true },
        })).map((l) => [l.agencyId, parseFeeModel(l.feeModel)]),
      )
    : null;

  const transactions = await prisma.propertyTransaction.findMany({
    where: whereClause,
    orderBy: { createdAt: "desc" },
    include: {
      agency: { select: { id: true, name: true, feeTier: true, legacyOutsourcedFeePence: true } },
      assignedUser: { select: { id: true, name: true, image: true, jobTitle: true, clientType: true, legacyFee: true } },
      agentUser: { select: { id: true, name: true, role: true, jobTitle: true, image: true } },
      // Which company progresses the file, so an agency using several external
      // progressors can tell its sales apart on the list. Null / isTsp renders no
      // external badge (TSP + self-managed files are unchanged).
      progressionBusiness: { select: { id: true, shortName: true, name: true, isTsp: true } },
      // Phase-3: scope Contact list reads to the active round + file-level.
      // Pre-Phase-3 the cross-tx include returned every contact regardless
      // of which buyer round attached them — relisted files showed both
      // the previous buyer AND the active buyer in list summaries.
      contacts: {
        where: { OR: contactRoundScopedOR(activeRoundIds) },
        select: { id: true, name: true, roleType: true },
      },
      // Phase-3: scope MilestoneCompletion to active round + file-level
      // (vendor). Pre-Phase-3 the archived buyer's most-recent PM could
      // win as "lastMilestoneAt"/activity-verb on a relisted file. Now
      // only the active round's PM completions can.
      milestoneCompletions: {
        where: { state: "complete", OR: roundScopedOR(activeRoundIds) },
        orderBy: { completedAt: "desc" },
        take: 1,
        select: {
          completedAt: true,
          milestoneDefinition: { select: { name: true } },
        },
      },
      _count: {
        select: {
          // Phase-3: count completes for active round + file-level only.
          // Cumulative inflation from archived rounds resolved.
          milestoneCompletions: { where: { state: "complete", milestoneDefinition: { code: { notIn: [...RETIRED_ENQUIRY_CODES] } }, OR: roundScopedOR(activeRoundIds) } },
        },
      },
      chaseTasks: {
        // Phase-3 belt-and-braces: PR 1 cancellation makes old-round
        // pending tasks status="cancelled" so the status="pending" filter
        // already excludes them. Adding the OR scope keeps this in
        // lockstep with the per-tx ChaseTask read in PR 6.
        where: { status: "pending", OR: roundScopedOR(activeRoundIds) },
        select: {
          id: true,
          dueDate: true,
          priority: true,
          // snoozedUntil lives on the parent ReminderLog, not the task. Pull it so
          // a chase parked into the future (snooze menu or "move next date") stops
          // reading as "Chase overdue" here — the task keeps its past dueDate, so
          // without this the row shouts overdue while the Reminders page correctly
          // shows it snoozed (critique #293).
          reminderLog: { select: { snoozedUntil: true, reminderRule: { select: { name: true, targetMilestoneCode: true } } } },
        },
        orderBy: { dueDate: "asc" },
        take: 5,
      },
      // Latest outbound message — joined for the activity-verb chip.
      // Phase-3: scope to active round + file-level so a fall-through
      // buyer's last chase email doesn't drive the live row's verb chip.
      // Exclude automated chase-engine bookkeeping notes ("… chase moved to …" —
      // isAutomated internal_notes from writeEngineAudit). They're hidden from the
      // agent activity feed (the chase timeline owns that lifecycle), so they must
      // not surface here as a bogus "Note added": a batch recompute stamps many
      // files within the same minute, making every row read "Note added · HH:MM".
      communications: {
        where: { AND: [{ OR: roundScopedOR(activeRoundIds) }, { NOT: { type: "internal_note", isAutomated: true } }] },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true, channel: true, method: true, purpose: true, type: true, isAutomated: true, recipientName: true, contactIds: true },
      },
      holdPeriods: { select: { startedAt: true, endedAt: true, plannedEndAt: true, reason: true } },
      // Pass 3 B3: anchor "elapsed weeks" / on-track signal on the active
      // round's createdAt, not the file's. A relisted file is 8 weeks old
      // but the active sale just started; without this the freshly-relisted
      // tx reads "8 weeks elapsed / off track" from minute one.
      activeBuyerRound: { select: { createdAt: true } },
    },
  });

  // Last contact per channel (phone / email / whatsapp) for the list's "Recent"
  // column — the most recent of each, round-scoped like the rest of the row.
  const commTxIds = transactions.map((t) => t.id);
  const commAgg = commTxIds.length
    ? await prisma.outboundMessage.groupBy({
        by: ["transactionId", "method"],
        where: {
          transactionId: { in: commTxIds },
          method: { in: ["email", "whatsapp", "phone", "voicemail"] },
          OR: roundScopedOR(activeRoundIds),
        },
        _max: { createdAt: true },
      })
    : [];
  const channelLastByTx = new Map<string, { email: Date | null; whatsapp: Date | null; call: Date | null }>();
  for (const g of commAgg) {
    const at = g._max.createdAt;
    if (!at || !g.transactionId) continue;
    const e = channelLastByTx.get(g.transactionId) ?? { email: null, whatsapp: null, call: null };
    if (g.method === "email") { if (!e.email || at > e.email) e.email = at; }
    else if (g.method === "whatsapp") { if (!e.whatsapp || at > e.whatsapp) e.whatsapp = at; }
    else if (g.method === "phone" || g.method === "voicemail") { if (!e.call || at > e.call) e.call = at; }
    channelLastByTx.set(g.transactionId, e);
  }

  // "Ready to exchange" signal (critique 2026-10-23): both sides' solicitors
  // confirmed ready (VM18 + PM25) and — if the file is in a chain — the link is
  // confirmed ready (its check-in steps done, or an agent's manual confirm →
  // ChainLink.exchangeReadyConfirmedAt). Two light second-pass queries, like
  // channelLastByTx above, so the hot list query stays lean. Round-scoped so a
  // relisted file's archived PM25 can't falsely mark it ready.
  const readyTxIds = transactions.map((t) => t.id);
  const readyChainLinkIds = transactions.map((t) => t.chainLinkId).filter((v): v is string => v != null);
  const [readyMsRows, readyLinks] = await Promise.all([
    readyTxIds.length
      ? prisma.milestoneCompletion.findMany({
          where: { transactionId: { in: readyTxIds }, state: "complete", milestoneDefinition: { code: { in: ["VM18", "PM25"] } }, OR: roundScopedOR(activeRoundIds) },
          select: { transactionId: true, milestoneDefinition: { select: { code: true } } },
        })
      : [],
    readyChainLinkIds.length
      ? prisma.chainLink.findMany({ where: { id: { in: readyChainLinkIds } }, select: { id: true, exchangeReadyConfirmedAt: true } })
      : [],
  ]);
  const vm18Done = new Set<string>();
  const pm25Done = new Set<string>();
  for (const r of readyMsRows) {
    if (!r.transactionId) continue;
    if (r.milestoneDefinition?.code === "VM18") vm18Done.add(r.transactionId);
    else if (r.milestoneDefinition?.code === "PM25") pm25Done.add(r.transactionId);
  }
  const chainLinkReady = new Set(readyLinks.filter((l) => l.exchangeReadyConfirmedAt != null).map((l) => l.id));

  return transactions.map((tx) => {
    // Drop chases parked into the future (snoozed / rescheduled) from the working
    // set entirely, so they neither read as "Chase overdue" nor present as the
    // imminent next action — the row falls through to its next genuine state
    // (critique #293, Option A). Snooze lives on the parent ReminderLog.
    const activeChaseTasks = tx.chaseTasks.filter(
      (t) => !(t.reminderLog?.snoozedUntil && new Date(t.reminderLog.snoozedUntil) > now),
    );
    const overdueTasks = activeChaseTasks.filter((t) => new Date(t.dueDate) < now);
    const escalatedTasks = overdueTasks.filter((t) => t.priority === "escalated");
    const nextTask = activeChaseTasks[0];
    const lastMilestone = tx.milestoneCompletions[0] ?? null;
    const lastMilestoneAt = lastMilestone?.completedAt ?? null;
    const lastComm = tx.communications[0] ?? null;

    const nextActionLabel = nextTask
      ? nextTask.reminderLog.reminderRule.name
      : null;

    // daysStuckOnMilestone: frozen while the file is on hold — otherwise it
    // would keep ticking even though no work can happen. Pass 3c: also
    // clamped forward to the active round's createdAt — a relist IS
    // progress; surviving vendor VMs from before the relist would
    // otherwise read "stuck N days" on a fresh sale.
    const stuckRef = lastMilestoneAt && tx.activeBuyerRound?.createdAt
      ? new Date(Math.max(new Date(lastMilestoneAt).getTime(), tx.activeBuyerRound.createdAt.getTime()))
      : lastMilestoneAt;
    const daysStuckOnMilestone = stuckRef && tx.status !== "on_hold"
      ? Math.floor((Date.now() - new Date(stuckRef).getTime()) / 86400000)
      : null;

    // Activity-verb derivation — timestamp-only "latest event wins" rule (v1).
    // Picks the more recent of (milestone confirmation, outbound message),
    // maps to a human verb. Falls back to null when no signal — client renders
    // generic "Active Nd ago" in that case. Phase 4 review may add precedence
    // weighting if chips read noisy in production (per 2026-05-13 brief).
    const milestoneTs = lastMilestoneAt ? new Date(lastMilestoneAt).getTime() : 0;
    const commTs      = lastComm?.createdAt ? new Date(lastComm.createdAt).getTime() : 0;
    let lastActivityType: string | null = null;
    let lastActivityLabel: string | null = null;
    if (milestoneTs > 0 && milestoneTs >= commTs) {
      lastActivityType = "milestone";
      const name = lastMilestone?.milestoneDefinition?.name;
      lastActivityLabel = name ? `${name} confirmed` : "Step confirmed";
    } else if (commTs > 0 && lastComm) {
      if (lastComm.type === "internal_note") {
        lastActivityType = "note"; lastActivityLabel = "Note added";
      } else if (lastComm.type === "inbound") {
        lastActivityType = "inbound"; lastActivityLabel = "Reply received";
      } else if (lastComm.purpose === "chase" && !lastComm.isAutomated) {
        lastActivityType = "chase"; lastActivityLabel = "Chase sent";
      } else if (lastComm.method === "email" || lastComm.channel === "email") {
        lastActivityType = "email"; lastActivityLabel = "Email sent";
      } else if (lastComm.method === "sms" || lastComm.channel === "sms") {
        lastActivityType = "sms"; lastActivityLabel = "SMS sent";
      } else if (lastComm.method === "whatsapp") {
        lastActivityType = "whatsapp"; lastActivityLabel = "WhatsApp sent";
      } else if (lastComm.method === "phone" || lastComm.method === "voicemail") {
        lastActivityType = "call"; lastActivityLabel = "Call logged";
      } else {
        lastActivityType = "comm"; lastActivityLabel = "Message sent";
      }
    }

    // The DATE shown under the activity-verb chip must be the SAME event the verb
    // describes — the most recent of (milestone confirmation, latest comm). The
    // latest comm includes WhatsApp, so this reads correctly where the cached
    // PropertyTransaction.lastActivityAt column goes stale (the automatic WhatsApp
    // capture paths never bump that column). Falls back to the cached column only
    // when there's no comm/milestone event, preserving the generic "Active Nd ago".
    const lastEventAt: Date | null =
      milestoneTs > 0 && milestoneTs >= commTs
        ? lastMilestoneAt
        : commTs > 0 && lastComm?.createdAt
          ? lastComm.createdAt
          : null;

    const completedCount = tx._count.milestoneCompletions;
    // Active-only elapsed: hold periods are subtracted so the on-track
    // signal doesn't drift while the file is paused. Pass 3 B3: anchored
    // on activeBuyerRound.createdAt when present (relist resets the clock).
    const elapsedAnchor = tx.activeBuyerRound?.createdAt ?? tx.createdAt;
    const daysElapsed = activeElapsedMs(new Date(elapsedAnchor), {
      status: tx.status,
      holdPeriods: tx.holdPeriods,
    }) / 86400000;
    const weeksElapsed = daysElapsed / 7;
    const actualPercent = Math.min(100, (completedCount / totalMilestones) * 100);
    const expectedPercent = Math.min(100, (weeksElapsed / 12) * 100);
    const diff = actualPercent - expectedPercent;
    // on_hold short-circuit: time isn't ticking so at_risk/off_track signal
    // isn't meaningful. UI renders a neutral "On hold" pill instead.
    const onTrack: "on_track" | "at_risk" | "off_track" | "unknown" | "on_hold" =
      tx.status === "on_hold" ? "on_hold" :
      completedCount === 0 ? "unknown" :
      diff >= -10 ? "on_track" :
      diff >= -25 ? "at_risk" :
      "off_track";

    // ── Files-table redesign derivations (2026-10-18) ──────────────────────────
    // 4-level pace from the same diff the on-track signal uses. Null when there's
    // nothing to score (no completions yet) or the outcome is known.
    const pace: "ahead" | "on_track" | "slightly_behind" | "behind" | null =
      tx.status !== "active" || completedCount === 0 ? null
        : diff >= 15 ? "ahead"
        : diff >= -10 ? "on_track"
        : diff >= -25 ? "slightly_behind"
        : "behind";

    // Active (unresolved) hold period — the On-hold tab's real data.
    const activeHold = tx.holdPeriods.find((h) => !h.endedAt) ?? null;
    const holdInfo = activeHold
      ? {
          days: Math.max(0, Math.floor((now.getTime() - new Date(activeHold.startedAt).getTime()) / 86400000)),
          review: activeHold.plannedEndAt ? new Date(activeHold.plannedEndAt) : null,
          reviewOverdue: activeHold.plannedEndAt ? new Date(activeHold.plannedEndAt) < now : false,
          reason: activeHold.reason ?? null,
        }
      : null;

    // Party-aware activity verb ("Chased the seller"), derived from the latest
    // comm's recipient role/name. Falls back to the generic label when unknown.
    const roleById = new Map(tx.contacts.map((c) => [c.id, c.roleType]));
    const lc = tx.communications[0];
    const partyLabel: string | null = (() => {
      if (!lc) return null;
      const role = lc.contactIds?.map((id) => roleById.get(id)).find(Boolean);
      if (role === "vendor") return "the seller";
      if (role === "purchaser") return "the buyer";
      if (role === "solicitor") return "the solicitor";
      if (role === "broker") return "the broker";
      return lc.recipientName || null;
    })();
    let activityVerb = lastActivityLabel;
    if (partyLabel && (lastActivityType === "chase" || lastActivityType === "email" || lastActivityType === "sms" || lastActivityType === "whatsapp" || lastActivityType === "call")) {
      const v = lastActivityType === "chase" ? "Chased"
        : lastActivityType === "email" ? "Emailed"
        : lastActivityType === "whatsapp" ? "Messaged"
        : lastActivityType === "sms" ? "Texted"
        : "Called";
      activityVerb = `${v} ${partyLabel}`;
    }

    // Ready to exchange: our own sale is good to go (both solicitors confirmed —
    // VM18 + PM25) and the chain, if any, is confirmed ready. Not yet exchanged.
    const readyToExchange =
      tx.exchangedAt == null &&
      vm18Done.has(tx.id) && pm25Done.has(tx.id) &&
      (tx.chainLinkId == null || chainLinkReady.has(tx.chainLinkId));

    // Next-step ladder: attention → ready to exchange → next chase → chain → calm.
    const nextStep: { text: string; tone: "danger" | "accent" | "chain" | "ready" | "muted" } | null =
      tx.status !== "active" ? null
        : escalatedTasks.length ? { text: "Escalated to you", tone: "danger" }
        : overdueTasks.length ? { text: "Chase overdue", tone: "danger" }
        : readyToExchange ? { text: "Ready to exchange", tone: "ready" }
        : nextActionLabel ? { text: nextActionLabel, tone: "muted" }
        : tx.chainLinkId != null ? { text: "Waiting on the chain", tone: "chain" }
        : { text: "All progressing", tone: "muted" };

    const { chaseTasks: _c, _count: _cnt, agentFeeAmount, agentFeePercent, referralFee, ...rest } = tx;
    const agentFeeAmountNum = agentFeeAmount != null ? Number(agentFeeAmount) : null;
    const agentFeePercentNum = agentFeePercent != null ? Number(agentFeePercent) : null;
    const referralFeeNum = referralFee != null ? Number(referralFee) : null;
    // Fee shown across the workspace (stat strip / forecast / pipeline / map):
    // OUR progression income for internal staff, the agency's own gross fee
    // (agent commission + referrals, not net of our fee) otherwise. Resolved
    // here where the viewer's scope is known, so every fee display reads one
    // number. scope is only passed for internal staff; agency callers hit the
    // agencyId branches with no scope → their own gross fee.
    // External business viewer → their rate card for this file's agency (F1).
    const useBusinessRate = businessFeeByAgency != null;
    const feeIsOurs = !!scope && scope.kind !== "agency" && !useBusinessRate;
    const feePence = clientPortfolio?.showFees === false ? 0 : useBusinessRate
      ? (calculateClientFee(businessFeeByAgency.get(tx.agencyId) ?? null, tx.purchasePrice ?? null, tx.tenure) ?? 0)
      : feeIsOurs
      ? calculateProgressionFeePence({
          purchasePrice: tx.purchasePrice ?? null,
          agentFeeAmount: agentFeeAmountNum,
          agentFeePercent: agentFeePercentNum,
          referralFee: referralFeeNum,
          brokerReferralFee: tx.brokerReferralFee ?? null,
          onwardBrokerReferralFee: tx.onwardBrokerReferralFee ?? null,
          serviceType: tx.serviceType,
          freeOnExchange: tx.freeOnExchange,
          firstOutsourcedFree: tx.firstOutsourcedFree,
          assignedUser: tx.assignedUser ? { clientType: tx.assignedUser.clientType, legacyFee: tx.assignedUser.legacyFee } : null,
          agencyOverride: tx.agency ? { feeTier: tx.agency.feeTier, legacyOutsourcedFeePence: tx.agency.legacyOutsourcedFeePence } : null,
        })
      : (agentFeeAmountNum ?? (agentFeePercentNum != null && tx.purchasePrice != null ? Math.round(tx.purchasePrice * agentFeePercentNum / 100) : 0))
        + (referralFeeNum ?? 0) + Number(tx.brokerReferralFee ?? 0) + Number(tx.onwardBrokerReferralFee ?? 0);
    return {
      ...rest,
      // Normalise the handling team's photos the same way every other avatar
      // surface does (bare bucket paths → public URL); rendering User.image raw
      // 404s for anyone whose photo is a path, which is why TSP/outsourced
      // progressor photos didn't show for internal staff.
      agentUser: tx.agentUser ? { ...tx.agentUser, image: getAvatarPublicUrl(tx.agentUser.image) } : null,
      assignedUser: tx.assignedUser ? { ...tx.assignedUser, image: getAvatarPublicUrl(tx.assignedUser.image) } : null,
      agentFeeAmount: agentFeeAmountNum,
      agentFeePercent: agentFeePercentNum,
      referralFee: referralFeeNum,
      feePence,
      // Readiness booleans consumed by resolveFileNextSteps (lib/services/next-step.ts)
      // to interleave "Ready to exchange" / "Waiting on the chain" with the chase
      // states when the Files page overrides the next-step line.
      readyToExchange,
      ourSideReady: vm18Done.has(tx.id) && pm25Done.has(tx.id),
      inChain: tx.chainLinkId != null,
      chainReady: tx.chainLinkId != null && chainLinkReady.has(tx.chainLinkId),
      health: {
        pendingOverdueTasks: overdueTasks.length,
        escalatedTasks: escalatedTasks.length,
        // Event-derived (matches the verb + counts WhatsApp); cached column is the fallback.
        lastActivityAt: lastEventAt ?? tx.lastActivityAt,
        lastActivityType,
        lastActivityLabel,
        channelLast: channelLastByTx.get(tx.id) ?? { email: null, whatsapp: null, call: null },
        nextActionLabel,
        nextMilestoneLabel: null as string | null,
        daysStuckOnMilestone,
        onTrack,
        // Files-table redesign fields.
        pace,
        activityVerb,
        nextStep,
        holdInfo,
        // Critique #15: the next chase is for the deposit-transfer step (PM24) —
        // the file is parked on the deposit, so its overdue reminder + stuck
        // clock shouldn't feed the risk score. inChain only changes the wording.
        awaitingDeposit: nextTask?.reminderLog.reminderRule.targetMilestoneCode === "PM24",
        inChain: tx.chainLinkId != null,
        // Exchanged files have crossed the finish line — the risk pill shows a
        // calm "Exchanged" instead of a pace score (critique 2026-10-02).
        exchanged: tx.exchangedAt != null,
      },
    };
  });
}

// Section 2 (per-sale Contact scoping, 2026-06-05): on the live single-
// transaction read, purchaser contacts must be scoped to the active
// BuyerRound so that fell-through buyers (e.g. Marcus on a relisted file)
// stop showing as live Purchaser contacts. Non-purchaser roles (vendor,
// solicitor, broker, other) are file-level by design and pass through
// unchanged. Transactions with no active BuyerRound (legacy / draft files
// pre-dating Phase 1) keep all purchaser contacts visible — the filter is
// a no-op there.
//
// Aggregate / list / cross-tx reads (listTransactions, hub, analytics,
// completions) are NOT scoped here — see docs/TODO.md Phase-3 (a)-CLASS arc.
function scopeContactsToActiveRound<
  T extends {
    activeBuyerRound: { id: string } | null;
    contacts: Array<{ roleType: string; buyerRoundId: string | null }>;
  }
>(tx: T): T {
  const activeRoundId = tx.activeBuyerRound?.id ?? null;
  tx.contacts = tx.contacts.filter((c) => {
    if (c.roleType !== "purchaser") return true;
    if (activeRoundId === null) return true;
    return c.buyerRoundId === activeRoundId;
  });
  return tx;
}

export async function getTransaction(id: string, agencyId: string) {
  const tx = await prisma.propertyTransaction.findFirst({
    where: { id, agencyId },
    include: {
      agency: { select: { id: true, name: true, feeTier: true, legacyOutsourcedFeePence: true } },
      assignedUser: { select: { id: true, name: true, image: true } },
      // Who's progressing this file. Null progressionBusinessId → TSP (or the
      // seeded TSP row). A non-TSP business here drives the agent-facing
      // "Managed by …" badge + progressor-aware copy. shortName falls back to name.
      progressionBusiness: { select: { id: true, name: true, shortName: true, isTsp: true } },
      contacts: { select: { id: true, name: true, phone: true, email: true, roleType: true, portalToken: true, lastVisitedPortalAt: true, unsubscribedAt: true, createdAt: true, buyerRoundId: true, isPrincipal: true, portalEligible: true, isBusiness: true, companyName: true } },
      vendorSolicitorFirm: { select: { id: true, name: true } },
      vendorSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      purchaserSolicitorFirm: { select: { id: true, name: true } },
      purchaserSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      referredFirm: { select: { id: true, name: true } },
      holdPeriods: { select: { startedAt: true, endedAt: true } },
      // Phase 1 commit 8 — round-aware UI surfaces. activeBuyerRound
      // drives the round banner (visibility + label); buyerRounds
      // drives the archived-round drawer. Both selects are minimal
      // — anything heavier (the round's PM rows, its comms, its VM
      // snapshot) is fetched separately by the archived-round view
      // when the user opens it.
      // Pass 3b — createdAt added so file-detail surfaces (calculateProgress,
      // computeEffectiveStartDate) can anchor "weeks elapsed" / "off track"
      // on the active sale's start, not the file's. Mirrors the list-view
      // fix in listTransactions.
      activeBuyerRound: { select: { id: true, roundNumber: true, status: true, createdAt: true } },
      buyerRounds: {
        select: { id: true, roundNumber: true, status: true, archivedAt: true, fallThroughReason: true, createdAt: true },
        orderBy: { roundNumber: "asc" },
      },
    },
  });
  return tx ? applyAgencySolicitorOverrides(scopeContactsToActiveRound(tx)) : null;
}

export async function getTransactionByScope(id: string, scope: AccessScope) {
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, id),
    include: {
      agency: { select: { id: true, name: true, feeTier: true, legacyOutsourcedFeePence: true } },
      assignedUser: { select: { id: true, name: true, image: true } },
      // See getTransaction above — who's progressing this file (null → TSP).
      progressionBusiness: { select: { id: true, name: true, shortName: true, isTsp: true } },
      contacts: { select: { id: true, name: true, phone: true, email: true, roleType: true, portalToken: true, lastVisitedPortalAt: true, unsubscribedAt: true, createdAt: true, buyerRoundId: true, isPrincipal: true, portalEligible: true, isBusiness: true, companyName: true } },
      vendorSolicitorFirm: { select: { id: true, name: true } },
      vendorSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      purchaserSolicitorFirm: { select: { id: true, name: true } },
      purchaserSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      referredFirm: { select: { id: true, name: true } },
      holdPeriods: { select: { startedAt: true, endedAt: true } },
      // Phase 1 commit 8 — round-aware UI surfaces. activeBuyerRound
      // drives the round banner (visibility + label); buyerRounds
      // drives the archived-round drawer. Both selects are minimal
      // — anything heavier (the round's PM rows, its comms, its VM
      // snapshot) is fetched separately by the archived-round view
      // when the user opens it.
      // Pass 3b — createdAt added so file-detail surfaces (calculateProgress,
      // computeEffectiveStartDate) can anchor "weeks elapsed" / "off track"
      // on the active sale's start, not the file's. Mirrors the list-view
      // fix in listTransactions.
      activeBuyerRound: { select: { id: true, roundNumber: true, status: true, createdAt: true } },
      buyerRounds: {
        select: { id: true, roundNumber: true, status: true, archivedAt: true, fallThroughReason: true, createdAt: true },
        orderBy: { roundNumber: "asc" },
      },
    },
  });
  return tx ? applyAgencySolicitorOverrides(scopeContactsToActiveRound(tx)) : null;
}

export async function countTransactionsByStatus(
  agencyId: string,
  agentUserId?: string,
  opts?: { allAgentFiles?: boolean; firmName?: string | null },
  scope?: AccessScope
) {
  let whereClause: Record<string, unknown>;
  // Internal staff see outsourced files only (see listTransactions) — keep the
  // status-tab counts in step so the totals match the rows they head.
  if (scope) {
    const internal = scope.kind !== "agency";
    whereClause = { ...scopeTransactionWhere(scope), ...(internal ? { serviceType: "outsourced" } : {}), status: { not: "draft" } };
  } else if (opts?.allAgentFiles) {
    whereClause = opts.firmName
      ? { agencyId, agentUser: { firmName: opts.firmName } }
      : { agencyId, agentUserId: { not: null } };
    whereClause = { ...whereClause, status: { not: "draft" } };
  } else if (agentUserId) {
    // "Just mine" = files I agreed as the agency agent OR am assigned to progress,
    // matching the Hub + reminders.ts. Was agentUserId-only, so an in-house
    // progressor's files (owned via the progressor slot) never showed here.
    whereClause = { agencyId, OR: [{ agentUserId }, { assignedUserId: agentUserId }], status: { not: "draft" } };
  } else {
    whereClause = { agencyId, progressedBy: "progressor", status: { not: "draft" } };
  }
  const counts = await prisma.propertyTransaction.groupBy({
    by: ["status"],
    where: whereClause,
    _count: true,
  });

  const result = { active: 0, on_hold: 0, completed: 0, withdrawn: 0 };
  counts.forEach((c) => {
    result[c.status as keyof typeof result] = c._count;
  });
  return result;
}

export async function countTransactionsByScope(scope: AccessScope) {
  const base = scopeTransactionWhere(scope);
  // Non-agency (internal) scope sees outsourced files only, matching every
  // other internal tab (see listTransactions).
  const whereClause: Record<string, unknown> =
    scope.kind === "agency"
      ? { ...base, progressedBy: "progressor", status: { not: "draft" } }
      : { ...base, serviceType: "outsourced", status: { not: "draft" } };

  const counts = await prisma.propertyTransaction.groupBy({
    by: ["status"],
    where: whereClause,
    _count: true,
  });

  const result = { active: 0, on_hold: 0, completed: 0, withdrawn: 0 };
  counts.forEach((c) => {
    result[c.status as keyof typeof result] = c._count;
  });
  return result;
}

export type ForecastMonth = {
  label: string;        // e.g. "May 2026"
  year: number;
  month: number;        // 0-indexed
  transactions: { id: string; propertyAddress: string; forecastDate: Date; serviceType: "self_managed" | "outsourced" | null }[];
};

export async function getExchangeForecast(agencyId: string, agentUserId?: string, opts?: { allAgentFiles?: boolean; firmName?: string | null }, scope?: AccessScope): Promise<ForecastMonth[]> {
  let agentFilter: Record<string, unknown>;
  if (opts?.allAgentFiles) agentFilter = opts.firmName ? { agentUser: { firmName: opts.firmName } } : { agentUserId: { not: null } };
  else if (agentUserId) agentFilter = { OR: [{ agentUserId }, { assignedUserId: agentUserId }] };
  else agentFilter = { progressedBy: "progressor" };
  const baseWhere = scope ? scopeTransactionWhere(scope) : { agencyId, ...agentFilter };
  const transactions = await prisma.propertyTransaction.findMany({
    where: {
      ...baseWhere,
      status: "active",
      OR: [
        { overridePredictedDate: { not: null } },
        { expectedExchangeDate: { not: null } },
      ],
      // PHASE 1 (a)-CLASS ACCEPTED: exchangedAt is the canonical
      // "has this file exchanged?" source of truth (stamped atomically
      // on VM19/PM26 confirmation in billing-trigger.ts). This
      // milestoneCompletions NOT filter is a secondary check; the
      // relist precondition exchangedAt IS NULL means relisted files
      // can't have a satisfying VM19/PM26 row anyway. Cross-tx Prisma
      // limitation accepted; restructure deferred to Phase 2 if the
      // primary exchangedAt check ever stops being canonical.
      NOT: {
        milestoneCompletions: {
          some: {
            state: "complete",
            milestoneDefinition: { code: { in: ["VM19", "PM26"] } },
          },
        },
      },
    },
    select: {
      id: true,
      propertyAddress: true,
      overridePredictedDate: true,
      expectedExchangeDate: true,
      serviceType: true,
    },
    orderBy: [{ overridePredictedDate: "asc" }, { expectedExchangeDate: "asc" }],
  });

  const now = new Date();
  const windowStart = new Date(now.getFullYear(), now.getMonth(), 1);
  // Rolling 12-month window: current month through current+11. Cutoff is the
  // first day of the 13th month; files with forecastDate < cutoff are in.
  const cutoff = new Date(now.getFullYear(), now.getMonth() + 12, 1);

  const mapped = transactions
    .map((tx) => ({
      id: tx.id,
      propertyAddress: tx.propertyAddress,
      forecastDate: (tx.overridePredictedDate ?? tx.expectedExchangeDate)!,
      serviceType: tx.serviceType,
    }))
    .filter((tx) => tx.forecastDate >= windowStart && tx.forecastDate < cutoff)
    .sort((a, b) => a.forecastDate.getTime() - b.forecastDate.getTime());

  // Always-12 contract: build the skeleton first so empty months have a slot
  // and consumers can render a fixed-width forecast horizon. Disabled-empty
  // pill state is rendered in the workspace Forecast view (components/transactions/ForecastView.tsx).
  const months: ForecastMonth[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    months.push({
      label: d.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
      year: d.getFullYear(),
      month: d.getMonth(),
      transactions: [],
    });
  }
  const indexByKey = new Map<string, number>(months.map((m, i) => [`${m.year}-${m.month}`, i]));

  for (const tx of mapped) {
    const key = `${tx.forecastDate.getFullYear()}-${tx.forecastDate.getMonth()}`;
    const idx = indexByKey.get(key);
    if (idx !== undefined) months[idx].transactions.push(tx);
  }

  return months;
}

export type PostExchangeTransaction = {
  id: string;
  propertyAddress: string;
  completionDate: Date | null;
  purchasers: string[];
};

export type PostExchangeGroup = {
  label: string;
  urgency: "overdue" | "this_week" | "next_week" | "later" | "no_date";
  transactions: PostExchangeTransaction[];
};

export async function getExchangedNotCompleting(agencyId: string, agentUserId?: string, opts?: { allAgentFiles?: boolean; firmName?: string | null }, scope?: AccessScope): Promise<PostExchangeGroup[]> {
  const defs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM19", "PM26", "VM20", "PM27"] } },
    select: { id: true, code: true },
  });

  const exchangeDefIds = defs.filter((d) => d.code === "VM19" || d.code === "PM26").map((d) => d.id);
  const completionDefIds = defs.filter((d) => d.code === "VM20" || d.code === "PM27").map((d) => d.id);

  let agentFilter: Record<string, unknown>;
  if (opts?.allAgentFiles) agentFilter = opts.firmName ? { agentUser: { firmName: opts.firmName } } : { agentUserId: { not: null } };
  else if (agentUserId) agentFilter = { OR: [{ agentUserId }, { assignedUserId: agentUserId }] };
  else agentFilter = { progressedBy: "progressor" };
  const baseWhere = scope ? scopeTransactionWhere(scope) : { agencyId, ...agentFilter };

  // Phase-3: scope cross-tx Contact + MC reads to active round + file-level.
  const txWhere = { ...baseWhere, status: "active" as const };
  const activeRoundIds = await loadActiveRoundIds(txWhere);

  const candidates = await prisma.propertyTransaction.findMany({
    where: {
      ...txWhere,
      // Phase-3: "this file has an exchange completion on the ACTIVE round
      // OR vendor file-level" — restores the original semantic intent of
      // the (a)-CLASS comment ("exchangedAt is canonical"). A relisted
      // file's archived buyer's PM26 no longer satisfies this filter.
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
      contacts: {
        where: { OR: contactRoundScopedOR(activeRoundIds) },
        select: { name: true, roleType: true },
      },
      milestoneCompletions: {
        where: {
          state: "complete",
          milestoneDefinitionId: { in: completionDefIds },
          OR: roundScopedOR(activeRoundIds),
        },
        select: { id: true },
      },
    },
  });

  const exchanged = candidates
    .filter((tx) => tx.milestoneCompletions.length === 0)
    .map((tx) => ({
      id: tx.id,
      propertyAddress: tx.propertyAddress,
      completionDate: tx.completionDate,
      purchasers: tx.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name),
    }));

  if (exchanged.length === 0) return [];

  const now = new Date();
  const todayStr = toUKDateStr(now);
  const in7Str = toUKDateStr(new Date(now.getTime() + 7 * 86400000));
  const in14Str = toUKDateStr(new Date(now.getTime() + 14 * 86400000));

  const groups: Record<PostExchangeGroup["urgency"], PostExchangeTransaction[]> = {
    overdue: [],
    this_week: [],
    next_week: [],
    later: [],
    no_date: [],
  };

  for (const tx of exchanged) {
    if (!tx.completionDate) { groups.no_date.push(tx); continue; }
    const dStr = toUKDateStr(tx.completionDate);
    if (dStr < todayStr) groups.overdue.push(tx);
    else if (dStr < in7Str) groups.this_week.push(tx);
    else if (dStr < in14Str) groups.next_week.push(tx);
    else groups.later.push(tx);
  }

  const result: PostExchangeGroup[] = [];
  if (groups.overdue.length)    result.push({ label: "Overdue / completing today", urgency: "overdue",   transactions: groups.overdue });
  if (groups.this_week.length)  result.push({ label: "Completing this week",        urgency: "this_week", transactions: groups.this_week });
  if (groups.next_week.length)  result.push({ label: "Completing next week",        urgency: "next_week", transactions: groups.next_week });
  if (groups.later.length)      result.push({ label: "Completing later",            urgency: "later",     transactions: groups.later });
  if (groups.no_date.length)    result.push({ label: "No completion date set",      urgency: "no_date",   transactions: groups.no_date });

  return result;
}

export type PostExchangeTransactionDetailed = {
  id: string;
  propertyAddress: string;
  completionDate: Date | null;
  purchasePrice: number | null;
  purchasers: string[];
  vendors: string[];
  assignedUserName: string | null;
  vendorSolicitorFirmName: string | null;
  purchaserSolicitorFirmName: string | null;
};

export type PostExchangeGroupDetailed = {
  label: string;
  urgency: "overdue" | "this_week" | "next_week" | "later" | "no_date";
  transactions: PostExchangeTransactionDetailed[];
};

export async function getCompletingFilesDetailed(scope: AccessScope): Promise<PostExchangeGroupDetailed[]> {
  const defs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM19", "PM26", "VM20", "PM27"] } },
    select: { id: true, code: true },
  });

  const exchangeDefIds = defs.filter((d) => d.code === "VM19" || d.code === "PM26").map((d) => d.id);
  const completionDefIds = defs.filter((d) => d.code === "VM20" || d.code === "PM27").map((d) => d.id);

  // Phase-3: same two-step pattern as getExchangedNotCompleting.
  const txWhere = {
    ...scopeTransactionWhere(scope),
    status: "active" as const,
    progressedBy: "progressor" as const,
  };
  const activeRoundIds = await loadActiveRoundIds(txWhere);

  const candidates = await prisma.propertyTransaction.findMany({
    where: {
      ...txWhere,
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
      assignedUser: { select: { name: true } },
      vendorSolicitorFirm: { select: { name: true } },
      purchaserSolicitorFirm: { select: { name: true } },
      contacts: {
        where: { OR: contactRoundScopedOR(activeRoundIds) },
        select: { name: true, roleType: true },
      },
      milestoneCompletions: {
        where: {
          state: "complete",
          milestoneDefinitionId: { in: completionDefIds },
          OR: roundScopedOR(activeRoundIds),
        },
        select: { id: true },
      },
    },
  });

  const exchanged = candidates
    .filter((tx) => tx.milestoneCompletions.length === 0)
    .map((tx) => ({
      id: tx.id,
      propertyAddress: tx.propertyAddress,
      completionDate: tx.completionDate,
      purchasePrice: tx.purchasePrice,
      purchasers: tx.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name),
      vendors: tx.contacts.filter((c) => c.roleType === "vendor").map((c) => c.name),
      assignedUserName: tx.assignedUser?.name ?? null,
      vendorSolicitorFirmName: tx.vendorSolicitorFirm?.name ?? null,
      purchaserSolicitorFirmName: tx.purchaserSolicitorFirm?.name ?? null,
    }));

  if (exchanged.length === 0) return [];

  const now = new Date();
  const todayStr = toUKDateStr(now);
  const in7Str = toUKDateStr(new Date(now.getTime() + 7 * 86400000));
  const in14Str = toUKDateStr(new Date(now.getTime() + 14 * 86400000));

  const groups: Record<PostExchangeGroupDetailed["urgency"], PostExchangeTransactionDetailed[]> = {
    overdue: [], this_week: [], next_week: [], later: [], no_date: [],
  };

  for (const tx of exchanged) {
    if (!tx.completionDate) { groups.no_date.push(tx); continue; }
    const dStr = toUKDateStr(tx.completionDate);
    if (dStr < todayStr) groups.overdue.push(tx);
    else if (dStr < in7Str) groups.this_week.push(tx);
    else if (dStr < in14Str) groups.next_week.push(tx);
    else groups.later.push(tx);
  }

  const result: PostExchangeGroupDetailed[] = [];
  if (groups.overdue.length)   result.push({ label: "Overdue / completing today", urgency: "overdue",   transactions: groups.overdue });
  if (groups.this_week.length) result.push({ label: "Completing this week",       urgency: "this_week", transactions: groups.this_week });
  if (groups.next_week.length) result.push({ label: "Completing next week",       urgency: "next_week", transactions: groups.next_week });
  if (groups.later.length)     result.push({ label: "Completing later",           urgency: "later",     transactions: groups.later });
  if (groups.no_date.length)   result.push({ label: "No completion date set",     urgency: "no_date",   transactions: groups.no_date });

  return result;
}

export type CreateTransactionInput = {
  propertyAddress: string;
  agencyId: string;
  assignedUserId?: string;
  agentUserId?: string | null;
  // Which progression business is responsible (the access boundary). Null = TSP
  // (legacy/self-run). Set when an external progression business creates a file
  // for one of its client agencies. See lib/security/access-scope.ts.
  progressionBusinessId?: string | null;
  progressedBy?: "progressor" | "agent";
  expectedExchangeDate?: Date | null;
  // Admin-only override for migrating historical files. When set, createdAt
  // is persisted as the supplied date and the 12-week target is anchored
  // to it (so a 6-week-old migrated file has its target 6 weeks from now,
  // not 12). Caller is responsible for verifying admin role before passing.
  createdAt?: Date;
  purchasePrice?: number | null;
  tenure?: Tenure | null;
  isShareOfFreehold?: boolean;
  purchaseType?: PurchaseType | null;
  notes?: string | null;
  vendorSolicitorFirmId?: string | null;
  vendorSolicitorContactId?: string | null;
  purchaserSolicitorFirmId?: string | null;
  purchaserSolicitorContactId?: string | null;
  agentFeeAmount?: number | null;
  agentFeePercent?: number | null;
  agentFeeIsVatInclusive?: boolean | null;
  referredFirmId?: string | null;
  referralFee?: number | null;
  brokerFirmId?: string | null;
  brokerContactId?: string | null;
  brokerReferralFee?: number | null;
  purchaserBrokerReferral?: boolean;
  onwardBrokerFirmId?: string | null;
  onwardBrokerContactId?: string | null;
  onwardBrokerReferralFee?: number | null;
  onwardBrokerReferral?: boolean;
  // True when the file is being created via a Migrate Sale import (admin page or
  // the Boardwalk self-service flow). Excludes the row from milestone-velocity
  // analytics — backdated completedAt timestamps would pollute averages otherwise.
  isMigrated?: boolean;
  // Import instant for a migrated file (Boardwalk self-service). Persisted to
  // PropertyTransaction.migratedAt and used by the chase crons as the floor
  // beneath which no migrated file is ever chased — see the column comment in
  // schema.prisma. Distinct from createdAt. Null/omitted on ordinary files.
  migratedAt?: Date | null;
  // Client-minted idempotency key for a migration import, set ATOMICALLY with
  // the row so a concurrent double-submit with the same key hits the unique
  // constraint (the caller resolves the race to the existing file). Null on
  // ordinary files.
  migrationIdempotencyKey?: string | null;
  // Start a file with automated client emails held (weekly updates + client
  // chases suppressed at the cron layer) until the team deliberately activates
  // them. Used by the Boardwalk migration so an imported sale never messages a
  // client off the back of historical state; cleared via the normal file
  // Email-settings control once the team has reviewed. Defaults false (normal).
  clientEmailsPaused?: boolean;
  // Invited-agent "Send to us": the sale is created BY an ordinary agent and routed
  // to their progression business. We never block the agent for the progressor's
  // billing state (no card / dunning) — the sale is accepted, the £5 is owed and
  // collects when the progressor adds a card. (Item 9. The OWNER's own create-for-
  // client / bring-in stay gated — they can add a card.) Skips the card gate +
  // dunning block below.
  fromAgentIntake?: boolean;
  // True for the "Add a demo" showcase file. Bypasses the payment block and
  // the trial anchor (never sets Agency.firstSubmissionAt — that clock belongs
  // to the first REAL sale), stamps demoExpiresAt ~1 week out, and is never
  // billed. See docs/active/demo-sale/SPEC.md.
  isDemo?: boolean;
  // Property photo path uploaded (to a draft) before the file existed, in the
  // editable new-sale hero. Carried onto the new row so the photo survives submit.
  photoStoragePath?: string | null;
  // OPT-IN concurrency guard for the ordinary create flows (new-sale wizard + the MCP
  // create_sale). When present, createTransaction takes a TRANSACTION-SCOPED advisory lock keyed on
  // (agencyId, the dedupe-normalised address) as the first act of its create transaction, then
  // RE-CHECKS for an existing active/on_hold/withdrawn file at that normalised address in the agency
  // and throws DuplicateAddressError (unless forceCreate) — closing the TOCTOU between the caller's
  // pre-scan and the insert that the in-memory scan + no DB-uniqueness left open. Two concurrent
  // creates of the same address (any actors / idempotency keys) serialise on the lock; the loser
  // sees the committed row and is rejected. `normalisedAddress` MUST be the dedupe form the caller's
  // pre-scan uses (lowercase + collapsed whitespace + trim), so lock + re-check + pre-scan agree.
  // OMITTED by migration / seed / import callers, so their behaviour is unchanged (they dedupe via
  // migrationIdempotencyKey, not address). No schema change; `pg_advisory_xact_lock` is released at
  // commit/rollback and is safe under transaction-mode connection pooling.
  dedupeGuard?: { normalisedAddress: string; forceCreate: boolean };
  // OPT-IN hook run INSIDE the create transaction, after the core insert + BuyerRound, before commit.
  // The MCP create_sale path uses it to consume its bound approval (+ idempotency key) atomically with
  // the new file, so approval-consume and core-insert co-commit (crash-safe, exactly-once). Receives
  // the create transaction client + the new transaction id. Omitted by the UI + every other caller.
  ownsSolicitorReferrals?: boolean;
  coreTxHook?: (tx: import("@prisma/client").Prisma.TransactionClient, createdId: string) => Promise<void>;
};

// Thrown by createTransaction's in-transaction address guard (dedupeGuard) when a concurrent/earlier
// create already committed a file at the same normalised address in the agency. Carries the matched
// file id so the caller (new-sale action / MCP create_sale) can surface the canonical duplicate
// outcome (the "already exists" / relist routing) instead of a raw error — identical UX to the
// pre-scan's returned {duplicate} payload, now also covering the race.
export class DuplicateAddressError extends Error {
  constructor(public readonly duplicateId: string) {
    super("A file at this address already exists in this agency.");
    this.name = "DuplicateAddressError";
  }
}

// Build a chaseRuleSnapshot from the current ReminderRule rows. Forward-only
// semantics: Settings edits to ReminderRule apply to NEW transactions only;
// existing transactions keep their snapshot. The cron reads timing from the
// transaction's snapshot, falling back to live ReminderRule only when the
// snapshot is missing or malformed. Migration backfilled snapshots for
// pre-existing transactions; this function seeds them at creation time
// from here on.
export async function buildChaseRuleSnapshot(
  // The file's agency + whether it's self-managed. Per-agency chase-timing
  // overrides apply ONLY to that agency's own self-managed files. For an
  // OUTSOURCED file, the progression business's own overrides apply instead
  // (#228) — scoped to that business, never another business or TSP. Any call
  // without either (e.g. migrations) snapshots the platform default.
  agencyId?: string,
  isSelfManaged?: boolean,
  progressionBusinessId?: string | null,
  db: Prisma.TransactionClient = prisma,
): Promise<Record<string, {
  graceDays: number;
  repeatEveryDays: number;
  useEventDate: boolean;
  requiresExchangeReady: boolean;
  anchorMilestoneCode: string | null;
  escalateAfterChases: number;
  enabled: boolean;
}>> {
  const rules = await db.reminderRule.findMany({
    where: { isActive: true, targetMilestoneCode: { not: null } },
    select: {
      targetMilestoneCode: true,
      graceDays: true,
      repeatEveryDays: true,
      useEventDate: true,
      requiresExchangeReady: true,
      anchorMilestone: { select: { code: true } },
    },
  });

  // Overlay the right owner's overrides: the agency's for a self-managed file,
  // the progression business's for an outsourced file (#228). Never both. Each
  // scope also carries a global "escalate after N chases" default that a
  // per-milestone override can supersede.
  type Ov = { graceDays: number; repeatEveryDays: number; escalateAfterChases: number | null; enabled: boolean };
  let overrides: Record<string, Ov> = {};
  let scopeEscalateDefault = CLIENT_CHASE_ESCALATE_DEFAULT;
  if (agencyId && isSelfManaged) {
    const [rows, ag] = await Promise.all([
      db.agencyChaseRuleOverride.findMany({
        where: { agencyId },
        select: { milestoneCode: true, graceDays: true, repeatEveryDays: true, escalateAfterChases: true, enabled: true },
      }),
      db.agency.findUnique({ where: { id: agencyId }, select: { clientChaseEscalateAfter: true } }),
    ]);
    scopeEscalateDefault = ag?.clientChaseEscalateAfter ?? CLIENT_CHASE_ESCALATE_DEFAULT;
    overrides = Object.fromEntries(rows.map((r) => [r.milestoneCode, r as Ov]));
  } else if (!isSelfManaged && progressionBusinessId) {
    const [rows, biz] = await Promise.all([
      db.businessChaseRuleOverride.findMany({
        where: { progressionBusinessId },
        select: { milestoneCode: true, graceDays: true, repeatEveryDays: true, escalateAfterChases: true, enabled: true },
      }),
      db.progressionBusiness.findUnique({ where: { id: progressionBusinessId }, select: { clientChaseEscalateAfter: true } }),
    ]);
    scopeEscalateDefault = biz?.clientChaseEscalateAfter ?? CLIENT_CHASE_ESCALATE_DEFAULT;
    overrides = Object.fromEntries(rows.map((r) => [r.milestoneCode, r as Ov]));
  }

  const out: Record<string, {
    graceDays: number;
    repeatEveryDays: number;
    useEventDate: boolean;
    requiresExchangeReady: boolean;
    anchorMilestoneCode: string | null;
    escalateAfterChases: number;
    enabled: boolean;
  }> = {};
  for (const r of rules) {
    if (!r.targetMilestoneCode) continue;
    const ov = overrides[r.targetMilestoneCode];
    out[r.targetMilestoneCode] = {
      graceDays: ov?.graceDays ?? r.graceDays,
      repeatEveryDays: ov?.repeatEveryDays ?? r.repeatEveryDays,
      useEventDate: r.useEventDate,
      requiresExchangeReady: r.requiresExchangeReady,
      anchorMilestoneCode: r.anchorMilestone?.code ?? null,
      escalateAfterChases: ov?.escalateAfterChases ?? scopeEscalateDefault,
      enabled: ov?.enabled ?? true,
    };
  }
  return out;
}

export async function createTransaction(input: CreateTransactionInput) {
  // Belt-and-braces postcode normalisation at the service layer. Every caller
  // (server actions, API routes, seeds, external integrations) hits this
  // path, so postcodes always land uppercase in the DB regardless of whether
  // the caller remembered to normalise. Idempotent — an already-normalised
  // address passes through unchanged. Guarded by "8 Goodwins Mead" bug 2026-07-02.
  const normalisedAddress = normaliseAddressString(input.propertyAddress);

  // Anchor the 12-week target to createdAt when supplied (admin migration),
  // otherwise to now (standard create). Same date drives expectedExchangeDate.
  const anchor = input.createdAt ?? new Date();
  const twelveWeekTargetRaw = new Date(anchor);
  twelveWeekTargetRaw.setDate(twelveWeekTargetRaw.getDate() + 84);
  const twelveWeekTarget = rollToBusinessDay(twelveWeekTargetRaw); // never a weekend

  const autoExchangeRaw = new Date(anchor);
  autoExchangeRaw.setDate(autoExchangeRaw.getDate() + 84);
  const autoExchangeDate = rollToBusinessDay(autoExchangeRaw);

  // Self-managed files snapshot this agency's own chase timings; outsourced
  // files snapshot the platform default (matches the serviceType rule below).
  const isSelfManaged = (input.progressedBy ?? "progressor") === "agent";
  const chaseRuleSnapshot = await buildChaseRuleSnapshot(input.agencyId, isSelfManaged, input.progressionBusinessId);

  // Snapshot the referral VAT treatment from the agency's Partners defaults so
  // the fees card states each referral ex VAT correctly from day one. Broker is
  // agency-level, shared by the buyer and onward-broker referrals.
  const [referralFeeVat, brokerReferralFeeVat] = await Promise.all([
    resolveSolicitorReferralVat(input.agencyId, input.referredFirmId),
    resolveBrokerReferralVat(input.agencyId),
  ]);

  // The agency payment block is about the AGENCY's own TSP billing. A file progressed
  // by an EXTERNAL business is billed to the business (separately), not the client
  // agency, so the client agency's TSP status must never block the business from
  // adding a sale (audit SP-polish). TSP files (null / isTsp) keep the block.
  const paymentBlockApplies = await isTspBusiness(input.progressionBusinessId ?? null);

  // Card gate (go-live): once collection is live, an external progression business
  // must have billing set up (a card on file) before it can add OR bring in a sale.
  // Dark until PROGRESSION_BILLING_COLLECT is on; demo files are exempt. The action
  // layer catches BillingSetupRequiredError and opens the add-a-card prompt.
  if (
    !input.isDemo &&
    !input.fromAgentIntake && // agent "Send to us" is never blocked (item 9)
    input.progressionBusinessId &&
    !paymentBlockApplies && // external business (isTspBusiness returned false)
    progressionBillingCollectEnabled() &&
    !(await businessBillingActive(input.progressionBusinessId))
  ) {
    throw new BillingSetupRequiredError();
  }

  // Dunning block: a business past its 7-day grace window (card keeps failing) can't
  // add NEW sales until the card is fixed. Files already in progress keep running.
  // Separate from the card gate above — here a card IS on file, it's just failing.
  if (!input.isDemo && !input.fromAgentIntake && input.progressionBusinessId && !paymentBlockApplies && progressionBillingCollectEnabled()) {
    const { getBusinessPaymentState, BusinessPaymentBlockedError } = await import("@/lib/progression/business-dunning");
    const state = await getBusinessPaymentState(input.progressionBusinessId);
    if (state.kind === "blocked") throw new BusinessPaymentBlockedError();
  }

  // Item 9: an agent-sent sale that arrives while the business is in the day-7 blocked
  // stage (no card, 7+ days of owed sales) is HELD — created so the agent sees success,
  // but inert (no intro email, no chasing, out of the active book) until the owner adds
  // a card. releaseHeldSales starts it progressing then. Only the agent-intake path can
  // be held; the owner's own adds are gated up front.
  let heldPendingCardAt: Date | null = null;
  if (input.fromAgentIntake && input.progressionBusinessId && !input.isDemo && progressionBillingCollectEnabled()) {
    const { shouldHoldAgentIntake } = await import("@/lib/progression/card-nudge");
    if (await shouldHoldAgentIntake(input.progressionBusinessId)) {
      heldPendingCardAt = input.createdAt ?? new Date();
    }
  }

  const enrolment = !input.isDemo && !input.progressionBusinessId && !input.isMigrated && !outsourcedIntakeEnabled()
    ? await readEnrolment(input.agencyId) : null;

  const newTx = await prisma.$transaction(async (tx) => {
    if (!input.isDemo) await checkSaleSelections(tx, input);
    // Concurrency guard (opt-in, ordinary create flows only). FIRST act of the transaction: take a
    // transaction-scoped advisory lock keyed on (agency, dedupe-normalised address), then re-check
    // for a live file at that address. This serialises two concurrent same-address creates (any
    // actors / idempotency keys) so the loser — which blocks here until the winner commits — then
    // SEES the committed row and is rejected, closing the TOCTOU the pre-scan + no-DB-uniqueness
    // left open. Released automatically at commit/rollback (safe under transaction-mode pooling).
    if (input.dedupeGuard) {
      // Two-int4 advisory-lock overload keyed on hashtext(agency) + hashtext(normalised address).
      // hashtext(text)->int4 and pg_advisory_xact_lock(int4,int4) are standard built-ins (portable;
      // no hashtextextended / bigint-cast ambiguity). A hash collision would only ever OVER-serialise
      // (two unrelated addresses sharing both hashes — astronomically unlikely), never under-serialise.
      // $executeRaw (not $queryRaw): pg_advisory_xact_lock returns void, which $queryRaw cannot
      // deserialize; $executeRaw runs the statement for its lock side-effect and returns a count.
      const addressKey = saleAddressKey(input.propertyAddress);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.agencyId}), hashtext(${addressKey}))`;
      if (!input.dedupeGuard.forceCreate) {
        // Same status set + same normalisation as the callers' pre-scan, so this is the authoritative
        // in-lock twin of that check (not a new rule). Compared in JS to match the pre-scan exactly.
        const existingRows = await tx.propertyTransaction.findMany({
          where: { agencyId: input.agencyId, status: { in: ["active", "on_hold", "withdrawn"] } },
          select: { id: true, propertyAddress: true },
        });
        const clash = existingRows.find(
          (t) => saleAddressKey(t.propertyAddress) === addressKey,
        );
        if (clash) throw new DuplicateAddressError(clash.id);
      }
    }

    // Payments: refuse new files if the agency has an overdue failed payment
    // (paymentFailedAt + 7d <= now AND newFileCreationBlockedAt set). Throws
    // PaymentBlockedError which the caller surfaces as a "update your card"
    // UX message. Existing files keep running regardless — block is strictly
    // on NEW file creation. See lib/billing/payment-block.ts.
    // Demo showcase files bypass the payment block and the trial anchor: they
    // must never set Agency.firstSubmissionAt (that clock belongs to the first
    // REAL sale) and are never billed on exchange.
    if (!input.isDemo && paymentBlockApplies) {
      await assertCanCreateFile(input.agencyId, tx);
      if (enrolment) await requireCardForAdditionalSale(tx, input.agencyId, enrolment.customer);
    }

    // Stamp the frozen-trial state. If this is the agency's first-ever
    // PropertyTransaction, Agency.firstSubmissionAt is set inside this same
    // tx; the returned boolean is persisted on the new row and NEVER
    // recomputed. Atomic with the create below to avoid two parallel
    // first-time creates both claiming to be the anchor file. Demo files skip
    // this entirely (freeOnExchange is moot — a demo never reaches exchange).
    // External-business files also skip it: the client agency isn't a direct TSP
    // customer (it's the business's client, billed £5 to the business), so its TSP
    // trial clock must not start here, and freeOnExchange is moot for them (billing
    // -trigger ring-fences external files before any agency free-on-exchange logic).
    const freeOnExchange = input.isDemo
      ? true
      : input.progressionBusinessId
        ? false
        : await stampTrialState(input.agencyId, tx);

    const created = await tx.propertyTransaction.create({
    data: {
      propertyAddress: normalisedAddress,
      agencyId: input.agencyId,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      chaseRuleSnapshot,
      freeOnExchange,
      assignedUserId: input.assignedUserId ?? null,
      // Match the post-create assignUserAction pattern: stamp assignedAt
      // whenever an assignee is set at create time. Anchored to createdAt so
      // backdated files report "assigned 3 weeks ago" correctly.
      assignedAt: input.assignedUserId ? (input.createdAt ?? new Date()) : null,
      agentUserId: input.agentUserId ?? null,
      // Stamp the original adder once, at creation — never changed by a reassign.
      originalAgentUserId: input.agentUserId ?? null,
      progressionBusinessId: input.progressionBusinessId ?? null,
      // TSP's £5 per-sale charge to an EXTERNAL progression business is billed when
      // the sale is ADDED (here), not at exchange — a non-null progressionBusinessId
      // means an external business (TSP's own files are null). Demo + migrated
      // (historical import) files never bill. Anchored to createdAt like outsourcedAt.
      businessPerSaleChargedAt:
        input.progressionBusinessId && !(input.isDemo ?? false) && !(input.isMigrated ?? false)
          ? (input.createdAt ?? new Date())
          : null,
      // Item 9: held when an agent sends a sale to a card-less business at day 7+.
      heldPendingCardAt,
      progressedBy: input.progressedBy ?? "progressor",
      serviceType: (input.progressedBy ?? "progressor") === "agent" ? "self_managed" : "outsourced",
      // Pricing migration (2026-08): a self-run sale is free by type; an
      // outsourced sale bills unless it turns out to be the agency's free first
      // one (decided at exchange, not here). Demo files are never billed and
      // stay unlabelled. pricingVersion freezes the rules this sale was made
      // under so a future reprice never touches it.
      //
      // Outsourced-sunset: once the master switch is off, new sales are stamped
      // the flat-£50 version so they bill £50 at exchange (free-self is retired);
      // while the switch is on, they keep the current free-self version — so this
      // is byte-identical to today until the single flip. In-flight sales keep
      // whatever they were stamped with: nothing is retroactive.
      freeReason:
        outsourcedIntakeEnabled() && !input.isDemo && (input.progressedBy ?? "progressor") === "agent"
          ? "permanent_free_self"
          : null,
      pricingVersion: enrolment ? WELCOME_EXCHANGE_VERSION : outsourcedIntakeEnabled() ? CURRENT_PRICING_VERSION : PRICING_VERSION_FLAT_FIFTY,
      // When it becomes outsourced, stamp the SP waiting clock. Anchored to
      // createdAt (like assignedAt) so backdated files measure from the right moment.
      outsourcedAt: (input.progressedBy ?? "progressor") === "agent" ? null : (input.createdAt ?? new Date()),
      expectedExchangeDate: input.expectedExchangeDate ?? autoExchangeDate,
      purchasePrice: input.purchasePrice ?? null,
      tenure: input.tenure ?? null,
      isShareOfFreehold: input.isShareOfFreehold ?? false,
      isMigrated: input.isMigrated ?? false,
      migratedAt: input.migratedAt ?? null,
      migrationIdempotencyKey: input.migrationIdempotencyKey ?? null,
      // Held at import for migrated files; cleared by the team when they
      // activate client communications. No effect on ordinary creates (false).
      clientEmailsPaused: input.clientEmailsPaused ?? false,
      isDemo: input.isDemo ?? false,
      demoExpiresAt: input.isDemo ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) : null,
      purchaseType: input.purchaseType ?? null,
      ...(input.photoStoragePath ? { photoStoragePath: input.photoStoragePath, photoUploadedAt: input.createdAt ?? new Date() } : {}),
      notes: input.notes ?? null,
      vendorSolicitorFirmId: input.vendorSolicitorFirmId ?? null,
      vendorSolicitorContactId: input.vendorSolicitorContactId ?? null,
      purchaserSolicitorFirmId: input.purchaserSolicitorFirmId ?? null,
      purchaserSolicitorContactId: input.purchaserSolicitorContactId ?? null,
      agentFeeAmount: input.agentFeeAmount ?? null,
      agentFeePercent: input.agentFeePercent ?? null,
      agentFeeIsVatInclusive: input.agentFeeIsVatInclusive ?? null,
      referredFirmId: input.referredFirmId ?? null,
      referralFee: input.referralFee ?? null,
      referralFeeVat,
      brokerFirmId: input.brokerFirmId ?? null,
      brokerContactId: input.brokerContactId ?? null,
      brokerReferralFee: input.brokerReferralFee ?? null,
      brokerReferralFeeVat,
      purchaserBrokerReferral: input.purchaserBrokerReferral ?? false,
      onwardBrokerFirmId: input.onwardBrokerFirmId ?? null,
      onwardBrokerContactId: input.onwardBrokerContactId ?? null,
      onwardBrokerReferralFee: input.onwardBrokerReferralFee ?? null,
      onwardBrokerReferralFeeVat: brokerReferralFeeVat,
      onwardBrokerReferral: input.onwardBrokerReferral ?? false,
      twelveWeekTarget,
    },
    });

    // Phase 1 commit 3: stand up Round 1 alongside the new transaction,
    // inside the same $transaction so a failed round-create rolls back
    // the whole file. Snapshot fields mirror the live values exactly as
    // Phase 0's backfill does, so the round and the transaction agree
    // from the first millisecond. Activates this round on the transaction.
    const round = await tx.buyerRound.create({
      data: {
        transactionId: created.id,
        roundNumber: 1,
        status: "active",
        purchasePrice: created.purchasePrice,
        purchaserSolicitorFirmId: created.purchaserSolicitorFirmId,
        purchaserSolicitorContactId: created.purchaserSolicitorContactId,
        brokerFirmId: created.brokerFirmId,
        brokerContactId: created.brokerContactId,
      },
    });
    const updated = await tx.propertyTransaction.update({
      where: { id: created.id },
      data: { activeBuyerRoundId: round.id },
    });
    // Opt-in core-transaction hook (MCP create_sale): run INSIDE this create transaction, after the
    // core insert + round, so a caller's work (consuming the bound MCP approval + its idempotency key)
    // CO-COMMITS atomically with the new file — a crash rolls BOTH back, and a committed file always
    // has its approval consumed exactly once. Receives the created id. Omitted by the UI + every other
    // caller (behaviour unchanged). A throw here rolls the whole create back (the approval stays usable).
    if (input.coreTxHook) await input.coreTxHook(tx, created.id);
    return updated;
  }, { timeout: 15000 });

  // Command Centre event log — fires after the $transaction commits. Demo
  // showcase files are not real activity, so they emit no activation event.
  if (!newTx.isDemo) {
    const distinctId = input.agentUserId ?? input.assignedUserId ?? undefined;
    await recordEvent({
      type: "transaction_created",
      agencyId: input.agencyId,
      userId: distinctId,
      entityType: "PropertyTransaction",
      entityId: newTx.id,
      metadata: {
        progressedBy: newTx.progressedBy,
        serviceType: newTx.serviceType,
        isMigrated: newTx.isMigrated,
      },
    });
    // PostHog parity for the onboarding funnel detector.
    if (distinctId) void trackServerEvent(distinctId, ANALYTICS_EVENTS.TRANSACTION_CREATED, { agencyId: input.agencyId, serviceType: newTx.serviceType });

    // Activation = the agency's FIRST real (non-demo, non-migrated) sale. Fired
    // once, when no prior real transaction exists for the agency.
    if (!newTx.isMigrated) {
      const priorReal = await prisma.propertyTransaction.count({
        where: { agencyId: input.agencyId, isDemo: false, isMigrated: false, id: { not: newTx.id } },
      });
      if (priorReal === 0) {
        await recordEvent({
          type: "activated",
          agencyId: input.agencyId,
          userId: distinctId,
          entityType: "Agency",
          entityId: input.agencyId,
          metadata: { firstTransactionId: newTx.id, serviceType: newTx.serviceType },
        });
        if (distinctId) void trackServerEvent(distinctId, ANALYTICS_EVENTS.ACTIVATED, { agencyId: input.agencyId });
      }
    }
  }

  // Referral ledger dual-write (referral-ledger arc): mirror any referral captured
  // AT CREATION into a ledger row — the new-sale blind spot. The file's own broker/
  // referral boxes already dual-write on save; this covers referrals entered on the
  // new-sale form so they show in the archived history and survive a relist without
  // needing a re-save. Fresh sales start "pending" (PM5 not reached). Best-effort —
  // a ledger hiccup must never fail file creation.
  try {
    const roundId = newTx.activeBuyerRoundId;
    if (!input.ownsSolicitorReferrals && (input.referredFirmId || input.referralFee != null)) {
      const solKind = input.referredFirmId && input.referredFirmId === input.purchaserSolicitorFirmId
        ? "buyer_solicitor" : "seller_solicitor";
      await syncReferralRow(prisma, {
        transactionId: newTx.id,
        buyerRoundId: solKind === "buyer_solicitor" ? roundId : null,
        kind: solKind, firmField: "solicitor",
        firmId: input.referredFirmId ?? null,
        feePence: input.referralFee ?? null,
        vat: referralFeeVat, received: false, earned: false,
      });
    }
    if (input.brokerFirmId || input.brokerReferralFee != null || input.purchaserBrokerReferral) {
      await syncReferralRow(prisma, {
        transactionId: newTx.id, buyerRoundId: roundId, kind: "buyer_broker",
        firmField: "broker", firmId: input.brokerFirmId ?? null, contactId: input.brokerContactId ?? null,
        feePence: input.brokerReferralFee ?? null, vat: brokerReferralFeeVat, received: false, earned: false,
      });
    }
    if (input.onwardBrokerFirmId || input.onwardBrokerReferralFee != null || input.onwardBrokerReferral) {
      await syncReferralRow(prisma, {
        transactionId: newTx.id, buyerRoundId: null, kind: "onward_broker",
        firmField: "broker", firmId: input.onwardBrokerFirmId ?? null, contactId: input.onwardBrokerContactId ?? null,
        feePence: input.onwardBrokerReferralFee ?? null, vat: brokerReferralFeeVat, received: false, earned: false,
      });
    }
  } catch (err) {
    console.error("[createTransaction] referral ledger dual-write failed:", err);
  }

  return newTx;
}

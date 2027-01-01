import "server-only";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { changeStatusFlow } from "@/lib/services/sale-status";
import { canViewChain } from "@/lib/chain/permissions";
import { statusToLinkStatus, VALID_RESPONSES_BY_TYPE, type ResponseStatus } from "@/lib/chain/response-options";
import { cascadeChainRemarketing, findNearestClaimedLink } from "@/lib/chain/withdrawal";

type Respondent = { id: string; role: string; agencyId: string | null; email: string };
type File = {
  id: string; status: string; activeBuyerRoundId: string | null;
  activeBuyerRound: { transactionId: string; createdAt: Date } | null;
};

export class ChainReplyConflict extends Error {}

// The caller has checked access to this file. Re-read the warning, claim,
// directions and current buyer in the transaction which will record the reply.
export async function chainResponseOptions(db: Prisma.TransactionClient, sale: File, who: Respondent) {
  const saleRef = sale.id;
  const file = await db.propertyTransaction.findUnique({ where: { id: saleRef },
    select: { chainLink: { select: { id: true, chainId: true, transactionId: true } }, exchangedAt: true,
      activeBuyerRound: { select: { status: true } } } });
  if (!file?.chainLink || file.chainLink.transactionId !== saleRef) throw new ChainReplyConflict();
  const { chainId } = file.chainLink;
  const links = await db.chainLink.findMany({ where: { chainId }, orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, chainId: true, position: true, branchKey: true, claimedByUserId: true, claimedAt: true, createdByUserId: true,
      transactionId: true, withdrawalStatus: true, withdrawalRespondedAt: true,
      transaction: { select: { agencyId: true, chainLinkId: true, isDemo: true } } } });
  const home = links.find(l => l.id === file.chainLink!.id);
  if (!home || !canViewChain(links.map(l => ({ ...l, txAgencyId: l.transaction?.agencyId })), who.id, who.role, who.agencyId)) throw new ChainReplyConflict();

  const notices = await db.chainNotificationQueue.findMany({
    where: { chainId, recipientUserId: who.id, recipientLinkId: home.id },
    select: { id: true, type: true, direction: true, triggeringLinkId: true, createdAt: true,
      response: true, respondedAt: true, recipientEmail: true, nudgeSentAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const holds = await db.transactionHoldPeriod.findMany({ where: { transactionId: saleRef, endedAt: null },
    select: { id: true, startedAt: true, plannedEndAt: true }, orderBy: { id: "asc" } });
  const round = sale.activeBuyerRound;
  const eligible = !!round && round.transactionId === saleRef && file.activeBuyerRound?.status === "active" &&
    home.claimedByUserId === who.id && home.withdrawalStatus !== "WITHDRAWN" &&
    links.every((l,i) => l.position === i && !l.branchKey) &&
    (sale.status === "active" ? !holds.length : sale.status === "on_hold" && holds.length === 1) &&
    !file.exchangedAt && !await db.milestoneCompletion.count({ where: { transactionId: saleRef, state: "complete",
      ...milestoneScopeWhere(forRound(sale.activeBuyerRoundId, saleRef)),
      milestoneDefinition: { code: { in: ["VM19","PM26","VM20","PM27"] } } } });
  const current = notices.filter(n => !n.response && !n.respondedAt && (!round || n.createdAt >= round.createdAt) &&
    (!home.claimedAt || n.createdAt >= home.claimedAt));
  const items = current.map(n => {
    const trigger = links.find(l => l.id === n.triggeringLinkId);
    const upward = n.direction === "UPWARD";
    // Each direction has an independent response. A newer recovery or split
    // must not leave the earlier withdrawal actionable, even on an old preview.
    const latest = !notices.some(m => m.id !== n.id && m.createdAt >= n.createdAt &&
      (m.direction === n.direction || m.type === "CHAIN_DETACHED"));
    const actionable = eligible && latest && trigger && !trigger.transaction?.isDemo &&
      (upward ? trigger.position > home.position : trigger.position < home.position) &&
      (n.type === "ASKED_TO_WAIT" ? trigger.withdrawalStatus === "REMARKETING" :
        trigger.withdrawalStatus === "WITHDRAWN" && n.type === (upward ? "LOST_BUYER" : "LOST_PURCHASE"));
    const options = actionable ? VALID_RESPONSES_BY_TYPE[n.type].filter(s => s !== "WAITING" ||
      (!n.nudgeSentAt && who.email.trim().toLowerCase() === n.recipientEmail.trim().toLowerCase())) : [];
    return { notice: n, options };
  });
  return { file, home, links, holds, items };
}

type Context = Awaited<ReturnType<typeof chainResponseOptions>>;
export async function prepareChainResponse(
  db: Prisma.TransactionClient, scope: AccessScope, sale: File, who: Respondent, context: Context,
  notificationRef: string, status: ResponseStatus, plan: Date | null, live: boolean,
) {
  const { home, links } = context;
  const item = context.items.find(i => i.notice.id === notificationRef);
  if (!item?.options.includes(status)) throw new ChainReplyConflict();
  const n = item.notice;
  const waiting = status === "WAITING", marketing = status === "REMARKETING", withdraw = status === "WITHDRAW";
  if (plan && (!waiting || !Number.isFinite(+plan) || +plan <= Date.now())) throw new ChainReplyConflict();
  const directions = withdraw ? (["UPWARD","DOWNWARD"] as const) : marketing ? [n.direction] : [];
  const recipients = [];
  for (const direction of directions) {
    const target = await findNearestClaimedLink(home.chainId, home.position, direction, db);
    if (!target) continue;
    const next = links.find(l => l.id === target.id);
    if (!next || next.transaction?.chainLinkId !== next.id || next.transaction.isDemo ||
        !await db.user.count({ where: { id: target.claimedByUserId, email: target.claimedByEmail, deactivatedAt: null, isDemo: false } })) {
      throw new ChainReplyConflict();
    }
    recipients.push({ ...target, direction });
  }

  const response = statusToLinkStatus(status);
  const pause = ((waiting && plan !== null) || marketing) && sale.status === "active";
  const holdReason = waiting ? "Waiting for the chain to reform" : n.type === "LOST_PURCHASE"
    ? "Looking for a new purchase after the onward purchase fell through"
    : "Back on the market after the buyer below withdrew";

  // Run once in the same serializable transaction. The ordinary status flow
  // also owns the two-way withdrawal cascade. Never send a second one here.
  return { recipients, response, pause, holdReason,
    save: async () => {
      const now = new Date();
      const saved = await db.chainNotificationQueue.updateMany({ where: { id: n.id, chainId: home.chainId,
        recipientLinkId: home.id, recipientUserId: who.id, response: null, respondedAt: null, type: n.type, direction: n.direction },
        // TSP's nudge drain also uses this terminal marker for suppressed reminders.
        data: { response, respondedAt: now, ...(waiting && !live ? { nudgeSentAt: now } : {}) } });
      if (saved.count !== 1) throw new ChainReplyConflict();
      let afterCommit: (() => Promise<void>) | undefined;
      if (withdraw) {
        // Snapshot the pre-withdrawal chain before the badge changes. The ordinary
        // status flow handles cancellation, closing holds and both directions once.
        await changeStatusFlow({ user: who, scope }, { transactionId: sale.id, status: "withdrawn" }, {
          live, approvedTx: db, onCommit: run => { afterCommit = run; },
        });
      }
      await db.chainLink.update({ where: { id: home.id }, data: { withdrawalStatus: response, withdrawalRespondedAt: now } });
      if (pause) {
        await db.propertyTransaction.update({ where: { id: sale.id }, data: { status: "on_hold" } });
        await db.transactionHoldPeriod.create({ data: { transactionId: sale.id, startedById: who.id, startedAt: now,
          plannedEndAt: plan, reason: holdReason } });
      }
      if (marketing) await cascadeChainRemarketing(home.id, n.direction, { tx: db, notify: live });
      return afterCommit;
    },
  };
}

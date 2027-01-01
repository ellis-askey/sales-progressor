import "server-only";
import type { ChainNotificationType } from "@prisma/client";
import { canViewChain } from "@/lib/chain/permissions";
import { displayChainPosition } from "@/lib/chain/positions";
import { statusToLinkStatus, VALID_RESPONSES_BY_TYPE, type ResponseStatus } from "@/lib/chain/response-options";
import { cascadeChainRemarketing, findNearestClaimedLink } from "@/lib/chain/withdrawal";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { activityCopy, safeActivityInput } from "@/lib/mcp/secure-copy";
import { prisma } from "@/lib/prisma";
import { forRound, milestoneScopeWhere } from "./milestone-scope";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { inspectResponseWithdrawal } from "./mcp-status";
import { changeStatusFlow } from "./sale-status";

const refuse = () => new FileRefusal("Check the sale and your current chain notices in TSP. Read the notice again before replying.");
const meaning: Record<ChainNotificationType, string> = {
  LOST_BUYER: "The buyer has pulled out.", LOST_PURCHASE: "The onward purchase has fallen through.",
  ASKED_TO_WAIT: "The chain is being put back together. Can your client wait?",
  BUYER_FOUND: "There is a new buyer.", CHAIN_DETACHED: "The chain has been shortened.",
};
function describe(type: ChainNotificationType, status: ResponseStatus) {
  if (status === "WITHDRAW") return "Withdraw this sale";
  if (status === "BREAK_CHAIN") return "Proceed without an onward purchase";
  if (status === "WAITING") return "Wait for the chain";
  return type === "LOST_BUYER" ? "Find a new buyer" : "Find a new purchase";
}

// TSP stores one personal banner, with an address and timestamp but no link id.
// The two timestamps are written separately, with analytics between them. Only
// offer a dismissal when the decline is recent relative to the banner and unique
// across the originator's links. Never reveal a banner from a different chain.
async function banner(db: SaleDb, id: string, chainId: string) {
  const user = await db.user.findUnique({ where: { id },
    select: { chainDeclineNotificationAddress: true, chainDeclineNotificationAt: true } });
  const address = user?.chainDeclineNotificationAddress, at = user?.chainDeclineNotificationAt;
  if (!address || !at || !safeActivityInput(address)) return null;
  const matches = await db.chainLink.findMany({ where: {
    createdByUserId: id, inviteStatus: "DECLINED", transactionId: null, claimedByUserId: null,
    inviteDeclinedAt: { gte: new Date(at.getTime() - 60_000), lte: at },
    OR: [{ stubPropertyAddress: address }, ...(address === "a sale" ? [{ stubPropertyAddress: null }] : [])],
  }, select: { chainId: true, id: true, inviteDeclinedAt: true, updatedAt: true }, take: 2 });
  if (matches.length !== 1 || matches[0].chainId !== chainId) return null;
  return { address, at, version: hashPayload({ id, address, at, matches }) };
}

async function inspect(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  const file = await db.propertyTransaction.findUnique({ where: { id: saleRef },
    select: { chainLink: { select: { id: true, chainId: true, transactionId: true } }, exchangedAt: true,
      activeBuyerRound: { select: { status: true } } } });
  if (!file?.chainLink || file.chainLink.transactionId !== saleRef) throw refuse();
  const { chainId } = file.chainLink;
  const links = await db.chainLink.findMany({ where: { chainId }, orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, chainId: true, position: true, branchKey: true, claimedByUserId: true, claimedAt: true, createdByUserId: true,
      transactionId: true, withdrawalStatus: true, withdrawalRespondedAt: true,
      transaction: { select: { agencyId: true, chainLinkId: true, isDemo: true } } } });
  const home = links.find(l => l.id === file.chainLink!.id);
  if (!home || !canViewChain(links.map(l => ({ ...l, txAgencyId: l.transaction?.agencyId })), who.id, who.role, who.agencyId)) throw refuse();

  const declined = await banner(db, who.id, chainId);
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
    const version = hashPayload({ sale, file, links, holds, n, options, user: who.id });
    return { notificationRef: n.id, type: n.type, direction: n.direction, received: n.createdAt.toISOString(),
      message: meaning[n.type], version, options: options.map(status => ({ status, label: describe(n.type, status) })) };
  });
  return { sale, who, home, links, declined, items, holds };
}

export async function readChainNotices(ctx: SaleClient, saleRef: string) {
  try {
    const { items, declined } = await prisma.$transaction(db => inspect(db, ctx, saleRef), { isolationLevel: "RepeatableRead" });
    return fileReply("Your chain notices for this sale. Use only a listed response. An update without choices is read-only. Review one change in TSP. Nothing cleared.", {
      saleRef, notices: items, declined: declined ? { address: activityCopy(declined.address), at: declined.at.toISOString(),
        change: { type: "dismissChainDecline", version: declined.version } } : null,
    });
  } catch { return fileReply(refuse().message, { available: false }); }
}

export async function reviewChainResponse(db: SaleDb, ctx: SaleClient, request: ActivityChange): Promise<SaleReview> {
  const a = request.change;
  const { sale, who, home, links, declined, items, holds } = await inspect(db, ctx, request.saleRef);
  const rows = [{ label: "Your sale", value: sale.propertyAddress }];
  if (a.type === "dismissChainDecline") {
    if (!declined || a.version !== declined.version) throw refuse();
    rows.push({ label: "Invitation declined", value: declined.address });
    return { activityChange: request, heading: "Dismiss your declined invitation alert", rows,
      state: { sale, home, declined }, body: "Clear the banner for your account. The invitation stays declined. Nobody will be contacted.",
      save: async () => {
        const done = await db.user.updateMany({ where: { id: who.id, chainDeclineNotificationAddress: declined.address,
          chainDeclineNotificationAt: declined.at }, data: { chainDeclineNotificationAddress: null, chainDeclineNotificationAt: null } });
        if (done.count !== 1) throw refuse();
        return { note: "Your banner was cleared. The invitation is unchanged.", result: { dismissed: true } };
      } };
  }
  if (a.type !== "chainResponse") throw refuse();
  const n = items.find(item => item.notificationRef === a.notificationRef && item.version === a.version);
  if (!n || !n.options.some(o => o.status === a.status)) throw refuse();
  const waiting = a.status === "WAITING", marketing = a.status === "REMARKETING", withdraw = a.status === "WITHDRAW";
  const plan = a.reviewDate ? new Date(a.reviewDate) : null;
  if (waiting && (!plan || !Number.isFinite(+plan) || plan.toISOString().slice(0,10) !== a.reviewDate || +plan <= Date.now())) {
    throw new FileRefusal("Choose a future review date for the wait in YYYY-MM-DD format.");
  }
  if (!waiting && a.reviewDate) throw new FileRefusal("Only a wait needs a review date.");
  const live = await isMcpDeliveryLive();
  const directions = withdraw ? (["UPWARD","DOWNWARD"] as const) : marketing ? [n.direction] : [];
  const recipients = [];
  for (const direction of directions) {
    const target = await findNearestClaimedLink(home.chainId, home.position, direction, db);
    if (!target) continue;
    const next = links.find(l => l.id === target.id);
    if (!next || next.transaction?.chainLinkId !== next.id || next.transaction.isDemo ||
        !await db.user.count({ where: { id: target.claimedByUserId, email: target.claimedByEmail, deactivatedAt: null, isDemo: false } })) {
      throw new FileRefusal("Check the next agent’s link and account in TSP before sending a chain update.");
    }
    recipients.push({ ...target, direction });
  }

  const response = statusToLinkStatus(a.status);
  const pause = (waiting || marketing) && sale.status === "active";
  // Show the exact existing TSP reason before it can be saved. The separate
  // wording for a lost purchase is awaiting a decision for the app as well.
  const holdReason = waiting ? "Waiting for the chain to reform" : "Back on the market after the buyer below withdrew";
  const withdrawal = withdraw ? await inspectResponseWithdrawal(db, ctx.scope, sale.id, live) : null;
  rows.push({ label: "Notice", value: n.message }, { label: "Received", value: n.received },
    { label: "Your response", value: describe(n.type, a.status) });
  let body = "Save the response on the chain. Other participants can see the new link status. ";
  if (withdrawal) {
    rows.push(...withdrawal.rows);
    body += withdrawal.consequence + " Mark the link withdrawn without splitting the chain.";
  } else if (waiting || marketing) {
    if (pause) {
      rows.push({ label: "Reason saved on the hold", value: holdReason },
        { label: "Review on the Hub", value: a.reviewDate ?? "No date set" });
      body += "Put this sale on hold." + (waiting ? " Review the sale on the chosen date. It stays paused until you resume it." : "");
    } else {
      rows.push({ label: "Existing hold", value: holds[0].plannedEndAt?.toISOString().slice(0,10) ?? "No date set" });
      body += "Keep the existing hold and its review date." + (waiting ? " This will not set a new date." : "");
    }
    if (waiting) body += live ? " TSP may email you a reminder after 14 days, subject to your preferences." :
      " Delivery is paused. No reminder email will follow.";
  } else body += "Keep the sale and chain links in place. No hold or email.";
  if (marketing || withdraw) {
    const positions = recipients.map(r => displayChainPosition(r.position, links.length)).join(", ");
    rows.push({ label: marketing ? "Ask to wait" : "Notify of withdrawal", value: !positions ? "No eligible neighbour" :
      live ? "Queue for chain position " + positions : "Delivery paused. No messages queued for position " + positions });
  }

  return { activityChange: request, heading: describe(n.type, a.status), rows, body,
    state: { version: n.version, recipients, live, withdrawal: withdrawal?.binding },
    save: async () => {
      const now = new Date();
      const saved = await db.chainNotificationQueue.updateMany({ where: { id: n.notificationRef, chainId: home.chainId,
        recipientLinkId: home.id, recipientUserId: who.id, response: null, respondedAt: null, type: n.type, direction: n.direction },
        // TSP's nudge drain also uses this terminal marker for suppressed reminders.
        data: { response, respondedAt: now, ...(waiting && !live ? { nudgeSentAt: now } : {}) } });
      if (saved.count !== 1) throw refuse();
      let afterCommit: (() => Promise<Record<string, unknown>>) | undefined;
      if (withdraw) {
        // Snapshot the pre-withdrawal chain before the badge changes. The ordinary
        // status flow handles cancellation, closing holds and both directions once.
        await changeStatusFlow({ user: who, scope: ctx.scope }, { transactionId: sale.id, status: "withdrawn" }, {
          live, approvedTx: db, onCommit: run => { afterCommit = async () => { await run(); return {}; }; },
        });
      }
      await db.chainLink.update({ where: { id: home.id }, data: { withdrawalStatus: response, withdrawalRespondedAt: now } });
      if (pause) {
        await db.propertyTransaction.update({ where: { id: sale.id }, data: { status: "on_hold" } });
        await db.transactionHoldPeriod.create({ data: { transactionId: sale.id, startedById: who.id, startedAt: now,
          plannedEndAt: plan, reason: holdReason } });
      }
      if (marketing) await cascadeChainRemarketing(home.id, n.direction, { tx: db, notify: live });
      return { note: "Chain response saved. Check the updated sale status. This does not confirm email delivery.",
        result: { response, saleStatus: withdraw ? "withdrawn" : pause ? "on_hold" : sale.status,
          neighbourNotificationsQueued: live ? recipients.length : 0 }, afterCommit };
    } };
}

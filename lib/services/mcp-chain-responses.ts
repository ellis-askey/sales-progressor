import "server-only";
import type { ChainNotificationType } from "@prisma/client";
import { chainResponseOptions, prepareChainResponse, ChainReplyConflict } from "@/lib/chain/respond";
import { displayChainPosition } from "@/lib/chain/positions";
import type { ResponseStatus } from "@/lib/chain/response-options";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { activityCopy, safeActivityInput } from "@/lib/mcp/secure-copy";
import { prisma } from "@/lib/prisma";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { inspectResponseWithdrawal } from "./mcp-status";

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

function handleChainConflict(error: unknown): never {
  if (error instanceof ChainReplyConflict) throw refuse();
  throw error;
}

async function inspect(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  const context = await chainResponseOptions(db, sale, who).catch(handleChainConflict);
  const { file, home, links, holds } = context;
  const declined = await banner(db, who.id, home.chainId);
  const items = context.items.map(({ notice: n, options }) => {
    const version = hashPayload({ sale, file, links, holds, n, options, user: who.id });
    return { notificationRef: n.id, type: n.type, direction: n.direction, received: n.createdAt.toISOString(),
      message: meaning[n.type], version, options: options.map(status => ({ status, label: describe(n.type, status) })) };
  });
  return { sale, who, home, context, declined, items, holds };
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
  const { sale, who, home, context, declined, items, holds } = await inspect(db, ctx, request.saleRef);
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
  const reply = await prepareChainResponse(db, ctx.scope, sale, who, context, n.notificationRef, a.status, plan, live)
    .catch(handleChainConflict);
  const { recipients, response, pause, holdReason } = reply;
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
    const positions = recipients.map(r => displayChainPosition(r.position, context.links.length)).join(", ");
    rows.push({ label: marketing ? "Ask to wait" : "Notify of withdrawal", value: !positions ? "No eligible neighbour" :
      live ? "Queue for chain position " + positions : "Delivery paused. No messages queued for position " + positions });
  }

  return { activityChange: request, heading: describe(n.type, a.status), rows, body,
    state: { version: n.version, recipients, live, withdrawal: withdrawal?.binding },
    save: async () => {
      const finalize = await reply.save().catch(handleChainConflict);
      const afterCommit = finalize && (async () => { await finalize(); return {}; });
      return { note: "Chain response saved. Check the updated sale status. This does not confirm email delivery.",
        result: { response, saleStatus: withdraw ? "withdrawn" : pause ? "on_hold" : sale.status,
          neighbourNotificationsQueued: live ? recipients.length : 0 }, afterCommit };
    } };
}

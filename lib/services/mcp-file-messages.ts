import "server-only";
import { isDeepStrictEqual } from "node:util";
import { prisma } from "@/lib/prisma";
import { canUseMessages, clientMessagingActive, fileInMessagesPilot } from "@/lib/agency-features/messages";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { activityCopy, safeActivityInput } from "@/lib/mcp/secure-copy";
import { mcpActivityScope } from "./mcp-bell";
import { currentSale, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { isMessagingParticipant, sideForRoleType, type MessagingSide } from "./messaging/side";
import { buyerRoundIdForSide } from "./messaging/conversation";
import { unreadCount } from "./messaging/unread";

const unavailable = () => new FileRefusal("Check the current conversation and your access in TSP.");
const pageSize = 6;

// This connector covers the staff-only file pilot. Never turn a pilot
// entry into a client notification, a chase or an Activity log.
async function guard(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const { session } = await mcpActivityScope(ctx.mcp, ctx.scope, ctx.actor.userId);
  if (!canUseMessages(session) || !fileInMessagesPilot(saleRef) || clientMessagingActive(saleRef)) throw unavailable();
  return currentSale(db, ctx, saleRef);
}

async function snapshot(db: SaleDb, ctx: SaleClient, saleRef: string, side: MessagingSide) {
  const file = await guard(db, ctx, saleRef);
  const { sale, who } = file;
  const buyerRoundId = buyerRoundIdForSide(side, sale.activeBuyerRoundId);
  if (buyerRoundId && sale.activeBuyerRound?.transactionId !== sale.id) throw unavailable();

  if (side === "buyer") {
    // A missing pointer is a legacy conversation only if this sale never
    // had a round. Do not fall back to a prior buyer on a relisted file.
    const round = await db.buyerRound.findFirst({
      where: { transactionId: sale.id, ...(buyerRoundId ? { id: buyerRoundId, status: "active" as const } : {}) },
      select: { id: true },
    });
    if ((round?.id ?? null) !== buyerRoundId) throw unavailable();
  }
  const people = (await db.contact.findMany({
    where: { propertyTransactionId: sale.id, roleType: side === "buyer" ? "purchaser" : "vendor",
      isPrincipal: true, portalEligible: true, ...(side === "buyer" ? { buyerRoundId } : {}) },
    orderBy: { id: "asc" },
    select: { id: true, roleType: true, name: true, buyerRoundId: true, isPrincipal: true, portalEligible: true },
  })).filter(c => sideForRoleType(c.roleType) === side && isMessagingParticipant(c, sale.activeBuyerRoundId));

  const thread = await db.conversation.findFirst({
    where: { transactionId: sale.id, side, buyerRoundId },
    select: {
      id: true, updatedAt: true,
      receipts: { where: { participantKind: "staff", participantUserId: who.id }, select: { id: true, lastReadAt: true } },
      messages: {
        where: { deletedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, senderKind: true, senderUserId: true, senderUser: { select: { name: true } },
          senderContactId: true, body: true, createdAt: true },
      },
    },
  });
  const receipt = thread?.receipts[0];
  const messages = thread?.messages ?? [];
  // The sender of a client message must belong to this file and side.
  // A former participant's details cannot pass through a stale relationship.
  if (messages.some(row => row.senderKind === "client" && !people.some(p => p.id === row.senderContactId))) throw unavailable();
  const unread = unreadCount(messages, "staff", receipt?.lastReadAt ?? null);
  const state = { sale, actor: who.id, side, buyerRoundId, people, thread };
  const version = hashPayload(state);
  if (!isDeepStrictEqual(file, await guard(db, ctx, saleRef))) throw unavailable();
  return { sale, actor: who.id, buyerRoundId, people, thread, receipt, messages, unread, version };
}

export async function readFileMessages(ctx: SaleClient, saleRef: string, side: MessagingSide, offset = 0) {
  try {
    const data = await snapshot(prisma, ctx, saleRef, side);
    const { actor, people, messages, unread, version } = data;
    return { saleRef, side, version, unread, participants: people.map(p => activityCopy(p.name)),
      messages: messages.slice(offset, offset + pageSize).map(row => ({
        at: row.createdAt.toISOString(), author: row.senderKind, mine: row.senderKind === "staff" && row.senderUserId === actor,
        name: activityCopy(row.senderKind === "staff" ? row.senderUser?.name ?? "Staff" :
          people.find(p => p.id === row.senderContactId)?.name ?? "Client"),
        text: activityCopy(row.body),
      })),
      nextOffset: offset + pageSize < messages.length ? offset + pageSize : null,
      staffPilot: true, markedRead: false };
  } catch {
    return null;
  }
}

export async function reviewFileMessage(db: SaleDb, ctx: SaleClient, request: ActivityChange): Promise<SaleReview> {
  const action = request.change;
  if (action.type !== "fileMessage" && action.type !== "fileMessagesRead") throw unavailable();
  const { side } = action;
  const data = await snapshot(db, ctx, request.saleRef, side);
  const { sale, actor, people, version, thread, receipt, unread, buyerRoundId } = data;
  if (action.version !== version) throw unavailable();
  const body = action.type === "fileMessage" ? action.content : null;
  if (body && (!safeActivityInput(body) || /[<>]/.test(body))) throw new FileRefusal("Keep links and private details in TSP.");
  if (!body && (!thread || !unread)) throw new FileRefusal("There are no unread messages on this side.");
  return {
    heading: body ? "Save a message in the staff pilot" : "Mark this conversation as read",
    rows: [
      { label: "Property", value: sale.propertyAddress },
      { label: "Conversation", value: side === "buyer" ? "Buyer" : "Seller" },
      { label: "People on this side", value: people.map(p => activityCopy(p.name)).join(", ") || "No current participants" },
      { label: "Unread for you", value: String(unread) },
      { label: "Effect", value: "Marks this side as read for you. No client notification, email or chase." },
    ],
    bodyLabel: body ? "Message in TSP" : "What will change",
    body: body ?? "Only your read status on this conversation will change.",
    state: { version }, activityChange: request,
    async save(approvalRef) {
      // Called inside the same serializable transaction as the fresh
      // snapshot and single-use approval. Never invent an empty thread.
      const id = thread?.id ?? (body && (await db.conversation.create({
        data: { transactionId: sale.id, side, buyerRoundId }, select: { id: true },
      })).id);
      if (!id) throw unavailable();
      let through = thread?.messages[0]?.createdAt;
      if (body) {
        const message = await db.message.create({
          data: { conversationId: id, senderKind: "staff", senderUserId: actor, body, clientMsgId: "mcp:" + approvalRef },
          select: { createdAt: true },
        });
        through = message.createdAt;
        await db.conversation.update({ where: { id },
          data: { lastMessageAt: through, lastPreview: body.slice(0, 140) }, select: { id: true } });
      }
      if (!through) throw unavailable();
      if (receipt) {
        if (!receipt.lastReadAt || receipt.lastReadAt < through) {
          await db.messageReceipt.update({ where: { id: receipt.id }, data: { lastReadAt: through } });
        }
      } else {
        await db.messageReceipt.create({ data: {
          conversationId: id, participantKind: "staff", participantUserId: actor, lastReadAt: through,
        } });
      }
      return { note: body ? "Saved in the staff pilot. No client notification or chase." : "Marked as read for you.",
        result: { side, saved: !!body, markedRead: true, notified: false, sent: false } };
    },
  };
}

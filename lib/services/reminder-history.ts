import "server-only";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeChaseTaskWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import type { EnquiryHistoryEntry } from "@/lib/services/enquiries";
import { currentSale, type SaleClient } from "./mcp-reviewed-sale";

// The drawer and the assistant use the same tasks, opened date, PM14
// window and status labels. The app receives only its original fields.
async function selectedHistory(scope: AccessScope, taskId: string, saleId?: string) {
  const task = await prisma.chaseTask.findFirst({
    where: { ...scopeChaseTaskWhere(scope, taskId), ...(saleId ? { transactionId: saleId } : {}) },
    select: {
      transactionId: true,
      buyerRoundId: true,
      reminderLog: {
        select: {
          createdAt: true,
          reminderRule: { select: { targetMilestoneCode: true } },
          buyerRoundId: true,
          chaseTasks: { select: { id: true } },
        },
      },
      transaction: { select: { activeBuyerRoundId: true, activeBuyerRound: { select: { createdAt: true, roundNumber: true } }, enquiryRaiseChase: { select: { openedAt: true } } } },
    },
  });
  if (
    !task || (saleId && task.buyerRoundId && task.buyerRoundId !== task.transaction.activeBuyerRoundId) ||
    (task.reminderLog.buyerRoundId && task.reminderLog.buyerRoundId !== task.transaction.activeBuyerRoundId)
  )
    throw new Error("Unavailable");
  const initial =
    task.reminderLog.reminderRule.targetMilestoneCode === "PM14"
      ? task.transaction.enquiryRaiseChase?.openedAt
      : null;
  const messages = await prisma.outboundMessage.findMany({
    where: {
      transactionId: task.transactionId,
      businessOnly: false,
      ...(saleId ? {
        AND: [{ OR: [{ buyerRoundId: null }, { buyerRoundId: task.transaction.activeBuyerRoundId }] },
          ...(task.transaction.activeBuyerRound && task.transaction.activeBuyerRound.roundNumber > 1
            ? [{ createdAt: { gte: task.transaction.activeBuyerRound.createdAt } }] : [])],
      } : {}),
      type: { in: ["outbound", "internal_note"] },
      OR: [
        { chaseTaskId: { in: task.reminderLog.chaseTasks.map((t) => t.id) } },
        ...(initial ? [{ isEnquiryChase: true, sentAt: { gte: initial } }] : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      method: true,
      recipientName: true,
      subject: true,
      isAutomated: true,
      createdBy: { select: { name: true } },
      status: true,
      sentAt: true, deliveredAt: true, openedAt: true, clickedAt: true, failedAt: true,
      contactIds: true, externalHandoff: true,
      type: true,
    },
  });
  return { openedAt: task.reminderLog.createdAt, messages };
}

type Message = Awaited<ReturnType<typeof selectedHistory>>["messages"][number];

function entry(m: Message): EnquiryHistoryEntry {
  return {
    id: m.id,
    at: m.createdAt,
    label:
      m.type === "internal_note"
        ? "Chase logged"
        : m.status === "draft"
          ? "Opened in email · Send unverified"
          : m.method === "email"
            ? "Email chase · " + m.status.replaceAll("_", " ")
            : "Chase recorded",
    detail: m.recipientName ?? m.subject,
    by: m.createdBy?.name ?? null,
    delivery: m.isAutomated ? "automated" : undefined,
    tone: "chase",
    messageId:
      m.method === "email" &&
      m.type === "outbound" &&
      !["queued", "cancelled", "failed", "scheduled"].includes(m.status)
        ? m.id
        : null,
  };
}

export async function readReminderHistory(scope: AccessScope, taskId: string) {
  const {openedAt, messages} = await selectedHistory(scope, taskId);
  return {openedAt, entries: messages.map(entry)};
}

export async function readLinkedHistory(ctx: SaleClient, saleId: string, taskId: string) {
  try {
    const viewer = await currentSale(prisma, ctx, saleId);
    const task = await ctx.mcp.withScope(ctx.scope, tx => tx.chaseTask.findFirst({
      where: { id: taskId, transactionId: saleId }, select: { id: true },
    }));
    if (!task) return null;
    const {openedAt, messages} = await selectedHistory(ctx.scope, task.id, saleId);
    // A late message to a mixed group can have no round stamp. Exclude
    // earlier purchasers even when it arrived after the replacement.
    const buyers = await prisma.contact.findMany({
      where: { propertyTransactionId: saleId, roleType: "purchaser" },
      select: { id: true, buyerRoundId: true },
    });
    const { sale } = await currentSale(prisma, ctx, saleId);
    if (sale.activeBuyerRoundId !== viewer.sale.activeBuyerRoundId) return null;
    const previous = new Set(buyers.filter(c => c.buyerRoundId !== sale.activeBuyerRoundId).map(c => c.id));
    const entries = messages.filter(m => !m.contactIds.some(id => previous.has(id))).map(m => {
      const e = entry(m);
      const email = m.method === "email" && m.type === "outbound";
      // Opening an email app can set sentAt without a provider handoff.
      const state = !email ? null : m.externalHandoff ? "external_handoff" :
        m.status === "draft" ? "draft" : m.status === "bounced" ? "bounced" :
        m.failedAt || m.status === "failed" ? "failed" :
        ["queued", "scheduled", "cancelled"].includes(m.status) ? m.status :
        m.clickedAt || m.status === "clicked" ? "clicked" : m.openedAt || m.status === "opened" ? "opened" :
        m.deliveredAt || m.status === "delivered" ? "delivered" : m.sentAt ? "accepted" : "unverified";
      const label = state === "external_handoff" ? "Opened in email · Send unverified" :
        state && state !== "draft" ? "Email chase · " + state : e.label;
      return { at: e.at.toISOString(), label, detail: e.detail, by: e.by, automated: m.isAutomated, emailState: state,
        messageRef: state && ["accepted", "opened", "clicked", "delivered"].includes(state) ? e.messageId : null };
    });
    return {saleRef: sale.id, historyTaskId: task.id, openedAt: openedAt.toISOString(), entries,
      note: "A chase record, draft, external handoff, queue entry or provider acceptance cannot establish delivery. Check enquiry movements separately in get_enquiries."};
  } catch { return null; }
}

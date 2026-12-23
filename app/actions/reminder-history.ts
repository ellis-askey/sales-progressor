"use server";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeChaseTaskWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import type { EnquiryHistoryEntry } from "@/lib/services/enquiries";

export async function reminderHistory(
  taskId: string,
): Promise<{ openedAt: Date; entries: EnquiryHistoryEntry[] }> {
  const scope = getAccessScope(await requireSession());
  const task = await prisma.chaseTask.findFirst({
    where: scopeChaseTaskWhere(scope, taskId),
    select: {
      transactionId: true,
      reminderLog: {
        select: {
          createdAt: true,
          reminderRule: { select: { targetMilestoneCode: true } },
          buyerRoundId: true,
          chaseTasks: { select: { id: true } },
        },
      },
      transaction: { select: { activeBuyerRoundId: true, enquiryRaiseChase: { select: { openedAt: true } } } },
    },
  });
  if (
    !task ||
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
      type: true,
    },
  });
  return {
    openedAt: task.reminderLog.createdAt,
    entries: messages.map((m) => ({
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
    })),
  };
}

// Completing a specific pending reminder shares the milestone approval and
// transaction. Do not turn a stale selection into a general step confirmation.
import type { Prisma } from "@prisma/client";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { scopeChaseTaskWhere, type AccessScope } from "@/lib/security/access-scope";
import { toUKDateStr } from "@/lib/utils";

type Selection = {
  id: string;
  logId: string;
  name: string;
  due: string;
  confirmationDate: string;
  version: string;
};

const calendarDay = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !s.startsWith("0000") &&
  !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

const unavailable = "That pending reminder is no longer available for this step. Refresh get_sale_tasks and check the file.";

export async function selectReminder(
  tx: Prisma.TransactionClient,
  scope: AccessScope,
  saleId: string,
  code: string,
  args: { chaseTaskId?: string; confirmationDate?: string; eventDate?: string; desktop?: boolean },
): Promise<{ error: string } | { selected: Selection | null }> {
  if (args.chaseTaskId === undefined) {
    return args.confirmationDate === undefined
      ? { selected: null }
      : { error: "Use a confirmation date only with a specific pending chase from get_sale_tasks." };
  }
  const today = toUKDateStr(new Date());
  const confirmationDate = args.confirmationDate ?? today;
  if (!calendarDay(confirmationDate) || confirmationDate > today) {
    return { error: "Use the actual confirmation date in YYYY-MM-DD format, no later than today in the UK." };
  }
  const task = await tx.chaseTask.findFirst({
    where: { ...scopeChaseTaskWhere(scope, args.chaseTaskId), transactionId: saleId, status: "pending",
      reminderLog: { transactionId: saleId, status: "active", reminderRule: { targetMilestoneCode: code } } },
    select: {
      id: true, updatedAt: true, buyerRoundId: true, dueDate: true, chaseCount: true,
      transaction: { select: { activeBuyerRoundId: true, propertyAddress: true } },
      reminderLog: { select: { id: true, updatedAt: true, buyerRoundId: true, snoozedUntil: true,
        reminderRule: { select: { id: true, name: true, updatedAt: true, targetMilestoneCode: true } } } },
    },
  });
  if (!task) return { error: unavailable };
  const currentRound = task.transaction.activeBuyerRoundId;
  const log = task.reminderLog;
  if ([task.buyerRoundId, log.buyerRoundId].some(id => id !== null && id !== currentRound)) return { error: unavailable };
  const definition = await tx.milestoneDefinition.findUnique({ where: { code }, select: { eventDateRequired: true } });
  if (!definition) return { error: unavailable };
  if (definition.eventDateRequired && !(code === "PM6" && args.desktop && !args.eventDate) && (!args.eventDate || !calendarDay(args.eventDate))) {
    return { error: "Check the actual event date and supply it separately as eventDate in YYYY-MM-DD format." };
  }
  if (!definition.eventDateRequired && args.eventDate !== undefined) {
    return { error: "This step has no separate event date. Use confirmationDate for the day you confirmed it." };
  }
  return { selected: {
    id: task.id, logId: log.id, name: log.reminderRule.name, due: task.dueDate.toISOString().slice(0, 10),
    confirmationDate, version: hashPayload(task),
  } };
}

export function confirmationHash(code: string, eventDate: string | undefined, correspondenceRef: string | undefined, selection: Selection | null) {
  return hashPayload({ code, eventDate: eventDate ?? null, correspondenceRef: correspondenceRef ?? null,
    ...(selection && { reminder: selection }) });
}

// The same transaction consumes the approval, runs the milestone engine (which
// cancels pending tasks) and turns just the chosen task into a genuine completion.
// A concurrent action must never leave the reminder half-closed.
export async function lockReminder(
  tx: Prisma.TransactionClient, scope: AccessScope, saleId: string, code: string, selected: Selection, eventDate?: string, desktop?: boolean,
) {
  await tx.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${saleId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "ReminderLog" WHERE id = ${selected.logId} AND "transactionId" = ${saleId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "ChaseTask" WHERE id = ${selected.id} AND "transactionId" = ${saleId} FOR UPDATE`;
  const fresh = await selectReminder(tx, scope, saleId, code, { chaseTaskId: selected.id, confirmationDate: selected.confirmationDate, eventDate, desktop });
  if ("error" in fresh || fresh.selected?.version !== selected.version) throw new Error(unavailable);
}

export async function finishReminder(tx: Prisma.TransactionClient, scope: AccessScope, saleId: string, selected: Selection) {
  const marked = await tx.chaseTask.updateMany({
    where: { ...scopeChaseTaskWhere(scope, selected.id), transactionId: saleId,
      reminderLogId: selected.logId, reminderLog: { status: "completed", transactionId: saleId }, status: "cancelled" },
    data: { status: "done" },
  });
  if (marked.count !== 1) throw new Error(unavailable);
}

import type { Prisma } from "@prisma/client";
import { addWorkingDays } from "@/lib/emails/working-hours";
import { reminderWakeTime, snoozeNoteContent } from "@/lib/reminders/snooze-time";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { touchLastActivity } from "@/lib/services/activity";
import { snoozeReminderLog } from "@/lib/services/reminders";
import { toUKDateStr } from "@/lib/utils";

export class SnoozeRefusal extends Error {}

// The UI's 168 hours means "next week". Here the number explicitly counts
// working days. Resolve it once so the entire selection has the same UK day.
export function snoozeChoice(days?: number, dateISO?: string, reason?: string, now = new Date()) {
  if ((days == null) === (dateISO == null)) throw new SnoozeRefusal("Choose either a number of working days or a return date.");
  let untilISO = dateISO;
  if (days != null) {
    if (!Number.isInteger(days) || days < 1 || days > 365) throw new SnoozeRefusal("Choose 1 to 365 working days.");
    // addWorkingDays has a 400 calendar-day guard. Split long intervals.
    const start = days > 200 ? addWorkingDays(now, 200) : now;
    untilISO = toUKDateStr(addWorkingDays(start, days > 200 ? days - 200 : days));
  }
  if (!untilISO || untilISO <= toUKDateStr(now)) throw new SnoozeRefusal("Choose a return date after today.");
  try {
    reminderWakeTime({ untilISO }, now);
  } catch {
    throw new SnoozeRefusal("Choose a valid return date in YYYY-MM-DD format.");
  }
  return { untilISO, reason: reason?.trim() || null };
}

export async function snoozeForAssistant(
  tx: Prisma.TransactionClient,
  scope: AccessScope,
  userId: string,
  taskIds: string[],
  saleId: string | undefined,
  choice: ReturnType<typeof snoozeChoice>,
) {
  const ids = [...new Set(taskIds)];
  const pending = await tx.chaseTask.findMany({
    where: { id: { in: ids }, transactionId: saleId, status: "pending", transaction: scopeTransactionWhere(scope) },
    select: { id: true, transactionId: true, reminderLog: { select: { transactionId: true } } },
  });
  // Only echo IDs supplied by this user. A skipped task could be stale, on
  // another sale or outside the grant. The response never distinguishes these.
  const valid = new Set(pending.filter(t => t.transactionId === t.reminderLog.transactionId).map(t => t.id));
  const succeededTaskIds = ids.filter(id => valid.has(id));
  const skippedTaskIds = ids.filter(id => !valid.has(id));
  if (!succeededTaskIds.length) throw new SnoozeRefusal("No selected chase is available on this sale. Check get_sale_tasks.");

  const results = [];
  for (const id of succeededTaskIds) {
    results.push(await snoozeReminderLog(id, choice, choice.reason, scope, tx));
  }
  const { transactionId, wakeDate } = results[0];
  const milestoneNames = results.map(r => r.milestoneName);
  const author = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
  await tx.outboundMessage.create({ data: {
    transactionId, type: "internal_note", contactIds: [], visibleToClient: false,
    content: snoozeNoteContent({ milestoneNames, wakeDate, reason: choice.reason }),
    createdById: userId, createdByRole: author.role,
  }, select: { id: true } });
  await touchLastActivity(transactionId, tx);
  return { transactionId, milestoneNames, wakeDate: wakeDate.toISOString(), succeededTaskIds, skippedTaskIds };
}

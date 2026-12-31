"use server";
import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import type { EnquiryHistoryEntry } from "@/lib/services/enquiries";
import { readReminderHistory } from "@/lib/services/reminder-history";

export async function reminderHistory(
  taskId: string,
): Promise<{ openedAt: Date; entries: EnquiryHistoryEntry[] }> {
  return readReminderHistory(getAccessScope(await requireSession()), taskId);
}

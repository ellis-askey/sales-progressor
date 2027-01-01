// Stream the three existing file counts after the shell paints.
// FileTabsChrome owns the reporter context. Like the panels, use the
// session's nullable agency id for staff on an already authorised file.

import type { TransactionStatus } from "@prisma/client";
import { getReminderLogsCached, listManualTasksCached } from "@/lib/services/cached-fetchers";
import { getFileSetup } from "@/lib/services/file-setup";
import { countActionable } from "@/lib/reminders/classify";
import { TabBadgeReporter } from "@/components/transaction/TabBadgeReporter";

type Props = {
  transactionId: string;
  agencyId: string | null;
  transactionStatus: TransactionStatus;
  isInternalStaff: boolean;
};

export async function TabBadgeCounts({ transactionId, agencyId, transactionStatus, isInternalStaff }: Props) {
  const [reminderLogs, manualTasks, fileSetup] = await Promise.all([
    getReminderLogsCached(transactionId, agencyId).catch(() => []),
    listManualTasksCached(transactionId, agencyId).catch(() => []),
    getFileSetup(transactionId).catch(() => null),
  ]);

  const remindersCount = transactionStatus === "on_hold" ? 0 : countActionable(reminderLogs, new Date());
  const todosCount = isInternalStaff
    ? manualTasks.filter((t) => t.status === "open" && t.isAgentRequest).length
    : manualTasks.filter((t) => t.status === "open").length;

  return (
    <>
      <TabBadgeReporter tabKey="reminders" count={remindersCount} />
      <TabBadgeReporter tabKey="todos" count={todosCount} />
      <TabBadgeReporter tabKey="setup" count={fileSetup?.remaining ?? 0} />
    </>
  );
}

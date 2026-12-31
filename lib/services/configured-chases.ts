import "server-only";
import vercelConfig from "@/vercel.json";
import { nextCronRun } from "./reminder-autopilot";

// Shared with the professional Outbox. A configured time cannot prove
// that a job ran or that any message was eligible.
export function configuredChaseRuns(snapshotAt: Date) {
  return (
    [["/api/cron/client-chase", "Client chase"], ["/api/cron/solicitor-chase", "Solicitor chase"]] as const
  ).flatMap(([path, label]) => {
    const expression = vercelConfig.crons.find(job => job.path === path)?.schedule;
    const weekday = expression?.match(/^(\d{1,2}) (\d{1,2}) \* \* 1-5$/);
    if (!weekday || Number(weekday[1]) > 59 || Number(weekday[2]) > 23) return [];
    return [{ label, at: nextCronRun(snapshotAt, { minute: Number(weekday[1]), hour: Number(weekday[2]), days: [1, 2, 3, 4, 5] }) }];
  });
}

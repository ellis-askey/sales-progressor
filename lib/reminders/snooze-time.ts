import { addWorkingDays, rollToWorkingDay } from "@/lib/emails/working-hours";
import { formatDate, toUKDateStr } from "@/lib/utils";

export function snoozeNoteContent(input: { milestoneNames: string[]; wakeDate: Date; reason: string | null }) {
  const when = formatDate(input.wakeDate);
  const names = input.milestoneNames;
  const head = names.length === 1
    ? `"${names[0]}" snoozed until ${when}.`
    : `${names.length} reminders snoozed until ${when}: ${names.join(", ")}.`;
  return input.reason ? `${head} ${input.reason}` : head;
}

export function reminderWakeTime(choice: { hours?: number; untilISO?: string; workingDays?: number }, now = new Date()): Date {
  const days = choice.hours == null ? choice.workingDays ?? 1 : choice.hours >= 168 ? 5 : Math.max(1, Math.round(choice.hours / 24));
  const base = choice.untilISO ? new Date(choice.untilISO + "T12:00:00Z") : addWorkingDays(now, days);
  if (choice.untilISO && (!/^\d{4}-\d{2}-\d{2}$/.test(choice.untilISO) || !Number.isFinite(+base) || toUKDateStr(base) !== choice.untilISO)) {
    throw new Error("Choose a valid snooze date");
  }
  return setUkChaseTime(rollToWorkingDay(base));
}

export function setUkChaseTime(d: Date): Date {
  const ukDateStr = toUKDateStr(d);            // "YYYY-MM-DD" in Europe/London
  const [y, m, dd] = ukDateStr.split("-").map(Number);

  // Candidate at 06:00 UTC on the target UK calendar day.
  const candidate = new Date(Date.UTC(y, (m as number) - 1, dd, 6, 0, 0, 0));

  // Format candidate in Europe/London; if hour > 6 we're in BST and need
  // to subtract the offset to land on 06:00 UK.
  const ukHourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    hour12: false,
  }).format(candidate);
  const ukHour = parseInt(ukHourStr, 10);
  const offsetHours = ukHour - 6;
  if (offsetHours !== 0) {
    candidate.setUTCHours(candidate.getUTCHours() - offsetHours);
  }
  return candidate;
}

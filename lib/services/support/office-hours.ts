// Support messenger (Business OS Batch 7B, M4) — office hours.
//
// One honest line in the CUSTOMER chat outside support hours; inside hours it
// shows nothing. No SLA promises (doc 07 §8: a system line, not a fake reply).
// Client-safe: London wall-clock via Intl (no server dependency), working
// days via the house closed-days module (England & Wales bank holidays +
// explicit closure windows) — reused per Law 4, not re-listed here.

import { isHolidayOrClosureKey } from "@/lib/dates/closed-days";

/** Mon–Fri 09:00–17:30 Europe/London (17:30 itself is outside). */
export const SUPPORT_HOURS = {
  startMinutes: 9 * 60,
  endMinutes: 17 * 60 + 30,
} as const;

export const OUT_OF_HOURS_MESSAGE =
  "We're away right now. We'll reply when we're back, usually the next working day.";

const WEEKEND = new Set(["Sat", "Sun"]);

/** London wall-clock parts for an instant, DST-correct via Intl. */
function londonParts(at: Date): { weekday: string; key: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const key = `${get("year")}-${get("month")}-${get("day")}`;
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return { weekday: get("weekday"), key, minutes };
}

/** True while the support line is staffed: a London working day (not a
 *  weekend, bank holiday or closure day) between 09:00 and 17:30. */
export function isWithinSupportHours(at: Date = new Date()): boolean {
  const { weekday, key, minutes } = londonParts(at);
  if (WEEKEND.has(weekday)) return false;
  if (isHolidayOrClosureKey(key)) return false;
  return minutes >= SUPPORT_HOURS.startMinutes && minutes < SUPPORT_HOURS.endMinutes;
}

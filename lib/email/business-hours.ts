import { isHolidayOrClosureKey } from "@/lib/dates/closed-days";

// ─── Business-hours scheduling ─────────────────────────────────────────────────

function getLondonParts(d: Date) {
  const dateFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const hourFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    hour: "2-digit",
    hour12: false,
  });
  const weekdayFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
  });
  const [yearStr, monthStr, dayStr] = dateFmt.format(d).split("-");
  return {
    year: parseInt(yearStr),
    month: parseInt(monthStr) - 1, // 0-indexed for Date.UTC
    day: parseInt(dayStr),
    hour: parseInt(hourFmt.format(d)),
    weekday: weekdayFmt.format(d), // "Mon"–"Sun"
  };
}

// London "YYYY-MM-DD" key for the shared closed-day lookup.
function londonKeyOf(parts: { year: number; month: number; day: number }): string {
  return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

// Is the business open on the London day these parts describe — Mon–Fri, not a
// bank holiday, not inside a closure window (the Christmas shutdown)?
function isOpenLondonDay(parts: { year: number; month: number; day: number; weekday: string }): boolean {
  if (["Sat", "Sun"].includes(parts.weekday)) return false;
  return !isHolidayOrClosureKey(londonKeyOf(parts));
}

// The next open business day strictly after `d`: skips weekends, bank holidays
// AND closure windows. Bounded generously to clear the longest shutdown.
function nextOpenDayAfter(d: Date): { year: number; month: number; day: number } {
  let candidate = new Date(d.getTime() + 24 * 60 * 60 * 1000);
  for (let i = 0; i < 20; i++) {
    const parts = getLondonParts(candidate);
    if (isOpenLondonDay(parts)) {
      return { year: parts.year, month: parts.month, day: parts.day };
    }
    candidate = new Date(candidate.getTime() + 24 * 60 * 60 * 1000);
  }
  const parts = getLondonParts(candidate);
  return { year: parts.year, month: parts.month, day: parts.day };
}

function getLondon8amUTC(year: number, month: number, day: number): Date {
  // London is UTC+0 (GMT) or UTC+1 (BST) — 08:00 London = 07:00 or 08:00 UTC
  for (const utcHour of [6, 7, 8]) {
    const candidate = new Date(Date.UTC(year, month, day, utcHour, 0, 0));
    const londonHour = parseInt(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/London",
        hour: "2-digit",
        hour12: false,
      }).format(candidate),
    );
    if (londonHour === 8) return candidate;
  }
  return new Date(Date.UTC(year, month, day, 8, 0, 0));
}

export function scheduleForBusinessHours(now: Date): Date {
  const OPEN = 8;
  const CLOSE = 19;
  const parts = getLondonParts(now);
  const openToday = isOpenLondonDay(parts); // Mon–Fri, not a bank holiday, not a closure day

  if (openToday && parts.hour >= OPEN && parts.hour < CLOSE) return now;

  let target: { year: number; month: number; day: number };
  if (!openToday || parts.hour >= CLOSE) {
    target = nextOpenDayAfter(now);
  } else {
    // Open day, before 08:00 — use today at 08:00
    target = { year: parts.year, month: parts.month, day: parts.day };
  }
  return getLondon8amUTC(target.year, target.month, target.day);
}

// Match the normal outbound window when a user chooses a delivery day.
export function movedMailTime(date: string) {
  const midnight = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== date) return null;
  const result = scheduleForBusinessHours(midnight);
  return result.getUTCFullYear() < 2999 ? result : null;
}

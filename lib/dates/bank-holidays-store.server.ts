import "server-only";
import { prisma } from "@/lib/prisma";
import {
  __applyBankHolidaySnapshot,
  BANK_HOLIDAYS_ENG_WALES,
  BANK_HOLIDAY_COVERAGE_END,
} from "@/lib/dates/closed-days";

// Server-side loader for the DB-backed bank-holiday snapshot. Reads the England &
// Wales rows the refresh cron persisted and swaps them into the in-process active
// calendar (lib/dates/closed-days.ts). Resolution order: DB → committed literal.
// Kept OUT of closed-days.ts so that module stays prisma-free and client-safe.
//
// The working-day predicates are synchronous and run deep inside fees.ts, so the
// DB value must be loaded BEFORE the date math. Server entry points that drive
// date-sensitive scheduling call ensureBankHolidaysLoaded() once up front; within
// the committed window (≤ 2029) the literal already agrees with the DB, so a path
// that forgets to call it is still correct for those dates — the DB only extends
// coverage beyond the literal's edge.

let loadedAt = 0;
const TTL_MS = 6 * 60 * 60 * 1000; // re-read at most every 6h per warm instance

export async function ensureBankHolidaysLoaded(): Promise<void> {
  if (loadedAt && Date.now() - loadedAt < TTL_MS) return;
  try {
    const rows = await prisma.bankHoliday.findMany({
      where: { division: "england-and-wales" },
      select: { date: true },
    });
    if (rows.length > 0) {
      const dates = rows.map((r) => r.date);
      const coverageEnd = [...dates].sort().at(-1) ?? BANK_HOLIDAY_COVERAGE_END;
      __applyBankHolidaySnapshot(new Set(dates), coverageEnd);
    } else {
      // No rows yet (fresh env / cron hasn't run) — keep the committed literal.
      __applyBankHolidaySnapshot(BANK_HOLIDAYS_ENG_WALES, BANK_HOLIDAY_COVERAGE_END);
    }
    loadedAt = Date.now();
  } catch {
    // DB blip — keep the last-known-good active set (literal or a prior load).
    // Do NOT mark loaded, so the next call retries rather than caching a failure.
  }
}

/** Test/maintenance hook: force the next ensureBankHolidaysLoaded() to re-read. */
export function __resetBankHolidayLoadCache(): void {
  loadedAt = 0;
}

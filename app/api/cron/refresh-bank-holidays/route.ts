// app/api/cron/refresh-bank-holidays/route.ts
//
// Weekly cron — refreshes the persisted UK bank-holiday calendar from the
// authoritative GOV.UK source (https://www.gov.uk/bank-holidays.json). GOV.UK
// publishes new years well ahead, so weekly is ample. The per-day working-day
// predicates NEVER fetch; they read the DB snapshot this job maintains (with the
// committed literal in lib/dates/closed-days.ts as the compile-time / client-side
// fallback). Keep-last-known-good: a failed or invalid fetch leaves the existing
// rows untouched and warns via Sentry; coverage running low also warns.

import { NextRequest, NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { runJob } from "@/lib/cron/run-job";
import { fetchBankHolidays } from "@/lib/dates/bank-holidays-source";

export const dynamic = "force-dynamic";

const COVERAGE_WARN_DAYS = 180;

export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization");
  if (secret !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return runJob("refresh-bank-holidays", async () => {
    let result;
    try {
      result = await fetchBankHolidays(); // throws on any invalid/partial payload
    } catch (err) {
      // Keep-last-known-good: DB untouched. Warn (do NOT throw — a GOV.UK blip must
      // not red-flag the whole cron; the last-known-good set still serves).
      Sentry.captureMessage(
        `[refresh-bank-holidays] fetch/validate failed, keeping last-known-good: ${err instanceof Error ? err.message : String(err)}`,
        "warning",
      );
      return NextResponse.json({ status: "kept_last_known_good" });
    }

    const { dates, maxCoveredDate, fetchedAt } = result;
    // Replace the whole set atomically — only reached after a fully-validated fetch,
    // so existing rows are never left in a partial state.
    await prisma.$transaction([
      prisma.bankHoliday.deleteMany({}),
      prisma.bankHoliday.createMany({
        data: dates.map((d) => ({ division: d.division, date: d.date, title: d.title, notes: d.notes, source: "https://www.gov.uk/bank-holidays.json", fetchedAt })),
      }),
    ]);

    // Coverage guard: warn when England & Wales runs out within ~180 days, so the
    // list is never silently allowed to lapse.
    const daysLeft = Math.round((Date.parse(maxCoveredDate) - Date.now()) / 86_400_000);
    if (daysLeft < COVERAGE_WARN_DAYS) {
      Sentry.captureMessage(
        `[refresh-bank-holidays] England & Wales coverage ends ${maxCoveredDate} (${daysLeft} days) — check gov.uk / extend`,
        "warning",
      );
    }

    return NextResponse.json({ status: "refreshed", count: dates.length, maxCoveredDate, daysLeft });
  });
}

// Single source of truth for days the business is closed: England & Wales bank
// holidays, plus explicit closure windows (e.g. the Christmas shutdown). Before
// this module the same two concepts were copied across several files with
// different lists and different timezone bases, so a fix in one place silently
// missed the others. Everything that decides "is the office open" now reads from
// here: working-hours.ts (chases/reminders, London time), fees.ts (predicted
// exchange/completion dates), outboundQueue.ts (the send window), the direct
// senders, and the Exchange-day button.
//
// Weekends are intentionally NOT defined here: each caller already has its own
// weekday check on its own clock (London vs server-local), and this module
// stays purely about dates so it can be imported on the client too (the
// Exchange-day control uses it). Callers combine "is it a weekend?" with the
// key-based predicates below.
//
// Keys are "YYYY-MM-DD" strings; ISO date strings compare lexically in calendar
// order, so a closure window is a simple string range check.

// England & Wales bank holidays. One canonical copy (previously duplicated in
// working-hours.ts and fees.ts), reconciled against the authoritative GOV.UK
// source and extended through the last year GOV.UK currently publishes (2029).
// Source: https://www.gov.uk/bank-holidays.json (england-and-wales division),
// including substitute days (e.g. 2026-12-28 Boxing Day substitute, 2028-01-03
// New Year's Day substitute). GOV.UK only publishes ~3 years ahead, so this
// finite list still has an edge — but `isBeyondBankHolidayCoverage` below now
// makes that edge DETECTABLE instead of silent, and the planned refresh job
// (see docs / the audit report — Option B, DB-backed, pending approval) will
// keep it current without a source edit. Until then: EXTEND before the last
// year runs out, or rely on the coverage guard to flag beyond-range dates.
export const BANK_HOLIDAYS_ENG_WALES: ReadonlySet<string> = new Set([
  // 2026
  "2026-01-01", "2026-04-03", "2026-04-06", "2026-05-04", "2026-05-25",
  "2026-08-31", "2026-12-25", "2026-12-28",
  // 2027
  "2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31",
  "2027-08-30", "2027-12-27", "2027-12-28",
  // 2028
  "2028-01-03", "2028-04-14", "2028-04-17", "2028-05-01", "2028-05-29",
  "2028-08-28", "2028-12-25", "2028-12-26",
  // 2029
  "2029-01-01", "2029-03-30", "2029-04-02", "2029-05-07", "2029-05-28",
  "2029-08-27", "2029-12-25", "2029-12-26",
]);

// The last calendar day for which the committed-literal list is authoritative.
// This is the FALLBACK coverage end; when the DB snapshot is loaded server-side
// the active coverage end tracks the real GOV.UK max date (see below).
export const BANK_HOLIDAY_COVERAGE_END = "2029-12-31";

// ── Active (in-process) calendar ─────────────────────────────────────────────
// The predicates below read a mutable "active" set that DEFAULTS to the committed
// literal. On the SERVER, lib/dates/bank-holidays-store.server.ts replaces it after
// a validated DB read (resolution order: DB snapshot → committed literal). The
// CLIENT bundle never imports the store, so it always uses the literal and stays
// prisma-free — the module is still safe to import from a "use client" component
// (e.g. ExchangeDayControl). Within the committed window (≤ 2029) the literal and
// the DB agree, so a page that never triggers a load is still correct for those
// dates; the DB's value-add is keeping coverage current beyond the literal's edge.
let activeBankHolidays: ReadonlySet<string> = BANK_HOLIDAYS_ENG_WALES;
let activeCoverageEnd: string = BANK_HOLIDAY_COVERAGE_END;

/**
 * Replace the active calendar from a validated DB snapshot. Server-only hook (no
 * importer in any "use client" file), so the client never pulls prisma in through
 * this module. Pass the full England & Wales date set and its max date.
 */
export function __applyBankHolidaySnapshot(set: ReadonlySet<string>, coverageEnd: string): void {
  activeBankHolidays = set;
  activeCoverageEnd = coverageEnd;
}

/**
 * Is this date beyond the confirmed bank-holiday coverage window? True means the
 * holiday list can't be trusted for this date yet (let the refresh job catch up,
 * and monitor — don't present it as a confirmed working day).
 */
export function isBeyondBankHolidayCoverage(key: string): boolean {
  return key > activeCoverageEnd;
}

// Inclusive closure windows [start, end]. The business is CLOSED on every
// calendar day in the range: all automated client contact pauses, and anything
// that would otherwise be scheduled or shown on one of these days rolls forward
// to the first open day after `end`.
//
// Christmas 2026: last working day Tue 22 Dec; closed Wed 23 Dec through Sun
// 3 Jan; reopen Mon 4 Jan 2027. ADD A NEW ENTRY each year — this is deliberately
// explicit, not computed, so the exact close/reopen dates are the founder's call.
export const CLOSURE_WINDOWS: ReadonlyArray<{ start: string; end: string; label: string }> = [
  { start: "2026-12-23", end: "2027-01-03", label: "Christmas 2026" },
];

export function isBankHolidayKey(key: string): boolean {
  return activeBankHolidays.has(key);
}

// Is this date inside a closure window (the Christmas shutdown)?
export function isClosureKey(key: string): boolean {
  for (const w of CLOSURE_WINDOWS) {
    if (key >= w.start && key <= w.end) return true;
  }
  return false;
}

// Day-level "not a normal working day for a reason other than the weekend" —
// a bank holiday OR inside a closure window. Weekends are the caller's own
// check (see the module note above).
export function isHolidayOrClosureKey(key: string): boolean {
  return isBankHolidayKey(key) || isClosureKey(key);
}

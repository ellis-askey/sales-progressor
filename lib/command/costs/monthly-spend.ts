// ─── Cost computation engine (single source of truth for expenditure) ────────
// Pure functions over loaded Expense data. Used by: the Costs workspace, the
// metric registry (cost/profit metrics), and the forecasting engine (committed
// expenditure baseline). Keeping the maths here means all three agree.
//
// Money is GBP pence throughout (matches fmtGBP). Effective-dated prices keep
// historical months accurate when a subscription price changes; logged actual
// payments override the projected figure for a month.

import type { Expense, ExpensePriceEntry, ExpensePayment } from "@prisma/client";

export type ExpenseWithHistory = Expense & {
  prices: ExpensePriceEntry[];
  payments: ExpensePayment[];
};

export function monthStart(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
export function addMonths(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}
export function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
function monthsBetween(a: Date, b: Date): number {
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/** GBP pence price effective during `month` (effective-dated history wins, else the current price). */
export function effectivePriceGbp(e: ExpenseWithHistory, month: Date): number {
  const ms = monthStart(month).getTime();
  const entry = e.prices
    .filter(
      (p) =>
        monthStart(p.effectiveFrom).getTime() <= ms &&
        (!p.effectiveTo || monthStart(p.effectiveTo).getTime() > ms),
    )
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0];
  return entry ? entry.amountGbpPence : e.amountGbpPence;
}

/** Is the expense live during `month` (active, within start/cancellation window)? */
export function activeInMonth(e: ExpenseWithHistory, month: Date): boolean {
  if (e.status === "archived") return false;
  const ms = monthStart(month).getTime();
  if (e.startDate && monthStart(e.startDate).getTime() > ms) return false;
  if (e.cancellationDate && monthStart(e.cancellationDate).getTime() < ms) return false;
  return true;
}

/** Does this expense's payment cadence land in `month` (anchored on startDate)? */
function cadenceHitsMonth(e: ExpenseWithHistory, month: Date): boolean {
  const anchor = e.startDate ?? e.nextDueDate ?? e.createdAt;
  const diff = monthsBetween(monthStart(anchor), monthStart(month));
  switch (e.frequency) {
    case "monthly":
      return true;
    case "quarterly":
      return diff >= 0 && diff % 3 === 0;
    case "annual":
      return diff >= 0 && diff % 12 === 0;
    case "one_off":
      return diff === 0;
    default:
      return false;
  }
}

/** Cash expected to be PAID in `month`, projected from the schedule × effective price. */
export function projectedCashForMonth(e: ExpenseWithHistory, month: Date): number {
  if (!activeInMonth(e, month)) return 0;
  if (!cadenceHitsMonth(e, month)) return 0;
  return effectivePriceGbp(e, month);
}

/** Amortized monthly run-rate (recurring commitment). One-off expenses contribute 0. */
export function monthlyRunRate(e: ExpenseWithHistory, month?: Date): number {
  if (month && !activeInMonth(e, month)) return 0;
  const price = effectivePriceGbp(e, month ?? new Date());
  switch (e.frequency) {
    case "monthly":
      return price;
    case "quarterly":
      return Math.round(price / 3);
    case "annual":
      return Math.round(price / 12);
    case "one_off":
      return 0;
    default:
      return 0;
  }
}

/** Actual logged spend for a month (sum of payments dated in that month). */
export function actualForMonth(e: ExpenseWithHistory, month: Date): number {
  const ms = monthStart(month).getTime();
  return e.payments
    .filter((p) => monthStart(p.paidOn).getTime() === ms)
    .reduce((s, p) => s + p.amountGbpPence, 0);
}

/** Best figure for a month: logged actual if present, else the projected estimate. */
export function spendForMonth(
  e: ExpenseWithHistory,
  month: Date,
): { pence: number; basis: "actual" | "estimated" } {
  const actual = actualForMonth(e, month);
  if (actual > 0) return { pence: actual, basis: "actual" };
  return { pence: projectedCashForMonth(e, month), basis: "estimated" };
}

// ─── Aggregations ────────────────────────────────────────────────────────────

/** Total expenditure for a month across all expenses (actuals where logged, else projected). */
export function totalForMonth(expenses: ExpenseWithHistory[], month: Date): {
  pence: number;
  actualPence: number;
  estimatedPence: number;
} {
  let actualPence = 0;
  let estimatedPence = 0;
  for (const e of expenses) {
    const { pence, basis } = spendForMonth(e, month);
    if (basis === "actual") actualPence += pence;
    else estimatedPence += pence;
  }
  return { pence: actualPence + estimatedPence, actualPence, estimatedPence };
}

/** Monthly expenditure by category id (null id key = "uncategorised"). */
export function byCategoryForMonth(
  expenses: ExpenseWithHistory[],
  month: Date,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of expenses) {
    const { pence } = spendForMonth(e, month);
    if (pence === 0) continue;
    const k = e.categoryId ?? "__uncategorised__";
    out.set(k, (out.get(k) ?? 0) + pence);
  }
  return out;
}

/** Total amortized monthly recurring commitment (excludes one-offs). */
export function monthlyRecurringCommitment(expenses: ExpenseWithHistory[], month = new Date()): number {
  return expenses.reduce((s, e) => s + monthlyRunRate(e, month), 0);
}

/** Projected annual spend from the current run-rate + any one-offs due in the next 12 months. */
export function projectedAnnualSpend(expenses: ExpenseWithHistory[], from = new Date()): number {
  let total = 0;
  for (let i = 0; i < 12; i++) {
    const m = addMonths(from, i);
    for (const e of expenses) total += projectedCashForMonth(e, m);
  }
  return total;
}

/** Upcoming renewals/payments within `days` of `now`. */
export function upcomingRenewals(
  expenses: ExpenseWithHistory[],
  now = new Date(),
  days = 45,
): { expense: ExpenseWithHistory; due: Date; pence: number }[] {
  const horizon = new Date(now.getTime() + days * 86400_000);
  const out: { expense: ExpenseWithHistory; due: Date; pence: number }[] = [];
  for (const e of expenses) {
    if (e.status === "archived") continue;
    const due = e.nextDueDate;
    if (due && due >= now && due <= horizon) {
      out.push({ expense: e, due, pence: effectivePriceGbp(e, due) });
    }
  }
  return out.sort((a, b) => a.due.getTime() - b.due.getTime());
}

/** A month-by-month expenditure series (for charts + forecasting). */
export function monthlySeries(
  expenses: ExpenseWithHistory[],
  from: Date,
  months: number,
): { month: Date; pence: number }[] {
  const out: { month: Date; pence: number }[] = [];
  for (let i = 0; i < months; i++) {
    const m = addMonths(from, i);
    out.push({ month: m, pence: totalForMonth(expenses, m).pence });
  }
  return out;
}

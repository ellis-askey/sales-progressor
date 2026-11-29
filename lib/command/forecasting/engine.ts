// ─── Financial forecasting engine (pure, reusable) ───────────────────────────
// A deterministic function from scenario assumptions + an actual baseline to a
// month-by-month projection. No DB access, no side effects — so it can be reused
// anywhere in the Command Centre (scenario comparison, objective targets, "what
// if we hire" previews).
//
// Avoiding double-counting is deliberate: forecast expenditure = COMMITTED costs
// (passed in from the Costs workspace) + scenario ADDITIONS (new hires, extra
// marketing, one-offs). The caller pre-fills month-1 assumptions from actuals;
// the engine never silently re-adds pipeline or committed costs.
//
// Pricing constants are the real platform rates (progression-business billing),
// imported — never re-invented.

import {
  BUSINESS_BASE_PENCE,
  BUSINESS_PER_MEMBER_PENCE,
  BUSINESS_PER_SALE_PENCE,
} from "@/lib/progression/business-billing";

/** Per-month assumptions. All pence are GBP pence; rates are percentages 0-100. */
export type MonthlyAssumptions = {
  // Volume
  salesAgreed: number;
  exchanges: number;
  fallThroughRate: number; // %, advisory (exchanges is the figure used for revenue)
  // Agency fee income
  avgExchangeFeePence: number; // blended agency fee per exchange
  // Subscription income (progression businesses → TSP)
  progressionBusinesses: number;
  progressorSeats: number; // extra seats beyond the base, across all businesses
  perSaleCharges: number; // count of £5 per-sale charges this month
  // Churn (advisory)
  churnRate: number; // %
  // Expenditure ADDITIONS over committed costs (pence)
  marketingSpendPence: number;
  infraSpendPence: number;
  salariesPence: number;
  employerCostsPence: number;
  otherOpexPence: number;
  oneOffPence: number;
  // Cash
  financingInPence: number;
};

export function emptyAssumptions(): MonthlyAssumptions {
  return {
    salesAgreed: 0,
    exchanges: 0,
    fallThroughRate: 0,
    avgExchangeFeePence: 0,
    progressionBusinesses: 0,
    progressorSeats: 0,
    perSaleCharges: 0,
    churnRate: 0,
    marketingSpendPence: 0,
    infraSpendPence: 0,
    salariesPence: 0,
    employerCostsPence: 0,
    otherOpexPence: 0,
    oneOffPence: 0,
    financingInPence: 0,
  };
}

export type ScenarioInput = {
  startMonth: Date;
  horizonMonths: number;
  openingCashPence: number;
  /** One entry per month. If shorter than horizon, the last entry repeats. */
  months: MonthlyAssumptions[];
};

export type ForecastBaseline = {
  /** Committed expenditure per month (from the Costs workspace), length ≥ horizon. */
  committedCostsByMonthPence: number[];
};

export type MonthForecast = {
  monthIndex: number;
  month: Date;
  // Revenue streams
  feeRevenuePence: number;
  subscriptionRevenuePence: number;
  perSaleRevenuePence: number;
  totalRevenuePence: number;
  // Expenditure
  committedCostsPence: number;
  scenarioCostsPence: number;
  totalCostsPence: number;
  // Profit
  operatingProfitPence: number;
  marginPct: number | null;
  // Cash
  financingInPence: number;
  netCashFlowPence: number;
  cashBalancePence: number;
};

export type ForecastResult = {
  months: MonthForecast[];
  annualRevenuePence: number;
  annualCostsPence: number;
  annualProfitPence: number;
  totalRevenuePence: number;
  totalCostsPence: number;
  totalProfitPence: number;
  breakEvenMonthIndex: number | null; // first month operating profit ≥ 0
  cashBreakEvenMonthIndex: number | null; // first month cash balance ≥ 0 after dipping
  lowestCashPence: number;
  lowestCashMonthIndex: number;
  endingCashPence: number;
};

function monthStartUTC(d: Date, offset: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
}

function assumptionsFor(scenario: ScenarioInput, i: number): MonthlyAssumptions {
  const arr = scenario.months;
  if (arr.length === 0) return emptyAssumptions();
  return arr[Math.min(i, arr.length - 1)]!;
}

export function computeForecast(
  scenario: ScenarioInput,
  baseline: ForecastBaseline,
): ForecastResult {
  const months: MonthForecast[] = [];
  let cash = scenario.openingCashPence;
  let lowestCash = cash;
  let lowestCashMonthIndex = 0;
  let breakEvenMonthIndex: number | null = null;
  let cashBreakEvenMonthIndex: number | null = null;
  let dipped = false;

  for (let i = 0; i < scenario.horizonMonths; i++) {
    const a = assumptionsFor(scenario, i);
    const month = monthStartUTC(scenario.startMonth, i);

    const feeRevenuePence = Math.round(a.exchanges * a.avgExchangeFeePence);
    const subscriptionRevenuePence =
      a.progressionBusinesses * BUSINESS_BASE_PENCE + a.progressorSeats * BUSINESS_PER_MEMBER_PENCE;
    const perSaleRevenuePence = a.perSaleCharges * BUSINESS_PER_SALE_PENCE;
    const totalRevenuePence = feeRevenuePence + subscriptionRevenuePence + perSaleRevenuePence;

    const committedCostsPence = baseline.committedCostsByMonthPence[i] ?? 0;
    const scenarioCostsPence =
      a.marketingSpendPence +
      a.infraSpendPence +
      a.salariesPence +
      a.employerCostsPence +
      a.otherOpexPence +
      a.oneOffPence;
    const totalCostsPence = committedCostsPence + scenarioCostsPence;

    const operatingProfitPence = totalRevenuePence - totalCostsPence;
    const marginPct = totalRevenuePence > 0 ? (operatingProfitPence / totalRevenuePence) * 100 : null;

    const netCashFlowPence = operatingProfitPence + a.financingInPence;
    cash += netCashFlowPence;

    if (cash < lowestCash) {
      lowestCash = cash;
      lowestCashMonthIndex = i;
    }
    if (cash < 0) dipped = true;
    if (breakEvenMonthIndex === null && operatingProfitPence >= 0 && totalRevenuePence > 0) {
      breakEvenMonthIndex = i;
    }
    if (cashBreakEvenMonthIndex === null && dipped && cash >= 0) {
      cashBreakEvenMonthIndex = i;
    }

    months.push({
      monthIndex: i,
      month,
      feeRevenuePence,
      subscriptionRevenuePence,
      perSaleRevenuePence,
      totalRevenuePence,
      committedCostsPence,
      scenarioCostsPence,
      totalCostsPence,
      operatingProfitPence,
      marginPct,
      financingInPence: a.financingInPence,
      netCashFlowPence,
      cashBalancePence: cash,
    });
  }

  const first12 = months.slice(0, 12);
  const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

  return {
    months,
    annualRevenuePence: sum(first12.map((m) => m.totalRevenuePence)),
    annualCostsPence: sum(first12.map((m) => m.totalCostsPence)),
    annualProfitPence: sum(first12.map((m) => m.operatingProfitPence)),
    totalRevenuePence: sum(months.map((m) => m.totalRevenuePence)),
    totalCostsPence: sum(months.map((m) => m.totalCostsPence)),
    totalProfitPence: sum(months.map((m) => m.operatingProfitPence)),
    breakEvenMonthIndex,
    cashBreakEvenMonthIndex,
    lowestCashPence: lowestCash,
    lowestCashMonthIndex,
    endingCashPence: cash,
  };
}

// Runtime smoke test for the business-ops foundation: exercises the cost engine,
// the metric registry (live platform reads via commandDb → staging, business
// reads via businessDb → dev DB) and the forecasting engine against the seeded
// dev data. Dev-only verification. Run:
//   npx ts-node -r tsconfig-paths/register --compiler-options '{"module":"CommonJS"}' scripts/smoke-business-ops.ts
import { businessDb } from "@/lib/command/business-db";
import {
  totalForMonth,
  monthlyRecurringCommitment,
  projectedAnnualSpend,
  type ExpenseWithHistory,
} from "@/lib/command/costs/monthly-spend";
import { resolveMetric, monthPeriod } from "@/lib/command/metrics/registry";
import { computeForecast, type MonthlyAssumptions } from "@/lib/command/forecasting/engine";

const gbp = (pence: number | null) => (pence === null ? "—" : `£${(pence / 100).toLocaleString("en-GB")}`);

async function main() {
  console.log("── Cost engine (dev DB) ──");
  const expenses = (await businessDb.expense.findMany({
    where: { status: "active" },
    include: { prices: true, payments: true },
  })) as unknown as ExpenseWithHistory[];
  const now = new Date();
  const tm = totalForMonth(expenses, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  console.log(`  expenses: ${expenses.length}`);
  console.log(`  this-month total: ${gbp(tm.pence)} (actual ${gbp(tm.actualPence)}, est ${gbp(tm.estimatedPence)})`);
  console.log(`  monthly recurring commitment: ${gbp(monthlyRecurringCommitment(expenses))}`);
  console.log(`  projected annual: ${gbp(projectedAnnualSpend(expenses))}`);

  console.log("── Metric registry (live platform reads) ──");
  const period = monthPeriod();
  for (const key of ["revenue_banked", "exchanges", "active_agencies", "active_properties", "cost_total", "cost_per_exchange", "operating_profit", "fall_through_rate"]) {
    const v = await resolveMetric(key, period);
    console.log(`  ${key}: ${v === null ? "—" : key.startsWith("cost") || key.includes("revenue") || key.includes("profit") ? gbp(v) : v}`);
  }

  console.log("── Forecasting engine (dev DB scenario) ──");
  const scenario = await businessDb.forecastScenario.findFirst({ where: { archived: false } });
  if (scenario) {
    const months = scenario.assumptions as unknown as MonthlyAssumptions[];
    const committed = Array.from({ length: scenario.horizonMonths }, () => tm.pence);
    const result = computeForecast(
      { startMonth: scenario.startMonth, horizonMonths: scenario.horizonMonths, openingCashPence: scenario.openingCashPence, months },
      { committedCostsByMonthPence: committed },
    );
    console.log(`  scenario: "${scenario.name}" (${scenario.horizonMonths}mo)`);
    console.log(`  annual revenue: ${gbp(result.annualRevenuePence)}, annual profit: ${gbp(result.annualProfitPence)}`);
    console.log(`  ending cash: ${gbp(result.endingCashPence)}, lowest cash: ${gbp(result.lowestCashPence)}`);
    console.log(`  break-even month index: ${result.breakEvenMonthIndex}`);
  } else {
    console.log("  no scenario seeded");
  }

  console.log("\n✓ smoke test complete");
}

main()
  .catch((e) => { console.error("SMOKE FAIL:", e); process.exitCode = 1; })
  .finally(() => process.exit());

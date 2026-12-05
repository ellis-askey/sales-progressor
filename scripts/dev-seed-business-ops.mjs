// Seeds a small, realistic set of VERIFICATION data into the business-ops tables
// on the ISOLATED dev database (127.0.0.1:5433) so the four Command Centre
// workspaces render with content and persistence can be confirmed end to end.
// Dev-only; not shipped. Idempotent-ish: clears the business-ops tables first.
// Run: node scripts/dev-seed-business-ops.mjs
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({
  datasources: { db: { url: "postgresql://postgres:postgres@127.0.0.1:5433/postgres" } },
});

const now = new Date();
const monthStart = (d, off = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + off, 1));
const thisMonth = monthStart(now);

async function clear() {
  // Children first.
  await db.expensePayment.deleteMany({});
  await db.expensePriceEntry.deleteMany({});
  await db.expenseDocument.deleteMany({});
  await db.expense.deleteMany({});
  await db.expenseBudget.deleteMany({});
  await db.expenseCategory.deleteMany({});
  await db.expenseSupplier.deleteMany({});
  await db.objectiveProgress.deleteMany({});
  await db.objectiveInitiativeLink.deleteMany({});
  await db.objective.deleteMany({});
  await db.roadmapSubtask.deleteMany({});
  await db.roadmapDependency.deleteMany({});
  await db.roadmapInitiative.deleteMany({});
  await db.forecastScenario.deleteMany({});
}

async function main() {
  await clear();

  // ── Costs ──────────────────────────────────────────────────────────────────
  const infra = await db.expenseCategory.create({ data: { name: "Infrastructure", color: "#2563eb", sortOrder: 1 } });
  const marketing = await db.expenseCategory.create({ data: { name: "Marketing", color: "#f59e0b", sortOrder: 2 } });
  const ai = await db.expenseCategory.create({ data: { name: "AI & software", color: "#10b981", sortOrder: 3 } });
  const prof = await db.expenseCategory.create({ data: { name: "Professional services", color: "#8b5cf6", sortOrder: 4 } });

  const vercel = await db.expenseSupplier.create({ data: { name: "Vercel", website: "https://vercel.com" } });
  const supabase = await db.expenseSupplier.create({ data: { name: "Supabase", website: "https://supabase.com" } });
  const anthropic = await db.expenseSupplier.create({ data: { name: "Anthropic", website: "https://anthropic.com" } });

  // A monthly infra subscription that scales with usage, with a price change 3 months ago.
  const vercelExp = await db.expense.create({
    data: {
      name: "Vercel Pro", categoryId: infra.id, supplierId: vercel.id,
      costType: "variable", frequency: "monthly", amountMinor: 2000, currency: "GBP", amountGbpPence: 2000,
      vatTreatment: "standard", amountIncludesVat: false, source: "manual", basis: "actual",
      scalesWithVolume: true, startDate: monthStart(now, -9), nextDueDate: monthStart(now, 1),
    },
  });
  await db.expensePriceEntry.createMany({
    data: [
      { expenseId: vercelExp.id, amountMinor: 1600, currency: "GBP", amountGbpPence: 1600, effectiveFrom: monthStart(now, -9), effectiveTo: monthStart(now, -3), note: "Launch pricing" },
      { expenseId: vercelExp.id, amountMinor: 2000, currency: "GBP", amountGbpPence: 2000, effectiveFrom: monthStart(now, -3), effectiveTo: null, note: "Usage grew" },
    ],
  });
  await db.expensePayment.create({ data: { expenseId: vercelExp.id, paidOn: thisMonth, amountMinor: 2000, currency: "GBP", amountGbpPence: 2000, basis: "actual", source: "manual" } });

  await db.expense.create({
    data: {
      name: "Supabase Pro", categoryId: infra.id, supplierId: supabase.id,
      costType: "variable", frequency: "monthly", amountMinor: 2000, currency: "GBP", amountGbpPence: 2000,
      vatTreatment: "none", source: "manual", basis: "actual", scalesWithVolume: true,
      startDate: monthStart(now, -9), nextDueDate: monthStart(now, 1),
    },
  });
  // USD expense with GBP equivalent.
  await db.expense.create({
    data: {
      name: "Anthropic API", categoryId: ai.id, supplierId: anthropic.id,
      costType: "variable", frequency: "monthly", amountMinor: 15000, currency: "USD", amountGbpPence: 11800, fxRate: "0.7867",
      vatTreatment: "reverse_charge", source: "manual", basis: "estimated", scalesWithVolume: true,
      startDate: monthStart(now, -6), nextDueDate: monthStart(now, 1),
    },
  });
  await db.expense.create({
    data: {
      name: "Google Ads", categoryId: marketing.id,
      costType: "variable", frequency: "monthly", amountMinor: 50000, currency: "GBP", amountGbpPence: 50000,
      vatTreatment: "standard", amountIncludesVat: true, source: "manual", basis: "estimated",
      startDate: monthStart(now, -2), nextDueDate: monthStart(now, 1),
    },
  });
  // Annual expense.
  await db.expense.create({
    data: {
      name: "Accountant (annual)", categoryId: prof.id,
      costType: "fixed", frequency: "annual", amountMinor: 180000, currency: "GBP", amountGbpPence: 180000,
      vatTreatment: "standard", amountIncludesVat: false, source: "manual", basis: "actual",
      startDate: monthStart(now, -1), nextDueDate: monthStart(now, 11),
    },
  });
  // One-off.
  await db.expense.create({
    data: {
      name: "Brand design (one-off)", categoryId: marketing.id,
      costType: "fixed", frequency: "one_off", amountMinor: 120000, currency: "GBP", amountGbpPence: 120000,
      vatTreatment: "standard", source: "manual", basis: "actual", startDate: thisMonth, nextDueDate: thisMonth,
    },
  });

  // Budgets for this month.
  await db.expenseBudget.create({ data: { month: thisMonth, categoryId: null, amountPence: 120000, note: "Overall monthly budget" } });
  await db.expenseBudget.create({ data: { month: thisMonth, categoryId: marketing.id, amountPence: 60000 } });
  await db.expenseBudget.create({ data: { month: thisMonth, categoryId: infra.id, amountPence: 8000 } });

  // ── Roadmap ──────────────────────────────────────────────────────────────────
  const initA = await db.roadmapInitiative.create({
    data: {
      title: "Launch Costs & Forecasting workspaces", category: "operations", priority: "high", status: "in_progress",
      startDate: monthStart(now, -1), targetDate: monthStart(now, 1), progressPct: 70,
      successCriteria: "All four workspaces live and wired to real data", linkedCommandHref: "/command/costs",
      sortOrder: 1,
    },
  });
  const initB = await db.roadmapInitiative.create({
    data: {
      title: "Reach 100 monthly exchanges", category: "revenue", priority: "critical", status: "in_progress",
      startDate: monthStart(now, -2), targetDate: monthStart(now, 6),
      metricKey: "exchanges", metricBaseline: "20", metricTarget: "100",
      successCriteria: "100 exchanges in a single month", linkedCommandHref: "/command/money", sortOrder: 2,
    },
  });
  const initC = await db.roadmapInitiative.create({
    data: {
      title: "Onboard 10 new agencies", category: "onboarding", priority: "high", status: "planned",
      startDate: monthStart(now, 1), targetDate: monthStart(now, 4),
      metricKey: "new_agencies", metricBaseline: "0", metricTarget: "10", sortOrder: 3,
    },
  });
  await db.roadmapSubtask.createMany({
    data: [
      { initiativeId: initA.id, title: "Schema + dev DB", done: true, isMilestone: true, sortOrder: 1 },
      { initiativeId: initA.id, title: "Metric registry", done: true, sortOrder: 2 },
      { initiativeId: initA.id, title: "Four workspace UIs", done: false, isMilestone: true, dueDate: monthStart(now, 1), sortOrder: 3 },
    ],
  });
  // initC depends on initA.
  await db.roadmapDependency.create({ data: { initiativeId: initC.id, dependsOnId: initA.id } });

  // ── Objectives ────────────────────────────────────────────────────────────────
  const objA = await db.objective.create({
    data: {
      name: "100 monthly exchanges by H1", category: "operations",
      startDate: monthStart(now, -2), targetDate: monthStart(now, 6),
      baselineValue: "20", targetValue: "100", currentValue: "0",
      unit: "exchanges", unitKind: "number", direction: "increase", progressMode: "auto", metricKey: "exchanges",
      priority: "critical", status: "on_track",
    },
  });
  const objB = await db.objective.create({
    data: {
      name: "Cut cost per exchange below £80", category: "financial",
      startDate: monthStart(now, -1), targetDate: monthStart(now, 5),
      baselineValue: "15000", targetValue: "8000", currentValue: "0",
      unit: "£", unitKind: "currency_pence", direction: "decrease", progressMode: "auto", metricKey: "cost_per_exchange",
      priority: "high", status: "at_risk",
    },
  });
  const objC = await db.objective.create({
    data: {
      name: "Publish brand guidelines", category: "marketing",
      startDate: monthStart(now, -1), targetDate: monthStart(now, 2),
      baselineValue: "0", targetValue: "100", currentValue: "40",
      unit: "%", unitKind: "percent", direction: "increase", progressMode: "manual",
      priority: "medium", status: "behind",
    },
  });
  await db.objectiveProgress.createMany({
    data: [
      { objectiveId: objC.id, recordedAt: monthStart(now, -1), value: "10", source: "manual", note: "Kickoff" },
      { objectiveId: objC.id, recordedAt: now, value: "40", source: "manual", note: "Draft done" },
    ],
  });
  // Link objective ↔ roadmap initiative.
  await db.objectiveInitiativeLink.create({ data: { objectiveId: objA.id, initiativeId: initB.id } });

  // ── Forecast scenario ──────────────────────────────────────────────────────────
  const base = {
    salesAgreed: 30, exchanges: 25, fallThroughRate: 20, avgExchangeFeePence: 28000,
    progressionBusinesses: 4, progressorSeats: 6, perSaleCharges: 40, churnRate: 3,
    marketingSpendPence: 50000, infraSpendPence: 0, salariesPence: 0, employerCostsPence: 0,
    otherOpexPence: 20000, oneOffPence: 0, financingInPence: 0,
  };
  const months = Array.from({ length: 24 }, (_, i) => ({
    ...base,
    exchanges: Math.round(25 + i * 2.5),
    salesAgreed: Math.round(30 + i * 3),
    progressionBusinesses: 4 + Math.floor(i / 4),
    perSaleCharges: 40 + i * 4,
    salariesPence: i >= 6 ? 350000 : 0,
    employerCostsPence: i >= 6 ? 52000 : 0,
  }));
  await db.forecastScenario.create({
    data: {
      name: "Expected — steady growth", kind: "expected", startMonth: thisMonth, horizonMonths: 24,
      openingCashPence: 2500000, assumptions: months,
      description: "Base case: ~10% monthly exchange growth, first hire in month 7.",
    },
  });
  await db.forecastScenario.create({
    data: {
      name: "Conservative", kind: "conservative", startMonth: thisMonth, horizonMonths: 24,
      openingCashPence: 2500000,
      assumptions: Array.from({ length: 24 }, (_, i) => ({ ...base, exchanges: Math.round(22 + i * 1), salariesPence: 0, employerCostsPence: 0 })),
    },
  });

  const counts = {
    categories: await db.expenseCategory.count(), expenses: await db.expense.count(),
    budgets: await db.expenseBudget.count(), objectives: await db.objective.count(),
    initiatives: await db.roadmapInitiative.count(), scenarios: await db.forecastScenario.count(),
  };
  console.log("Seeded dev business-ops data:", JSON.stringify(counts));
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());

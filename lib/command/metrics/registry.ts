// ─── Metric registry (single source of truth for platform metrics) ───────────
// One place that maps a stable `metricKey` → how to compute its value for a
// period. Objectives (auto progress), Roadmap initiatives (data-driven progress)
// and the Forecasting baseline ALL read from here, so there is never a second,
// conflicting definition of "revenue" or "exchanges".
//
// Resolvers reuse the canonical platform calculations where they exist
// (getBusinessesRevenue for subscription MRR, the InvoiceLine ledger for banked
// revenue) and query commandDb directly for the straightforward operational
// counts. Cost/profit metrics read the Costs workspace via the shared cost
// engine (lib/command/costs/monthly-spend) — this is the Costs → everything link.
//
// Availability is honest: "live" = computed from real data; "manual" = must be
// entered by hand; "unavailable" = cannot be computed reliably yet.

import { commandDb } from "@/lib/command/prisma";
import { businessDb } from "@/lib/command/business-db";
import { getBusinessesRevenue } from "@/lib/command/businesses";
import { billingMonthStart, billingMonthRange } from "@/lib/billing/period";
import {
  totalForMonth,
  byCategoryForMonth,
  monthStart,
  type ExpenseWithHistory,
} from "@/lib/command/costs/monthly-spend";

export type UnitKind = "number" | "currency_pence" | "percent" | "days";
export type MetricAvailability = "live" | "manual" | "unavailable";
export type MetricCategory =
  | "revenue"
  | "growth"
  | "operations"
  | "financial"
  | "cost"
  | "retention";

/** Half-open period [start, end). */
export type MetricPeriod = { start: Date; end: Date };

export type MetricDef = {
  key: string;
  label: string;
  unit: string;
  unitKind: UnitKind;
  category: MetricCategory;
  description: string;
  availability: MetricAvailability;
  /** Whether a higher value is "good" (advisory for objective direction defaults). */
  betterWhenHigher: boolean;
  resolve?: (period: MetricPeriod) => Promise<number | null>;
};

// Non-internal, non-demo platform transactions — the shared filter.
const REAL_TX = { isDemo: false, agency: { isInternal: false } } as const;
const BANKED_STATUSES = ["issued", "paid", "failed"] as const;

async function loadActiveExpenses(): Promise<ExpenseWithHistory[]> {
  return (await businessDb.expense.findMany({
    where: { status: "active" },
    include: { prices: true, payments: true },
  })) as unknown as ExpenseWithHistory[];
}

async function bankedRevenuePence(period: MetricPeriod): Promise<number> {
  const month = billingMonthStart(period.start);
  const r = await commandDb.invoiceLine.aggregate({
    _sum: { totalPence: true },
    where: { invoice: { monthStart: month, status: { in: [...BANKED_STATUSES] } } },
  });
  return r._sum.totalPence ?? 0;
}

async function costTotalPence(period: MetricPeriod): Promise<number> {
  const expenses = await loadActiveExpenses();
  return totalForMonth(expenses, monthStart(period.start)).pence;
}

async function costByNameMatch(period: MetricPeriod, needle: string): Promise<number> {
  const [expenses, cats] = await Promise.all([
    loadActiveExpenses(),
    businessDb.expenseCategory.findMany({ select: { id: true, name: true } }),
  ]);
  const matchIds = new Set(
    cats.filter((c) => c.name.toLowerCase().includes(needle)).map((c) => c.id),
  );
  const byCat = byCategoryForMonth(expenses, monthStart(period.start));
  let total = 0;
  for (const [cid, pence] of byCat) if (matchIds.has(cid)) total += pence;
  return total;
}

export const METRICS: Record<string, MetricDef> = {
  // ─── Revenue ───────────────────────────────────────────────────────────────
  revenue_banked: {
    key: "revenue_banked",
    label: "Banked revenue",
    unit: "£",
    unitKind: "currency_pence",
    category: "revenue",
    description:
      "Invoiced fees for the month (InvoiceLine totals on issued/paid/failed invoices). The canonical banked-revenue definition.",
    availability: "live",
    betterWhenHigher: true,
    resolve: (p) => bankedRevenuePence(p),
  },
  subscription_revenue: {
    key: "subscription_revenue",
    label: "Subscription revenue (MRR)",
    unit: "£",
    unitKind: "currency_pence",
    category: "revenue",
    description:
      "Progression-business platform subscriptions (base + seats) — reuses getBusinessesRevenue. Current run-rate.",
    availability: "live",
    betterWhenHigher: true,
    resolve: async (p) => {
      try {
        const r = await getBusinessesRevenue(p.start);
        return r.mrrPence ?? 0;
      } catch {
        return null;
      }
    },
  },
  total_revenue: {
    key: "total_revenue",
    label: "Total revenue",
    unit: "£",
    unitKind: "currency_pence",
    category: "revenue",
    description: "Banked fee revenue + subscription MRR for the month.",
    availability: "live",
    betterWhenHigher: true,
    resolve: async (p) => {
      const [banked, subs] = await Promise.all([
        bankedRevenuePence(p),
        METRICS.subscription_revenue.resolve!(p),
      ]);
      return banked + (subs ?? 0);
    },
  },

  // ─── Operations / growth ─────────────────────────────────────────────────────
  exchanges: {
    key: "exchanges",
    label: "Monthly exchanges",
    unit: "exchanges",
    unitKind: "number",
    category: "operations",
    description: "Transactions that exchanged in the period (real agencies, excl. demo).",
    availability: "live",
    betterWhenHigher: true,
    resolve: (p) =>
      commandDb.propertyTransaction.count({
        where: { exchangedAt: { gte: p.start, lt: p.end }, ...REAL_TX },
      }),
  },
  completions: {
    key: "completions",
    label: "Monthly completions",
    unit: "completions",
    unitKind: "number",
    category: "operations",
    description: "Transactions that completed in the period.",
    availability: "live",
    betterWhenHigher: true,
    resolve: (p) =>
      commandDb.propertyTransaction.count({
        where: { completionDate: { gte: p.start, lt: p.end }, ...REAL_TX },
      }),
  },
  active_properties: {
    key: "active_properties",
    label: "Active properties",
    unit: "properties",
    unitKind: "number",
    category: "operations",
    description: "Live transactions currently in progress (status active). Point-in-time.",
    availability: "live",
    betterWhenHigher: true,
    resolve: () =>
      commandDb.propertyTransaction.count({ where: { status: "active", ...REAL_TX } }),
  },
  properties_added: {
    key: "properties_added",
    label: "Properties added",
    unit: "properties",
    unitKind: "number",
    category: "growth",
    description: "New transactions created in the period.",
    availability: "live",
    betterWhenHigher: true,
    resolve: (p) =>
      commandDb.propertyTransaction.count({
        where: { createdAt: { gte: p.start, lt: p.end }, ...REAL_TX },
      }),
  },
  active_agencies: {
    key: "active_agencies",
    label: "Active agencies",
    unit: "agencies",
    unitKind: "number",
    category: "growth",
    description: "Agencies with at least one live transaction. Point-in-time.",
    availability: "live",
    betterWhenHigher: true,
    resolve: async () => {
      const rows = await commandDb.propertyTransaction.findMany({
        where: { status: "active", ...REAL_TX },
        select: { agencyId: true },
        distinct: ["agencyId"],
      });
      return rows.length;
    },
  },
  new_agencies: {
    key: "new_agencies",
    label: "New agencies",
    unit: "agencies",
    unitKind: "number",
    category: "growth",
    description: "Agencies created in the period (excl. internal).",
    availability: "live",
    betterWhenHigher: true,
    resolve: (p) =>
      commandDb.agency.count({
        where: { createdAt: { gte: p.start, lt: p.end }, isInternal: false },
      }),
  },
  active_businesses: {
    key: "active_businesses",
    label: "Active progression businesses",
    unit: "businesses",
    unitKind: "number",
    category: "growth",
    description: "Independent progression businesses on the platform (excl. TSP itself).",
    availability: "live",
    betterWhenHigher: true,
    resolve: () => commandDb.progressionBusiness.count({ where: { isTsp: false } }),
  },
  fall_through_rate: {
    key: "fall_through_rate",
    label: "Fall-through rate",
    unit: "%",
    unitKind: "percent",
    category: "operations",
    description:
      "Withdrawn ÷ (withdrawn + exchanged) in the period. Built here — no prior canonical definition existed.",
    availability: "live",
    betterWhenHigher: false,
    resolve: async (p) => {
      const [withdrawn, exchanged] = await Promise.all([
        commandDb.propertyTransaction.count({
          where: { withdrawnAt: { gte: p.start, lt: p.end }, ...REAL_TX },
        }),
        commandDb.propertyTransaction.count({
          where: { exchangedAt: { gte: p.start, lt: p.end }, ...REAL_TX },
        }),
      ]);
      const denom = withdrawn + exchanged;
      return denom === 0 ? null : (withdrawn / denom) * 100;
    },
  },
  avg_exchange_days: {
    key: "avg_exchange_days",
    label: "Average time to exchange",
    unit: "days",
    unitKind: "days",
    category: "operations",
    description: "Mean days from file creation to exchange, for files that exchanged in the period.",
    availability: "live",
    betterWhenHigher: false,
    resolve: async (p) => {
      const rows = await commandDb.propertyTransaction.findMany({
        where: { exchangedAt: { gte: p.start, lt: p.end }, ...REAL_TX },
        select: { createdAt: true, exchangedAt: true },
      });
      if (!rows.length) return null;
      const days = rows
        .filter((r) => r.exchangedAt)
        .map((r) => (r.exchangedAt!.getTime() - r.createdAt.getTime()) / 86400_000);
      return days.reduce((s, d) => s + d, 0) / days.length;
    },
  },

  // ─── Cost / financial (Costs workspace → metrics) ────────────────────────────
  cost_total: {
    key: "cost_total",
    label: "Total expenditure",
    unit: "£",
    unitKind: "currency_pence",
    category: "cost",
    description: "Total business expenditure for the month, from the Costs workspace.",
    availability: "live",
    betterWhenHigher: false,
    resolve: (p) => costTotalPence(p),
  },
  cost_infrastructure: {
    key: "cost_infrastructure",
    label: "Infrastructure spend",
    unit: "£",
    unitKind: "currency_pence",
    category: "cost",
    description: "Monthly spend in categories named like 'infrastructure'.",
    availability: "live",
    betterWhenHigher: false,
    resolve: (p) => costByNameMatch(p, "infrastructure"),
  },
  cost_marketing: {
    key: "cost_marketing",
    label: "Marketing spend",
    unit: "£",
    unitKind: "currency_pence",
    category: "cost",
    description: "Monthly spend in categories named like 'marketing'.",
    availability: "live",
    betterWhenHigher: false,
    resolve: (p) => costByNameMatch(p, "marketing"),
  },
  operating_profit: {
    key: "operating_profit",
    label: "Operating profit",
    unit: "£",
    unitKind: "currency_pence",
    category: "financial",
    description: "Total revenue − total expenditure for the month. Needs costs entered to be meaningful.",
    availability: "live",
    betterWhenHigher: true,
    resolve: async (p) => {
      const [rev, cost] = await Promise.all([
        METRICS.total_revenue.resolve!(p),
        costTotalPence(p),
      ]);
      return (rev ?? 0) - cost;
    },
  },
  cost_per_exchange: {
    key: "cost_per_exchange",
    label: "Cost per exchange",
    unit: "£",
    unitKind: "currency_pence",
    category: "financial",
    description: "Total expenditure ÷ exchanges in the period.",
    availability: "live",
    betterWhenHigher: false,
    resolve: async (p) => {
      const [cost, ex] = await Promise.all([
        costTotalPence(p),
        METRICS.exchanges.resolve!(p),
      ]);
      return ex && ex > 0 ? Math.round(cost / ex) : null;
    },
  },
  cost_per_active_property: {
    key: "cost_per_active_property",
    label: "Cost per active property",
    unit: "£",
    unitKind: "currency_pence",
    category: "financial",
    description: "Total expenditure ÷ active properties.",
    availability: "live",
    betterWhenHigher: false,
    resolve: async (p) => {
      const [cost, props] = await Promise.all([
        costTotalPence(p),
        METRICS.active_properties.resolve!(p),
      ]);
      return props && props > 0 ? Math.round(cost / props) : null;
    },
  },
  customer_concentration: {
    key: "customer_concentration",
    label: "Customer concentration",
    unit: "%",
    unitKind: "percent",
    category: "revenue",
    description: "Largest single agency's share of banked revenue this month (concentration risk).",
    availability: "live",
    betterWhenHigher: false,
    resolve: async (p) => {
      const month = billingMonthStart(p.start);
      const lines = await commandDb.invoiceLine.findMany({
        where: { invoice: { monthStart: month, status: { in: [...BANKED_STATUSES] } } },
        select: { totalPence: true, invoice: { select: { agencyId: true } } },
      });
      if (!lines.length) return null;
      const byAgency = new Map<string, number>();
      let total = 0;
      for (const l of lines) {
        total += l.totalPence;
        const a = l.invoice.agencyId;
        byAgency.set(a, (byAgency.get(a) ?? 0) + l.totalPence);
      }
      if (total === 0) return null;
      const top = Math.max(...byAgency.values());
      return (top / total) * 100;
    },
  },
};

export type MetricKey = keyof typeof METRICS;

/** The [start,end) period for the calendar/billing month containing `d` (London-anchored). */
export function monthPeriod(d: Date = new Date()): MetricPeriod {
  return billingMonthRange(d);
}

/** N consecutive month periods ending with the month containing `end` (oldest first). */
export function trailingMonths(end: Date, n: number): MetricPeriod[] {
  const out: MetricPeriod[] = [];
  const base = billingMonthStart(end);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - i, 1));
    out.push(billingMonthRange(d));
  }
  return out;
}

export function listMetrics(): MetricDef[] {
  return Object.values(METRICS);
}

export function getMetric(key: string): MetricDef | undefined {
  return METRICS[key];
}

/** Resolve a metric's value for a period. Snapshots the result for history. */
export async function resolveMetric(key: string, period: MetricPeriod): Promise<number | null> {
  const def = METRICS[key];
  if (!def?.resolve) return null;
  try {
    return await def.resolve(period);
  } catch {
    return null;
  }
}

/** Format a raw metric value for display given its unit kind. */
export function formatMetricValue(value: number | null, unitKind: UnitKind): string {
  if (value === null || Number.isNaN(value)) return "—";
  switch (unitKind) {
    case "currency_pence": {
      const gbp = value / 100;
      if (Math.abs(gbp) >= 1_000_000) return `£${(gbp / 1_000_000).toFixed(2)}m`;
      if (Math.abs(gbp) >= 1_000) return `£${(gbp / 1_000).toFixed(1)}k`;
      return `£${gbp.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
    }
    case "percent":
      return `${value.toFixed(1)}%`;
    case "days":
      return `${value.toFixed(0)} days`;
    default:
      return value.toLocaleString("en-GB", { maximumFractionDigits: 0 });
  }
}

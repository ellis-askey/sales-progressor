// ─── Costs & Expenditure data service ────────────────────────────────────────
// Server-only CRUD + dashboard aggregation for the Command Centre Costs
// workspace. Reads/writes the business-ops DB (businessDb) and reuses the shared
// cost engine (lib/command/costs/monthly-spend) so the Costs workspace, the
// metric registry and the forecasting baseline all agree on the maths. Live
// platform figures (revenue, exchanges, active properties/agencies, cost-per)
// come from the shared metric registry, which reads the live platform DB.
//
// Money is GBP pence throughout. DTOs returned here are plain + serialisable
// (Dates become ISO strings, Decimals become numbers) so they can cross the
// server/client boundary into the dark CC client components.
//
// Import boundary: lib/command/** only (businessDb is Command-Centre-scoped).

import "server-only";
import { businessDb } from "@/lib/command/business-db";
import {
  totalForMonth,
  byCategoryForMonth,
  monthlyRecurringCommitment,
  projectedAnnualSpend,
  upcomingRenewals,
  monthlySeries,
  monthlyRunRate,
  spendForMonth,
  monthStart,
  addMonths,
  type ExpenseWithHistory,
} from "@/lib/command/costs/monthly-spend";
import { resolveMetric, monthPeriod } from "@/lib/command/metrics/registry";
import type {
  ExpenseCategory,
  ExpenseSupplier,
  ExpenseDocument,
  ExpenseCostType,
  ExpenseFrequency,
  VatTreatment,
  MeasureSource,
  ExpenseBasis,
  ExpenseStatus,
} from "@prisma/client";

const UNCATEGORISED = "__uncategorised__";

type ExpenseRich = ExpenseWithHistory & {
  category: ExpenseCategory | null;
  supplier: ExpenseSupplier | null;
  documents: ExpenseDocument[];
};

// ─── Serialisable DTOs (client-safe) ─────────────────────────────────────────

export type PriceEntryDto = {
  id: string;
  amountMinor: number;
  currency: string;
  amountGbpPence: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
};
export type PaymentDto = {
  id: string;
  paidOn: string;
  amountMinor: number;
  currency: string;
  amountGbpPence: number;
  basis: ExpenseBasis;
  source: MeasureSource;
  note: string | null;
};
export type DocumentDto = {
  id: string;
  filename: string;
  storagePath: string;
  sizeBytes: number | null;
  uploadedAt: string;
};

export type ExpenseRow = {
  id: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  supplierId: string | null;
  supplierName: string | null;
  costType: ExpenseCostType;
  frequency: ExpenseFrequency;
  amountMinor: number;
  currency: string;
  amountGbpPence: number;
  fxRate: number | null;
  vatTreatment: VatTreatment;
  amountIncludesVat: boolean;
  source: MeasureSource;
  basis: ExpenseBasis;
  autoKey: string | null;
  startDate: string | null;
  cancellationDate: string | null;
  nextDueDate: string | null;
  scalesWithVolume: boolean;
  status: ExpenseStatus;
  notes: string | null;
  monthlyEquivPence: number;
  thisMonthPence: number;
  thisMonthBasis: ExpenseBasis;
  prices: PriceEntryDto[];
  payments: PaymentDto[];
  documents: DocumentDto[];
};

export type CategoryDto = {
  id: string;
  name: string;
  color: string | null;
  sortOrder: number;
  archived: boolean;
  expenseCount: number;
};
export type SupplierDto = {
  id: string;
  name: string;
  website: string | null;
  accountRef: string | null;
  notes: string | null;
  expenseCount: number;
};

export type ExpenseFilters = {
  categoryId?: string;
  supplierId?: string;
  costType?: string;
  frequency?: string;
  status?: string;
  q?: string;
};

// ─── Date helpers ─────────────────────────────────────────────────────────────

function iso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}
function isoDate(d: Date | null | undefined): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}
/** Parse a yyyy-mm-dd (or ISO) string to a Date, or null. */
function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s.length === 10 ? `${s}T00:00:00.000Z` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}
/** First-of-month UTC for a yyyy-mm (or date) string. */
function monthFromInput(s: string): Date {
  const d = parseDate(s) ?? new Date();
  return monthStart(d);
}

// ─── Loaders ──────────────────────────────────────────────────────────────────

async function loadActiveExpenses(): Promise<ExpenseRich[]> {
  return (await businessDb.expense.findMany({
    where: { status: "active" },
    include: { prices: true, payments: true, category: true, supplier: true, documents: true },
    orderBy: { name: "asc" },
  })) as unknown as ExpenseRich[];
}

function toRow(e: ExpenseRich, month: Date): ExpenseRow {
  const monthSpend = spendForMonth(e, month);
  return {
    id: e.id,
    name: e.name,
    description: e.description,
    categoryId: e.categoryId,
    categoryName: e.category?.name ?? null,
    categoryColor: e.category?.color ?? null,
    supplierId: e.supplierId,
    supplierName: e.supplier?.name ?? null,
    costType: e.costType,
    frequency: e.frequency,
    amountMinor: e.amountMinor,
    currency: e.currency,
    amountGbpPence: e.amountGbpPence,
    fxRate: e.fxRate != null ? Number(e.fxRate) : null,
    vatTreatment: e.vatTreatment,
    amountIncludesVat: e.amountIncludesVat,
    source: e.source,
    basis: e.basis,
    autoKey: e.autoKey,
    startDate: isoDate(e.startDate),
    cancellationDate: isoDate(e.cancellationDate),
    nextDueDate: isoDate(e.nextDueDate),
    scalesWithVolume: e.scalesWithVolume,
    status: e.status,
    notes: e.notes,
    monthlyEquivPence: monthlyRunRate(e, month),
    thisMonthPence: monthSpend.pence,
    thisMonthBasis: monthSpend.basis,
    prices: [...e.prices]
      .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())
      .map((p) => ({
        id: p.id,
        amountMinor: p.amountMinor,
        currency: p.currency,
        amountGbpPence: p.amountGbpPence,
        effectiveFrom: p.effectiveFrom.toISOString(),
        effectiveTo: iso(p.effectiveTo),
        note: p.note,
      })),
    payments: [...e.payments]
      .sort((a, b) => b.paidOn.getTime() - a.paidOn.getTime())
      .map((p) => ({
        id: p.id,
        paidOn: p.paidOn.toISOString(),
        amountMinor: p.amountMinor,
        currency: p.currency,
        amountGbpPence: p.amountGbpPence,
        basis: p.basis,
        source: p.source,
        note: p.note,
      })),
    documents: [...e.documents]
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
      .map((d) => ({
        id: d.id,
        filename: d.filename,
        storagePath: d.storagePath,
        sizeBytes: d.sizeBytes,
        uploadedAt: d.uploadedAt.toISOString(),
      })),
  };
}

/** Filterable expense list for the table. */
export async function listExpenses(filters: ExpenseFilters = {}): Promise<ExpenseRow[]> {
  const where: Record<string, unknown> = {};
  where.status = filters.status === "archived" ? "archived" : filters.status === "all" ? undefined : "active";
  if (where.status === undefined) delete where.status;
  if (filters.categoryId)
    where.categoryId = filters.categoryId === UNCATEGORISED ? null : filters.categoryId;
  if (filters.supplierId) where.supplierId = filters.supplierId;
  if (filters.costType === "fixed" || filters.costType === "variable") where.costType = filters.costType;
  if (
    filters.frequency === "one_off" ||
    filters.frequency === "monthly" ||
    filters.frequency === "quarterly" ||
    filters.frequency === "annual"
  )
    where.frequency = filters.frequency;
  if (filters.q && filters.q.trim())
    where.OR = [
      { name: { contains: filters.q.trim(), mode: "insensitive" } },
      { description: { contains: filters.q.trim(), mode: "insensitive" } },
    ];

  const rows = (await businessDb.expense.findMany({
    where,
    include: { prices: true, payments: true, category: true, supplier: true, documents: true },
    orderBy: { name: "asc" },
  })) as unknown as ExpenseRich[];

  const month = monthStart(new Date());
  return rows.map((r) => toRow(r, month));
}

export async function getTaxonomy(): Promise<{ categories: CategoryDto[]; suppliers: SupplierDto[] }> {
  const [cats, sups] = await Promise.all([
    businessDb.expenseCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { expenses: true } } },
    }),
    businessDb.expenseSupplier.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { expenses: true } } },
    }),
  ]);
  return {
    categories: cats.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      sortOrder: c.sortOrder,
      archived: c.archived,
      expenseCount: c._count.expenses,
    })),
    suppliers: sups.map((s) => ({
      id: s.id,
      name: s.name,
      website: s.website,
      accountRef: s.accountRef,
      notes: s.notes,
      expenseCount: s._count.expenses,
    })),
  };
}

// ─── Dashboard aggregation ─────────────────────────────────────────────────────

export type MonthPointDto = { label: string; pence: number };
export type CategorySpendDto = { id: string; label: string; pence: number; color: string | null };
export type RenewalDto = { id: string; name: string; due: string; pence: number; supplierName: string | null };
export type LargestDto = { id: string; name: string; pence: number };
export type BudgetLineDto = {
  key: string; // categoryId or "__overall__"
  label: string;
  budgetId: string | null;
  budgetPence: number | null;
  actualPence: number;
  color: string | null;
};
export type ScalingDto = {
  currentPence: number;
  x10Pence: number;
  x100Pence: number;
  items: { id: string; name: string; pence: number }[];
};

export type CostsDashboard = {
  hasCosts: boolean;
  month: string; // ISO first-of-month
  thisMonthPence: number;
  thisMonthActualPence: number;
  thisMonthEstimatedPence: number;
  prevMonthPence: number;
  annualTrailingPence: number;
  projectedAnnualPence: number;
  recurringCommitmentPence: number;
  series: MonthPointDto[];
  byCategory: CategorySpendDto[];
  renewals: RenewalDto[];
  largest: LargestDto[];
  budgets: BudgetLineDto[];
  scaling: ScalingDto;
  live: {
    revenueBankedPence: number | null;
    totalRevenuePence: number | null;
    exchanges: number | null;
    activeProperties: number | null;
    activeAgencies: number | null;
    costPerExchangePence: number | null;
    costPerActivePropertyPence: number | null;
    costPerAgencyPence: number | null;
  };
};

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function monthLabel(d: Date): string {
  const y = String(d.getUTCFullYear()).slice(2);
  return `${MONTH_LABELS[d.getUTCMonth()]} ${y}`;
}

export async function getDashboard(): Promise<CostsDashboard> {
  const expenses = await loadActiveExpenses();
  const now = new Date();
  const thisMonth = monthStart(now);
  const prevMonth = addMonths(thisMonth, -1);

  const total = totalForMonth(expenses, thisMonth);
  const prevTotal = totalForMonth(expenses, prevMonth);

  const seriesStart = addMonths(thisMonth, -11);
  const seriesRaw = monthlySeries(expenses, seriesStart, 12);
  const annualTrailing = seriesRaw.reduce((s, p) => s + p.pence, 0);

  // By category (this month)
  const byCatMap = byCategoryForMonth(expenses, thisMonth);
  const cats = await businessDb.expenseCategory.findMany({ orderBy: { sortOrder: "asc" } });
  const catById = new Map(cats.map((c) => [c.id, c]));
  const byCategory: CategorySpendDto[] = [...byCatMap.entries()]
    .map(([id, pence]) => {
      if (id === UNCATEGORISED)
        return { id: UNCATEGORISED, label: "Uncategorised", pence, color: "#6b7280" };
      const c = catById.get(id);
      return { id, label: c?.name ?? "Unknown", pence, color: c?.color ?? null };
    })
    .sort((a, b) => b.pence - a.pence);

  // Renewals (next 45 days)
  const renewals: RenewalDto[] = upcomingRenewals(expenses, now, 45).map((r) => {
    const rich = expenses.find((e) => e.id === r.expense.id);
    return {
      id: r.expense.id,
      name: r.expense.name,
      due: r.due.toISOString(),
      pence: r.pence,
      supplierName: rich?.supplier?.name ?? null,
    };
  });

  // Largest (by monthly-equivalent run-rate)
  const largest: LargestDto[] = expenses
    .map((e) => ({ id: e.id, name: e.name, pence: monthlyRunRate(e, thisMonth) }))
    .filter((e) => e.pence > 0)
    .sort((a, b) => b.pence - a.pence)
    .slice(0, 8);

  // Budgets (this month) — overall + per category
  const budgetRows = await businessDb.expenseBudget.findMany({ where: { month: thisMonth } });
  const overallBudget = budgetRows.find((b) => b.categoryId === null) ?? null;
  const budgets: BudgetLineDto[] = [
    {
      key: "__overall__",
      label: "Overall",
      budgetId: overallBudget?.id ?? null,
      budgetPence: overallBudget?.amountPence ?? null,
      actualPence: total.pence,
      color: null,
    },
    ...cats
      .filter((c) => !c.archived)
      .map((c) => {
        const b = budgetRows.find((x) => x.categoryId === c.id) ?? null;
        return {
          key: c.id,
          label: c.name,
          budgetId: b?.id ?? null,
          budgetPence: b?.amountPence ?? null,
          actualPence: byCatMap.get(c.id) ?? 0,
          color: c.color,
        };
      }),
  ];

  // Infrastructure scaling projection (naive linear)
  const scalingItems = expenses
    .filter((e) => e.scalesWithVolume)
    .map((e) => ({ id: e.id, name: e.name, pence: monthlyRunRate(e, thisMonth) }))
    .filter((e) => e.pence > 0)
    .sort((a, b) => b.pence - a.pence);
  const scalingCurrent = scalingItems.reduce((s, e) => s + e.pence, 0);
  const scaling: ScalingDto = {
    currentPence: scalingCurrent,
    x10Pence: scalingCurrent * 10,
    x100Pence: scalingCurrent * 100,
    items: scalingItems,
  };

  // Live platform metrics (reads the live platform DB via the shared registry).
  const period = monthPeriod();
  const [
    revenueBankedPence,
    totalRevenuePence,
    exchanges,
    activeProperties,
    activeAgencies,
    costPerExchangePence,
    costPerActivePropertyPence,
  ] = await Promise.all([
    resolveMetric("revenue_banked", period),
    resolveMetric("total_revenue", period),
    resolveMetric("exchanges", period),
    resolveMetric("active_properties", period),
    resolveMetric("active_agencies", period),
    resolveMetric("cost_per_exchange", period),
    resolveMetric("cost_per_active_property", period),
  ]);
  const costPerAgencyPence =
    activeAgencies && activeAgencies > 0 ? Math.round(total.pence / activeAgencies) : null;

  return {
    hasCosts: expenses.length > 0,
    month: thisMonth.toISOString(),
    thisMonthPence: total.pence,
    thisMonthActualPence: total.actualPence,
    thisMonthEstimatedPence: total.estimatedPence,
    prevMonthPence: prevTotal.pence,
    annualTrailingPence: annualTrailing,
    projectedAnnualPence: projectedAnnualSpend(expenses, thisMonth),
    recurringCommitmentPence: monthlyRecurringCommitment(expenses, thisMonth),
    series: seriesRaw.map((p) => ({ label: monthLabel(p.month), pence: p.pence })),
    byCategory,
    renewals,
    largest,
    budgets,
    scaling,
    live: {
      revenueBankedPence,
      totalRevenuePence,
      exchanges,
      activeProperties,
      activeAgencies,
      costPerExchangePence,
      costPerActivePropertyPence,
      costPerAgencyPence,
    },
  };
}

// ─── Mutations ──────────────────────────────────────────────────────────────

export type ExpenseInput = {
  name: string;
  description?: string | null;
  categoryId?: string | null;
  supplierId?: string | null;
  costType: ExpenseCostType;
  frequency: ExpenseFrequency;
  amountMinor: number;
  currency: string;
  amountGbpPence: number;
  fxRate?: number | null;
  vatTreatment: VatTreatment;
  amountIncludesVat: boolean;
  source: MeasureSource;
  basis: ExpenseBasis;
  startDate?: string | null;
  cancellationDate?: string | null;
  nextDueDate?: string | null;
  scalesWithVolume: boolean;
  notes?: string | null;
};

export async function createExpense(input: ExpenseInput): Promise<string> {
  const start = parseDate(input.startDate);
  const created = await businessDb.expense.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      categoryId: input.categoryId || null,
      supplierId: input.supplierId || null,
      costType: input.costType,
      frequency: input.frequency,
      amountMinor: input.amountMinor,
      currency: input.currency || "GBP",
      amountGbpPence: input.amountGbpPence,
      fxRate: input.fxRate ?? null,
      vatTreatment: input.vatTreatment,
      amountIncludesVat: input.amountIncludesVat,
      source: input.source,
      basis: input.basis,
      startDate: start,
      cancellationDate: parseDate(input.cancellationDate),
      nextDueDate: parseDate(input.nextDueDate),
      scalesWithVolume: input.scalesWithVolume,
      notes: input.notes ?? null,
    },
  });
  // Seed the effective-dated price history with the opening price.
  await businessDb.expensePriceEntry.create({
    data: {
      expenseId: created.id,
      amountMinor: input.amountMinor,
      currency: input.currency || "GBP",
      amountGbpPence: input.amountGbpPence,
      effectiveFrom: start ?? new Date(),
      effectiveTo: null,
    },
  });
  return created.id;
}

/**
 * Edit an expense. Scalar fields are updated directly. A change to the amount is
 * treated as a CORRECTION to the current price (the open price entry is synced in
 * place) — a genuine effective-dated price change goes through recordPriceChange.
 */
export async function updateExpense(id: string, input: ExpenseInput): Promise<void> {
  await businessDb.expense.update({
    where: { id },
    data: {
      name: input.name,
      description: input.description ?? null,
      categoryId: input.categoryId || null,
      supplierId: input.supplierId || null,
      costType: input.costType,
      frequency: input.frequency,
      amountMinor: input.amountMinor,
      currency: input.currency || "GBP",
      amountGbpPence: input.amountGbpPence,
      fxRate: input.fxRate ?? null,
      vatTreatment: input.vatTreatment,
      amountIncludesVat: input.amountIncludesVat,
      source: input.source,
      basis: input.basis,
      startDate: parseDate(input.startDate),
      cancellationDate: parseDate(input.cancellationDate),
      nextDueDate: parseDate(input.nextDueDate),
      scalesWithVolume: input.scalesWithVolume,
      notes: input.notes ?? null,
    },
  });
  // Keep the open price entry in step with the corrected current amount.
  const open = await businessDb.expensePriceEntry.findFirst({
    where: { expenseId: id, effectiveTo: null },
    orderBy: { effectiveFrom: "desc" },
  });
  if (open) {
    await businessDb.expensePriceEntry.update({
      where: { id: open.id },
      data: {
        amountMinor: input.amountMinor,
        currency: input.currency || "GBP",
        amountGbpPence: input.amountGbpPence,
      },
    });
  }
}

export async function setExpenseArchived(id: string, archived: boolean): Promise<void> {
  await businessDb.expense.update({
    where: { id },
    data: { status: archived ? "archived" : "active" },
  });
}

export type PriceChangeInput = {
  amountMinor: number;
  currency: string;
  amountGbpPence: number;
  fxRate?: number | null;
  effectiveFrom: string;
  note?: string | null;
};

/** Record an effective-dated price change: close the current entry, open a new one. */
export async function recordPriceChange(expenseId: string, input: PriceChangeInput): Promise<void> {
  const from = parseDate(input.effectiveFrom) ?? new Date();
  const open = await businessDb.expensePriceEntry.findFirst({
    where: { expenseId, effectiveTo: null },
    orderBy: { effectiveFrom: "desc" },
  });
  if (open) {
    await businessDb.expensePriceEntry.update({
      where: { id: open.id },
      data: { effectiveTo: from },
    });
  }
  await businessDb.expensePriceEntry.create({
    data: {
      expenseId,
      amountMinor: input.amountMinor,
      currency: input.currency || "GBP",
      amountGbpPence: input.amountGbpPence,
      effectiveFrom: from,
      effectiveTo: null,
      note: input.note ?? null,
    },
  });
  await businessDb.expense.update({
    where: { id: expenseId },
    data: {
      amountMinor: input.amountMinor,
      currency: input.currency || "GBP",
      amountGbpPence: input.amountGbpPence,
      fxRate: input.fxRate ?? null,
    },
  });
}

export type PaymentInput = {
  paidOn: string;
  amountMinor: number;
  currency: string;
  amountGbpPence: number;
  basis: ExpenseBasis;
  note?: string | null;
};

export async function logPayment(expenseId: string, input: PaymentInput): Promise<string> {
  const row = await businessDb.expensePayment.create({
    data: {
      expenseId,
      paidOn: parseDate(input.paidOn) ?? new Date(),
      amountMinor: input.amountMinor,
      currency: input.currency || "GBP",
      amountGbpPence: input.amountGbpPence,
      basis: input.basis,
      source: "manual",
      note: input.note ?? null,
    },
  });
  return row.id;
}

export async function removePayment(id: string): Promise<void> {
  await businessDb.expensePayment.delete({ where: { id } });
}

// ─── Categories & suppliers ───────────────────────────────────────────────────

export async function createCategory(input: {
  name: string;
  color?: string | null;
  sortOrder?: number;
}): Promise<string> {
  const row = await businessDb.expenseCategory.create({
    data: { name: input.name, color: input.color ?? null, sortOrder: input.sortOrder ?? 0 },
  });
  return row.id;
}
export async function updateCategory(
  id: string,
  input: { name?: string; color?: string | null; sortOrder?: number },
): Promise<void> {
  await businessDb.expenseCategory.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
}
export async function setCategoryArchived(id: string, archived: boolean): Promise<void> {
  await businessDb.expenseCategory.update({ where: { id }, data: { archived } });
}

export async function createSupplier(input: {
  name: string;
  website?: string | null;
  accountRef?: string | null;
  notes?: string | null;
}): Promise<string> {
  const row = await businessDb.expenseSupplier.create({
    data: {
      name: input.name,
      website: input.website ?? null,
      accountRef: input.accountRef ?? null,
      notes: input.notes ?? null,
    },
  });
  return row.id;
}
export async function updateSupplier(
  id: string,
  input: { name?: string; website?: string | null; accountRef?: string | null; notes?: string | null },
): Promise<void> {
  await businessDb.expenseSupplier.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.website !== undefined ? { website: input.website } : {}),
      ...(input.accountRef !== undefined ? { accountRef: input.accountRef } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}
export async function removeSupplier(id: string): Promise<void> {
  // onDelete: SetNull keeps the expenses; they simply lose their supplier link.
  await businessDb.expenseSupplier.delete({ where: { id } });
}

// ─── Budgets ──────────────────────────────────────────────────────────────────

export type BudgetInput = {
  month: string; // yyyy-mm or ISO
  categoryId?: string | null; // null = overall
  amountPence: number;
  note?: string | null;
};

export async function setBudget(input: BudgetInput): Promise<string> {
  const month = monthFromInput(input.month);
  const categoryId = input.categoryId || null;
  // Manual upsert (the compound unique includes a nullable categoryId).
  const existing = await businessDb.expenseBudget.findFirst({ where: { month, categoryId } });
  if (existing) {
    await businessDb.expenseBudget.update({
      where: { id: existing.id },
      data: { amountPence: input.amountPence, note: input.note ?? null },
    });
    return existing.id;
  }
  const row = await businessDb.expenseBudget.create({
    data: { month, categoryId, amountPence: input.amountPence, note: input.note ?? null },
  });
  return row.id;
}

export async function removeBudget(id: string): Promise<void> {
  await businessDb.expenseBudget.delete({ where: { id } });
}

// ─── Documents (metadata only — real upload is an outstanding integration) ────

export async function addDocument(
  expenseId: string,
  input: { filename: string; storagePath: string; sizeBytes?: number | null },
): Promise<string> {
  const row = await businessDb.expenseDocument.create({
    data: {
      expenseId,
      filename: input.filename,
      storagePath: input.storagePath,
      sizeBytes: input.sizeBytes ?? null,
    },
  });
  return row.id;
}
export async function removeDocument(id: string): Promise<void> {
  await businessDb.expenseDocument.delete({ where: { id } });
}

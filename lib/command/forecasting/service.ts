// ─── Financial Forecasting — scenario CRUD + baseline assembly ───────────────
// Server-only. Persists forecast scenarios on businessDb and assembles the
// inputs the pure engine (lib/command/forecasting/engine) needs: the committed
// expenditure baseline from the Costs workspace (never re-derived here) and the
// scenario's per-month assumptions. Outputs are computed on demand and shaped
// into a fully-serializable ForecastView so client components never import the
// engine (which transitively pulls server-only pricing/prisma code).
//
// No double-counting, by construction:
//   • committed costs come ONLY from the Costs baseline (monthlySeries)
//   • scenario cost fields are ADDITIONS layered on top (engine sums them)
//   • revenue comes ONLY from scenario assumptions (no live pipeline added)

import { Prisma } from "@prisma/client";
import { businessDb } from "@/lib/command/business-db";
import {
  computeForecast,
  emptyAssumptions,
  type MonthlyAssumptions,
  type ScenarioInput,
  type ForecastResult,
} from "@/lib/command/forecasting/engine";
import {
  monthlySeries,
  monthStart,
  type ExpenseWithHistory,
} from "@/lib/command/costs/monthly-spend";
import { resolveMetric, monthPeriod } from "@/lib/command/metrics/registry";

// ─── Public types (serializable; client imports these as `import type`) ──────

export type ForecastKind = "conservative" | "expected" | "optimistic" | "custom";
export const FORECAST_KINDS: ForecastKind[] = ["conservative", "expected", "optimistic", "custom"];
export const HORIZON_OPTIONS = [12, 24, 36] as const;

export type ScenarioPayload = {
  name: string;
  description: string | null;
  kind: ForecastKind;
  startMonthIso: string; // any ISO date; normalised to first-of-month UTC
  horizonMonths: number;
  openingCashPence: number;
  assumptions: MonthlyAssumptions[];
};

export type ScenarioRecord = {
  id: string;
  name: string;
  description: string | null;
  kind: ForecastKind;
  startMonthIso: string;
  horizonMonths: number;
  openingCashPence: number;
  assumptions: MonthlyAssumptions[];
  archived: boolean;
  updatedAtIso: string;
};

export type MonthView = {
  monthIndex: number;
  label: string;
  feeRevenuePence: number;
  subscriptionRevenuePence: number;
  perSaleRevenuePence: number;
  totalRevenuePence: number;
  committedCostsPence: number;
  scenarioCostsPence: number;
  totalCostsPence: number;
  operatingProfitPence: number;
  marginPct: number | null;
  financingInPence: number;
  netCashFlowPence: number;
  cashBalancePence: number;
};

export type ForecastView = {
  horizonMonths: number;
  months: MonthView[];
  annualRevenuePence: number;
  annualCostsPence: number;
  annualProfitPence: number;
  totalRevenuePence: number;
  totalCostsPence: number;
  totalProfitPence: number;
  breakEvenMonthIndex: number | null;
  breakEvenLabel: string | null;
  cashBreakEvenMonthIndex: number | null;
  cashBreakEvenLabel: string | null;
  lowestCashPence: number;
  lowestCashMonthIndex: number;
  lowestCashLabel: string;
  endingCashPence: number;
  // Transparency figures (the no-double-count note + hiring impact)
  committedTotalPence: number;
  scenarioCostTotalPence: number;
  hiringCostPence: number; // salaries + employer costs across the horizon
};

export type SeedActuals = {
  monthLabel: string;
  exchanges: number | null;
  progressionBusinesses: number | null;
  avgExchangeFeePence: number | null;
  bankedRevenuePence: number | null;
  concentrationPct: number | null;
};

// ─── Assumption normalisation ────────────────────────────────────────────────

const ASSUMPTION_KEYS: (keyof MonthlyAssumptions)[] = [
  "salesAgreed",
  "exchanges",
  "fallThroughRate",
  "avgExchangeFeePence",
  "progressionBusinesses",
  "progressorSeats",
  "perSaleCharges",
  "churnRate",
  "marketingSpendPence",
  "infraSpendPence",
  "salariesPence",
  "employerCostsPence",
  "otherOpexPence",
  "oneOffPence",
  "financingInPence",
];

function coerceAssumption(raw: unknown): MonthlyAssumptions {
  const out = emptyAssumptions();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  for (const k of ASSUMPTION_KEYS) {
    const v = r[k as string];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

/** Validate + pad a stored assumptions array to exactly `horizon` entries. */
export function normalizeAssumptions(raw: unknown, horizon: number): MonthlyAssumptions[] {
  const n = Math.max(1, Math.min(Math.round(horizon) || 1, 600));
  const arr = Array.isArray(raw) ? raw : [];
  const out: MonthlyAssumptions[] = [];
  for (let i = 0; i < n; i++) {
    // Shorter than horizon → repeat the last captured month (fill-forward).
    const src = arr[i] ?? arr[arr.length - 1];
    out.push(coerceAssumption(src));
  }
  return out;
}

export function clampHorizon(h: number): number {
  const allowed = HORIZON_OPTIONS as readonly number[];
  return allowed.includes(Math.round(h)) ? Math.round(h) : 24;
}

// ─── Labels ──────────────────────────────────────────────────────────────────

function monthLabel(d: Date): string {
  return d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
}
function monthStartFromIso(iso: string): Date {
  const d = new Date(iso);
  return monthStart(Number.isNaN(d.getTime()) ? new Date() : d);
}

// ─── Record mapping ──────────────────────────────────────────────────────────

function toRecord(row: {
  id: string;
  name: string;
  description: string | null;
  kind: string;
  startMonth: Date;
  horizonMonths: number;
  openingCashPence: number;
  assumptions: Prisma.JsonValue;
  archived: boolean;
  updatedAt: Date;
}): ScenarioRecord {
  const horizon = row.horizonMonths;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    kind: (FORECAST_KINDS.includes(row.kind as ForecastKind) ? row.kind : "custom") as ForecastKind,
    startMonthIso: row.startMonth.toISOString(),
    horizonMonths: horizon,
    openingCashPence: row.openingCashPence,
    assumptions: normalizeAssumptions(row.assumptions, horizon),
    archived: row.archived,
    updatedAtIso: row.updatedAt.toISOString(),
  };
}

// ─── Committed baseline (Costs workspace → forecasting) ──────────────────────

export async function loadCommittedBaseline(startMonth: Date, horizonMonths: number): Promise<number[]> {
  const expenses = (await businessDb.expense.findMany({
    where: { status: "active" },
    include: { prices: true, payments: true },
  })) as unknown as ExpenseWithHistory[];
  return monthlySeries(expenses, monthStart(startMonth), horizonMonths).map((p) => p.pence);
}

// ─── View assembly (engine → serializable ForecastView) ──────────────────────

function toForecastView(
  result: ForecastResult,
  assumptions: MonthlyAssumptions[],
  horizonMonths: number,
): ForecastView {
  const months: MonthView[] = result.months.map((m) => ({
    monthIndex: m.monthIndex,
    label: monthLabel(m.month),
    feeRevenuePence: m.feeRevenuePence,
    subscriptionRevenuePence: m.subscriptionRevenuePence,
    perSaleRevenuePence: m.perSaleRevenuePence,
    totalRevenuePence: m.totalRevenuePence,
    committedCostsPence: m.committedCostsPence,
    scenarioCostsPence: m.scenarioCostsPence,
    totalCostsPence: m.totalCostsPence,
    operatingProfitPence: m.operatingProfitPence,
    marginPct: m.marginPct,
    financingInPence: m.financingInPence,
    netCashFlowPence: m.netCashFlowPence,
    cashBalancePence: m.cashBalancePence,
  }));

  const labelAt = (i: number | null): string | null =>
    i == null ? null : months[i]?.label ?? null;

  const hiringCostPence = result.months.reduce((s, m) => {
    const a = assumptions[Math.min(m.monthIndex, assumptions.length - 1)] ?? emptyAssumptions();
    return s + a.salariesPence + a.employerCostsPence;
  }, 0);

  const committedTotalPence = months.reduce((s, m) => s + m.committedCostsPence, 0);
  const scenarioCostTotalPence = months.reduce((s, m) => s + m.scenarioCostsPence, 0);

  return {
    horizonMonths,
    months,
    annualRevenuePence: result.annualRevenuePence,
    annualCostsPence: result.annualCostsPence,
    annualProfitPence: result.annualProfitPence,
    totalRevenuePence: result.totalRevenuePence,
    totalCostsPence: result.totalCostsPence,
    totalProfitPence: result.totalProfitPence,
    breakEvenMonthIndex: result.breakEvenMonthIndex,
    breakEvenLabel: labelAt(result.breakEvenMonthIndex),
    cashBreakEvenMonthIndex: result.cashBreakEvenMonthIndex,
    cashBreakEvenLabel: labelAt(result.cashBreakEvenMonthIndex),
    lowestCashPence: result.lowestCashPence,
    lowestCashMonthIndex: result.lowestCashMonthIndex,
    lowestCashLabel: months[result.lowestCashMonthIndex]?.label ?? months[0]?.label ?? "—",
    endingCashPence: result.endingCashPence,
    committedTotalPence,
    scenarioCostTotalPence,
    hiringCostPence,
  };
}

/** Compute a full forecast view for an arbitrary (possibly unsaved) scenario. */
export async function assembleForecastView(input: {
  startMonth: Date;
  horizonMonths: number;
  openingCashPence: number;
  assumptions: MonthlyAssumptions[];
}): Promise<ForecastView> {
  const horizon = clampHorizon(input.horizonMonths);
  const assumptions = normalizeAssumptions(input.assumptions, horizon);
  const committed = await loadCommittedBaseline(input.startMonth, horizon);
  const scenario: ScenarioInput = {
    startMonth: monthStart(input.startMonth),
    horizonMonths: horizon,
    openingCashPence: Math.round(input.openingCashPence) || 0,
    months: assumptions,
  };
  const result = computeForecast(scenario, { committedCostsByMonthPence: committed });
  return toForecastView(result, assumptions, horizon);
}

/** Convenience wrapper over the serialized payload shape used by the action. */
export async function forecastViewFromPayload(p: {
  startMonthIso: string;
  horizonMonths: number;
  openingCashPence: number;
  assumptions: MonthlyAssumptions[];
}): Promise<ForecastView> {
  return assembleForecastView({
    startMonth: monthStartFromIso(p.startMonthIso),
    horizonMonths: p.horizonMonths,
    openingCashPence: p.openingCashPence,
    assumptions: p.assumptions,
  });
}

// ─── Seed from live actuals (clearly actual, never forecast) ──────────────────

export async function seedActuals(): Promise<SeedActuals> {
  const period = monthPeriod();
  const [exchanges, businesses, banked, concentration] = await Promise.all([
    resolveMetric("exchanges", period),
    resolveMetric("active_businesses", period),
    resolveMetric("revenue_banked", period),
    resolveMetric("customer_concentration", period),
  ]);
  const avgExchangeFeePence =
    exchanges != null && exchanges > 0 && banked != null ? Math.round(banked / exchanges) : null;
  return {
    monthLabel: monthLabel(monthStart(period.start)),
    exchanges,
    progressionBusinesses: businesses,
    avgExchangeFeePence,
    bankedRevenuePence: banked,
    concentrationPct: concentration,
  };
}

// ─── Scenario CRUD ────────────────────────────────────────────────────────────

export async function listScenarios(includeArchived = true): Promise<ScenarioRecord[]> {
  const rows = await businessDb.forecastScenario.findMany({
    where: includeArchived ? {} : { archived: false },
    orderBy: [{ archived: "asc" }, { updatedAt: "desc" }],
  });
  return rows.map(toRecord);
}

export async function getScenario(id: string): Promise<ScenarioRecord | null> {
  const row = await businessDb.forecastScenario.findUnique({ where: { id } });
  return row ? toRecord(row) : null;
}

function sanitizePayload(p: ScenarioPayload): {
  name: string;
  description: string | null;
  kind: ForecastKind;
  startMonth: Date;
  horizonMonths: number;
  openingCashPence: number;
  assumptions: MonthlyAssumptions[];
} {
  const horizonMonths = clampHorizon(p.horizonMonths);
  return {
    name: (p.name ?? "").trim().slice(0, 120) || "Untitled scenario",
    description: p.description?.trim() ? p.description.trim().slice(0, 500) : null,
    kind: FORECAST_KINDS.includes(p.kind) ? p.kind : "custom",
    startMonth: monthStartFromIso(p.startMonthIso),
    horizonMonths,
    openingCashPence: Math.round(p.openingCashPence) || 0,
    assumptions: normalizeAssumptions(p.assumptions, horizonMonths),
  };
}

export async function createScenario(p: ScenarioPayload): Promise<string> {
  const d = sanitizePayload(p);
  const row = await businessDb.forecastScenario.create({
    data: {
      name: d.name,
      description: d.description,
      kind: d.kind,
      startMonth: d.startMonth,
      horizonMonths: d.horizonMonths,
      openingCashPence: d.openingCashPence,
      assumptions: d.assumptions as unknown as Prisma.InputJsonValue,
      archived: false,
    },
  });
  return row.id;
}

export async function updateScenario(id: string, p: ScenarioPayload): Promise<void> {
  const d = sanitizePayload(p);
  await businessDb.forecastScenario.update({
    where: { id },
    data: {
      name: d.name,
      description: d.description,
      kind: d.kind,
      startMonth: d.startMonth,
      horizonMonths: d.horizonMonths,
      openingCashPence: d.openingCashPence,
      assumptions: d.assumptions as unknown as Prisma.InputJsonValue,
    },
  });
}

export async function duplicateScenario(id: string): Promise<string | null> {
  const existing = await getScenario(id);
  if (!existing) return null;
  return createScenario({
    name: `${existing.name} (copy)`,
    description: existing.description,
    kind: existing.kind,
    startMonthIso: existing.startMonthIso,
    horizonMonths: existing.horizonMonths,
    openingCashPence: existing.openingCashPence,
    assumptions: existing.assumptions,
  });
}

export async function setScenarioArchived(id: string, archived: boolean): Promise<void> {
  await businessDb.forecastScenario.update({ where: { id }, data: { archived } });
}

/** A sensible blank scenario payload for the "new scenario" default. */
export function blankScenarioPayload(startMonth: Date = new Date()): ScenarioPayload {
  const horizonMonths = 24;
  return {
    name: "New scenario",
    description: null,
    kind: "expected",
    startMonthIso: monthStart(startMonth).toISOString(),
    horizonMonths,
    openingCashPence: 0,
    assumptions: normalizeAssumptions([], horizonMonths),
  };
}

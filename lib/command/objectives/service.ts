// ─── Objectives & KPIs service (business-ops) ────────────────────────────────
// Server-only. All reads/writes go through `businessDb` (the isolated business-
// ops Prisma client) EXCEPT the live metric values, which come from the shared
// metric registry (lib/command/metrics) resolving against the live platform DB.
//
// The registry is the single source of truth for AUTO objectives: an objective
// with progressMode="auto" + a metricKey takes its current value from
// resolveMetric(metricKey, monthPeriod()). MANUAL objectives are measured by
// hand (recordProgress). Either way every measurement is appended to
// ObjectiveProgress — history is preserved, never overwritten — and the latest
// value is cached on Objective.currentValue with a freshly-derived status.

import type {
  Objective,
  ObjectiveProgress,
  ObjectiveInitiativeLink,
} from "@prisma/client";
import { businessDb } from "@/lib/command/business-db";
import {
  listMetrics,
  getMetric,
  resolveMetric,
  monthPeriod,
  formatMetricValue,
  type UnitKind,
  type MetricAvailability,
  type MetricCategory,
} from "@/lib/command/metrics/registry";

// ─── Enum string unions (match prisma/schema.prisma) ─────────────────────────
export type ObjectiveCategory =
  | "revenue"
  | "growth"
  | "product"
  | "operations"
  | "financial"
  | "marketing"
  | "retention"
  | "infrastructure"
  | "other";
export type ObjectiveDirection = "increase" | "decrease";
export type ObjectiveProgressMode = "auto" | "manual";
export type ObjectivePriority = "low" | "medium" | "high" | "critical";
export type ObjectiveStatus =
  | "not_started"
  | "on_track"
  | "at_risk"
  | "behind"
  | "completed";
export type MeasureSource = "manual" | "auto";

export const OBJECTIVE_CATEGORIES: ObjectiveCategory[] = [
  "revenue",
  "growth",
  "product",
  "operations",
  "financial",
  "marketing",
  "retention",
  "infrastructure",
  "other",
];
export const OBJECTIVE_PRIORITIES: ObjectivePriority[] = [
  "low",
  "medium",
  "high",
  "critical",
];

// ─── Serializable shapes passed to client components ─────────────────────────
// (Prisma Decimals become plain numbers; Dates become ISO strings; the metric
//  registry's non-serializable `resolve` fn is stripped.)

export type MetricOption = {
  key: string;
  label: string;
  unit: string;
  unitKind: UnitKind;
  category: MetricCategory;
  description: string;
  availability: MetricAvailability;
  betterWhenHigher: boolean;
};

export type InitiativeOption = { id: string; title: string };

export type ProgressPoint = {
  id: string;
  at: string; // ISO
  value: number;
  note: string | null;
  source: MeasureSource;
};

export type ObjectiveView = {
  id: string;
  name: string;
  description: string | null;
  category: ObjectiveCategory;
  priority: ObjectivePriority;
  startDate: string; // ISO
  targetDate: string; // ISO
  baseline: number;
  target: number;
  current: number;
  unit: string;
  unitKind: UnitKind;
  direction: ObjectiveDirection;
  progressMode: ObjectiveProgressMode;
  metricKey: string | null;
  metricLabel: string | null;
  metricAvailability: MetricAvailability | null;
  status: ObjectiveStatus; // derived (kept in sync on every write)
  notes: string | null;
  archived: boolean;
  progressFraction: number; // 0..1
  elapsedFraction: number; // 0..1
  progressPct: number; // 0..100 rounded
  baselineFormatted: string;
  currentFormatted: string;
  targetFormatted: string;
  remaining: number;
  paceNeeded: string | null;
  overdue: boolean;
  history: ProgressPoint[];
  initiativeIds: string[];
};

export type ObjectivesDashboard = {
  total: number;
  notStarted: number;
  onTrack: number;
  atRisk: number;
  behind: number;
  completed: number;
  avgProgressPct: number; // across non-archived, non-completed
};

export type ObjectiveInput = {
  name: string;
  description?: string | null;
  category: ObjectiveCategory;
  startDate: Date;
  targetDate: Date;
  baselineValue: number;
  targetValue: number;
  unit: string;
  unitKind: string;
  direction: ObjectiveDirection;
  progressMode: ObjectiveProgressMode;
  metricKey?: string | null;
  priority: ObjectivePriority;
  notes?: string | null;
  initiativeIds?: string[];
};

const MONTH_MS = 1000 * 60 * 60 * 24 * 30.4375;

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

// ─── Pure helpers (exported for the dashboard + tests) ───────────────────────

/**
 * Progress as a 0..1 fraction of the baseline→target journey, respecting
 * direction. For `decrease`, a lower current value means MORE progress.
 * Handles target===baseline (→ 1 if already met, else 0).
 */
export function computeProgressFraction(
  baseline: number,
  current: number,
  target: number,
  direction: ObjectiveDirection,
): number {
  if (direction === "decrease") {
    const denom = baseline - target;
    if (denom === 0) return current <= target ? 1 : 0;
    return clamp01((baseline - current) / denom);
  }
  const denom = target - baseline;
  if (denom === 0) return current >= target ? 1 : 0;
  return clamp01((current - baseline) / denom);
}

/** Elapsed share of the start→target window, clamped 0..1. */
export function elapsedFraction(
  startDate: Date,
  targetDate: Date,
  now: Date,
): number {
  const span = targetDate.getTime() - startDate.getTime();
  if (span <= 0) return 1;
  return clamp01((now.getTime() - startDate.getTime()) / span);
}

/**
 * Derive a status by comparing how far through time we are against how far
 * through the target we are. Not started before the window opens with no
 * progress; completed once progress hits 100%; otherwise on_track / at_risk /
 * behind by how far progress trails elapsed time.
 */
export function deriveStatus(
  objective: { startDate: Date; targetDate: Date },
  progressFraction: number,
  now: Date,
): ObjectiveStatus {
  if (progressFraction >= 1) return "completed";
  const start = objective.startDate.getTime();
  if (now.getTime() < start) {
    return progressFraction > 0 ? "on_track" : "not_started";
  }
  const elapsed = elapsedFraction(objective.startDate, objective.targetDate, now);
  if (progressFraction <= 0 && elapsed < 0.02) return "not_started";
  const gap = progressFraction - elapsed; // positive = ahead of schedule
  if (gap >= -0.05) return "on_track";
  if (gap >= -0.2) return "at_risk";
  return "behind";
}

function paceNeeded(
  current: number,
  target: number,
  direction: ObjectiveDirection,
  unit: string,
  unitKind: UnitKind,
  targetDate: Date,
  now: Date,
): { remaining: number; label: string | null; overdue: boolean } {
  const remaining =
    direction === "decrease" ? current - target : target - current;
  if (remaining <= 0) return { remaining: 0, label: null, overdue: false };
  const monthsLeft = (targetDate.getTime() - now.getTime()) / MONTH_MS;
  const unitSuffix = unitKind === "number" && unit ? ` ${unit}` : "";
  if (monthsLeft <= 0.1) {
    return {
      remaining,
      label: `${formatMetricValue(remaining, unitKind)}${unitSuffix} still to go`,
      overdue: true,
    };
  }
  const perMonth = remaining / monthsLeft;
  return {
    remaining,
    label: `${formatMetricValue(perMonth, unitKind)}${unitSuffix} / month to hit target`,
    overdue: false,
  };
}

// ─── View builder ────────────────────────────────────────────────────────────

type ObjectiveRow = Objective & {
  progress: ObjectiveProgress[];
  initiatives: ObjectiveInitiativeLink[];
};

function buildView(obj: ObjectiveRow, now: Date): ObjectiveView {
  const baseline = Number(obj.baselineValue);
  const target = Number(obj.targetValue);
  const current = Number(obj.currentValue);
  const direction = obj.direction as ObjectiveDirection;
  const unitKind = (obj.unitKind || "number") as UnitKind;
  const frac = computeProgressFraction(baseline, current, target, direction);
  const elapsed = elapsedFraction(obj.startDate, obj.targetDate, now);
  const status = deriveStatus(
    { startDate: obj.startDate, targetDate: obj.targetDate },
    frac,
    now,
  );
  const metric = obj.metricKey ? getMetric(obj.metricKey) : undefined;
  const pace = paceNeeded(
    current,
    target,
    direction,
    obj.unit,
    unitKind,
    obj.targetDate,
    now,
  );

  return {
    id: obj.id,
    name: obj.name,
    description: obj.description,
    category: obj.category as ObjectiveCategory,
    priority: obj.priority as ObjectivePriority,
    startDate: obj.startDate.toISOString(),
    targetDate: obj.targetDate.toISOString(),
    baseline,
    target,
    current,
    unit: obj.unit,
    unitKind,
    direction,
    progressMode: obj.progressMode as ObjectiveProgressMode,
    metricKey: obj.metricKey,
    metricLabel: metric?.label ?? null,
    metricAvailability: metric?.availability ?? null,
    status,
    notes: obj.notes,
    archived: obj.archived,
    progressFraction: frac,
    elapsedFraction: elapsed,
    progressPct: Math.round(frac * 100),
    baselineFormatted: formatMetricValue(baseline, unitKind),
    currentFormatted: formatMetricValue(current, unitKind),
    targetFormatted: formatMetricValue(target, unitKind),
    remaining: pace.remaining,
    paceNeeded: pace.label,
    overdue: pace.overdue,
    history: obj.progress.map((p) => ({
      id: p.id,
      at: p.recordedAt.toISOString(),
      value: Number(p.value),
      note: p.note,
      source: p.source as MeasureSource,
    })),
    initiativeIds: obj.initiatives.map((l) => l.initiativeId),
  };
}

// ─── Reads ────────────────────────────────────────────────────────────────────

export async function listObjectiveViews(
  opts: { includeArchived?: boolean } = {},
): Promise<ObjectiveView[]> {
  const rows = (await businessDb.objective.findMany({
    where: opts.includeArchived ? undefined : { archived: false },
    include: {
      progress: { orderBy: { recordedAt: "asc" } },
      initiatives: true,
    },
    orderBy: [{ priority: "desc" }, { targetDate: "asc" }],
  })) as ObjectiveRow[];
  const now = new Date();
  return rows.map((r) => buildView(r, now));
}

export function buildDashboard(views: ObjectiveView[]): ObjectivesDashboard {
  const active = views.filter((v) => !v.archived);
  const counts = {
    total: active.length,
    notStarted: 0,
    onTrack: 0,
    atRisk: 0,
    behind: 0,
    completed: 0,
  };
  for (const v of active) {
    if (v.status === "not_started") counts.notStarted++;
    else if (v.status === "on_track") counts.onTrack++;
    else if (v.status === "at_risk") counts.atRisk++;
    else if (v.status === "behind") counts.behind++;
    else if (v.status === "completed") counts.completed++;
  }
  const inFlight = active.filter((v) => v.status !== "completed");
  const avgProgressPct =
    inFlight.length === 0
      ? 0
      : Math.round(
          inFlight.reduce((s, v) => s + v.progressFraction, 0) /
            inFlight.length *
            100,
        );
  return { ...counts, avgProgressPct };
}

export function listMetricOptions(): MetricOption[] {
  return listMetrics().map((m) => ({
    key: m.key,
    label: m.label,
    unit: m.unit,
    unitKind: m.unitKind,
    category: m.category,
    description: m.description,
    availability: m.availability,
    betterWhenHigher: m.betterWhenHigher,
  }));
}

export async function listInitiativeOptions(): Promise<InitiativeOption[]> {
  const rows = await businessDb.roadmapInitiative.findMany({
    where: { archived: false },
    select: { id: true, title: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((r) => ({ id: r.id, title: r.title }));
}

/** Resolve a metric's value for the current month (for seeding a baseline). */
export async function resolveMetricNow(key: string): Promise<number | null> {
  return resolveMetric(key, monthPeriod());
}

// ─── Writes ────────────────────────────────────────────────────────────────────

async function syncInitiatives(
  objectiveId: string,
  initiativeIds: string[],
): Promise<void> {
  await businessDb.objectiveInitiativeLink.deleteMany({ where: { objectiveId } });
  if (initiativeIds.length) {
    await businessDb.objectiveInitiativeLink.createMany({
      data: initiativeIds.map((initiativeId) => ({ objectiveId, initiativeId })),
      skipDuplicates: true,
    });
  }
}

export async function createObjective(input: ObjectiveInput): Promise<string> {
  const isAuto = input.progressMode === "auto";
  const metricKey = isAuto ? input.metricKey ?? null : null;
  // Current starts at the baseline; the first real measurement is captured as
  // history below so the objective always has a starting data point.
  const current = input.baselineValue;
  const frac = computeProgressFraction(
    input.baselineValue,
    current,
    input.targetValue,
    input.direction,
  );
  const status = deriveStatus(
    { startDate: input.startDate, targetDate: input.targetDate },
    frac,
    new Date(),
  );

  const obj = await businessDb.objective.create({
    data: {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      category: input.category,
      startDate: input.startDate,
      targetDate: input.targetDate,
      baselineValue: input.baselineValue,
      targetValue: input.targetValue,
      currentValue: current,
      unit: input.unit,
      unitKind: input.unitKind,
      direction: input.direction,
      progressMode: input.progressMode,
      metricKey,
      priority: input.priority,
      status,
      notes: input.notes?.trim() || null,
    },
  });

  await businessDb.objectiveProgress.create({
    data: {
      objectiveId: obj.id,
      value: current,
      note: "Baseline",
      source: isAuto ? "auto" : "manual",
    },
  });

  if (input.initiativeIds) await syncInitiatives(obj.id, input.initiativeIds);
  return obj.id;
}

export async function updateObjective(
  id: string,
  input: ObjectiveInput,
): Promise<string> {
  const existing = await businessDb.objective.findUnique({ where: { id } });
  if (!existing) throw new Error("Objective not found");

  const isAuto = input.progressMode === "auto";
  const current = Number(existing.currentValue);
  const frac = computeProgressFraction(
    input.baselineValue,
    current,
    input.targetValue,
    input.direction,
  );
  const status = deriveStatus(
    { startDate: input.startDate, targetDate: input.targetDate },
    frac,
    new Date(),
  );

  await businessDb.objective.update({
    where: { id },
    data: {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      category: input.category,
      startDate: input.startDate,
      targetDate: input.targetDate,
      baselineValue: input.baselineValue,
      targetValue: input.targetValue,
      unit: input.unit,
      unitKind: input.unitKind,
      direction: input.direction,
      progressMode: input.progressMode,
      metricKey: isAuto ? input.metricKey ?? null : null,
      priority: input.priority,
      status,
      notes: input.notes?.trim() || null,
    },
  });

  if (input.initiativeIds) await syncInitiatives(id, input.initiativeIds);
  return id;
}

/**
 * Append a measurement to history AND cache it as the objective's current
 * value, re-deriving status. Never overwrites past measurements.
 */
export async function recordProgress(input: {
  objectiveId: string;
  value: number;
  note?: string | null;
  source: MeasureSource;
}): Promise<string> {
  const obj = await businessDb.objective.findUnique({
    where: { id: input.objectiveId },
  });
  if (!obj) throw new Error("Objective not found");

  await businessDb.objectiveProgress.create({
    data: {
      objectiveId: obj.id,
      value: input.value,
      note: input.note?.trim() || null,
      source: input.source,
    },
  });

  const frac = computeProgressFraction(
    Number(obj.baselineValue),
    input.value,
    Number(obj.targetValue),
    obj.direction as ObjectiveDirection,
  );
  const status = deriveStatus(
    { startDate: obj.startDate, targetDate: obj.targetDate },
    frac,
    new Date(),
  );
  await businessDb.objective.update({
    where: { id: obj.id },
    data: { currentValue: input.value, status },
  });
  return obj.id;
}

/** Resolve the objective's metric for the current month and record it. */
export async function refreshFromMetric(objectiveId: string): Promise<number> {
  const obj = await businessDb.objective.findUnique({ where: { id: objectiveId } });
  if (!obj) throw new Error("Objective not found");
  if (obj.progressMode !== "auto" || !obj.metricKey) {
    throw new Error("Only auto objectives with a metric can refresh.");
  }
  const value = await resolveMetric(obj.metricKey, monthPeriod());
  if (value === null) {
    throw new Error("That metric has no value for the current month yet.");
  }
  await recordProgress({
    objectiveId,
    value,
    note: "Refreshed from live metric",
    source: "auto",
  });
  return value;
}

export async function setArchived(id: string, archived: boolean): Promise<string> {
  await businessDb.objective.update({ where: { id }, data: { archived } });
  return id;
}

export async function removeObjective(id: string): Promise<void> {
  // Cascades to ObjectiveProgress + ObjectiveInitiativeLink (onDelete: Cascade).
  await businessDb.objective.delete({ where: { id } });
}

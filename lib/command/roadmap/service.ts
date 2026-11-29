// ─── Business Roadmap service ─────────────────────────────────────────────────
// Initiative CRUD + subtasks + dependencies + progress, all on businessDb (the
// isolated business-ops database, same client Costs/Objectives/Forecasting use).
//
// Progress has two modes:
//   • data-driven — metricKey + metricBaseline + metricTarget set: progress is
//     (current − baseline) / (target − baseline) clamped 0..1, where `current`
//     is resolveMetric(metricKey, monthPeriod()). This reuses the shared metric
//     registry so "revenue" / "exchanges" mean exactly what they mean everywhere
//     else in the Command Centre.
//   • qualitative — otherwise: the manual progressPct (0..100).
//
// Everything returned here is plain JS (Dates + numbers, never Prisma Decimal)
// so the server page can serialise it for client components without surprises.

import { businessDb } from "@/lib/command/business-db";
import {
  getMetric,
  resolveMetric,
  monthPeriod,
  formatMetricValue,
  listMetrics,
  type UnitKind,
} from "@/lib/command/metrics/registry";
import { Prisma } from "@prisma/client";
import type { RoadmapCategory, RoadmapPriority, RoadmapStatus } from "@prisma/client";

// ─── Input types (service layer — Dates already parsed) ───────────────────────
export type InitiativeInput = {
  title: string;
  description?: string | null;
  category: RoadmapCategory;
  priority: RoadmapPriority;
  status: RoadmapStatus;
  startDate?: Date | null;
  targetDate?: Date | null;
  progressPct?: number;
  metricKey?: string | null;
  metricBaseline?: number | null;
  metricTarget?: number | null;
  successCriteria?: string | null;
  notes?: string | null;
  linkedCommandHref?: string | null;
};

const INITIATIVE_INCLUDE = {
  subtasks: { orderBy: [{ sortOrder: "asc" }, { title: "asc" }] },
  dependsOn: { include: { dependsOn: true } }, // prerequisites (+ their initiative)
  objectives: { include: { objective: { select: { id: true, name: true } } } },
} satisfies Prisma.RoadmapInitiativeInclude;

// ─── Enriched domain shape (plain JS, computed progress + blocked state) ──────
export type EnrichedSubtask = {
  id: string;
  title: string;
  done: boolean;
  isMilestone: boolean;
  dueDate: Date | null;
  sortOrder: number;
};

export type EnrichedDependency = {
  id: string;
  dependsOnId: string;
  title: string;
  status: RoadmapStatus;
  satisfied: boolean;
};

export type EnrichedObjectiveLink = { id: string; objectiveId: string; name: string };

export type EnrichedProgress = {
  pct: number; // 0..100
  isDataDriven: boolean;
  currentValue: number | null;
  currentLabel: string;
  baselineLabel: string;
  targetLabel: string;
};

export type EnrichedInitiative = {
  id: string;
  title: string;
  description: string | null;
  category: RoadmapCategory;
  priority: RoadmapPriority;
  status: RoadmapStatus;
  startDate: Date | null;
  targetDate: Date | null;
  progressPct: number;
  metricKey: string | null;
  metricLabel: string | null;
  metricBaseline: number | null;
  metricTarget: number | null;
  successCriteria: string | null;
  notes: string | null;
  linkedCommandHref: string | null;
  sortOrder: number;
  subtasks: EnrichedSubtask[];
  dependsOn: EnrichedDependency[];
  objectives: EnrichedObjectiveLink[];
  progress: EnrichedProgress;
  isBlocked: boolean;
  blockedByTitles: string[];
  overdue: boolean;
};

export type RoadmapHealth = {
  totalActive: number;
  inProgress: number;
  blocked: number;
  overdue: number;
  dueThisMonth: number;
  completionPct: number;
  byStatus: Record<RoadmapStatus, number>;
  overdueList: Array<{ id: string; title: string; targetDate: Date | null; status: RoadmapStatus }>;
  upcomingList: Array<{ id: string; title: string; targetDate: Date | null; status: RoadmapStatus }>;
  blockedList: Array<{ id: string; title: string; blockedByTitles: string[] }>;
};

const DONE_LIKE: ReadonlyArray<RoadmapStatus> = ["done", "cancelled"];

function num(x: unknown): number | null {
  if (x === null || x === undefined) return null;
  const n = Number(x);
  return Number.isNaN(n) ? null : n;
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────
export async function listInitiativesRaw(includeArchived = false) {
  return businessDb.roadmapInitiative.findMany({
    where: includeArchived ? {} : { archived: false },
    include: INITIATIVE_INCLUDE,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export async function getInitiativeRaw(id: string) {
  return businessDb.roadmapInitiative.findUnique({
    where: { id },
    include: INITIATIVE_INCLUDE,
  });
}

export async function createInitiative(input: InitiativeInput): Promise<string> {
  const last = await businessDb.roadmapInitiative.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const created = await businessDb.roadmapInitiative.create({
    data: {
      title: input.title.trim(),
      description: input.description?.trim() || null,
      category: input.category,
      priority: input.priority,
      status: input.status,
      startDate: input.startDate ?? null,
      targetDate: input.targetDate ?? null,
      progressPct: clampPct(input.progressPct ?? 0),
      metricKey: input.metricKey || null,
      metricBaseline: input.metricBaseline ?? null,
      metricTarget: input.metricTarget ?? null,
      successCriteria: input.successCriteria?.trim() || null,
      notes: input.notes?.trim() || null,
      linkedCommandHref: input.linkedCommandHref?.trim() || null,
      sortOrder: (last?.sortOrder ?? 0) + 1,
    },
    select: { id: true },
  });
  return created.id;
}

export async function updateInitiative(id: string, input: InitiativeInput): Promise<void> {
  await businessDb.roadmapInitiative.update({
    where: { id },
    data: {
      title: input.title.trim(),
      description: input.description?.trim() || null,
      category: input.category,
      priority: input.priority,
      status: input.status,
      startDate: input.startDate ?? null,
      targetDate: input.targetDate ?? null,
      progressPct: clampPct(input.progressPct ?? 0),
      metricKey: input.metricKey || null,
      metricBaseline: input.metricBaseline ?? null,
      metricTarget: input.metricTarget ?? null,
      successCriteria: input.successCriteria?.trim() || null,
      notes: input.notes?.trim() || null,
      linkedCommandHref: input.linkedCommandHref?.trim() || null,
    },
  });
}

export async function setInitiativeArchived(id: string, archived: boolean): Promise<void> {
  await businessDb.roadmapInitiative.update({ where: { id }, data: { archived } });
}

// ─── Subtasks & milestones ────────────────────────────────────────────────────
export async function addSubtask(
  initiativeId: string,
  title: string,
  isMilestone: boolean,
  dueDate: Date | null,
): Promise<string> {
  const last = await businessDb.roadmapSubtask.findFirst({
    where: { initiativeId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const row = await businessDb.roadmapSubtask.create({
    data: {
      initiativeId,
      title: title.trim(),
      isMilestone,
      dueDate: dueDate ?? null,
      sortOrder: (last?.sortOrder ?? 0) + 1,
    },
    select: { id: true },
  });
  return row.id;
}

export async function updateSubtask(
  id: string,
  patch: { title?: string; done?: boolean; isMilestone?: boolean; dueDate?: Date | null },
): Promise<void> {
  await businessDb.roadmapSubtask.update({
    where: { id },
    data: {
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.done !== undefined ? { done: patch.done } : {}),
      ...(patch.isMilestone !== undefined ? { isMilestone: patch.isMilestone } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
    },
  });
}

export async function removeSubtask(id: string): Promise<void> {
  await businessDb.roadmapSubtask.delete({ where: { id } });
}

// ─── Dependencies ─────────────────────────────────────────────────────────────
export async function addDependency(initiativeId: string, dependsOnId: string): Promise<string> {
  if (initiativeId === dependsOnId) throw new Error("An initiative can't depend on itself.");
  // Guard against a direct two-way cycle (A→B while B→A already exists).
  const reverse = await businessDb.roadmapDependency.findUnique({
    where: { initiativeId_dependsOnId: { initiativeId: dependsOnId, dependsOnId: initiativeId } },
  });
  if (reverse) throw new Error("That would create a circular dependency.");
  const row = await businessDb.roadmapDependency.upsert({
    where: { initiativeId_dependsOnId: { initiativeId, dependsOnId } },
    create: { initiativeId, dependsOnId },
    update: {},
    select: { id: true },
  });
  return row.id;
}

export async function removeDependency(id: string): Promise<void> {
  await businessDb.roadmapDependency.delete({ where: { id } });
}

// ─── Objective links (optional convenience; objectives UI lives elsewhere) ────
export async function linkObjective(initiativeId: string, objectiveId: string): Promise<string> {
  const row = await businessDb.objectiveInitiativeLink.upsert({
    where: { objectiveId_initiativeId: { objectiveId, initiativeId } },
    create: { objectiveId, initiativeId },
    update: {},
    select: { id: true },
  });
  return row.id;
}

export async function unlinkObjective(id: string): Promise<void> {
  await businessDb.objectiveInitiativeLink.delete({ where: { id } });
}

export async function listObjectiveOptions(): Promise<Array<{ id: string; name: string }>> {
  return businessDb.objective.findMany({
    where: { archived: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

// ─── Progress computation ─────────────────────────────────────────────────────
function clampPct(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function computeProgress(
  init: { progressPct: number; metricKey: string | null; metricBaseline: number | null; metricTarget: number | null },
  currentValue: number | null,
): EnrichedProgress {
  const isDataDriven = !!(init.metricKey && init.metricBaseline !== null && init.metricTarget !== null);
  const def = init.metricKey ? getMetric(init.metricKey) : undefined;
  const unitKind: UnitKind = (def?.unitKind ?? "number") as UnitKind;

  const baselineLabel = isDataDriven ? formatMetricValue(init.metricBaseline, unitKind) : "—";
  const targetLabel = isDataDriven ? formatMetricValue(init.metricTarget, unitKind) : "—";
  const currentLabel = isDataDriven ? formatMetricValue(currentValue, unitKind) : "—";

  if (isDataDriven && currentValue !== null) {
    const base = init.metricBaseline as number;
    const target = init.metricTarget as number;
    const denom = target - base;
    const raw = denom === 0 ? (currentValue >= target ? 1 : 0) : (currentValue - base) / denom;
    return {
      pct: clampPct(Math.max(0, Math.min(1, raw)) * 100),
      isDataDriven: true,
      currentValue,
      currentLabel,
      baselineLabel,
      targetLabel,
    };
  }
  // Qualitative, or data-driven but the metric couldn't resolve this period.
  return {
    pct: clampPct(init.progressPct),
    isDataDriven,
    currentValue,
    currentLabel,
    baselineLabel,
    targetLabel,
  };
}

// ─── The single load the page uses: enrich + health in one pass ───────────────
export async function buildRoadmap(
  now: Date = new Date(),
): Promise<{ initiatives: EnrichedInitiative[]; health: RoadmapHealth }> {
  const raw = await listInitiativesRaw(false);

  // Resolve each distinct data-driven metric once for the current month.
  const keys = new Set<string>();
  for (const r of raw) {
    if (r.metricKey && r.metricBaseline !== null && r.metricTarget !== null) keys.add(r.metricKey);
  }
  const period = monthPeriod(now);
  const valueByKey = new Map<string, number | null>();
  await Promise.all(
    [...keys].map(async (k) => {
      valueByKey.set(k, await resolveMetric(k, period));
    }),
  );

  const initiatives: EnrichedInitiative[] = raw.map((r) => {
    const metricBaseline = num(r.metricBaseline);
    const metricTarget = num(r.metricTarget);
    const currentValue = r.metricKey ? valueByKey.get(r.metricKey) ?? null : null;
    const progress = computeProgress(
      { progressPct: r.progressPct, metricKey: r.metricKey, metricBaseline, metricTarget },
      currentValue,
    );

    const deps: EnrichedDependency[] = r.dependsOn.map((d) => ({
      id: d.id,
      dependsOnId: d.dependsOnId,
      title: d.dependsOn.title,
      status: d.dependsOn.status,
      satisfied: DONE_LIKE.includes(d.dependsOn.status),
    }));
    const blockedByTitles = deps.filter((d) => !d.satisfied).map((d) => d.title);
    const isBlocked = r.status === "blocked" || blockedByTitles.length > 0;
    const overdue =
      !!r.targetDate && r.targetDate.getTime() < now.getTime() && !DONE_LIKE.includes(r.status);

    return {
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      priority: r.priority,
      status: r.status,
      startDate: r.startDate,
      targetDate: r.targetDate,
      progressPct: r.progressPct,
      metricKey: r.metricKey,
      metricLabel: r.metricKey ? getMetric(r.metricKey)?.label ?? r.metricKey : null,
      metricBaseline,
      metricTarget,
      successCriteria: r.successCriteria,
      notes: r.notes,
      linkedCommandHref: r.linkedCommandHref,
      sortOrder: r.sortOrder,
      subtasks: r.subtasks.map((s) => ({
        id: s.id,
        title: s.title,
        done: s.done,
        isMilestone: s.isMilestone,
        dueDate: s.dueDate,
        sortOrder: s.sortOrder,
      })),
      dependsOn: deps,
      objectives: r.objectives.map((o) => ({ id: o.id, objectiveId: o.objectiveId, name: o.objective.name })),
      progress,
      isBlocked,
      blockedByTitles,
      overdue,
    };
  });

  const health = computeHealth(initiatives, now);
  return { initiatives, health };
}

function computeHealth(initiatives: EnrichedInitiative[], now: Date): RoadmapHealth {
  const byStatus: Record<RoadmapStatus, number> = {
    planned: 0,
    in_progress: 0,
    blocked: 0,
    done: 0,
    cancelled: 0,
  };
  for (const i of initiatives) byStatus[i.status] += 1;

  // "Active" = not done, not cancelled (archived is already filtered out).
  const active = initiatives.filter((i) => !DONE_LIKE.includes(i.status));
  const inProgress = initiatives.filter((i) => i.status === "in_progress").length;
  const blocked = active.filter((i) => i.isBlocked).length;

  const overdueList = active
    .filter((i) => i.overdue)
    .sort((a, b) => (a.targetDate?.getTime() ?? 0) - (b.targetDate?.getTime() ?? 0));

  const in30 = now.getTime() + 30 * 86400_000;
  const upcomingList = active
    .filter(
      (i) =>
        i.targetDate &&
        i.targetDate.getTime() >= now.getTime() &&
        i.targetDate.getTime() <= in30,
    )
    .sort((a, b) => (a.targetDate?.getTime() ?? 0) - (b.targetDate?.getTime() ?? 0));

  const blockedList = active
    .filter((i) => i.isBlocked)
    .map((i) => ({ id: i.id, title: i.title, blockedByTitles: i.blockedByTitles }));

  const completionPct =
    active.length === 0
      ? 0
      : Math.round(active.reduce((s, i) => s + i.progress.pct, 0) / active.length);

  return {
    totalActive: active.length,
    inProgress,
    blocked,
    overdue: overdueList.length,
    dueThisMonth: upcomingList.length,
    completionPct,
    byStatus,
    overdueList: overdueList.map((i) => ({ id: i.id, title: i.title, targetDate: i.targetDate, status: i.status })),
    upcomingList: upcomingList.map((i) => ({ id: i.id, title: i.title, targetDate: i.targetDate, status: i.status })),
    blockedList,
  };
}

// Metric picker options for the editor (data-driven progress source list).
export function metricOptions(): Array<{
  key: string;
  label: string;
  unit: string;
  unitKind: string;
  availability: string;
}> {
  return listMetrics().map((m) => ({
    key: m.key,
    label: m.label,
    unit: m.unit,
    unitKind: m.unitKind,
    availability: m.availability,
  }));
}

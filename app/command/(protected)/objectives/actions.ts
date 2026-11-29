"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import {
  createObjective,
  updateObjective,
  recordProgress,
  refreshFromMetric,
  setArchived,
  removeObjective,
  resolveMetricNow,
  type ObjectiveInput,
  type ObjectiveCategory,
  type ObjectiveDirection,
  type ObjectiveProgressMode,
  type ObjectivePriority,
} from "@/lib/command/objectives/service";

type Ok = { ok: true; id?: string; value?: number | null };
type Err = { ok: false; error: string };
type Result = Ok | Err;

async function gate(): Promise<
  { ok: true; adminId: string } | { ok: false; error: string }
> {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) {
    return { ok: false, error: "Not authorised." };
  }
  return { ok: true, adminId: session.user.id ?? "unknown" };
}

// ─── Form payload → typed ObjectiveInput ─────────────────────────────────────

export type ObjectiveFormData = {
  name: string;
  description?: string | null;
  category: ObjectiveCategory;
  startDate: string; // yyyy-mm-dd
  targetDate: string; // yyyy-mm-dd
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

function toInput(data: ObjectiveFormData): ObjectiveInput | null {
  if (!data.name?.trim()) return null;
  const start = new Date(data.startDate);
  const target = new Date(data.targetDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(target.getTime())) return null;
  if (!Number.isFinite(data.baselineValue) || !Number.isFinite(data.targetValue)) {
    return null;
  }
  return {
    name: data.name,
    description: data.description ?? null,
    category: data.category,
    startDate: start,
    targetDate: target,
    baselineValue: data.baselineValue,
    targetValue: data.targetValue,
    unit: data.unit ?? "",
    unitKind: data.unitKind || "number",
    direction: data.direction,
    progressMode: data.progressMode,
    metricKey: data.progressMode === "auto" ? data.metricKey ?? null : null,
    priority: data.priority,
    notes: data.notes ?? null,
    initiativeIds: data.initiativeIds ?? [],
  };
}

export async function saveObjectiveAction(
  id: string | null,
  data: ObjectiveFormData,
): Promise<Result> {
  const g = await gate();
  if (!g.ok) return g;
  const input = toInput(data);
  if (!input) return { ok: false, error: "Please complete the required fields." };
  if (input.progressMode === "auto" && !input.metricKey) {
    return { ok: false, error: "Pick a metric for an auto-tracked objective." };
  }
  try {
    const savedId = id ? await updateObjective(id, input) : await createObjective(input);
    await recordAdminActionSafe({
      adminUserId: g.adminId,
      action: "command.objective.save",
      targetType: "objective",
      targetId: savedId,
      afterValue: {
        name: input.name,
        category: input.category,
        progressMode: input.progressMode,
        metricKey: input.metricKey,
        targetValue: input.targetValue,
      },
    });
    return { ok: true, id: savedId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed." };
  }
}

export async function recordProgressAction(
  objectiveId: string,
  value: number,
  note: string | null,
): Promise<Result> {
  const g = await gate();
  if (!g.ok) return g;
  if (!Number.isFinite(value)) return { ok: false, error: "Enter a valid number." };
  try {
    await recordProgress({ objectiveId, value, note, source: "manual" });
    await recordAdminActionSafe({
      adminUserId: g.adminId,
      action: "command.objective.progress",
      targetType: "objective",
      targetId: objectiveId,
      afterValue: { value, note, source: "manual" },
    });
    return { ok: true, id: objectiveId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not record progress." };
  }
}

export async function refreshFromMetricAction(objectiveId: string): Promise<Result> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    const value = await refreshFromMetric(objectiveId);
    await recordAdminActionSafe({
      adminUserId: g.adminId,
      action: "command.objective.progress",
      targetType: "objective",
      targetId: objectiveId,
      afterValue: { value, source: "auto" },
    });
    return { ok: true, id: objectiveId, value };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Refresh failed." };
  }
}

export async function setArchivedAction(
  objectiveId: string,
  archived: boolean,
): Promise<Result> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await setArchived(objectiveId, archived);
    await recordAdminActionSafe({
      adminUserId: g.adminId,
      action: "command.objective.save",
      targetType: "objective",
      targetId: objectiveId,
      afterValue: { archived },
    });
    return { ok: true, id: objectiveId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Update failed." };
  }
}

export async function removeObjectiveAction(objectiveId: string): Promise<Result> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await removeObjective(objectiveId);
    await recordAdminActionSafe({
      adminUserId: g.adminId,
      action: "command.objective.remove",
      targetType: "objective",
      targetId: objectiveId,
      afterValue: { removed: true },
    });
    return { ok: true, id: objectiveId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not remove." };
  }
}

export async function resolveMetricNowAction(
  key: string,
): Promise<{ ok: true; value: number | null } | Err> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    const value = await resolveMetricNow(key);
    return { ok: true, value };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not resolve." };
  }
}

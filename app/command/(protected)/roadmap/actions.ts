"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import {
  createInitiative,
  updateInitiative,
  setInitiativeArchived,
  addSubtask,
  updateSubtask,
  removeSubtask,
  addDependency,
  removeDependency,
  linkObjective,
  unlinkObjective,
  type InitiativeInput,
} from "@/lib/command/roadmap/service";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  type Category,
  type Priority,
  type Status,
} from "@/components/command/roadmap/shared";

export type ActionResult = { ok: true; id: string } | { ok: false; error: string };

async function gate(): Promise<
  | { ok: true; userId: string }
  | { ok: false; error: string }
> {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) {
    return { ok: false, error: "Not authorised." };
  }
  return { ok: true, userId: session.user.id ?? "unknown" };
}

function parseDate(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// ─── Initiative save (create or update) ───────────────────────────────────────
export type SaveInitiativeInput = {
  id?: string;
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  status: string;
  startDate?: string | null;
  targetDate?: string | null;
  progressPct?: number;
  metricKey?: string | null;
  metricBaseline?: number | null;
  metricTarget?: number | null;
  successCriteria?: string | null;
  notes?: string | null;
  linkedCommandHref?: string | null;
};

export async function saveInitiative(input: SaveInitiativeInput): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;

  const title = (input.title ?? "").trim();
  if (!title) return { ok: false, error: "A title is required." };
  if (!(CATEGORIES as readonly string[]).includes(input.category))
    return { ok: false, error: "Unknown category." };
  if (!(PRIORITIES as readonly string[]).includes(input.priority))
    return { ok: false, error: "Unknown priority." };
  if (!(STATUSES as readonly string[]).includes(input.status))
    return { ok: false, error: "Unknown status." };

  const payload: InitiativeInput = {
    title,
    description: input.description ?? null,
    category: input.category as Category,
    priority: input.priority as Priority,
    status: input.status as Status,
    startDate: parseDate(input.startDate),
    targetDate: parseDate(input.targetDate),
    progressPct: typeof input.progressPct === "number" ? input.progressPct : 0,
    metricKey: input.metricKey || null,
    metricBaseline:
      typeof input.metricBaseline === "number" && !Number.isNaN(input.metricBaseline)
        ? input.metricBaseline
        : null,
    metricTarget:
      typeof input.metricTarget === "number" && !Number.isNaN(input.metricTarget)
        ? input.metricTarget
        : null,
    successCriteria: input.successCriteria ?? null,
    notes: input.notes ?? null,
    linkedCommandHref: input.linkedCommandHref ?? null,
  };

  try {
    const id = input.id
      ? (await updateInitiative(input.id, payload), input.id)
      : await createInitiative(payload);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.roadmap.save",
      targetType: "roadmap_initiative",
      targetId: id,
      afterValue: { ...payload, id },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed." };
  }
}

export async function archiveInitiativeAction(id: string, archived: boolean): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await setInitiativeArchived(id, archived);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.roadmap.archive",
      targetType: "roadmap_initiative",
      targetId: id,
      afterValue: { archived },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

// ─── Subtasks & milestones ────────────────────────────────────────────────────
export async function addSubtaskAction(
  initiativeId: string,
  title: string,
  isMilestone: boolean,
  dueDate: string | null,
): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  const t = (title ?? "").trim();
  if (!t) return { ok: false, error: "A title is required." };
  try {
    const id = await addSubtask(initiativeId, t, !!isMilestone, parseDate(dueDate));
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.roadmap.save",
      targetType: "roadmap_subtask",
      targetId: id,
      afterValue: { initiativeId, title: t, isMilestone, dueDate },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

export async function updateSubtaskAction(
  id: string,
  patch: { title?: string; done?: boolean; isMilestone?: boolean; dueDate?: string | null },
): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await updateSubtask(id, {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.done !== undefined ? { done: patch.done } : {}),
      ...(patch.isMilestone !== undefined ? { isMilestone: patch.isMilestone } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: parseDate(patch.dueDate) } : {}),
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

export async function removeSubtaskAction(id: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await removeSubtask(id);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

// ─── Dependencies ─────────────────────────────────────────────────────────────
export async function addDependencyAction(
  initiativeId: string,
  dependsOnId: string,
): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    const id = await addDependency(initiativeId, dependsOnId);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.roadmap.save",
      targetType: "roadmap_dependency",
      targetId: id,
      afterValue: { initiativeId, dependsOnId },
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

export async function removeDependencyAction(id: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await removeDependency(id);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

// ─── Objective links (optional convenience) ───────────────────────────────────
export async function linkObjectiveAction(
  initiativeId: string,
  objectiveId: string,
): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    const id = await linkObjective(initiativeId, objectiveId);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

export async function unlinkObjectiveAction(id: string): Promise<ActionResult> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    await unlinkObjective(id);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
}

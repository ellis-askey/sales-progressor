import "server-only";
import type { Prisma } from "@prisma/client";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { toUKDateStr } from "@/lib/utils";
import { restorationKey } from "./task-date-undo";
import { validateTaskDay } from "./task-change";

// MCP never has a view-as identity. Apply the same account and rollout
// switches as requireFutureGlassTaskSession, using the connected user.
export async function taskUndoAvailable(db: Prisma.TransactionClient, id: string) {
  const { FG_CORE_UNIVERSAL, HUB_FG_CUTOVER, EXPERIMENTAL_APPEARANCE_PREF_KEY, resolveAuthorizedUserIds } =
    await import("@/lib/agent/experimental-appearance");
  if (FG_CORE_UNIVERSAL) return true;
  if (!(await resolveAuthorizedUserIds()).has(id)) return false;
  if (HUB_FG_CUTOVER) return true;
  const me = await db.user.findUniqueOrThrow({ where: {id}, select: {agentPreferences: true} });
  return (me.agentPreferences as Record<string, unknown> | null)?.[EXPERIMENTAL_APPEARANCE_PREF_KEY] === true;
}

// Share the native undo rule. Keep the browser key private and bind this
// reference to the connection that made the last change.
function reference(grantId: string, userId: string, taskRef: string, version: string, day: string) {
  const key = restorationKey(taskRef, userId, version, day);
  return grantId && key ? hashPayload({ grantId, restoreDateKey: key }) : undefined;
}

type Update = { taskRef: string; version: string; dueDate?: string | null; restoreDateRef?: string;
  title?: string; notes?: string | null; progress?: string | null; status?: string };

export function checkTaskDate(task: Update, ready: boolean, grantId: string, userId: string) {
  const { restoreDateRef, taskRef, version, dueDate } = task;
  if (restoreDateRef === undefined) {
    if (dueDate) validateTaskDay(dueDate);
    return;
  }
  if (!ready || !dueDate || dueDate >= toUKDateStr(new Date()) ||
      task.title !== undefined || task.notes !== undefined || task.status !== undefined || task.progress !== undefined ||
      restoreDateRef !== reference(grantId, userId, taskRef, version, dueDate)) {
    throw new Error("Use the previous date from the most recent change.");
  }
}

export function taskUndo(ready: boolean, grantId: string, userId: string, task: Update, savedVersion: string, old: Date | null) {
  if (!ready || !old || task.dueDate === undefined) return {};
  const prior = toUKDateStr(old);
  if (prior === task.dueDate || prior >= toUKDateStr(new Date())) return {};
  const restoreDateRef = reference(grantId, userId, task.taskRef, savedVersion, prior);
  return restoreDateRef ? { previousDueDate: prior, restoreDateRef } : {};
}

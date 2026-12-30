import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere, scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { touchLastActivity } from "./activity";
import { manualTaskData } from "./manual-tasks";
import { checkTaskChange, validateTaskDay, type TaskChange } from "./task-change";

type Db = Prisma.TransactionClient;

// Restrict both file detail and summary counts. Requests follow the file while
// open. Once completed only the original author and recorded finisher see them.
export function linkedTaskWhere(scope: AccessScope, actor?: string): Prisma.ManualTaskWhereInput {
  if (scope.kind !== "agency" && scope.kind !== "assigned" && scope.kind !== "business") {
    throw new Error("Task unavailable");
  }
  const audience: Prisma.ManualTaskWhereInput = scope.kind === "agency"
    ? { agencyId: scope.agencyIds[0], isInternalSelfAssigned: false }
    : { OR: [{ isInternalSelfAssigned: true }, { isReview: true }, { isAgentRequest: true }] };
  return {
    isPossible: false, transaction: { is: scopeTransactionWhere(scope) },
    AND: [audience, { OR: [
      { isAgentRequest: false },
      ...(actor ? [
        { createdById: actor },
        { status: "done" as const, assignedToId: actor },
        { status: "open" as const, transaction: { assignedUserId: actor } },
      ] : []),
    ] }],
  };
}

export async function createLinkedTask(
  tx: Db, scope: AccessScope, actor: string,
  input: { saleId: string; title: string; kind: "task" | "reminder"; dueDate?: string },
) {
  if (scope.kind !== "agency" && scope.kind !== "assigned" && scope.kind !== "business") throw new Error("File unavailable");
  if (!input.title.trim()) throw new Error("Title required");
  if (input.kind === "reminder" && !input.dueDate) throw new Error("Choose a reminder date");
  if (input.dueDate !== undefined) validateTaskDay(input.dueDate);
  const file = await tx.propertyTransaction.findFirst({
    where: { ...scopeOwnershipWhere(scope, input.saleId), isDemo: false },
    select: { id: true, agencyId: true },
  });
  if (!file) throw new Error("File unavailable");
  const task = await tx.manualTask.create({
    data: manualTaskData({ agencyId: file.agencyId, createdById: actor, transactionId: file.id,
      title: input.title.trim(), dueDate: input.dueDate, isInternalSelfAssigned: scope.kind !== "agency" }),
    select: { id: true },
  });
  await touchLastActivity(file.id, tx);
  return task;
}

export async function updateLinkedTask(
  tx: Db, scope: AccessScope, actor: string, id: string, change: Omit<TaskChange, "progressorNote">,
) {
  const where = { id, ...linkedTaskWhere(scope, actor) };
  const task = await tx.manualTask.findFirst({
    where, select: {
      createdById: true, assignedToId: true, isReview: true, isAgentRequest: true,
      status: true, updatedAt: true, transaction: { select: {
        id: true, assignedUserId: true, progressionBusinessId: true, agencyId: true, serviceType: true,
      } },
    },
  });
  const file = task?.transaction;
  if (!task || !file) throw new Error("Task unavailable");
  const follows = task.isAgentRequest && task.status === "open";
  const recipient = follows ? file.assignedUserId : task.assignedToId;
  // For an unresolved request keep routing changes in the app. Never treat a
  // missing recipient as permission to complete a request.
  if (task.isAgentRequest && (!recipient || recipient === task.createdById)) throw new Error("Review the request in the app");
  if (follows && recipient === actor && file.serviceType !== "outsourced") throw new Error("Review the request in the app");
  const { changing } = checkTaskChange({
    ...task, createdBy: { id: task.createdById }, assignedTo: recipient ? { id: recipient } : null,
  }, actor, change);
  if (change.dueDate != null) validateTaskDay(change.dueDate);

  const next = change.assignedToId === actor ? null : change.assignedToId;
  if (next) {
    const person = await tx.user.findFirst({
      where: { id: next, deactivatedAt: null, isDemo: false },
      select: { role: true, agencyId: true, progressionBusinessId: true, canViewAllFiles: true, progressionBusinessRole: true },
    });
    const eligible = person && (scope.kind === "agency"
      ? person.agencyId === file.agencyId && !person.progressionBusinessId && ["director", "negotiator"].includes(person.role)
      : person.role === "sales_progressor" && person.progressionBusinessId === file.progressionBusinessId &&
        (file.assignedUserId === next || (person.progressionBusinessId && (person.canViewAllFiles || person.progressionBusinessRole === "owner"))));
    if (!eligible) throw new Error("Recipient changed. Review the assignment.");
  }
  const transition = change.status !== undefined && change.status !== task.status;
  const saved = await tx.manualTask.updateMany({
    where: { ...where, updatedAt: task.updatedAt, transactionId: file.id,
      ...(follows ? { AND: [where, { transaction: { assignedUserId: recipient } }] } : {}) },
    data: {
      title: change.title?.trim(), notes: change.notes,
      ...(transition ? { status: change.status, completedAt: change.status === "done" ? new Date() : null } : {}),
      ...(transition && task.isAgentRequest ? { assignedToId: change.status === "done" ? actor : null } : {}),
      ...(changing ? { assignedToId: next } : {}),
      ...(change.dueDate !== undefined ? { dueDate: change.dueDate ? new Date(change.dueDate) : null } : {}),
    },
  });
  if (saved.count !== 1) throw new Error("Task changed");
  await touchLastActivity(file.id, tx);
  const updated = await tx.manualTask.findFirstOrThrow({
    where: { id, transactionId: file.id },
    select: { id: true, transactionId: true, status: true, dueDate: true, updatedAt: true },
  });
  const alert = transition && actor !== task.createdById
    ? { userId: task.createdById, type: change.status === "done" ? "task_completed" : "task_reopened" }
    : changing && next !== task.assignedToId
      ? { userId: next ?? actor, type: next ? "task_assigned" : "task_returned" } : null;
  return { ...updated, alert };
}

// The restricted role has no Notification write privilege. Send only the
// in-app bell event after commit, once, and only for the unchanged revision.
export async function notifyTaskChange(scope: AccessScope, actorId: string, task: Awaited<ReturnType<typeof updateLinkedTask>>) {
  const { alert, transactionId, id, updatedAt } = task;
  if (!alert || !transactionId) return;
  const { prisma } = await import("@/lib/prisma");
  await prisma.$transaction(async db => {
    const current = await db.manualTask.findFirst({
      where: { ...linkedTaskWhere(scope, actorId), id, transactionId, updatedAt },
      select: { assignedToId: true, createdById: true },
    });
    if (!current) return;
    if (alert.type === "task_assigned" ? current.assignedToId !== alert.userId : current.createdById !== alert.userId) return;
    await db.notification.create({ data: {
      transactionId, type: alert.type, userId: alert.userId, createdAt: updatedAt,
      readAt: alert.type === "task_returned" ? updatedAt : null, payload: { taskId: id, actorId },
    } });
  });
}

export function taskError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /^(Choose |Task |File unavailable|Read only|Only the |Review the |Recipient changed|Title required|Reopen before |Cannot reassign|that person|that teammate)/.test(message)
    ? message : "The task could not be saved. Check the file and try again.";
}

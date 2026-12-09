"use server";

// Manual-task mutations (the /agent/to-do surface and the property-file To-Do
// tab). Moved off the old /api/manual-tasks route handlers so the mutation
// itself owns revalidation: a route handler cannot refresh the caller, and the
// old ones revalidated nothing, so the sidebar To-Do badge and the To-Do page
// header pills stayed stale until a hard reload (the reported bug). See
// docs/UI_STATE_SYNCHRONISATION_AUDIT.md, root cause RC1/RC2.
//
// Auth branching (internal self-assigned vs agent vs progressor) and the Law 7
// ownership guard are ported verbatim from the old routes — behaviour is
// unchanged; only the freshness of derived UI is fixed.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toUKDateStr } from "@/lib/utils";
import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { getAccessScope, scopeTransactionWhere } from "@/lib/security/access-scope";
import {
  listAllTasksForAgent,
  listProgressorInboxTasks,
  listInHouseInboxTasks,
  listInternalSelfAssignedTasks,
  createManualTask,
  updateManualTask,
  updateManualTaskAsProgressor,
  updateInternalManualTask,
  deleteManualTask,
  deleteInternalManualTask,
  type ManualTaskWithRelations,
} from "@/lib/services/manual-tasks";

function isInternalRole(role: string | undefined | null): boolean {
  return role === "sales_progressor" || role === "admin" || role === "superadmin";
}

// Revalidate the /agent LAYOUT, not just the page. The sidebar To-Do badge
// (todoDueCount) and the To-Do page header stat pills are computed in
// app/agent/layout.tsx, so a page-only revalidate leaves them stale. This
// mirrors updateBrandColor in app/actions/agent-preferences.ts.
function revalidateTodos() {
  revalidatePath("/agent", "layout");
}

export interface CreateManualTaskInput {
  title: string;
  notes?: string;
  transactionId?: string;
  assignedToId?: string;
  dueDate?: string;
  isAgentRequest?: boolean;
  isInternalSelfAssigned?: boolean;
  isReview?: boolean;
}

export async function createManualTaskAction(
  input: CreateManualTaskInput,
): Promise<ManualTaskWithRelations> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorised");

  const { title, notes, transactionId, assignedToId, dueDate, isAgentRequest, isInternalSelfAssigned, isReview } = input;

  if (!title?.trim()) throw new Error("Title is required");

  if (dueDate) {
    const dStr = toUKDateStr(new Date(dueDate));
    const todayStr = toUKDateStr(new Date());
    if (dStr < todayStr) throw new Error("Due date cannot be in the past");
  }

  // Internal self-assigned to-dos: SP/admin/superadmin only. agencyId is null
  // for the unlinked case; if a transaction is linked, the task's agencyId
  // mirrors the transaction's.
  //
  // Internal staff have no agency, so a plain to-do (no isInternalSelfAssigned
  // flag — e.g. from the empty state or the "My to-dos" tab) must ALSO route
  // here, otherwise it falls to the agent path below and errors on the missing
  // agency, so a new progressor / business owner's to-do silently fails to save
  // (critique #300).
  const routeInternal = isInternalSelfAssigned === true
    || (!session.user.agencyId && isInternalRole(session.user.role));
  if (routeInternal) {
    if (!isInternalRole(session.user.role)) {
      throw new Error("Forbidden: internal staff only");
    }
    let resolvedAgencyId: string | null = null;
    if (transactionId) {
      // The linked transaction MUST be in the caller's access scope — else a
      // crafted transactionId would plant an internal task on another tenant's
      // file (cross-tenant injection into their To-Do list). Mirrors the Law 7
      // guard on the agent path below.
      const owned = await prisma.propertyTransaction.findFirst({
        where: { id: transactionId, ...scopeTransactionWhere(getAccessScope(session)) },
        select: { agencyId: true },
      });
      if (!owned) throw new Error("Transaction not found");
      resolvedAgencyId = owned.agencyId;
    }
    const task = await createManualTask({
      agencyId: resolvedAgencyId,
      createdById: session.user.id,
      title: title.trim(),
      notes,
      transactionId,
      assignedToId,
      dueDate,
      isInternalSelfAssigned: true,
      isReview: isReview === true,
    });
    revalidateTodos();
    return task as ManualTaskWithRelations;
  }

  // Legacy agent path: requires agencyId (customer agency users).
  if (!session.user.agencyId) {
    throw new Error("Cannot create agent task without an agency");
  }

  // Guard (Law 7): a linked transaction must belong to the caller's agency.
  // Without this a crafted transactionId would attach another agency's file to
  // this to-do and leak its property address into the caller's list.
  if (transactionId) {
    const owned = await prisma.propertyTransaction.findFirst({
      where: { id: transactionId, agencyId: session.user.agencyId },
      select: { id: true },
    });
    if (!owned) throw new Error("Transaction not found");
  }

  const task = await createManualTask({
    agencyId: session.user.agencyId,
    createdById: session.user.id,
    title: title.trim(),
    notes,
    transactionId,
    assignedToId,
    dueDate,
    isAgentRequest: isAgentRequest === true,
    isReview: isReview === true,
  });
  revalidateTodos();
  return task as ManualTaskWithRelations;
}

export type UpdateManualTaskData = Partial<{
  title: string;
  notes: string | null;
  progressorNote: string | null;
  status: "open" | "done";
  assignedToId: string;
  dueDate: string | null;
}>;

export async function updateManualTaskAction(
  id: string,
  data: UpdateManualTaskData,
): Promise<ManualTaskWithRelations> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorised");

  // Internal self-assigned tasks branch: role-gated, agencyId-agnostic.
  const target = await prisma.manualTask.findUnique({
    where: { id },
    select: { isInternalSelfAssigned: true },
  });
  if (target?.isInternalSelfAssigned) {
    if (!isInternalRole(session.user.role)) {
      throw new Error("Forbidden");
    }
    const task = await updateInternalManualTask(id, getAccessScope(session), session.user.id, data);
    revalidateTodos();
    return task as ManualTaskWithRelations;
  }

  const task = session.user.role === "sales_progressor"
    ? await updateManualTaskAsProgressor(id, session.user.id, data)
    : await updateManualTask(id, session.user.agencyId, data);
  revalidateTodos();
  return task as ManualTaskWithRelations;
}

// ── Possible promises (WhatsApp scan, internal-only while founder-gated) ────
// Promote: give the possible a real due date and clear the flag — it becomes an
// ordinary internal to-do. Dismiss: delete it. Both reuse the internal-task
// guards (role gate + AccessScope binding, Law 7).

export async function promotePossiblePromiseAction(
  id: string,
  dueDate: string,
): Promise<ManualTaskWithRelations> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorised");
  if (!isInternalRole(session.user.role)) throw new Error("Forbidden");
  if (!dueDate) throw new Error("Pick a day for the to-do");
  const task = await updateInternalManualTask(id, getAccessScope(session), session.user.id, {
    isPossible: false,
    dueDate,
  });
  revalidateTodos();
  return task as ManualTaskWithRelations;
}

export async function dismissPossiblePromiseAction(id: string): Promise<void> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorised");
  if (!isInternalRole(session.user.role)) throw new Error("Forbidden");
  await deleteInternalManualTask(id, getAccessScope(session), session.user.id);
  revalidateTodos();
}

export async function deleteManualTaskAction(id: string): Promise<void> {
  const session = await getServerSession(authOptions);
  if (!session) throw new Error("Unauthorised");

  const target = await prisma.manualTask.findUnique({
    where: { id },
    select: { isInternalSelfAssigned: true },
  });
  if (target?.isInternalSelfAssigned) {
    if (!isInternalRole(session.user.role)) {
      throw new Error("Forbidden");
    }
    await deleteInternalManualTask(id, getAccessScope(session), session.user.id);
    revalidateTodos();
    return;
  }

  await deleteManualTask(id, session.user.agencyId);
  revalidateTodos();
}

async function requireFutureGlassTaskSession() {
  const session = await getServerSession(authOptions);
  if (!session || !(await getExperimentalAppearanceState(await requireSession())).enabled) {
    throw new Error("Unauthorised");
  }
  return session;
}

async function eligibleTaskAssignees(session: Awaited<ReturnType<typeof requireFutureGlassTaskSession>>, transactionId?: string | null) {
  const { id, role, progressionBusinessId } = session.user;
  const scope = getAccessScope(session);
  if (scope.kind === "demo") return [];
  const file = transactionId ? await prisma.propertyTransaction.findFirst({
    where: { AND: [scopeTransactionWhere(scope), { id: transactionId, isDemo: false }] },
    select: { agencyId: true, assignedUserId: true, progressionBusinessId: true, progressionBusiness: { select: { isTsp: true } } },
  }) : null;
  if (transactionId && !file) return [];

  // A linked internal task already follows file visibility in the workspace and
  // property file. Personal tasks keep their existing creator-only visibility.
  const sameBook = file && isInternalRole(role) && (progressionBusinessId
    ? file.progressionBusinessId === progressionBusinessId
    : file.progressionBusinessId === null || file.progressionBusiness?.isTsp === true);
  const agencyTeam = file && scope.kind === "agency" && file.agencyId === session.user.agencyId;
  return prisma.user.findMany({
    where: {
      isDemo: false,
      deactivatedAt: null,
      OR: [{ id }, ...(sameBook && file ? [{
        role: "sales_progressor" as const,
        progressionBusinessId: progressionBusinessId ?? null,
        OR: [
          ...(file.assignedUserId ? [{ id: file.assignedUserId }] : []),
          ...(progressionBusinessId ? [{ progressionBusinessRole: "owner" as const }, { canViewAllFiles: true }] : []),
        ],
      }] : []), ...(agencyTeam ? [{
        agencyId: session.user.agencyId,
        progressionBusinessId: null,
        role: { in: ["director" as const, "negotiator" as const] },
      }] : [])],
    },
    select: { id: true, name: true, image: true, role: true },
    orderBy: { name: "asc" },
  });
}

export async function listFutureGlassTaskAssignees(transactionId?: string | null) {
  return eligibleTaskAssignees(await requireFutureGlassTaskSession(), transactionId);
}

export async function createFutureGlassManualTaskAction(input: CreateManualTaskInput) {
  const session = await requireFutureGlassTaskSession();
  if (input.assignedToId) {
    const eligible = await eligibleTaskAssignees(session, input.transactionId);
    if (input.isAgentRequest || input.isReview || !eligible.some(person => person.id === input.assignedToId)) {
      throw new Error("Assignee is not eligible for this task");
    }
  }
  return createManualTaskAction({ ...input, isInternalSelfAssigned: isInternalRole(session.user.role) });
}

// The new editor checks its own read population before using the existing writer.
export async function updateFutureGlassManualTaskAction(id: string, data: UpdateManualTaskData) {
  const session = await requireFutureGlassTaskSession();
  const { agencyId, id: userId, role } = session.user;
  const scope = getAccessScope(session);
  const [own, inbox, team] = await Promise.all([
    agencyId ? listAllTasksForAgent(userId, agencyId) : [],
    role === "sales_progressor" ? listProgressorInboxTasks(userId, scope, true) :
      agencyId ? listInHouseInboxTasks(userId, agencyId, true) : [],
    isInternalRole(role) ? listInternalSelfAssignedTasks(scope, userId) : [],
  ]);
  const task = [...own, ...inbox, ...team].find(item => item.id === id && !item.isReview && !item.isPossible);
  if (!task) throw new Error("Task not found");
  if (task.transactionId) {
    const file = await prisma.propertyTransaction.findFirst({
      where: { AND: [{ id: task.transactionId }, scopeTransactionWhere(scope)] },
      select: { id: true },
    });
    if (!file) throw new Error("Task not found");
  }
  if (data.assignedToId !== undefined) {
    const eligible = await eligibleTaskAssignees(session, task.transactionId);
    if (task.isAgentRequest || task.createdBy.id !== userId || !eligible.some(person => person.id === data.assignedToId)) {
      throw new Error("Assignee is not eligible for this task");
    }
  }
  const ownText = task.createdBy.id === userId ? { title: data.title, notes: data.notes } : {};
  if (ownText.title !== undefined && !ownText.title.trim()) throw new Error("Title is required");
  return updateManualTaskAction(id, {
    ...ownText,
    assignedToId: data.assignedToId,
    status: data.status,
    dueDate: data.dueDate,
    progressorNote: data.progressorNote,
  });
}

import "server-only";
import type { Prisma } from "@prisma/client";
import { toUKDateStr } from "@/lib/utils";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import type { AccountPlan, PrivateTaskChange } from "@/lib/mcp/actions/account-requests";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { checkTaskChange, validateTaskDay } from "./task-change";
import { checkTaskDate, taskUndo, taskUndoAvailable } from "./mcp-task-date";
import { taskTimeline } from "./mcp-todo-workspace";
import { relations } from "./task-alerts";
import { withHandovers } from "./task-handover";
import { manualTaskData } from "./manual-tasks";

type Tx = Prisma.TransactionClient;
type Member = Membership & { id: string };

// The workspace has separate buckets for personal tasks, file assignments,
// requests, reviews and possible promises. Include only the author's own
// unlinked, unshared tasks. Keep the agency and internal cases distinct.
function personalWhere(me: Member): Prisma.ManualTaskWhereInput {
  if (me.agencyId ? (me.progressionBusinessId || !["director", "negotiator"].includes(me.role))
    : (!me.progressionBusinessId || me.role !== "sales_progressor" ||
        !["owner", "progressor"].includes(me.progressionBusinessRole ?? "") || !progressionBusinessesEnabled())) throw new Error();
  return {
    agencyId: me.agencyId, createdById: me.id, transactionId: null, isInternalSelfAssigned: !me.agencyId,
    OR: [{ assignedToId: null }, { assignedToId: me.id }],
    isAgentRequest: false, isReview: false, isPossible: false, sourceMessageId: null,
  };
}

const select = { id: true, title: true, notes: true, dueDate: true, status: true, completedAt: true,
  updatedAt: true, progressorNote: true } as const;
type Task = Prisma.ManualTaskGetPayload<{ select: typeof select }>;
const describe = (task: Task) => ({
  taskRef: task.id, title: task.title, notes: task.notes, dueDate: task.dueDate ? toUKDateStr(task.dueDate) : null,
  status: task.status, completedAt: task.completedAt?.toISOString() ?? null,
  progress: task.progressorNote, version: task.updatedAt.toISOString(),
});

export async function readPersonalTasks(db: Tx, me: Member,
  { offset = 0, taskRef, query }: { offset?: number; taskRef?: string; query?: string }) {
  const where = personalWhere(me);
  if (taskRef) {
    if (query) throw new Error();
    const row = await db.manualTask.findFirstOrThrow({ where: { ...where, id: taskRef }, include: relations });
    const enabled = await taskUndoAvailable(db, me.id);
    if (offset && !enabled) throw new Error();
    const [current] = enabled ? await withHandovers([row],db) : [];
    return { personalTask: describe(row), ...(current && { history: taskTimeline(current, offset) }) };
  }
  const rows = await db.manualTask.findMany({
    where: { ...where, ...(query ? { title: { contains: query, mode: "insensitive" as const } } : {}) },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }, { id: "asc" }],
    select: { id: true, title: true, dueDate: true, status: true, updatedAt: true },
    skip: offset, take: 26,
  });
  return {
    personalTasks: rows.slice(0, 25).map(row => ({
      taskRef: row.id, title: row.title, dueDate: row.dueDate ? toUKDateStr(row.dueDate) : null,
      status: row.status, version: row.updatedAt.toISOString(),
    })),
    nextOffset: rows.length > 25 ? offset + 25 : null,
  };
}

export async function personalTaskPlan(db: Tx, me: Member, change: PrivateTaskChange, grantId: string): Promise<AccountPlan> {
  const where = personalWhere(me);
  const task = change.task;
  const paths: [string, "layout"][] = [["/agent", "layout"]];
  if (task.type === "create") {
    if (task.dueDate) validateTaskDay(task.dueDate);
    const data = manualTaskData({ agencyId: me.agencyId, createdById: me.id, isInternalSelfAssigned: !me.agencyId,
      title: task.title, notes: task.notes, dueDate: task.dueDate });
    return {
      heading: "Create a personal to-do", state: data,
      rows: [{ label: "To-do", value: task.title }, { label: "Due", value: task.dueDate ?? "Inbox, no date" },
        { label: "Responsible", value: "You, with no linked sale" }],
      body: task.notes, bodyLabel: "Notes",
      async apply() {
        const saved = await db.manualTask.create({ data, select });
        return { paths, personalTask: describe(saved) };
      },
    };
  }

  const old = await db.manualTask.findFirstOrThrow({ where: { ...where, id: task.taskRef }, select });
  if (old.updatedAt.toISOString() !== task.version) throw new Error();
  const ready = (task.dueDate !== undefined || task.restoreDateRef !== undefined) && await taskUndoAvailable(db, me.id);
  checkTaskDate(task, ready, grantId, me.id);
  const { title, notes, status, dueDate, progress } = task;
  checkTaskChange({ createdBy: { id: me.id }, assignedTo: null, status: old.status }, me.id,
    { title, notes, status, dueDate, progressorNote: progress });
  const changes: { label: string; value: string }[] = [];
  const changed = (label: string, was: string | null, now?: string | null) => {
    if (now === undefined || was === now) return;
    const field = label.toLowerCase();
    changes.push({ label: "Current " + field, value: was ?? "None" },
      { label: "New " + field, value: now ?? "Clear this field" });
  };
  changed("Title", old.title, title);
  changed("Notes", old.notes, notes);
  changed("Progress", old.progressorNote, progress);
  changed("Due date", old.dueDate ? toUKDateStr(old.dueDate) : null, dueDate);
  changed("Status", old.status, status);
  if (!changes.length) throw new Error();
  return {
    heading: task.restoreDateRef ? "Restore the previous overdue date" : "Change your personal to-do", state: old,
    rows: [{ label: "To-do", value: old.title }, { label: "Last saved", value: task.version }, ...changes],
    async apply() {
      const at = new Date();
      const saved = await db.manualTask.updateMany({
        where: { ...where, id: old.id, updatedAt: old.updatedAt, status: old.status },
        data: {
          title, notes, ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
          ...(status && status !== old.status ? { status, completedAt: status === "done" ? at : null } : {}),
          ...(progress !== undefined && progress !== old.progressorNote ?
            { progressorNote: progress, progressorNoteAt: progress ? at : null } : {}),
        },
      });
      if (saved.count !== 1) throw new Error();
      const current = await db.manualTask.findFirstOrThrow({ where: { ...where, id: old.id }, select });
      return { paths, personalTask: { ...describe(current), ...taskUndo(ready, grantId, me.id, task, current.updatedAt.toISOString(), old.dueDate) } };
    },
  };
}

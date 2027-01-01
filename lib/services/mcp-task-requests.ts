import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { toUKDateStr } from "@/lib/utils";
import { scopeFromIdentity, sessionForIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { handover, type Handover, type TeamNote, type AccountPlan } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { nudgeWindow } from "@/lib/task-handover";
import { currentSale, reviewSaleChange, reviewedState, type SaleDb, type SaleReview, type SaleClient } from "./mcp-reviewed-sale";
import { createManualTask, type ManualTaskWithRelations as Task } from "./manual-tasks";
import { linkedTaskWhere } from "./mcp-tasks";
import { touchLastActivity } from "./activity";
import { eligibleTaskAssignees, requestRecipients, resolveTaskRoutes } from "./task-routing";
import { checkTaskChange, validateTaskDay } from "./task-change";
import { relations, sendTaskNudge, taskAlert } from "./task-alerts";
import { taskTimeline } from "./mcp-todo-workspace";
import { withHandovers } from "./task-handover";
import { checkTaskDate, taskUndo, taskUndoAvailable } from "./mcp-task-date";

const schema = z.object({ saleRef: z.string().min(1), handover }).strict();
export type TaskReview = z.infer<typeof schema>;
type Viewer = { identity: McpIdentityRow; scope: AccessScope; saleId: string | null };

const refuse = () => new FileRefusal("Check the task, recipient and current permissions in TSP.");
const person = (p: Task["assignedTo"]) => p ? { ref: p.id, name: p.name } : null;
const version = (t: Task) => t.updatedAt!.toISOString();
function describe(t: Task, viewer: string, available: boolean) {
  const window = available && nudgeWindow(t, viewer, Date.now());
  return { taskRef: t.id, version: version(t), title: t.title, notes: t.notes, status: t.status, progress: t.progressorNote,
    dueDate: t.dueDate ? toUKDateStr(t.dueDate) : null, request: t.isAgentRequest, creator: person(t.createdBy),
    recipient: person(t.assignedTo), routingIssue: !!t.routingIssue, canNudge: !!window && window.ready,
    lastNudge: window && window.last ? new Date(window.last).toISOString() : null,
    nextNudge: window && !window.ready ? new Date(window.next).toISOString() : null };
}

function general(identity: McpIdentityRow): Viewer {
  const scope = scopeFromIdentity(identity);
  if (identity.role === "negotiator" && identity.fileOwners === undefined) throw refuse();
  scope.mcpFile = { id: identity.id, owners: identity.role === "negotiator" ? identity.fileOwners ?? null : null };
  return { identity, scope, saleId: null };
}

async function choices(db: SaleDb, viewer: Viewer) {
  return (await requestRecipients(sessionForIdentity(viewer.identity), viewer.saleId, db, viewer.scope))
    .map(p => ({ ref: p.id, name: p.name }));
}

// Never let knowing a task id bridge the personal and file permissions.
async function audience(db: SaleDb, { identity, scope, saleId }: Viewer): Promise<Prisma.ManualTaskWhereInput> {
  if (saleId) return { transactionId: saleId, ...linkedTaskWhere(scope, identity.id), isReview: false };
  const me = await db.user.findFirstOrThrow({ where: { id: identity.id, role: identity.role, agencyId: identity.agencyId,
    deactivatedAt: null, isDemo: false }, select: { isInHouseProgressor: true } });
  return {
    transactionId: null, isReview: false, isInternalSelfAssigned: false, isPossible: false,
    isAgentRequest: true, sourceMessageId: null,
    ...(identity.agencyId ? { agencyId: identity.agencyId,
      OR: [{ createdById: identity.id }, ...(me.isInHouseProgressor ? [{ assignedToId: identity.id }] : [])] }
      : { agencyId: { not: null }, assignedToId: identity.id }),
  };
}

async function list(db: SaleDb, viewer: Viewer, opts: { taskRef?: string; offset?: number; query?: string }, allowedIds?: string[]) {
  const { taskRef, offset = 0, query } = opts;
  if (taskRef && query) throw refuse();
  const where = await audience(db, viewer);
  const rows = await db.manualTask.findMany({ where: { ...where,
    ...(allowedIds ? { id: { in: allowedIds } } : taskRef ? { id: taskRef } : {}),
    ...(query ? { title: { contains: query, mode: "insensitive" } } : {}) },
    include: relations, orderBy: [{status: "asc"}, {createdAt: "desc"}, {id: "asc"}],
    ...(allowedIds || taskRef ? {} : {skip: offset, take: 26}) });
  const shown = allowedIds ? rows : rows.slice(0,25);
  const ready = await taskUndoAvailable(db, viewer.identity.id);
  const routed = await resolveTaskRoutes(shown, viewer.scope, viewer.identity.id, db);
  if (taskRef && !routed.length) throw refuse();
  const tasks = await withHandovers(routed, db);
  if (taskRef && offset && !ready) throw refuse();
  return {
    ...(taskRef && ready && tasks[0] ? { history: taskTimeline(tasks[0], offset) } : {}),
    handovers: tasks.map(t => describe(t, viewer.identity.id, ready)),
    assignable: ready ? (await eligibleTaskAssignees(sessionForIdentity(viewer.identity), viewer.saleId, db))
      .map(p => ({ref: p.id, name: p.name, role: p.role})) : [],
    requestRecipients: ready ? await choices(db, viewer) : [],
    nextOffset: !allowedIds && rows.length > 25 ? offset + 25 : null,
  };
}

// AgentFlagButton sends a general note from Files, with no sale or alert.
// Apply both the displayed single-team rule and the live personal inbox
// route. Never guess a destination or let a supplied id override the owner.
async function teamDestination(db: SaleDb, viewer: Viewer) {
  const { identity, scope, saleId } = viewer;
  const { id, agencyId, role } = identity;
  if (saleId || !agencyId || scope.kind !== "agency" || (role !== "director" && role !== "negotiator")) return null;
  const sender = await db.user.findFirst({ where: { id, agencyId, role, deactivatedAt: null, isDemo: false },
    select: { progressorId: true } });
  if (!sender) return null;
  const links = await db.progressionBusinessClient.findMany({ where: { agencyId, removedAt: null }, take: 2,
    select: { id: true, progressionBusinessId: true, progressionBusiness: { select: { name: true, isTsp: true } } } });
  if (links.length > 1) return null;
  const link = links[0];
  const business = link?.progressionBusiness;
  if (!sender.progressorId && !link) return null;
  if (business && !business.isTsp) {
    const { progressionBusinessesEnabled } = await import("@/lib/progression/flags");
    if (!progressionBusinessesEnabled()) return null;
  }
  const people = await db.user.findMany({
    where: sender.progressorId ? { id: sender.progressorId }
      : { progressionBusinessId: link!.progressionBusinessId, progressionBusinessRole: "owner" },
    select: { id: true, role: true, progressionBusinessId: true, deactivatedAt: true, isDemo: true }, take: 2,
  });
  const person = people[0];
  if (people.length !== 1 || person?.role !== "sales_progressor" || person.deactivatedAt || person.isDemo ||
      person.id === id || (business && !business.isTsp && sender.progressorId)) return null;
  const recipient = (await choices(db, viewer)).find(p => p.ref === person.id);
  if (!recipient) return null;
  const file = await db.propertyTransaction.findFirst({
    where: { agencyId, isDemo: false, serviceType: "outsourced", status: "active", assignedUserId: person.id,
      AND: [scopeTransactionWhere(scope), ...(person.progressionBusinessId ? [{ progressionBusinessId: person.progressionBusinessId }] : []),
        business && !business.isTsp
        ? { progressionBusinessId: link!.progressionBusinessId }
        : { OR: [{ progressionBusinessId: null }, { progressionBusiness: { isTsp: true } }] }] },
    select: { id: true },
  });
  const team = business?.name ?? "TSP";
  if (!file || [recipient.name, team].some(t => !t || /[<>\r\n]/.test(t) || !safeActivityInput(t))) return null;
  return { assignedToId: person.id, view: { recipient: recipient.name, team, alert: false,
    version: hashPayload({ id, agencyId, recipient, link, sender }) } };
}

export async function readRequests(db: SaleDb, identity: McpIdentityRow,
  opts: { taskRef?: string; offset?: number; query?: string }) {
  const viewer = general(identity);
  const tasks = await list(db, viewer, opts);
  const route = await teamDestination(db, viewer);
  return { ...tasks, ...(route && { teamNote: route.view }) };
}

export async function readHandovers(ctx: SaleClient, saleId: string, taskRef?: string, offset = 0) {
  try {
    if (offset && !taskRef) throw refuse();
    const { who } = await currentSale(prisma, ctx, saleId);
    const visible = await ctx.mcp.withScope(ctx.scope, tx => tx.manualTask.findMany({
      where: { transactionId: saleId, ...linkedTaskWhere(ctx.scope, who.id), isReview: false,
        ...(taskRef && { id: taskRef, sourceMessageId: null }) }, select: { id: true },
    }));
    return await list(prisma, { scope: ctx.scope, identity: who, saleId }, {taskRef, offset}, visible.map(t => t.id));
  } catch { return null; }
}

async function plan(db: SaleDb, viewer: Viewer, change: Handover, grantId: string): Promise<AccountPlan> {
  const { identity, scope, saleId } = viewer;
  const id = identity.id;
  const session = sessionForIdentity(identity);
  const paths: [string, "layout"][] = [["/agent", "layout"]];
  const ready = await taskUndoAvailable(db, id);
  if (change.type === "request") {
    if (!ready || !identity.agencyId || scope.kind !== "agency") throw refuse();
    if (change.dueDate) validateTaskDay(change.dueDate);
    const recipient = (await choices(db, viewer)).find(p => p.ref === change.recipientRef);
    if (!recipient || recipient.ref === id) throw refuse();
    return {
      heading: "Send a request to " + recipient.name, state: { recipient, change, saleId },
      rows: [{label: "To-do", value: change.title}, {label: "Due", value: change.dueDate ?? "Inbox, no date"},
        {label: "In-app alert", value: recipient.name},
        {label: "If the file moves", value: saleId ? "The open request follows the sale." : "No linked sale. This stays with the named person."}],
      body: change.notes, bodyLabel: "Notes",
      async apply() {
        const task = await createManualTask({ agencyId: identity.agencyId, createdById: id, isAgentRequest: true,
          title: change.title, notes: change.notes, dueDate: change.dueDate,
          transactionId: saleId ?? undefined, assignedToId: saleId ? undefined : recipient.ref }, db);
        await taskAlert(db, session, task, recipient.ref, "task_assigned");
        return { paths, personalTask: { taskRef: task.id, version: version(task) } };
      },
    };
  }

  const where = { ...await audience(db, viewer), id: change.taskRef };
  const stored = await db.manualTask.findFirst({ where, include: relations });
  if (!stored || version(stored) !== change.version) throw refuse();
  const [task] = await resolveTaskRoutes([stored], scope, id, db);
  if (!task) throw refuse();
  const [current] = await withHandovers([task], db);
  const state = describe(current, id, ready);
  const rows = [{label: "To-do", value: task.title}, {label: "Created by", value: task.createdBy.name},
    {label: "Responsible", value: task.routingIssue ? "Check assignment in TSP" : task.assignedTo?.name ?? task.createdBy.name}];
  if (change.type === "nudge") {
    if (!state.canNudge || !state.recipient || state.recipient.ref !== change.recipientRef) throw refuse();
    return {
      heading: "Remind " + state.recipient.name + " about this to-do", rows, state,
      body: "Send one reminder in TSP. You can remind this colleague again after 24 hours.",
      bodyLabel: "In-app alert",
      async apply() {
        const outcome = await sendTaskNudge(db, id, scope, task.id, change.recipientRef);
        if (outcome.status !== "sent") throw refuse();
        return { paths, personalTask: { taskRef: task.id, version: state.version } };
      },
    };
  }

  checkTaskDate(change, ready, grantId, id);
  const { title, notes, progress, status, dueDate } = change;
  if (task.routingIssue || (task.isAgentRequest && !task.assignedTo)) throw refuse();
  checkTaskChange(task, id, { title, notes, progressorNote: progress, status, dueDate });
  const before = rows.length;
  const diff = (label: string, was: string | null, next: string | null | undefined) => {
    if (next !== undefined && was !== next) rows.push({label: "Current " + label, value: was ?? "None"},
      {label: "New " + label, value: next ?? "Clear this field"});
  };
  diff("title", task.title, title);
  diff("notes", task.notes, notes);
  diff("due date", state.dueDate, dueDate);
  diff("progress", task.progressorNote, progress);
  diff("status", task.status, status);
  if (before === rows.length) throw refuse();
  const changedStatus = status !== undefined && status !== task.status;
  const changedProgress = progress !== undefined && progress !== task.progressorNote;
  const follows = !!(task.isAgentRequest && saleId && changedStatus);
  if (follows && status === "open") {
    const [again] = await resolveTaskRoutes([{...task, status: "open", assignedTo: null}], scope, id, db);
    // After a handover the former finisher cannot see the newly assigned person's details.
    if (!again || again.assignedTo?.id !== id) throw refuse();
    rows.push({label: "Reopen", value: "The open request follows the sale again."});
  }
  if ((changedStatus || changedProgress) && task.createdBy.id !== id) {
    rows.push({label: "In-app alerts", value: "Tell " + task.createdBy.name + " about each progress or status change."});
  }
  return {
    heading: change.restoreDateRef ? "Restore the previous overdue date" : "Update this to-do", rows, state,
    async apply() {
      const at = new Date();
      const saved = await db.manualTask.updateMany({
        where: { ...where, updatedAt: stored.updatedAt, status: stored.status, assignedToId: stored.assignedToId },
        data: { title, notes,
          ...(follows ? {assignedToId: status === "done" ? id : null} : {}),
          ...(changedStatus ? {status, completedAt: status === "done" ? at : null} : {}),
          ...(dueDate !== undefined ? {dueDate: dueDate ? new Date(dueDate) : null} : {}),
          ...(changedProgress ? {progressorNote: progress, progressorNoteAt: progress ? at : null} : {}) },
      });
      if (saved.count !== 1) throw refuse();
      if (saleId) await touchLastActivity(saleId, db);
      if (changedProgress) await taskAlert(db, session, task, task.createdBy.id, progress ? "task_progress" : "task_cleared", at);
      if (changedStatus) await taskAlert(db, session, task, task.createdBy.id, status === "done" ? "task_completed" : "task_reopened", at);
      const savedTask = await db.manualTask.findFirstOrThrow({ where: {id: task.id}, select: {updatedAt: true} });
      const savedVersion = savedTask.updatedAt.toISOString();
      return { paths, personalTask: { taskRef: task.id, version: savedVersion,
        ...taskUndo(ready, grantId, id, change, savedVersion, stored.dueDate) } };
    },
  };
}

export async function requestPlan(db: SaleDb, identity: McpIdentityRow, change: Handover | TeamNote, grantId: string): Promise<AccountPlan> {
  const viewer = general(identity);
  if (change.type !== "teamNote") return plan(db, viewer, change, grantId);
  const route = await teamDestination(db, viewer);
  const target = route?.view;
  const agencyId = identity.agencyId;
  if (!route || !target || !agencyId || target.version !== change.version || !safeActivityInput(change.message)) throw refuse();
  return {
    heading: "Send a general note to " + target.recipient, state: { target, change, agencyId },
    rows: [{ label: "Team", value: target.team }, { label: "Inbox", value: target.recipient },
      { label: "Delivery", value: "One general to-do. No linked sale, email or in-app alert." }],
    body: change.message, bodyLabel: "Note",
    async apply() {
      const task = await createManualTask({ agencyId, createdById: identity.id, isAgentRequest: true,
        assignedToId: route.assignedToId, title: change.message }, db);
      return { paths: [["/agent", "layout"]], personalTask: { taskRef: task.id, version: version(task) } };
    },
  };
}

async function prepare(db: SaleDb, ctx: SaleClient, input: TaskReview): Promise<SaleReview> {
  const { who, sale } = await currentSale(db, ctx, input.saleRef);
  const change = input.handover;
  if (change.type !== "request") {
    const ok = await ctx.mcp.withScope(ctx.scope, tx => tx.manualTask.findFirst({
      where: {transactionId: sale.id, ...linkedTaskWhere(ctx.scope, who.id), id: change.taskRef, isReview: false},
      select: { id: true },
    }));
    if (!ok) throw refuse();
  }
  if (!ctx.actor.grantId) throw refuse();
  const p = await plan(db, { identity: who, scope: ctx.scope, saleId: sale.id }, change, ctx.actor.grantId);
  return {
    heading: p.heading, rows: [{label: "Sale", value: sale.propertyAddress}, ...p.rows],
    body: p.body ?? "Save this change in TSP.", bodyLabel: p.bodyLabel ?? "What will change",
    state: { sale, task: p.state }, taskHandover: input,
    async save(approvalRef) {
      const saved = await p.apply(approvalRef);
      return { note: change.type === "nudge" ? "Recorded one reminder in TSP." :
        change.type === "request" ? "Created the request and its in-app alert." : "Updated the to-do.",
        result: { saleRef: sale.id, ...saved.personalTask } };
    },
  };
}

export async function currentTaskHandover(ctx: SaleClient, input: TaskReview) {
  return reviewedState(await prepare(prisma, ctx, schema.parse(input))).display;
}

export async function reviewHandover(ctx: SaleClient, input: unknown, approvalRef?: string) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fileReply("Select the sale, operation and required task details.", { applicable: false });
  const answer = await reviewSaleChange(ctx, "manage_task", parsed.data, approvalRef,
    (db, fresh) => prepare(db, fresh, parsed.data));
  if (approvalRef) {
    try { revalidatePath("/agent", "layout"); } catch { /* Outside Next. */ }
  }
  return answer;
}

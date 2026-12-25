"use server";

// Manual-task mutations (the /agent/to-do surface and the property-file To-Do
// tab). Moved off the old /api/manual-tasks route handlers so the mutation
// itself owns revalidation: a route handler cannot refresh the caller, and the
// old ones revalidated nothing, so the sidebar To-Do badge and the To-Do page
// header pills stayed stale until a hard reload (the reported bug). See
// docs/UI_STATE_SYNCHRONISATION_AUDIT.md, root cause RC1/RC2.
//
// The file panel, Current, Hub and Future Glass share the same save checks.
// Appearance controls the entry point only.

import type {Prisma} from "@prisma/client";
import {createHash, createHmac} from "node:crypto";
import {nudgeWindow} from "@/lib/task-handover";
import {withHandovers} from "@/lib/services/task-handover";
import {resolveTaskRoutes,requestRecipients,taskPerson} from "@/lib/services/task-routing";
import {taskOwnership} from "@/lib/hub-agenda";
import {touchLastActivity} from "@/lib/services/activity";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toUKDateStr } from "@/lib/utils";
import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { getAccessScope, scopeTransactionWhere } from "@/lib/security/access-scope";
import {
  createManualTask,
  updateInternalManualTask,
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
  submissionId?: string;
  title: string;
  notes?: string;
  transactionId?: string;
  assignedToId?: string;
  dueDate?: string;
  isAgentRequest?: boolean;
  isInternalSelfAssigned?: boolean;
  isReview?: boolean;
}

async function writableSession() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role === "viewer" || (await requireSession()).user.id !== session.user.id)
    throw new Error("Unauthorised");
  return session;
}

export async function createManualTaskAction(
  input: CreateManualTaskInput,
): Promise<ManualTaskWithRelations> {
  const session = await writableSession();
  if (input.assignedToId && input.assignedToId !== session.user.id) throw new Error("Use the assignment picker");
  const { title, notes, transactionId, assignedToId, dueDate, isAgentRequest, isInternalSelfAssigned, isReview } = input;

  if (!title?.trim()) throw new Error("Title is required");

  if (dueDate) {
    if(!validDay(dueDate))throw new Error("Invalid date");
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
  if(data.assignedToId!==undefined)throw new Error("Use the assignment picker");
  return saveExistingTask(await writableSession(), id, data);
}

// Fetch one record inside the caller's book. A file permission alone never grants
// authorship or completion rights for an ordinary task.
async function taskForWrite(session:TaskSession,id:string) {
  const scope=getAccessScope(session);
  const internal=isInternalRole(session.user.role);
  const userId=session.user.id;
  const record=await prisma.manualTask.findFirst({
    where:{id,isPossible:false,
      ...(internal ? {OR:[
        {isInternalSelfAssigned:true},
        {isReview:true,transactionId:{not:null}},
        {isAgentRequest:true,OR:[{assignedToId:userId},{transaction:{assignedUserId:userId}}]},
      ]} : {agencyId:session.user.agencyId || "",isInternalSelfAssigned:false}),
      AND:[{OR:[
        {transaction:scopeTransactionWhere(scope)},
        {transactionId:null,createdById:userId},
        {transactionId:null,isAgentRequest:true,assignedToId:userId},
      ]}]},
    include:{createdBy:{select:{id:true,name:true,image:true,role:true}},
      assignedTo:{select:{id:true,name:true,image:true,role:true}},
      transaction:{select:{propertyAddress:true,photoStoragePath:true}}},
  });
  if(!record)throw new Error("Task unavailable");
  if(record.isReview){
    if(internal && !record.isInternalSelfAssigned && !record.transactionId)throw new Error("Review unavailable");
    return record as ManualTaskWithRelations;
  }
  const [task]=await resolveTaskRoutes([record],scope,userId);
  if(!task)throw new Error("Task unavailable");
  return task;
}

// ── Possible promises (WhatsApp scan, internal-only while founder-gated) ────
// Promote: give the possible a real due date and clear the flag — it becomes an
// ordinary internal to-do. Dismiss: delete it. Both reuse the internal-task
// guards (role gate + AccessScope binding, Law 7).

export async function promotePossiblePromiseAction(
  id: string,
  dueDate: string,
): Promise<ManualTaskWithRelations> {
  const session = await writableSession();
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
  const session = await writableSession();
  if (!isInternalRole(session.user.role)) throw new Error("Forbidden");
  await deleteInternalManualTask(id, getAccessScope(session), session.user.id, true);
  revalidateTodos();
}

export async function deleteManualTaskAction(id: string, version?:string): Promise<void> {
  const session=await writableSession();
  const task=await taskForWrite(session,id);
  if(task.createdBy.id!==session.user.id)throw new Error("Only the creator can remove this task");
  const result=await prisma.manualTask.deleteMany({where:{id,createdById:session.user.id,
    updatedAt:version?new Date(version):task.updatedAt,
    transactionId:task.transactionId,
    ...(task.transactionId?{transaction:scopeTransactionWhere(getAccessScope(session))}:{})}});
  if(!result.count)throw new Error("Task changed");
  revalidateTodos();
}

async function requireFutureGlassTaskSession() {
  const session = await getServerSession(authOptions);
  const viewer = await requireSession();
  const appearance = await getExperimentalAppearanceState(viewer);
  if (!session || session.user.role==="viewer" || session.user.id !== viewer.user.id || !(appearance.enabled || appearance.hubFgCutover || appearance.coreUniversal)) {
    throw new Error("Unauthorised");
  }
  return session;
}

async function eligibleTaskAssignees(session: Awaited<ReturnType<typeof requireFutureGlassTaskSession>>, transactionId?: string | null, db:Prisma.TransactionClient=prisma) {
  const { id, role, progressionBusinessId } = session.user;
  const scope = getAccessScope(session);
  if (scope.kind === "demo") return [];
  const file = transactionId ? await db.propertyTransaction.findFirst({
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
  return db.user.findMany({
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

export async function listFutureGlassTaskAssignees(transactionId?:string|null, request=false){
  const session=await requireFutureGlassTaskSession();
  if(request)return requestRecipients(session,transactionId);
  return (await eligibleTaskAssignees(session,transactionId)).map(taskPerson);
}

type TaskSession=Awaited<ReturnType<typeof requireFutureGlassTaskSession>>;
async function destination(db:Prisma.TransactionClient, session:TaskSession, file:string|null|undefined, id:string|undefined, request:boolean){
  if(!request && (!id || id===session.user.id))return null;
  const choices=request?await requestRecipients(session,file,db):await eligibleTaskAssignees(session,file,db);
  const selected=choices.find(p=>p.id===id);
  if(!selected)throw new Error("Recipient changed. Review the assignment.");
  return taskPerson(selected);
}

async function taskAlert(db:Prisma.TransactionClient,session:TaskSession,task:ManualTaskWithRelations,userId:string|undefined,type:"task_assigned"|"task_completed"|"task_nudge"|"task_progress"|"task_cleared"|"task_reopened"|"task_returned",at=new Date()){
  if(!userId || (userId===session.user.id && type!=="task_returned"))return;
  await db.notification.create({data:{userId,type,createdAt:at,readAt:type==="task_returned"?at:null,transactionId:task.transactionId,
    payload:{taskId:task.id,actorId:session.user.id}}});
}

export async function createFutureGlassManualTaskAction(input: CreateManualTaskInput) {
  const session=await requireFutureGlassTaskSession();
  const internal=isInternalRole(session.user.role);
  if(!input.title.trim() || input.isReview || (input.isAgentRequest && internal))throw new Error("Invalid task");
  if(input.dueDate && (!validDay(input.dueDate) || input.dueDate<toUKDateStr(new Date())))throw new Error("Due date cannot be in the past");
  const result=await prisma.$transaction(async db=>{
    const file=input.transactionId?await db.propertyTransaction.findFirst({
      where:{AND:[scopeTransactionWhere(getAccessScope(session)),{id:input.transactionId}]},select:{agencyId:true}
    }):null;
    if(input.transactionId && !file)throw new Error("File unavailable");
    if(!internal && (!session.user.agencyId || (file && file.agencyId!==session.user.agencyId)))throw new Error("Agency unavailable");
    const request=!!input.isAgentRequest;
    const recipient=await destination(db,session,input.transactionId,input.assignedToId,request);
    // A retry of the same submission must not create another task or alert.
    const id=input.submissionId ? "todo_"+createHash("sha256").update(JSON.stringify([session.user.id,session.user.agencyId,input.submissionId])).digest("hex") : undefined;
    if(id){
      const prior=await db.manualTask.findFirst({where:{id,createdById:session.user.id,transactionId:input.transactionId??null},
        include:{transaction:{select:{propertyAddress:true,photoStoragePath:true}},
          createdBy:{select:{id:true,name:true,image:true,role:true}},assignedTo:{select:{id:true,name:true,image:true,role:true}}}});
      if(prior){
        const [existing]=await resolveTaskRoutes([prior],getAccessScope(session),session.user.id,db);
        if(!existing)throw new Error("Task unavailable");
        return (await withHandovers([existing],db))[0];
      }
    }
    const task=await createManualTask({
      id,agencyId:internal?file?.agencyId??null:session.user.agencyId,createdById:session.user.id,
      title:input.title.trim(),notes:input.notes,transactionId:input.transactionId,dueDate:input.dueDate,
      isInternalSelfAssigned:internal,isAgentRequest:request,
      assignedToId:request && file?undefined:recipient?.id,
    },db);
    await taskAlert(db,session,task,recipient?.id,"task_assigned");
    return (await withHandovers([{...task,createdBy:taskPerson(task.createdBy),assignedTo:recipient}],db))[0];
  },{isolationLevel:"Serializable"});
  revalidateTodos();
  return result;
}

function validDay(value:string){
  const date=new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value;
}
// Undo can restore an overdue date only on that exact saved revision.
function restorationKey(id:string,user:string,version:string,day:string){
  const key=process.env.NEXTAUTH_SECRET;
  return key ? createHmac("sha256",key).update(JSON.stringify(["task-date-undo",id,user,version,day])).digest("base64url") : undefined;
}
export async function updateFutureGlassManualTaskAction(id:string,data:UpdateManualTaskData,version?:string,restore?:string){
  return saveExistingTask(await requireFutureGlassTaskSession(),id,data,version,restore);
}

async function saveExistingTask(session:TaskSession,id:string,data:UpdateManualTaskData,version?:string,restore?:string){
  const userId=session.user.id;
  const task=await taskForWrite(session,id);
  if(data.dueDate){
    const restoring=version && restore && restore===restorationKey(id,userId,version,data.dueDate);
    if(!validDay(data.dueDate) || (!restoring && data.dueDate<toUKDateStr(new Date())))throw new Error("Choose today or later");
  }
  if(data.assignedToId!==undefined && (task.isReview || task.status==="done" || data.status!==undefined))throw new Error("Reopen before assigning");
  // File reviews are shared checks. Only the creator can rewrite or remove one.
  const owner=task.isReview?"mine":taskOwnership(task,userId);
  if(task.isReview && data.progressorNote!==undefined && task.createdBy.id!==userId)throw new Error("Read only");
  const author=task.createdBy.id===userId;
  const changing=data.assignedToId!==undefined;
  if(!author && owner!=="mine")throw new Error("Read only");
  if(changing && (!author || (task.isAgentRequest && !task.routingIssue)))throw new Error("Cannot reassign this task");
  if(owner!=="mine" && data.progressorNote!==undefined)throw new Error("Only the person responsible can update progress");
  if(owner!=="mine" && data.status!==undefined)throw new Error("Only the person responsible can complete this task");
  if(!author && (data.title!==undefined || data.notes!==undefined))throw new Error("Only the creator can edit text");
  if(data.title!==undefined && !data.title.trim())throw new Error("Title required");
  const result=await prisma.$transaction(async db=>{
    const current=await db.manualTask.findUniqueOrThrow({where:{id}});
    if(current.updatedAt.getTime()!==(version?new Date(version):task.updatedAt)?.getTime())throw new Error("Task changed");
    if(current.status!==task.status || current.transactionId!==task.transactionId || current.isAgentRequest!==task.isAgentRequest ||
      (!task.routingIssue && !(task.isAgentRequest && task.transactionId) && current.assignedToId!==(task.assignedTo?.id??null)))
      throw new Error("Task changed");
    if(current.transactionId && !await db.propertyTransaction.findFirst({
      where:{AND:[scopeTransactionWhere(getAccessScope(session)),{id:current.transactionId}]},select:{id:true}
    }))throw new Error("File unavailable");
    if(task.isAgentRequest && current.transactionId && !author && current.status==="open"){
      const file=await db.propertyTransaction.findUnique({where:{id:current.transactionId},select:{assignedUserId:true}});
      if(file?.assignedUserId!==userId)throw new Error("Recipient changed");
    }
    const recipient=changing?await destination(db,session,current.transactionId,data.assignedToId,false):task.assignedTo;
    const at=new Date();
    const progressChanged=data.progressorNote!==undefined && data.progressorNote!==current.progressorNote;
    const updated=await db.manualTask.update({where:{id},data:{
      ...(author?{title:data.title?.trim(),notes:data.notes}:{}),
      ...(current.isAgentRequest && current.transactionId && data.status && data.status!==current.status
        ? {assignedToId:data.status==="done"?userId:null}:{}),
      ...(changing?{assignedToId:recipient?.id??null,isAgentRequest:false}:{}),
      ...(data.status!==undefined && data.status!==current.status?{status:data.status,completedAt:data.status==="done"?at:null}:{}),
      ...(data.dueDate!==undefined?{dueDate:data.dueDate?new Date(data.dueDate):null}:{}),
      ...(progressChanged?{progressorNote:data.progressorNote,progressorNoteAt:data.progressorNote?at:null}:{}),
    }});
    if(current.transactionId)await touchLastActivity(current.transactionId,db);
    if(changing && (task.routingIssue || recipient?.id!==current.assignedToId)){
      await taskAlert(db,session,task,recipient?.id??userId,recipient?"task_assigned":"task_returned",at);
    }
    if(progressChanged)await taskAlert(db,session,task,current.createdById,updated.progressorNote?"task_progress":"task_cleared",at);
    if(current.status!==updated.status)await taskAlert(db,session,task,current.createdById,updated.status==="done"?"task_completed":"task_reopened",at);
    const prior=current.dueDate && toUKDateStr(current.dueDate);
    const restoreDateKey=data.dueDate!==undefined && prior && prior<toUKDateStr(new Date())
      ? restorationKey(id,userId,updated.updatedAt.toISOString(),prior) : undefined;
    return (await withHandovers([{...task,restoreDateKey,updatedAt:updated.updatedAt,title:updated.title,notes:updated.notes,status:updated.status,completedAt:updated.completedAt,
      progressorNote:updated.progressorNote,progressorNoteAt:updated.progressorNoteAt,dueDate:updated.dueDate,
      assignedTo:recipient,isAgentRequest:updated.isAgentRequest,routingIssue:changing?false:task.routingIssue}],db))[0];
  },{isolationLevel:"Serializable"});
  revalidateTodos();
  return result;
}

export async function nudgeTaskAction(id:string,expectedRecipient:string){
  const session=await requireFutureGlassTaskSession();
  const viewer=session.user.id;
  const scope=getAccessScope(session);
  const result=await prisma.$transaction(async db=>{
    // Serialise double-clicks and concurrent tabs before reading the last nudge.
    await db.$queryRaw`SELECT id FROM "ManualTask" WHERE id=${id} AND "createdById"=${viewer} FOR UPDATE`;
    const task=await db.manualTask.findFirst({
      where:{id,createdById:viewer,isReview:false,isPossible:false,status:"open"},
      include:{createdBy:{select:{id:true,name:true,image:true,role:true}},
        assignedTo:{select:{id:true,name:true,image:true,role:true}},
        transaction:{select:{propertyAddress:true,photoStoragePath:true}}},
    });
    if(!task)return {status:"changed" as const};
    if(task.transactionId)await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id=${task.transactionId} FOR SHARE`;
    const [routed]=await resolveTaskRoutes([task],scope,viewer,db);
    if(!routed || routed.assignedTo?.id!==expectedRecipient)return {status:"changed" as const};
    const [current]=await withHandovers([routed],db);
    const at=new Date();
    const window=nudgeWindow(current,viewer,+at);
    if(!window)return {status:"changed" as const};
    if(!window.ready)return {status:"recent" as const,at:new Date(window.last)};
    await taskAlert(db,session,current,expectedRecipient,"task_nudge",at);
    return {status:"sent" as const,at};
  },{isolationLevel:"ReadCommitted"});
  if(result.status==="sent")revalidateTodos();
  return result;
}

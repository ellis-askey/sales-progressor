import type { Prisma } from "@prisma/client";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { getAccessScope, scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import type { ManualTaskWithRelations as Task } from "./manual-tasks";

const userFields = {id:true,name:true,image:true,role:true,agencyId:true,deactivatedAt:true,isDemo:true,
  isInHouseProgressor:true,progressionBusinessId:true,progressionBusinessRole:true,canViewAllFiles:true} as const;
const fileFields = {id:true,assignedAt:true,agencyId:true,isDemo:true,serviceType:true,progressionBusinessId:true,
  progressionBusiness:{select:{isTsp:true}},assignedUser:{select:userFields}} as const;
type Person = Prisma.UserGetPayload<{select:typeof userFields}>;
type File = Prisma.PropertyTransactionGetPayload<{select:typeof fileFields}>;
export function taskPerson(person:Task["createdBy"]){
  return {id:person.id,name:person.name,role:person.role??"",image:getAvatarPublicUrl(person.image)};
}
export async function taskViewer(session:Session){
  const user=await prisma.user.findUnique({where:{id:session.user.id},select:{id:true,name:true,image:true,role:true}});
  return taskPerson(user??session.user);
}
const active=(p:Person)=>!p.deactivatedAt && !p.isDemo;
const sameBook=(p:Person,f:File)=>p.progressionBusinessId
  ? p.progressionBusinessId===f.progressionBusinessId
  : !f.progressionBusinessId || !!f.progressionBusiness?.isTsp;
export function fileRecipient(file:File){
  const p=file.assignedUser;
  if(!p || !active(p) || file.isDemo)return null;
  if(file.serviceType==="outsourced")return p.role==="sales_progressor" && sameBook(p,file) ? p:null;
  return p.isInHouseProgressor && p.agencyId===file.agencyId && (p.role==="director" || p.role==="negotiator") ? p:null;
}

export async function eligibleTaskAssignees(session: Session, transactionId?: string | null, db:Prisma.TransactionClient=prisma) {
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
  const sameBook = file && ["sales_progressor", "admin", "superadmin"].includes(role) && (progressionBusinessId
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

export async function requestRecipients(session:Session,transactionId?:string|null,db:Prisma.TransactionClient=prisma,limit?:AccessScope){
  const {id,agencyId,role}=session.user;
  const scope=getAccessScope(session);
  if(!agencyId || scope.kind!=="agency" || !["director","negotiator"].includes(role))return [];
  const files=await db.propertyTransaction.findMany({
    where:{AND:[scopeTransactionWhere(scope),...(limit?[scopeTransactionWhere(limit)]:[])],agencyId,isDemo:false,assignedUserId:{not:null},
      ...(transactionId?{id:transactionId,status:{in:["active","on_hold"]}}:{status:"active"})},
    select:fileFields,
  });
  const people=new Map<string,ReturnType<typeof taskPerson>>();
  for(const file of files){
    const p=fileRecipient(file);
    if(p && p.id!==id)people.set(p.id,taskPerson(p));
  }
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

// Named tasks stay with the person. Linked requests follow the file, even after a handover.
export async function resolveTaskRoutes(tasks:Task[],scope:AccessScope,viewerId:string,db:Prisma.TransactionClient=prisma){
  const ids=[...new Set(tasks.flatMap(t=>t.transactionId?[t.transactionId]:[]))];
  const named=[...new Set(tasks.flatMap(t=>t.assignedTo?[t.assignedTo.id]:[]))];
  const agencies=[...new Set(tasks.flatMap(t=>t.isAgentRequest && !t.transactionId && t.agencyId && t.assignedTo?[t.agencyId]:[]))];
  const [files,people,coverage]=await Promise.all([

    ids.length?db.propertyTransaction.findMany({where:{AND:[scopeTransactionWhere(scope),{id:{in:ids}}]},select:fileFields}):[],
    named.length?db.user.findMany({where:{id:{in:named}},select:userFields}):[],
    agencies.length?db.propertyTransaction.findMany({where:{agencyId:{in:agencies},assignedUserId:{in:named},isDemo:false,status:"active"},select:fileFields}):[],
  ]);
  const available=new Set(coverage.flatMap(f=>{const p=fileRecipient(f);return p?[f.agencyId+"/"+p.id]:[]}));
  const byFile=new Map(files.map(f=>[f.id,f]));
  const byUser=new Map(people.map(p=>[p.id,p]));
  const rows:Task[]=[];
  for(const task of tasks){
    const file=task.transactionId?byFile.get(task.transactionId):undefined;
    if(task.transactionId && !file)continue;
    // Open requests follow a property. Finishing records the person in assignedToId.
    // Never guess a missing historical finisher from today's file assignment.
    if (task.status === "done" && task.isAgentRequest && file) {
      const finisher = task.assignedTo;
      if (task.createdBy.id === viewerId || finisher?.id === viewerId) {
        rows.push({...task, createdBy:taskPerson(task.createdBy),
          assignedTo:finisher ? taskPerson(finisher) : null, routingIssue:false});
      }
      continue;
    }
    const follows=task.isAgentRequest && !!file;
    const p=follows?fileRecipient(file!):task.assignedTo && byUser.get(task.assignedTo.id);
    const valid=!!p && active(p) && (follows || (!file
      ? task.isAgentRequest ? available.has(task.agencyId+"/"+p.id) : p.id===task.createdBy.id
      : task.isInternalSelfAssigned
        ? sameBook(p,file) && (p.role==="admin" || p.role==="superadmin" || (p.role==="sales_progressor" &&
          (file.assignedUser?.id===p.id || (!!p.progressionBusinessId && (p.canViewAllFiles || p.progressionBusinessRole==="owner")))))
        : p.agencyId===file.agencyId && (p.role==="negotiator" || p.role==="director")));
    const missing=!!(task.isAgentRequest || task.assignedTo) && (!valid || (task.isAgentRequest && p?.id===task.createdBy.id));
    if(task.isAgentRequest && task.createdBy.id!==viewerId && (missing || p?.id!==viewerId))continue;
    rows.push({...task,fileAssignedAt:follows?file?.assignedAt:null,createdBy:taskPerson(task.createdBy),assignedTo:valid && p ? taskPerson(p):null,
      routingIssue:missing && task.status!=="done"});
  }
  return rows;
}

import {Prisma} from "@prisma/client";
import {prisma} from "@/lib/prisma";
import type {ManualTaskWithRelations as Task} from "./manual-tasks";
import type {HandoverEvent} from "@/lib/task-handover";
import {taskPerson} from "./task-routing";

// Only read events for tasks already authorised and routed to this workspace.
// No message contents or former colleagues' contact details in the payload.
export async function withHandovers(tasks:Task[],db:Prisma.TransactionClient=prisma){
  if(!tasks.length)return tasks;
  const events=await db.$queryRaw<{taskId:string;actorId:string;userId:string;type:string;createdAt:Date}[]>(Prisma.sql`
    SELECT payload->>'taskId' AS "taskId",payload->>'actorId' AS "actorId","userId",type,"createdAt"
    FROM "Notification"
    WHERE type IN ('task_assigned','task_returned','task_nudge','task_progress','task_cleared','task_completed','task_reopened')
      AND payload->>'taskId' IN (${Prisma.join(tasks.map(t=>t.id))})
    ORDER BY "createdAt" DESC`);
  const people=new Map(tasks.flatMap(t=>[t.createdBy,...(t.assignedTo?[t.assignedTo]:[])]).map(p=>[p.id,p]));
  const missing=[...new Set(events.flatMap(e=>[e.actorId,e.userId]).filter(id=>id && !people.has(id)))];
  if(missing.length){
    const prior=await db.user.findMany({where:{id:{in:missing}},select:{id:true,name:true,image:true,role:true}});
    for(const p of prior)people.set(p.id,taskPerson(p));
  }
  const byTask=new Map<string,HandoverEvent[]>();
  for(const e of events){
    const list=byTask.get(e.taskId)??[];
    list.push({kind:e.type.slice(5) as HandoverEvent["kind"],at:e.createdAt,
      actor:people.get(e.actorId)??null,to:people.get(e.userId)??null});
    byTask.set(e.taskId,list);
  }
  return tasks.map(task=>{
    const handovers=byTask.get(task.id)??[];
    const last=handovers.find(e=>e.kind==="assigned");
    if(task.isAgentRequest && task.assignedTo && task.fileAssignedAt && task.fileAssignedAt>task.createdAt &&
       last?.to?.id!==task.assignedTo.id && (!task.completedAt || task.fileAssignedAt<task.completedAt)){
      handovers.push({kind:"transferred",at:task.fileAssignedAt,actor:null,to:task.assignedTo});
      handovers.sort((a,b)=>+b.at-+a.at);
    }
    return {...task,handovers};
  });
}

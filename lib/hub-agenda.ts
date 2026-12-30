import type { ManualTaskWithRelations as Task } from "@/lib/services/manual-tasks";
import { toUKDateStr } from "@/lib/utils";

// The editor previews the same destination that the saved task will use.
export function agendaDestination(date:string,today:string,request:boolean){
  if(!date)return request?"Requests":"Inbox";
  return date<today?"Overdue":date===today?"Today":"Upcoming";
}

export function agendaGroups(tasks: Task[], viewerId: string, today: string) {
  const due = (task:Task) => task.dueDate ? toUKDateStr(task.dueDate) : "";
  const destination=(task:Task)=>agendaDestination(due(task),today,task.isAgentRequest);
  const byDate = (a:Task,b:Task) => due(a).localeCompare(due(b));
  const eligible=tasks.filter(t=>!t.isReview && !t.isPossible);
  const mine=eligible.filter(t=>taskOwnership(t,viewerId)==="mine");
  const open=mine.filter(t=>t.status!=="done");
  const overdue=open.filter(t=>destination(t)==="Overdue").sort(byDate);
  const current=open.filter(t=>destination(t)==="Today");
  const finished=mine.filter(t=>t.status==="done" && t.completedAt && toUKDateStr(t.completedAt)===today);
  const completed=finished.filter(t=>t.dueDate && due(t)<=today).length;
  return { mine, overdue, current, finished, completed, remaining:overdue.length+current.length,
    requests:open.filter(t=>destination(t)==="Requests"),
    inbox:open.filter(t=>destination(t)==="Inbox"),
    upcoming:open.filter(t=>destination(t)==="Upcoming").sort(byDate),
    handedBack:eligible.filter(t=>t.status==="done" && t.completedAt && toUKDateStr(t.completedAt)===today &&
      t.createdBy.id===viewerId && (taskOwnership(t,viewerId)==="waiting" || t.handovers?.some(e=>e.kind==="completed"))),
    delegated:eligible.filter(t=>t.status!=="done" && taskOwnership(t,viewerId)==="waiting")
      .sort((a,b)=>(due(a)||"9999").localeCompare(due(b)||"9999")),
    unrouted:eligible.filter(t=>t.status!=="done" && taskOwnership(t,viewerId)==="unrouted"),
    team:eligible.filter(t=>taskOwnership(t,viewerId)==="team"),
  };
}

export function taskOwnership(task: {
  createdBy: { id: string };
  assignedTo?: { id: string } | null;
  routingIssue?: boolean;
  isAgentRequest?: boolean;
}, viewerId:string){
  const created=task.createdBy.id===viewerId;
  if(task.routingIssue)return created?"unrouted":"team";
  if(task.assignedTo)return task.assignedTo.id===viewerId?"mine":created?"waiting":"team";
  if(task.isAgentRequest)return created?"waiting":"mine";
  return created?"mine":"team";
}

import type {ManualTaskWithRelations as Task} from "./services/manual-tasks";

export type TaskPerson=Task["createdBy"];
export type HandoverEvent={
  kind:"assigned"|"returned"|"progress"|"cleared"|"nudge"|"completed"|"reopened"|"transferred";
  at:Date;
  actor:TaskPerson|null;
  to?:TaskPerson|null;
};
export const nudgeInterval=24*60*60*1000;

export function nudgeWindow(task:Task,viewer:string,now:number){
  const to=task.assignedTo;
  if(!to || task.routingIssue || task.status!=="open" || task.createdBy.id!==viewer ||
    to.id===viewer || task.isReview || task.isPossible)return null;
  const last=(task.handovers??[]).reduce((max,e)=>e.kind==="nudge" && e.to?.id===to.id?Math.max(max,+new Date(e.at)):max,0);
  const next=last?last+nudgeInterval:0;
  return {last,next,ready:now>=next};
}

export function assignmentDate(task:Task){
  const owner=(task.status==="done" && task.handovers?.find(e=>e.kind==="completed")?.actor) || task.assignedTo;
  return task.handovers?.find(e=>(e.kind==="assigned" || e.kind==="transferred") && e.to?.id===owner?.id)?.at;
}

export function taskHistory(task:Task){
  const events=task.handovers??[];
  const rows:{key:string;at:Date;text:string;actor:TaskPerson|null}[]=[{key:"created",at:task.createdAt,text:task.createdBy.name+" created the task",actor:task.createdBy}];
  for(const [i,e] of events.entries()){
    const actor=e.actor?.name??"Someone";
    const name=e.to?.name??"a colleague";
    const labels={
      assigned:actor+" assigned the task to "+name,
      transferred:"The file moved to "+name,
      returned:actor+" took the task back",
      progress:actor+" shared an update",
      cleared:actor+" cleared the progress note",
      nudge:actor+" nudged "+name,
      completed:actor+" completed the task",
      reopened:actor+" reopened the task",
    };
    rows.push({key:e.kind+i,at:e.at,text:labels[e.kind],actor:e.actor??e.to??null});
  }
  if(task.progressorNoteAt && !events.some(e=>e.kind==="progress" && Math.abs(+new Date(e.at)-+new Date(task.progressorNoteAt!))<2000))
    rows.push({key:"progress",at:task.progressorNoteAt,text:"Progress update recorded",actor:null});
  if(task.completedAt && !events.some(e=>e.kind==="completed" && Math.abs(+new Date(e.at)-+new Date(task.completedAt!))<2000))
    rows.push({key:"completed",at:task.completedAt,text:"Task completed",actor:null});
  return rows.sort((a,b)=>+new Date(b.at)-+new Date(a.at));
}

export function handoverTime(value:Date|string|number){
  return new Date(value).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"});
}

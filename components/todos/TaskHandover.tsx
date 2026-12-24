"use client";

import {useEffect,useRef,useState,type ReactNode} from "react";
import {Bell, PencilSimple, CheckCircle, Clock} from "@phosphor-icons/react";
import {Tooltip} from "@/components/ui/Popover";
import {Button} from "@/components/arc/button/button";
import {ContactAvatar} from "@/components/ui/Avatar";
import {AccountPrimaryButton} from "@/components/ui/AccountPrimaryButton";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {nudgeTaskAction} from "@/app/actions/manual-tasks";
import {assignmentDate,handoverTime,nudgeWindow} from "@/lib/task-handover";
import type {ManualTaskWithRelations as Task} from "@/lib/services/manual-tasks";
import {taskIdentityRole} from "./TaskAssigneePicker";
import {toUKDateStr} from "@/lib/utils";

export function HandoverDue({task,today}:{task:Task;today:string}){
  if(task.status==="done")return <span className="task-due" data-complete><CheckCircle weight="fill" size={14}/>Completed</span>;
  const date=task.dueDate && toUKDateStr(task.dueDate);
  const overdue=date && date<today;
  const short=date?new Date(date).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Europe/London"}):"";
  return <span className="task-due" data-overdue={!!overdue}>{overdue && <Clock size={13}/>}
    {!date?"No date":date===today?"Due today":overdue?"Overdue since "+short:"Due "+short}</span>;
}

export function TaskHandover({task,viewer,preview,fail,changed,onEdit,onUpdate,onRefresh,children}:{
  task:Task;viewer:string;preview?:boolean;fail?:boolean;changed?:boolean;onEdit:()=>void;
  onRefresh:()=>void;onUpdate:(task:Task)=>void;children:ReactNode;
}){
  const [phase,setPhase]=useState<"idle"|"confirm"|"sending"|"error"|"changed">("idle");
  const [now,setNow]=useState(()=>Date.now());
  const lock=useRef(false);
  const feedback=useShellFeedback();
  const done=task.status==="done";
  const owner=(done && task.handovers?.find(e=>e.kind==="completed")?.actor) || task.assignedTo;
  const assigned=assignmentDate(task);
  const window=nudgeWindow(task,viewer,now);
  const retryAt=window?.next;
  useEffect(()=>{
    if(!retryAt || retryAt<=now)return;
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(1,retryAt-Date.now()+50));
    return ()=>clearTimeout(timer);
  },[retryAt,now]);
  const blocked=phase==="changed";
  const busy=phase==="sending";
  async function send(){
    if(!owner || !window?.ready || lock.current || blocked)return;
    lock.current=true;
    setPhase("sending");
    try{
      if(preview)await new Promise(resolve=>setTimeout(resolve,300));
      if(preview && fail && phase!=="error")throw new Error("Preview");
      const result=preview?(changed?{status:"changed" as const}:{status:"sent" as const,at:new Date()}):await nudgeTaskAction(task.id,owner.id);
      if(result.status==="changed"){setPhase("changed");return}
      const at=result.at;
      const updated:Task={...task,handovers:[{kind:"nudge",at,actor:task.createdBy,to:owner},...task.handovers??[]]};
      onUpdate(updated);
      setNow(Date.now());
      setPhase("idle");
      feedback.publish({kind:"success",channel:"todo",title:result.status==="recent"?"Already nudged":"Nudge sent to "+owner.name});
    }catch{setPhase("error")}
    finally{lock.current=false}
  }
  const note=task.progressorNote;
  const noteOwner=task.handovers?.find(e=>e.kind==="progress" && task.progressorNoteAt && Math.abs(+new Date(e.at)-+new Date(task.progressorNoteAt))<2000)?.actor;
  const priorUpdate=assigned && task.progressorNoteAt && +new Date(assigned)>+new Date(task.progressorNoteAt);
  return <section className="fgtd-form task-handover" aria-label="Handover details">
    <header><div><HandoverDue task={task} today={toUKDateStr(new Date())}/>
      <h3>{task.title}</h3>
      {task.transaction && <small>{task.transaction.propertyAddress}</small>}</div>
      {!done && !blocked && <Tooltip passive content="Edit task"><button type="button" className="hw-icbtn hw-action-circle" disabled={busy} aria-label="Edit task" onClick={onEdit}><PencilSimple size={16}/></button></Tooltip>}
    </header>
    {task.notes && <p>{task.notes}</p>}
    <div className="task-owner-panel">
      <div className="task-owner-line">
        {owner && <ContactAvatar shimmer contact={owner} size={34} image={owner.image} identityRole={taskIdentityRole(owner.role??"")}/>}
        <div><strong>{owner?.name??"Previous assignee"}</strong>
          <small>{assigned?"Assigned "+handoverTime(assigned):"Task created "+handoverTime(task.createdAt)}</small></div>
        {window?.ready && phase==="idle" && <Tooltip passive content="Send a nudge"><button type="button" className="hw-icbtn hw-action-circle task-nudge" aria-label={"Nudge "+owner?.name} onClick={()=>setPhase("confirm")}><Bell size={17}/></button></Tooltip>}
      </div>
      {note && <div className="task-update"><small>{noteOwner && noteOwner.id!==owner?.id?"Update from "+noteOwner.name:priorUpdate?"Before handover":"Latest update"}{task.progressorNoteAt?" · "+handoverTime(task.progressorNoteAt):""}</small><p>{note}</p></div>}
      {!note && !done && <small>No progress update yet</small>}
      {window && !window.ready && <small role="status">Nudged {handoverTime(window.last)}. Available again {handoverTime(window.next)}.</small>}
      {blocked && <p role="alert">This task has changed. No nudge sent. <Button type="button" size="sm" variant="secondary" onClick={onRefresh}>Refresh task</Button></p>}
      {(phase==="confirm" || phase==="error" || busy) && <div className="task-nudge-confirm">
        {phase==="error"?<p role="alert">Couldn’t confirm the nudge. It’s safe to retry.</p>:<p>Send {owner?.name} an in-app reminder?</p>}
        <div><Button type="button" size="sm" variant="secondary" disabled={busy} onClick={()=>setPhase("idle")}>Cancel</Button>
        <AccountPrimaryButton type="button" size="sm" disabled={busy} onClick={send}>{busy?"Sending…":phase==="error"?"Retry":"Send nudge"}</AccountPrimaryButton></div>
      </div>}
    </div>
    {children}
  </section>;
}

"use client";
import { useId, useState, useLayoutEffect, useRef, type ReactNode } from "react";
import { Tooltip } from "@/components/ui/Popover";
import { useScrollFade } from "@/components/ui/useScrollFade";
import { Plus, X, CaretDown, CheckCircle, ClipboardText, ArrowRight } from "@phosphor-icons/react";
import type { ManualTaskWithRelations as Task } from "@/lib/services/manual-tasks";
import type { agendaGroups } from "@/lib/hub-agenda";
import { Checkbox } from "@/components/ui/Checkbox";
import { TaskScheduleMenu } from "@/components/todos/TaskScheduleMenu";
import { CompactEmpty } from "@/components/futureglass/states";
import { toUKDateStr } from "@/lib/utils";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import {ContactAvatar} from "@/components/ui/Avatar";
import {taskIdentityRole} from "@/components/todos/TaskAssigneePicker";
import {HandoverDue} from "@/components/todos/TaskHandover";
import {assignmentDate,handoverTime} from "@/lib/task-handover";
import "./hub-work.css";

type Props={
  viewerId:string; groups:ReturnType<typeof agendaGroups>; today:string; editor:ReactNode; preview?:boolean;
  first:boolean; pending:Set<string>; completing:Set<string>; finishing:Set<string>;
  onEdit:(task:Task|"new")=>void; onClose:()=>void;
  onComplete:(task:Task)=>void; onDate:(task:Task,date:string|null)=>void;
};

function Group({name,list,expanded,actions}:{name:string;list:Task[];expanded:boolean;actions:Props}){
  const [limit,setLimit]=useState(5);
  const [open,setOpen]=useState(expanded);
  const id=useId();
  const toggle=useRef<HTMLButtonElement>(null);
  if(!list.length)return null;
  return <div className="agenda-group">
    <button ref={toggle} className="agenda-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}
      data-tone={name==="Overdue"?"red":"neutral"}>{name}<span>{list.length}</span><CaretDown/></button>
    <div id={id} className="agenda-fold" data-open={open} inert={!open}><div>
    {list.slice(0,limit).map((task,index)=>{
      const waiting=name==="Waiting on others" || name==="Completed by others";
      const assigned=waiting?assignmentDate(task):null;
      const latest=waiting?task.handovers?.find(e=>e.kind==="nudge" && e.to?.id===task.assignedTo?.id)?.at:null;
      const showNudge=latest && (!assigned || +new Date(latest)>+new Date(assigned)) && (!task.progressorNoteAt || +new Date(latest)>+new Date(task.progressorNoteAt));
      const date=task.dueDate?toUKDateStr(task.dueDate):"";
      const issue=name==="Needs reassignment";
      const person=waiting?(task.status==="done"?task.handovers?.find(e=>e.kind==="completed")?.actor??task.assignedTo:task.assignedTo):task.createdBy.id!==actions.viewerId?task.createdBy:null;
      const address=task.transaction?.propertyAddress.split(",")[0];
      return <div className="agenda-entry" key={task.id} data-leaving={actions.finishing.has(task.id)} style={{animationDelay:Math.min(index%5,4)*32+"ms"}}>
        <div className="work-task" data-checked={actions.completing.has(task.id)}>
        {!waiting && !issue && <Checkbox checked={actions.completing.has(task.id)} disabled={actions.pending.has(task.id)}
          label={<span className="sr-only">Complete {task.title}</span>} onChange={()=>actions.onComplete(task)}/>}
        {person && <ContactAvatar shimmer size={26} contact={person} image={person.image} identityRole={taskIdentityRole(person.role??"")}/>}
        <button className="work-title" disabled={actions.pending.has(task.id)} onClick={()=>actions.onEdit(task)}>
          <strong>{task.title}</strong>
          <small>{[address,issue?"Choose a new owner":person?(task.status==="done"?"By ":waiting?"With ":"From ")+person.name:null].filter(Boolean).join(" · ") || "Personal"}</small>
          {waiting && <span className="task-row-status">
            <HandoverDue task={task} today={actions.today}/>
            {task.status!=="done" && <span>{showNudge?"Nudged "+handoverTime(latest):task.progressorNote || (assigned?"Assigned "+handoverTime(assigned):"No update yet")}</span>}
          </span>}
        </button>
        {!waiting && !issue && <div className="agenda-schedule" data-overdue={!!date && date<actions.today}>
          {date && date!==actions.today && <time dateTime={date}>{new Date(date).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Europe/London"})}</time>}
          <TaskScheduleMenu circle today={actions.today} value={date} label={"Reschedule "+task.title}
          disabled={actions.pending.has(task.id)} onSave={value=>{if((value??"")!==date)actions.onDate(task,value)}}/></div>}
      </div></div>;
    })}
    {list.length>5 && <div className="agenda-more">
      {limit<list.length && <button className="oc-more" onClick={()=>{
        setLimit(limit+5);
        requestAnimationFrame(()=>document.getElementById(id)?.querySelectorAll<HTMLElement>(".work-title")[limit]?.focus());
      }}>Show {Math.min(5,list.length-limit)} more</button>}
      {limit>5 && <button className="oc-more" onClick={()=>{
        setLimit(5);
        toggle.current?.focus();
        toggle.current?.scrollIntoView({block:"nearest"});
      }}>Show fewer</button>}
    </div>}
    </div></div>
  </div>;
}

function AgendaProgress({done,total}:{done:number;total:number}){
  const segments=Array.from({length:Math.min(total,32)},(_,i)=><i key={i}/>);
  return <div className="agenda-progress">
    <div className="agenda-track" role="progressbar" aria-label="Daily progress" aria-valuemin={0} aria-valuenow={done} aria-valuemax={total}>
      <div>{segments}</div>
      <div className="agenda-fill" style={{clipPath:"inset(0 "+(100-100*done/total)+"% 0 0)"}}>{segments}</div>
    </div>
    <Tooltip neutral placement="bottom-end" triggerLabel="How daily progress is calculated" content="Includes overdue tasks and tasks due today.">
    <span aria-live="polite" aria-atomic="true"><AnimatedNumber value={done} duration={390}/> of <AnimatedNumber value={total} duration={390}/> done</span></Tooltip>
  </div>;
}

// Keep the agenda mounted so that returning from the editor preserves open groups.
function AgendaBody({editor,children}:{editor:ReactNode;children:ReactNode}){
  const frame=useRef<HTMLDivElement>(null);
  const active=useRef<HTMLDivElement>(null);
  const previous=useRef<HTMLElement|null>(null);
  const wasEditing=useRef(false);
  useLayoutEffect(()=>{
    if(editor){
      const focused=document.activeElement;
      if(focused instanceof HTMLElement && focused!==document.body)previous.current=focused;
      active.current?.querySelector<HTMLElement>("input:not([readonly]), textarea:not([readonly])")?.focus({preventScroll:true});
    }else if(wasEditing.current){
      const fallback=frame.current?.parentElement?.querySelector<HTMLButtonElement>(".oc-head button");
      (previous.current?.isConnected?previous.current:fallback)?.focus({preventScroll:true});
    }
    wasEditing.current=!!editor;
    const target=frame.current,content=active.current;
    if(!target || !content)return;
    const resize=()=>{target.style.height=content.offsetHeight+"px"};
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(content);
    return ()=>observer.disconnect();
  },[!!editor]);
  return <div ref={frame} className="agenda-frame">
    {editor && <div className="agenda-editor" ref={active}>{editor}</div>}
    <div className="agenda" hidden={!!editor} ref={editor?undefined:active}>{children}</div>
  </div>;
}

export function HubAgenda(props:Props){
  const {groups:g,editor}=props;
  const total=g.completed+g.remaining;
  const finishing=[...g.overdue,...g.current].filter(t=>props.finishing.has(t.id)).length;
  const viewport=useRef<HTMLDivElement>(null);
  const scrollPosition=useRef(0);
  useLayoutEffect(()=>{
    if(!editor && viewport.current)viewport.current.scrollTop=scrollPosition.current;
  },[!!editor]);
  const heading=useRef<HTMLButtonElement>(null);
  const hadPending=useRef(false);
  useLayoutEffect(()=>{
    if(hadPending.current && !props.pending.size && !editor && document.activeElement===document.body){
      (viewport.current?.querySelector<HTMLElement>(".agenda-toggle")??heading.current)?.focus({preventScroll:true});
    }
    hadPending.current=props.pending.size>0;
  },[props.pending,editor]);
  useScrollFade(viewport,!editor);
  return <div className="oc-checks work-card"><section className="oc-card fg-surface" aria-label="Today’s to-dos">
    <header className="oc-head"><h2 className="hw-card-title">Today’s to-dos</h2>
      <button ref={heading} className="hw-icbtn hw-action-circle" aria-label={editor?"Close editor":"Add to-do"} onClick={()=>editor?props.onClose():props.onEdit("new")}>
        {editor?<X size={16}/>:<Plus size={16}/>}</button>
    </header>
    <AgendaBody editor={editor}>
      {total>0 && <AgendaProgress done={g.completed+finishing} total={total}/>}
      <div className="agenda-scroll scroll-fade" ref={viewport} onScroll={event=>{if(!editor)scrollPosition.current=event.currentTarget.scrollTop}}><div>
      {!g.remaining && !g.unrouted.length && !g.requests.length && <CompactEmpty tone={props.first?"neutral":"positive"} icon={props.first?<ClipboardText size={20}/>:<CheckCircle weight="fill" size={20}/>}
        heading={props.first?"Your first to-do":"Nothing else due today"} text={props.first?"Use the plus to add a task.":"Your scheduled work is up to date."}/>}
      <Group name="Needs reassignment" list={g.unrouted} expanded actions={props}/>
      <Group name="Overdue" list={g.overdue} expanded actions={props}/>
      <Group name="Today" list={g.current} expanded actions={props}/>
      <Group name="Requests" list={g.requests} expanded actions={props}/>
      <Group name="Inbox" list={g.inbox} expanded={false} actions={props}/>
      <Group name="Upcoming" list={g.upcoming} expanded={false} actions={props}/>
      <Group name="Waiting on others" list={g.delegated} expanded={!g.remaining || g.delegated.some(t=>t.dueDate && toUKDateStr(t.dueDate)<props.today)} actions={props}/>
      <Group name="Completed by others" list={g.handedBack} expanded={false} actions={props}/>
      </div></div>
      <a className="oc-more" href={props.preview?"/dev/canonical?view=todo&immersive=1":"/agent/to-do"}>All to-dos <ArrowRight/></a>
    </AgendaBody>
  </section></div>;
}

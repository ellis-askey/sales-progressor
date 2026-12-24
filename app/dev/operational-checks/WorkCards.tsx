"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowCounterClockwise, ArrowRight, CalendarBlank, CaretDown, CaretLeft, CaretRight, Check, CheckCircle, ClipboardText, EnvelopeSimple, Link as LinkIcon, LinkBreak, Plus, X, ArrowUpRight, ChatCircleDots, FlagCheckered } from "@phosphor-icons/react";
import { Checkbox } from "@/components/ui/Checkbox";
import { DateField } from "@/components/ui/DateField";
import { FutureGlassSelect } from "@/components/ui/Select";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { CompactEmpty } from "@/components/futureglass/states";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { toUKDateStr } from "@/lib/utils";
import {SampleWork,chainStates,workStates} from "../canonical/HubWorkSpecimens";
import "./work-cards.css";
import "./comparison.css";

type Preview = { scenario: string; homes: string[][]; agent: boolean };
const size = 5;

function useUndo() {
  const feedback = useShellFeedback();
  return (title: string, restore: () => void) => {
    const pill = feedback.publish({ kind: "success", title, channel: "work-preview",
      onUndoTimeout: () => pill.remove(),
      actions: [{ label: "Undo", run: () => { restore(); pill.remove(); } }],
    });
  };
}

function Pages({ page, count, go }: { page: number; count: number; go: (page:number)=>void }) {
  if (count <= size) return null;
  return <nav className="oc-pager" aria-label="Page controls">
    <button className="hw-icbtn hw-action-circle" disabled={!page} aria-label="Previous page" onClick={()=>go(page-1)}><CaretLeft weight="bold"/></button>
    <span aria-live="polite">Showing {page*size+1}–{Math.min(count,(page+1)*size)} of {count}</span>
    <button className="hw-icbtn hw-action-circle" disabled={(page+1)*size>=count} aria-label="Next page" onClick={()=>go(page+1)}><CaretRight weight="bold"/></button>
  </nav>;
}

function Card({ title, scenario, tools, children }: { title:string; scenario:string; tools:ReactNode; children:ReactNode }) {
  const [failed,retry] = useState(scenario==="Unavailable");
  const loading = scenario==="Loading";
  return <div className="oc-checks work-card">
    <section className="oc-card fg-surface" aria-label={title}>
      <header className="oc-head"><h2 className="hw-card-title">{title}</h2>{!failed && !loading && tools}</header>
      {loading ? <div role="status" aria-label={"Loading "+title} className="work-sk">
        <span className="hw-sk"/>{[80,63,76,54].map(width=><div key={width}><i className="hw-sk"/><span className="hw-sk" style={{width:width+"%"}}/></div>)}
      </div> : failed ? <div className="oc-empty" role="alert">Couldn’t load {title.toLowerCase()}.
        <button className="oc-action" onClick={()=>retry(false)}>Try again</button></div> : children}
    </section>
  </div>;
}

function Clear({ heading, text, first=false }: {heading:string; text:string; first?:boolean}) {
  return <CompactEmpty tone={first?"neutral":"positive"} icon={first?<ClipboardText size={20}/>:<CheckCircle weight="fill" size={21}/>} heading={heading} text={text}/>;
}

function Tabs({ options, current, select }: {options:[string,number][]; current:string; select:(name:string)=>void}) {
  return <div className="work-tabs">
    {options.map(([name,count])=><button key={name} aria-pressed={name===current} onClick={()=>select(name)}>{name} <span>{count}</span></button>)}
  </div>;
}

type Task = { id:number; title:string; file:string; due:string; from?:string; done?:boolean };
function day(offset=0) {
  const date = new Date(toUKDateStr(new Date())+"T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+offset);
  return date.toISOString().slice(0,10);
}
const dateText = (date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});

function tasksFor({scenario, homes, agent}:Preview):Task[] {
  if (["First use","All clear"].includes(scenario)) return [];
  const titles = ["Call Sarah about the revised offer","Send the amended sales memo","Check cover for Friday’s handover","Confirm the management pack fee","Book a key collection","Check the title plan","Forward the EPC","Confirm access with the tenant","Review the lease extension","Call the broker","Collect the signed form","Arrange the final viewing"];
  const length = scenario==="Last check"?1:scenario==="Many items"?12:agent?3:5;
  const tasks:Task[] = titles.slice(0,length).map((title,id)=>({title,id,file:id===2?"":String(id%homes.length),due:day(id===0?-1:0),from:id===1?(agent?"Sam":"Jo Patel"):undefined}));
  if (length>1) tasks.push({id:20,title:"Arrange the valuation",file:"2",due:day(),done:true},{id:21,title:agent?"Send the viewing notes":"Call the buyer’s solicitor",from:agent?"Sam":"Ellis",file:"4",due:""},
    {id:22,title:"Check the parking space number",file:"1",due:""});
  return tasks;
}

function TaskForm({task,homes,save,close}:{task:Task; homes:string[][]; save:(task:Task)=>void; close:()=>void}){
  const [draft,set] = useState(task);
  return <form className="work-form" onKeyDown={e=>{if(e.key==="Escape")close()}} onSubmit={e=>{
    e.preventDefault(); if(draft.title.trim())save({...draft,title:draft.title.trim()});
  }}>
    <input autoFocus className="agent-input" aria-label="Task title" placeholder="What needs doing?" maxLength={140} required value={draft.title} onChange={e=>set({...draft,title:e.target.value})}/>
    <FutureGlassSelect subtle density="compact" label="Property" height={35} value={draft.file||"personal"}
      options={[{value:"personal",label:"Personal"},...homes.map(([label],i)=>({value:String(i),label}))]}
      onChange={value=>set({...draft,file:value==="personal"?"":value})}/>
    <div className="work-dates">{[["Today",day()],["Tomorrow",day(1)],["No date",""]].map(([label,value])=>
      <button key={label} type="button" aria-pressed={draft.due===value} onClick={()=>set({...draft,due:value})}>{label}</button>)}</div>
    <DateField className="agent-input" aria-label="Due date" value={draft.due} onChange={e=>set({...draft,due:e.target.value})}/>
    <div className="oc-actions"><button className="oc-action" disabled={!draft.title.trim()}><Check/>{task.title?"Save changes":"Add to-do"}</button>
      <button type="button" onClick={close}>Cancel</button></div>
  </form>;
}

function TaskRow({task,homes,edit,complete,checked}:{task:Task; homes:string[][]; edit:()=>void; complete:()=>void; checked:boolean}) {
  return <div className="work-task" data-checked={checked}>
    <Checkbox checked={checked} disabled={checked} onChange={complete} label={<span className="sr-only">Complete {task.title}</span>}/>
    <button className="work-title" disabled={checked} onClick={edit}><strong>{task.title}</strong><small>
      {task.file?homes[Number(task.file)][0]:"Personal"}{task.from && " · From "+task.from}
    </small></button>
    <button disabled={checked} onClick={edit} className="work-due" data-tone={task.due && task.due<day()?"red":"neutral"} aria-label={"Reschedule "+task.title}>
      <CalendarBlank size={14}/>{!task.due?"Schedule":task.due===day()?"Today":dateText(task.due)}
    </button>
  </div>;
}

function Todos(props:Preview) {
  const {homes,scenario}=props;
  const [tasks,setTasks]=useState(()=>tasksFor(props));
  // Keep the check animation independent of the visible page or filter.
  const timers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const [pending,mark]=useState<number[]>([]);
  useEffect(()=>{
    const activeTimers=timers.current;
    return ()=>activeTimers.forEach(timer=>clearTimeout(timer));
  },[]);
  function complete(task:Task){
    mark(ids=>[...ids,task.id]);
    timers.current.set(task.id,setTimeout(()=>{
      timers.current.delete(task.id);
      mark(ids=>ids.filter(id=>id!==task.id));
      save({...task,done:true});
    },400));
  }
  const [tab,select]=useState("Today");
  const [index,setPage]=useState(0);
  const [draft,edit]=useState<Task|null>(null);
  const undo=useUndo();
  const open=tasks.filter(t=>!t.done);
  const today=day();
  const groups:Record<string,Task[]>={
    Today:open.filter(t=>t.due && t.due<=today),
    Requests:open.filter(t=>t.from),
    Inbox:open.filter(t=>!t.due && !t.from),
    Upcoming:open.filter(t=>t.due>today),
  };
  const options = Object.entries(groups).filter(([name,list])=>name==="Today" || list.length).map(([name,list]):[string,number]=>[name,list.length]);
  const active=groups[tab].length?tab:"Today";
  const items=[...groups[active]].sort((a,b)=>a.due.localeCompare(b.due));
  const page=Math.min(index,Math.max(0,Math.ceil(items.length/size)-1));
  const done=tasks.filter(t=>t.done && t.due && t.due<=today).length;
  const total=done+groups.Today.length;
  function change(name:string){select(name);setPage(0);edit(null)}
  function save(task:Task){
    const previous=tasks.find(t=>t.id===task.id);
    setTasks(list=>previous?list.map(t=>t.id===task.id?task:t):[task,...list]);
    if(!task.done) edit(null);
    if(!task.done) change(!task.due?task.from?"Requests":"Inbox":task.due>today?"Upcoming":"Today");
    undo(task.done?"To-do completed":previous?"To-do updated":"To-do added",()=>{
      setTasks(list=>previous?list.map(t=>t.id===task.id?previous:t):list.filter(t=>t.id!==task.id));
      change(active);setPage(page);
    });
  }
  return <Card title="Today’s to-dos" scenario={scenario} tools={<div className="oc-total">
    {total>0 && <span aria-live="polite" className="work-progress">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="2.5" aria-hidden>
        <circle cx="10" cy="10" r="8" stroke="currentColor" opacity=".16"/>
        <circle cx="10" cy="10" r="8" stroke="var(--agent-success)" pathLength="1" strokeDasharray="1" strokeDashoffset={1-done/total} transform="rotate(-90 10 10)"/>
      </svg>{done} of {total} done</span>}
    <button className="hw-icbtn hw-action-circle" aria-label={draft?"Close editor":"Add to-do"} onClick={()=>edit(draft?null:{id:Date.now(),title:"",file:"",due:today})}>
      {draft?<X size={15}/>:<Plus size={16}/>}</button>
  </div>}>
    {draft?<TaskForm task={draft} homes={homes} save={save} close={()=>edit(null)}/>:
    <>
      {options.length>1 && <Tabs options={options} current={active} select={change}/>}
      {items.length?<div className="oc-list" key={active+page}>
        {items.slice(page*size,page*size+size).map(task=><TaskRow key={task.id} homes={homes} task={task} edit={()=>edit(task)} checked={pending.includes(task.id)} complete={()=>complete(task)}/>)}
        <Pages count={items.length} page={page} go={setPage}/>
      </div>:scenario==="First use" && !tasks.length?<Clear first heading="Your first to-do" text="Use the plus to add a task or a promise to follow up."/>:
        <Clear heading="You’re up to date" text="Nothing else is due today."/>}
    </>}
  </Card>;
}

const labels=["Needs setup","Check-ins","Push to exchange"];
const cases=[
  {group:0,home:0,status:"Onward purchase",copy:"The seller is buying another property. Add it above this sale in the chain.",next:"Add onward property",address:""},
  {group:0,home:1,status:"Position changed",copy:"Previously marked as chain-free. The seller has since added an onward purchase in Maldon.",next:"Review position",address:"6 Quay Street, Maldon"},
  {group:0,home:2,status:"Awaiting seller",copy:"The seller hasn’t answered the onward purchase question. Ask them to confirm before recording a decision.",next:"Ask seller",person:"Maya Green"},
  {group:0,home:4,status:"Link incomplete",copy:"An onward purchase was mentioned when the sale was relisted. Confirm the missing address.",next:"Complete details",address:""},
  {group:1,home:3,status:"8 days quiet",copy:"The buyer’s sale at 10 Duke Street is waiting on searches. Jo expected an update yesterday.",next:"Request update",person:"Jo Patel · Bishop & Co"},
  {group:1,home:5,status:"Update due",copy:"The agent above this sale promised to confirm the mortgage offer today.",next:"Request update",person:"Sam Green · Ash Homes"},
  {group:2,home:1,status:"2 outstanding",copy:"Target exchange in two working days. Confirm the remaining steps with the other links.",next:"Review steps",steps:["Buyer’s deposit received","Seller’s solicitor holds signed contract"]},
  {group:2,home:4,status:"1 outstanding",copy:"Proposed exchange tomorrow. The top of the chain is ready.",next:"Review steps",steps:["Completion date agreed throughout the chain"]},
];
type LinkItem = typeof cases[number] & {id:number; title:string; place:string; photo:string|null};

function chainRows({scenario,homes,agent}:Preview):LinkItem[] {
  const entries=scenario==="Many items"?[...cases,...Array.from({length:8},(_,n)=>cases[n%4])]:
    cases.slice(0,["All clear","First use"].includes(scenario)?0:scenario==="Last check"?1:cases.length);
  return entries.map((item,id)=>{
    const [title,place,image]=homes[item.home];
    return {...item,id,title:id>=cases.length?(id+3)+" Station Road":title,place,photo:image?"/dev/workspace-lab/house-"+image+".jpg":null};
  }).filter(item=>!agent || item.home!==4 && item.home!==5);
}

function ChainDetail({item,resolve}:{item:LinkItem;resolve:(message:string)=>void}){
  const [mode,setMode]=useState<"start"|"action"|"none">("start");
  const [address,setAddress]=useState(item.address??"");
  const [message,setMessage]=useState(item.group===0?"Could you confirm whether you’re buying another property as part of this move?":"Could you send an update on "+item.title+" and let me know if anything is holding things up?");
  const [checked,setChecked]=useState<string[]>([]);
  const cancel=<button onClick={()=>setMode("start")}>Back</button>;
  if(mode==="none")return <><strong>Confirm no chain for {item.title}?</strong>
    <p>This records that the sale has no linked purchase or sale.</p>
    <div className="oc-actions"><button className="oc-action" onClick={()=>resolve("No chain confirmed")}><Check/>Confirm no chain</button>{cancel}</div></>;
  if(mode==="action"){
    if(item.steps)return <><strong>Confirm the outstanding steps</strong>
      {item.steps.map(step=><div className="work-step" key={step}><Checkbox checked={checked.includes(step)} label={step}
        onChange={on=>setChecked(list=>on?[...list,step]:list.filter(s=>s!==step))}/></div>)}
      <div className="oc-actions"><button className="oc-action" disabled={checked.length!==item.steps.length} onClick={()=>resolve("Exchange steps confirmed")}><Check/>Confirm steps</button>{cancel}</div></>;
    if(item.person)return <><strong>To {item.person}</strong>
      <textarea className="agent-input" aria-label="Update request" value={message} onChange={e=>setMessage(e.target.value)}/>
      <div className="oc-actions"><button className="oc-action" disabled={!message.trim()} onClick={()=>resolve("Request simulated")}><EnvelopeSimple/>Simulate send</button>{cancel}</div></>;
    return <><strong>Onward purchase</strong>
      <input className="agent-input" placeholder="Property address" aria-label="Onward property address" value={address} onChange={e=>setAddress(e.target.value)}/>
      <div className="oc-actions"><button className="oc-action" disabled={!address.trim()} onClick={()=>resolve("Onward link confirmed")}><LinkIcon/>Confirm link</button>{cancel}</div></>;
  }
  return <><p>{item.copy}</p>
    <div className="oc-actions"><button className="oc-action" onClick={()=>setMode("action")}>{item.person?<EnvelopeSimple/>:item.steps?<ClipboardText/>:<LinkIcon/>}{item.next}</button>
      {item.group===0 && <button className="oc-secondary" onClick={()=>setMode("none")}><LinkBreak/>No chain</button>}
    </div></>;
}


function Chains(props:Preview){
  const [all,set]=useState(()=>chainRows(props));
  const [current,select]=useState(0);
  const [index,setPage]=useState(0);
  const [open,expand]=useState<number|null>(null);
  const undo=useUndo();
  const items=all.filter(item=>item.group===current);
  const page=Math.min(index,Math.max(0,Math.ceil(items.length/size)-1));
  const visible=items.slice(page*size,page*size+size);
  const active=open??visible[0]?.id;
  const options=labels.map((label,i):[string,number]=>[label,all.filter(row=>row.group===i).length]);
  function go(group:number,page=0){select(group);setPage(page);expand(null)}
  function resolve(item:LinkItem,message:string){
    const left=all.filter(row=>row.id!==item.id);
    set(left);
    const group=left.filter(row=>row.group===current);
    if(group.length){
      const next=Math.min(items.indexOf(item),group.length-1);
      go(current,Math.floor(next/size));expand(group[next].id);
    }else go(left[0]?.group??0);
    undo(message,()=>{set(all);go(current,page);expand(item.id)});
  }
  return <Card title="Chain actions" scenario={props.scenario} tools={all.length>0 && <div className="oc-total"><LinkIcon size={17}/>{all.length} remaining</div>}>
    {!all.length?props.scenario==="First use"?<Clear first heading="No chains yet" text="Sales needing a chain decision will appear here."/>:
      <Clear heading="Chains up to date" text="No outstanding actions across your chains."/>:
    <>
      <div className="work-wide"><Tabs options={options} current={labels[current]} select={name=>go(labels.indexOf(name))}/></div>
      <div className="work-narrow"><FutureGlassSelect label="Chain category" subtle value={labels[current]} onChange={name=>go(labels.indexOf(name))}
        options={options.map(([value,count])=>({value,label:value+" · "+count}))}/></div>
      <div className="oc-list" key={current+"-"+page}>
        {visible.map(item=><article key={item.id} data-open={active===item.id}>
          <button className="oc-row" aria-expanded={active===item.id} onClick={()=>expand(active===item.id?-1:item.id)}>
            <PropertyThumb size={36} photoUrl={item.photo}/>
            <span className="oc-label"><strong>{item.title}</strong><small>{item.place}</small></span>
            <span className="oc-status" data-tone={item.id===1?"red":current===1?"teal":current===2?"violet":"amber"}>{item.status}</span>
            <CaretDown size={14} className="oc-caret"/>
          </button>
          <div className="oc-reveal" inert={active!==item.id}><div><div className="oc-detail">
            <ChainDetail item={item} resolve={message=>resolve(item,message)}/>
          </div></div></div>
        </article>)}
        {!visible.length && <><Clear heading="All done here" text="There are no more actions in this group."/>
          <button className="oc-more" onClick={()=>go(all[0].group)}>Next action <ArrowRight/></button></>}
        <Pages page={page} count={items.length} go={n=>go(current,n)}/>
      </div>
    </>}
  </Card>;
}


const tones=["amber","teal","violet"];
const glyphs=[LinkIcon,ChatCircleDots,FlagCheckered];

function ChainClear({scenario}:{scenario:string}){
  return scenario==="First use"?<Clear first heading="No chains yet" text="Sales needing a chain decision will appear here."/>:
    <Clear heading="Chains up to date" text="No outstanding actions across your chains."/>;
}

function ChainBoard(props:Preview){
  const [rows,setRows]=useState(()=>chainRows(props));
  const [selected,setSelected]=useState<number|null>(null);
  const undo=useUndo();
  const active=rows.find(r=>r.id===selected);
  function finish(item:LinkItem,message:string){
    setRows(rows.filter(r=>r.id!==item.id));setSelected(null);
    undo(message,()=>{setRows(rows);setSelected(item.id)});
  }
  return <Card title="Chain actions" scenario={props.scenario} tools={rows.length>0 && <div className="oc-total">{rows.length} remaining</div>}>
    {!rows.length?<ChainClear scenario={props.scenario}/>:
    <div className="chain-board">
      {labels.map((label,i)=>{
        const Icon=glyphs[i];
        const lane=rows.filter(r=>r.group===i);
        return <section className="chain-lane" key={label} data-tone={tones[i]}>
          <h3><Icon size={17}/>{label}<span>{lane.length}</span></h3>
          {!lane.length && <small><CheckCircle weight="fill"/> Up to date</small>}
          {lane.map(row=><div className="chain-ticket" key={row.id} data-active={row===active}>
            <button aria-expanded={row===active} onClick={()=>setSelected(row===active?null:row.id)}>
              <PropertyThumb size={33} photoUrl={row.photo}/>
              <span>{row.title}<small>{row.status}</small></span>
              {row===active?<X/>:<ArrowUpRight/>}
            </button>
            {row===active && <div className="oc-detail"><ChainDetail item={row} resolve={message=>finish(row,message)}/></div>}
          </div>)}
        </section>;
      })}
    </div>}
  </Card>;
}

function WorkPreview({scenario,agent,chain=false}:Preview & {chain?:boolean}){
  const [state,select]=useState(scenario);
  const [revision,reset]=useState(0);
  const label=chain?"Chain actions state":"To-do state";
  return <div className="work-example">
    <div className="work-example-controls">
      <span>{chain?"Chain actions":"To-dos"}</span>
      <FutureGlassSelect subtle label={label} density="compact" height={34} radius={10} value={state}
        options={(chain?chainStates:workStates).map(value=>({value,label:value}))} onChange={select}/>
      <button type="button" className="hw-icbtn hw-action-circle" aria-label={"Reset "+label} title="Replay state" onClick={()=>reset(n=>n+1)}><ArrowCounterClockwise size={15}/></button>
    </div>
    <SampleWork key={state+revision} state={state} agent={agent} chain={chain}/>
  </div>;
}

export function WorkCards(props:Preview){
  return <>
    <h2 className="variant-name"><span>A</span>Original lists</h2>
    <div className="work-grid"><Todos {...props}/><Chains {...props}/></div>
    <h2 className="variant-name"><span>B</span>Daily agenda &amp; chain map</h2>
    <div className="work-grid"><WorkPreview {...props}/><WorkPreview {...props} chain/></div>
    <h2 className="variant-name"><span>C</span>Chain board</h2>
    <ChainBoard {...props}/>
  </>;
}

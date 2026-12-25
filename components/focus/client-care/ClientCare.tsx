"use client";

import {useMemo,useEffect,useRef,useState, type ReactNode} from "react";
import {CaretLeft,CaretRight,Phone,EnvelopeSimple,PencilSimple,Clock,CheckCircle,Pen,CalendarBlank,ChatCircleText,ArrowsClockwise,WarningCircle,UserPlus,ArrowLeft} from "@phosphor-icons/react";
import {CareFirstLook, type CareStart} from "./CareFirstLook";
import {AttentionUserPlus} from "@/components/ui/AttentionUserPlus";
import {ContactAvatar} from "@/components/ui/Avatar";
import {PropertyThumb} from "@/components/ui/PropertyThumb";
import {Tooltip} from "@/components/ui/Popover";
import {FutureGlassSelect as Select} from "@/components/ui/Select";
import {Button} from "@/components/arc/button/button";

import {SearchField} from "@/components/ui/SearchField";
import {ContactInfoPopover} from "@/components/ui/ContactInfoPopover";
import {PositiveEmpty,NeutralCardEmpty} from "@/components/futureglass/states";
import {SentEmailModal,type OpenEmail} from "@/components/transaction/SentEmailModal";
import {IntroCallDrawer} from "@/components/transaction/IntroCallDrawer";
import {getIntroCallDataAction,type IntroCallData} from "@/app/actions/intro-call";

import {CaretDown,MagnifyingGlass} from "@phosphor-icons/react";
import {CollectionFilterMenu,CollectionFilterChoice,CollectionFilterGroup} from "@/components/ui/CollectionMenus";
import {GlassTabs} from "@/app/dev/futureglass/liquid-glass";
import {GlassDrawer} from "@/components/ui/GlassDrawer";
import {Eye,EyeOff} from "lucide-react";
import {AnimatePresence,motion} from "motion/react";
import {useReducedMotion} from "@/lib/motion/use-reduced-motion";
import {useScrollFade} from "@/components/ui/useScrollFade";
import {CareSkeleton} from "./CareSkeleton";
import {useRouter} from "next/navigation";
import {useAgentToast} from "@/components/agent/AgentToaster";
import {changeCare} from "@/app/actions/client-care";
import {updateCareContacts} from "@/app/actions/client-care";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {careQueue,inCareTab as inTab,filters,matches,searchSide,assess,display as formatDay,planOf,today,type CareBook,type Side} from "./care";
import {CareEmail} from "./CareEmail";
import {InitialSchedule} from "./Schedule";
import {Editor,type Mode} from "./Editor";


const tabs=["Due","Upcoming","Everyone","Paused"];

const caption=(r:Side)=>r.people.map(p=>p.name).join(" & ")||"Add "+r.side.toLowerCase();
export function Circle({label,children,click,disabled=false,hint=true,expanded}:{hint?:boolean;expanded?:boolean;label:string;children:ReactNode;click:()=>void;disabled?:boolean}) {
  const button=<button aria-expanded={expanded} className="hw-icbtn hw-action-circle cc-circle" disabled={disabled} aria-label={label} onClick={click}>{children}</button>;
  return hint?<Tooltip passive content={label}>{button}</Tooltip>:button;
}
function ContactLaterIcon(){
  return <svg viewBox="0 0 32 32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" aria-hidden>
    <circle cx="16" cy="16" r="12"/>
    <path className="cc-hour" d="M16 16h6"/>
    <path className="cc-minute" d="M16 16V8"/>
  </svg>
}

function PreferencesIcon(){
  return <svg viewBox="0 0 32 32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" aria-hidden>
    <g className="cc-slider">
      <path d="M5 10h22" strokeDasharray="30 6" strokeDashoffset="25"/>
      <circle cx="13" cy="10" r="3"/>
    </g>
    <g className="cc-slider" transform="rotate(180 16 16)">
      <path d="M5 10h22" strokeDasharray="30 6" strokeDashoffset="25"/>
      <circle cx="13" cy="10" r="3"/>
    </g>
  </svg>
}

export function Picker({items,value,set,label}:{items:string[];value:string;set:(s:string)=>void;label:string}){
  return <div aria-label={label} role="group"><Select subtle density="compact" options={items.map(value=>({value,label:value}))} value={value} onChange={set} height={36} radius={12}/></div>
}
export function Faces({r,size,onEdit}:{r:Side;size:number;onEdit?:()=>void}){
  const buyer=r.side==="Buyer";
  return <span className={onEdit?"cc-faces cc-contacts":"cc-faces"}>
    {r.people.length?r.people.map((p,i)=>{
      const key=p.id??i;
      const face=<ContactAvatar key={key} art={false} shimmer size={size} contact={{name:p.name,roleType:buyer?"purchaser":"vendor"}}/>;
      if(!onEdit)return face;
      return <ContactInfoPopover key={key} name={p.name} label={r.side} triggerLabel={p.name} identityRole={buyer?"buyer":"seller"}
        email={p.email} phone={p.phone}
        action={{edit:!!(p.phone||p.email),label:p.phone||p.email?"Edit details":"Add details",onClick:onEdit}}>
        {face}
        <svg className="cc-book" style={{color:buyer?"#085041":"#0C447C"}} aria-hidden="true" viewBox="0 0 32 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="11" y="4" width="16" height="20" rx="2"/>
          <circle cx="19" cy="12" r="2.6"/>
          <path d="M14.7 19a4.5 4.5 0 0 1 8.6 0M27 9h1.5M27 14h1.5"/>
          <g className="cc-cover">
            <rect x="11" y="4" width="16" height="20" rx="2" fill="currentColor" fillOpacity=".12"/>
            <path d="M15 9h7" opacity=".8"/>
          </g>
        </svg>
      </ContactInfoPopover>
    }):<UserPlus size={size*.72}/>}
  </span>
}
type HubMode={
  edit:React.MutableRefObject<(()=>void)|null>;
  guard:React.MutableRefObject<((action:()=>void)=>void)|null>;
  save:(row:Side,msg:string)=>void;
  compose:(row:Side)=>void;
  previewIntro?:(row:Side)=>IntroCallData;
};
export function Workspace({hub,start,scenario="Populated",recover,initialRows,book,initialSide,initialView}:{start?:CareStart;hub?:HubMode;initialView?:"Paused"|"Upcoming";initialSide?:string;scenario?:string;recover?:()=>void;initialRows?:Side[];book?:CareBook}){
  const router=useRouter(),{toast}=useAgentToast();
  const day=book?.day??today,display=(s:string)=>formatDay(s,day);
  const [extra,restrict]=useState("All");
  const [folded,fold]=useState<string[]>([]);
  const [email,readEmail]=useState<OpenEmail|null>(null);
  const [intro,setIntro]=useState<{data:IntroCallData;side:"purchaser"|"vendor"}|null>(null);
  const [more,expand]=useState(false);
  const [editor,edit]=useState<Mode|null>(({ "Contact later":"later","Edit details":"details",Preferences:"preferences","Default frequency":"frequency"} as Record<string,Mode>)[scenario]??null);
  const [discard,ask]=useState<null|(()=>void)>(null);
  const dirty=useRef(false);
  function guard(action:()=>void){
    if(pending.current)return;
    if(editor&&dirty.current){ask(()=>action);return}
    action();
  }
  function toggle(mode:Mode|null){guard(()=>edit(mode===editor?null:mode))}
  const [busy,setBusy]=useState(false);
  const pending=useRef(false),feedback=useShellFeedback();
  useEffect(()=>{
    if(hub||!book||editor||intro||busy)return;
    const refresh=()=>{if(document.visibilityState==="visible")router.refresh()};
    const timer=setInterval(refresh,300000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
  },[book,router,editor,intro,busy]);
  const [samples,setRows]=useState(initialRows??[]);
  const rows=book?.rows??(hub?initialRows:undefined)??samples;
  useEffect(()=>{
    if(!hub)return;
    hub.guard.current=guard;
    hub.edit.current=()=>toggle("details");
    return ()=>{if(hub.guard.current===guard){hub.guard.current=null;hub.edit.current=null}};
  });
  const [sampleInterval,setIntervalDays]=useState(5);
  const interval=book?.interval??sampleInterval;
  const [query,search]=useState(scenario==="No matches"?"No such client":""),[side,filter]=useState("All");
  const requested=initialSide?rows.find(row=>row.id===initialSide):undefined;
  const [view,show]=useState(()=>requested?(requested.paused?"Paused":assess(requested,interval,day).state==="Up to date"?"Upcoming":"Due"):initialView??(scenario==="Paused"?"Paused":scenario==="All paused"?"Paused":scenario==="Postponed"?"Upcoming":"Due"));
  const [id,select]=useState<Side["id"]>(requested?requested.id:scenario==="Joint sellers"||scenario==="Partial joint details"?1:0),[detail,open]=useState(!!requested||!["Populated","Empty","Many clients","All up to date"].includes(scenario));
  const [drafts,setDrafts]=useState<Side["id"][]>([]);
  const [activeDraft,activate]=useState<Side["id"]|null>(null);
  function compose(client:Side){
    if(!client.people.some(p=>p.email)){edit("details");return}
    if(hub)return hub.compose(client);
    setDrafts(ids=>ids.includes(client.id)?ids:[...ids,client.id]);
    activate(client.id);
  }
  const [auto,showAuto]=useState(true);
  const reduced=useReducedMotion();
  const inline=editor==="later"||editor==="details"||editor==="preferences";
  const [fileId,setFileId]=useState<Side["id"]|null>(null);
  const file=rows.find(item=>item.id===fileId);
  const [notice,notify]=useState<{msg:string;undo:()=>void}|null>(null);
  const viewport=useRef<HTMLDivElement>(null);
  useScrollFade(viewport);
  useEffect(()=>{if(notice){const timer=setTimeout(()=>notify(null),7000);return ()=>clearTimeout(timer)}},[notice]);
  const all=useMemo(()=>rows.map(r=>assess(r,interval,day)),[rows,interval,day]);
  const found=all.filter(a=>(side==="All"||side===a.row.side)&&matches(a,extra)&&searchSide(a.row,query));
  const searching=!!query.trim();
  const list=careQueue(found,view,searching);
  const fallback=useRef<{key:string;next?:Side["id"]}>({key:""});
  const key=[query,view,side,extra].join("|");
  const current=list.find(x=>x.row.id===id)??(fallback.current.key===key?list.find(x=>x.row.id===fallback.current.next):undefined)??list[0], index=list.indexOf(current);
  const r=current?.row;
  const latest=current?.latest;
  useEffect(()=>{
    fallback.current={key,next:(list[index+1]??list[index-1])?.row.id};
    if(r&&r.id!==id)select(r.id);
    if(!r)open(false);
  },[key,r?.id,id,index,book,samples]);
  const previous=useRef(r?.id);
  useEffect(()=>{if(previous.current!==r?.id){edit(null);expand(false);previous.current=r?.id}},[r?.id]);
  useEffect(()=>{dirty.current=false},[editor,r?.id]);
  useEffect(()=>{fold([])},[key]);
  const filtered=side!=="All"||extra!=="All"||searching;
  function clear(){search("");filter("All");restrict("All");select(-1)}
  async function startIntro(client:Side){
    if(!client.transactionId){
      if(hub?.previewIntro)setIntro({data:hub.previewIntro(client),side:client.side==="Buyer"?"purchaser":"vendor"});
      else edit("call");
      return;
    }
    try{setIntro({data:await getIntroCallDataAction(client.transactionId),side:client.side==="Buyer"?"purchaser":"vendor"})}
    catch{toast.error("Couldn’t open the introduction. Try again.")}
  }
  function switchView(v:string){show(v);select(-1);open(false);viewport.current?.scrollTo(0,0)}
  function go(i:number){
    guard(()=>{select(list[i].row.id);open(true);fold(v=>v.filter(s=>s!==list[i].group))});

  }
  useEffect(()=>{
    const box=viewport.current, el=box?.querySelector<HTMLElement>('[aria-current="true"]');
    if(!box||!el)return;
    const y=el.offsetTop-box.scrollTop;
    if(y<16||y+el.offsetHeight>box.clientHeight-16)box.scrollTop=el.offsetTop-box.clientHeight/2;
  },[r?.id,detail]);
  async function persist(work:()=>Promise<void>,msg:string,undo?:()=>Promise<void>){
    if(pending.current)return;
    pending.current=true;setBusy(true);
    const handle=feedback.publish({title:"Saving changes",channel:"client-care"});
    try{
      await work();
      edit(null);
      const revert=()=>{handle.remove();if(undo)guard(()=>void persist(undo,"Change undone"))};
      if(!handle.id)toast.success(msg,undo?{action:{label:"Undo",onClick:revert}}:undefined);
      else if(undo)handle.patch({kind:"success",title:msg,actions:[{label:"Undo",run:revert}],onUndoTimeout:handle.remove});
      else handle.succeed(msg);
      router.refresh();
    }catch(e){
      const reason=e instanceof Error&&e.message==="unchanged"?"No changes to save":e instanceof Error&&e.message==="stale"?"Schedule changed. Refresh before editing.":e instanceof Error&&e.message==="date"?"Choose a future working day":e instanceof Error&&e.message==="duplicate"?"Email or phone already on this file":"Couldn’t save. Check details and retry.";
      if(handle.id)handle.fail(reason);else toast.error(reason);
    }finally{pending.current=false;setBusy(false)}
  }
  function restore(prior:Side){
    const plan=planOf(prior);
    if(plan.until&&plan.until<day){delete plan.until;delete plan.reason}
    return changeCare({id:String(prior.id),version:(prior.version??0)+1,plan});
  }
  function frequency(n:number){
    if(n===interval)return edit(null);
    if(book)return void persist(()=>changeCare({interval:n,prior:interval}),"Updates every "+n+" working "+(n===1?"day":"days"),()=>changeCare({interval,prior:n}));
    setIntervalDays(n);edit(null);notify({msg:"Contact schedule updated",undo:()=>setIntervalDays(interval)});
  }
  function save(updated:Side,msg:string){
    if(book){
      const prior=rows.find(row=>row.id===updated.id);
      if(!prior?.transactionId)return;
      const transactionId=prior.transactionId,id=String(prior.id);
      if(updated.people!==prior.people){
        return void persist(async()=>{
          const changed=updated.people.filter(p=>{
            const original=prior.people.find(c=>c.id===p.id);
            return !original||(p.name!==original.name||p.email!==original.email||p.phone!==original.phone);
          });
          if(!changed.length)throw Error("unchanged");
          const result=await updateCareContacts(transactionId,id,changed);
          if(!result.ok)throw Error("duplicate");
        },msg);
      }
      return void persist(()=>changeCare({id,version:prior.version??0,plan:planOf(updated)}),msg,()=>restore(prior));
    }
    if(hub){edit(null);hub.save(updated,msg);return}
    const next=list[index+1]??list[index-1];
    const future=assess(updated,interval);
    const move=updated.id===r?.id&&((future.state!==current.state&&view!=="Everyone")||(future.due!==current.due&&view==="Due"));
    setRows(rows.map(item=>item.id===updated.id?updated:item));
    if(move){select(next?.row.id??-1);if(!next)open(false)}
    edit(null);
    notify({msg,undo:()=>{setRows(rows);select(r?.id??-1);show(view);search(query);filter(side);open(detail)}});
  }
  const introDue=r?.canIntro&&!current?.last&&!!r?.people.length;
  const actions=r?(<><div><div className="cc-actions">
            {hub&&introDue&&!current.missing&&<Button size="sm" variant="secondary" onClick={()=>guard(()=>void startIntro(r))}>Intro call</Button>}
            {current.missing?<Button size="sm" onClick={()=>toggle("details")}><UserPlus/>{r.people.length?"Add details":"Add "+r.side.toLowerCase()}</Button>:<div className="oc-actions">
              {(!hub||!introDue||!!r.transactionId||!!hub.previewIntro)&&<button type="button" className="oc-action" onClick={()=>toggle(r.people.some(p=>p.phone)?"call":"details")}><Phone/>{r.people.some(p=>p.phone)?"Log call":"Add phone"}</button>}
              <button type="button" className="oc-action" onClick={()=>hub&&current.failed?toggle("details"):guard(()=>compose(r))}><EnvelopeSimple/>{hub&&current.failed?"Check email":r.people.some(p=>p.email)?"Email":"Add email"}</button></div>}
            {r.people.length>0&&<Circle label="Log an update" click={()=>toggle("note")}><Pen className="hw-writing-pen" aria-hidden/></Circle>}
            {!hub&&introDue&&<Button size="sm" variant="secondary" onClick={()=>guard(()=>void startIntro(r))}>Intro call</Button>}
            <Circle label="Contact later" expanded={editor==="later"} click={()=>toggle("later")}><ContactLaterIcon/></Circle>
            {!hub&&!current.missing&&<Circle label="Edit contact details" expanded={editor==="details"} click={()=>toggle("details")}><AttentionUserPlus/></Circle>}
            <Circle label="Contact preferences" expanded={editor==="preferences"} click={()=>toggle("preferences")}><PreferencesIcon/></Circle>
          </div>
          <AnimatePresence initial={false} mode="wait">
            {inline&&<motion.div onChangeCapture={()=>{dirty.current=true}}
              onPointerDownCapture={e=>{if((e.target as Element).closest(".cc-day-range"))dirty.current=true}}
              onClickCapture={e=>{if((e.target as Element).closest("button"))dirty.current=true}} key={editor} style={{overflow:"hidden"}}
              initial={{height:0,opacity:0,filter:"blur(4px)"}} animate={{height:"auto",opacity:1,filter:"blur(0px)"}}
              exit={{height:0,opacity:0,filter:"blur(4px)"}} transition={{duration:reduced?0:.26,ease:[.22,1,.36,1]}}>
              <Editor mode={editor} row={r} busy={busy} day={day} interval={interval} close={()=>edit(null)} save={save} fail={scenario==="Save failure"} frequency={frequency}/>
            </motion.div>}
          </AnimatePresence></div>
          {(r.until||r.paused||(!hub&&r.preference)||r.interval||r.primary)&&<div className="cc-hint">{[r.paused?"Check-ins paused":r.until?"Next contact "+display(r.until):r.interval?"Every "+r.interval+" working days":"",r.reason,hub?null:r.preference,r.primary].filter(Boolean).join(" · ")}
            {(r.paused||r.until)&&<button onClick={()=>guard(()=>save({...r,paused:false,until:undefined,reason:undefined},"Schedule resumed"))}>{r.paused?"Resume":"Remove date"}</button>}</div>}
          {current.failed&&<div className="cc-hint">{current.failed.title} on {display(current.failed.at)}<button onClick={()=>hub?guard(()=>compose(r)):toggle("details")}>{hub?"New email":"Check details"}</button></div>}
          {hub&&latest?.kind==="attempt"&&<div className="cc-hint">{latest.title} · {display(latest.at)}</div>}
          {latest?.kind==="incoming"&&<div className="cc-hint"><span><strong>{latest.title}</strong> {display(latest.at)}{latest.text&&<p>{hub&&latest.text.length>150?latest.text.slice(0,150)+"…":latest.text}</p>}</span>{!hub&&r.people.some(p=>p.email)&&<button onClick={()=>guard(()=>compose(r))}>New email</button>}</div>}
          </>):null;
  const progress=r?(<><section className="cc-changes"><h3>{current.last?"Since your last contact":"Progress so far"}</h3>
            {current.recent.slice(0,more?undefined:3).map((e,i)=><div key={e.title+e.at+i}><CheckCircle weight="fill"/>{e.title}<small>{display(e.at)}</small></div>)}
            {current.recent.length>3&&<button className="cc-link" onClick={()=>expand(!more)}>{more?"Show less":"Show "+(current.recent.length-3)+" more"}</button>}
            {!current.recent.length&&<p>{current.last?"No new milestones since your last update.":"No milestones recorded yet."}</p>}
            {r.waiting&&<div className="cc-waiting"><Clock/>{r.waiting}</div>}
          </section>
          </>):null;
  const property=r?(<><a className="cc-file-link" href={r.transactionId?"/agent/transactions/"+encodeURIComponent(r.transactionId):"#sample-file-"+r.id}
            onClick={e=>{if(!r.transactionId){e.preventDefault();setFileId(r.id)}}}>
            <PropertyThumb size={42} photoUrl={r.photo}/><div className="cc-who"><strong>{r.address}</strong><small>{r.town}</small></div></a>
          </>):null;
  if(scenario==="Loading")return <CareSkeleton/>;
  if(scenario==="Error")return <div className="cc-card cc-empty"><WarningCircle size={30}/>Couldn’t load client care.<Button onClick={recover}>Try again</Button></div>;
  return <>
    {notice&&<div className="cc-toast" role="status"><CheckCircle weight="fill" size={18}/>{notice.msg}<button onClick={()=>{notice.undo();notify(null)}}>Undo</button></div>}
    {hub ? r&&<div className="hc-work">
      <div className="hc-client">
        {property}
        {r.preference&&<small className="hc-pref">{r.preference}</small>}
        {current.partial&&!current.missing&&<button className="cc-link" onClick={()=>toggle("details")}>Add details for {r.people.filter(p=>!p.email&&!p.phone).map(p=>p.name).join(", ")}</button>}
      </div>
      <div className="hc-brief">
        <div><small>Last personal contact</small><strong>{current.last?current.last.title+" · "+display(current.last.at):"No contact recorded yet"}</strong></div>
        {current.automated&&<small>Automated update · {display(current.automated.at)}</small>}
        {progress}
      </div>
      <div className="hc-tools">{actions}</div>
    </div> : start && !rows.length ? <>
      <h1 className="sr-only">Client care</h1>
      <CareFirstLook inline={<InitialSchedule key={interval} interval={interval} day={day} busy={busy} save={frequency}/>} start={start} interval={interval} onFrequency={()=>toggle("frequency")} />
    </> : <>
    <h1 className="sr-only">Client care</h1>
    <div className="cc-grid" data-detail={detail&&!!r} data-empty={!r}>
      <section className="cc-card cc-queue" aria-label="Client queue">
        <div className="cc-filters"><SearchField futureGlass ariaLabel="Search clients and properties" placeholder="Search clients" value={query} onChange={v=>guard(()=>{search(v);select(-1)})}/>
          <CollectionFilterMenu title="Filter clients" count={Number(side!=="All")+Number(extra!=="All")} onClear={()=>guard(()=>{filter("All");restrict("All");select(-1)})}>
            {close=><><CollectionFilterGroup title="Client side">
              {["All","Buyer","Seller"].map(v=><CollectionFilterChoice key={v} selected={side===v}
                onSelect={()=>guard(()=>{filter(v);select(-1);close()})}>{v==="All"?"All clients":v+"s"}</CollectionFilterChoice>)}
            </CollectionFilterGroup>
            <CollectionFilterGroup title="Show across all clients">
              {filters.map(v=><CollectionFilterChoice key={v} selected={extra===v}
                onSelect={()=>guard(()=>{restrict(v);switchView(v==="All"?"Due":"Everyone");close()})}>{v==="All"?"All activity":v} ({all.filter(a=>(side==="All"||a.row.side===side)&&matches(a,v)).length})</CollectionFilterChoice>)}
            </CollectionFilterGroup></>}
          </CollectionFilterMenu>
          <Circle label={"Default contact every "+interval+" working "+(interval===1?"day":"days")} click={()=>toggle("frequency")}><CalendarBlank/><span className="cc-day-count">{interval}</span></Circle>
        </div>
        <GlassTabs<string> futureGlass size="sm" className="cc-list-tabs" aria-label="Client list"
          value={searching?"Everyone":view}
          options={tabs.map(value=>{
            const count=found.filter(a=>inTab(a,value)).length;
            return {value,"aria-label":value+" "+count,label:<span className="cc-tab-label">
              <span>{value}</span>
              <span className="cc-tab-total">
                <span className="hw-tab-count">{count}</span>
                {value==="Due"&&found.some(a=>a.state==="Overdue")&&<i className="hw-tab-dot" data-glass-indicator="" data-t="danger" aria-hidden/>}
              </span>
            </span>};
          })}
          onValueChange={v=>guard(()=>{search("");switchView(v)})}/>
        {extra!=="All"&&<button className="cc-applied" onClick={()=>guard(()=>restrict("All"))}>{extra} ×</button>}
        <div ref={viewport} className="cc-viewport scroll-fade"><div>
          {list.map(({row:a,label,state,group,failed},i)=><div key={a.id}>
            {(!i||group!==list[i-1].group)&&<h4><button aria-expanded={!folded.includes(group)} onClick={()=>fold(v=>v.includes(group)?v.filter(x=>x!==group):[...v,group])}>{group}<span>{list.filter(x=>x.group===group).length}</span><CaretDown/></button></h4>}
            {!folded.includes(group)&&<button className="cc-row" aria-current={a.id===r?.id} onClick={()=>go(i)}>
              <Faces r={a} size={33}/><span className="cc-who"><strong>{caption(a)}</strong><small>{a.side} at {a.address}</small></span>
              <span className="cc-age" data-status={state}>{failed&&<WarningCircle aria-label="Failed email" color="var(--red)" size={15}/>}{label}{a.events.find(e=>!["progress","note","auto"].includes(e.kind))?.kind==="incoming"&&<ChatCircleText size={15} aria-label="Incoming message"/>}</span>
            </button>}
          </div>)}
          {!r&&<div className="cc-empty">
            {!filtered&&rows.length>0&&view==="Due"?<PositiveEmpty heading="You’re all caught up" text={rows.every(x=>x.paused)?"All check-ins are paused.":"No personal updates are due today."}/>:
            <NeutralCardEmpty icon={<MagnifyingGlass/>} heading={filtered?"No matching clients":!rows.length?"No active sales":view==="Paused"?"No paused check-ins":"No upcoming check-ins"}
             text={filtered?"Try another name, property or phone number.":!rows.length?"Buyers and sellers will appear here when you add a sale.":"Choose another group to see your clients."}/>}
            {!!rows.length&&<Button variant="secondary" size="sm" onClick={()=>{clear();switchView("Everyone")}}>{filtered?"Clear search and filters":"See everyone"}</Button>}</div>}
        </div></div>
      </section>
      {r?<article className="cc-card cc-detail" aria-label="Client details">
        <header className="cc-property"><button className="cc-back" onClick={()=>guard(()=>open(false))} aria-label="Back to clients"><ArrowLeft size={18}/></button>
          {property}<Circle label="Previous client" hint={false} disabled={!index} click={()=>go(index-1)}><CaretLeft/></Circle><small>{index+1} of {list.length}</small>
          <Circle label="Next client" hint={false} disabled={index===list.length-1} click={()=>go(index+1)}><CaretRight/></Circle>
        </header>
        <div className="cc-body" key={r.id}>
          <div className="cc-profile"><Faces r={r} size={48} onEdit={()=>toggle("details")}/><div><small>{r.side}{r.people.length>1?"s":""}</small><h2>{caption(r)}</h2></div>
            <span className="cc-age" data-status={current.state}>{current.missing?"No phone or email":current.late>0&&!r.paused?current.late+" working "+(current.late===1?"day":"days")+" overdue":current.label}</span>
          </div>
          <div className="cc-context">
            {!current.last&&<span>{r.started?"No personal contact recorded since "+display(r.started):"No personal contact recorded"}</span>}
            {!r.paused&&!r.until&&<span>{current.last?"Next update": "First contact"} due {display(current.due)}</span>}
            {current.partial&&!current.missing&&<button className="cc-link" onClick={()=>toggle("details")}>{r.people.filter(p=>!p.email&&!p.phone).map(p=>p.name).join(", ")} · Add details</button>}
          </div>
          {actions}<div className="cc-signals">{[current.last,current.automated,current.changes[0]].map((e,i)=><div key={i}><small>{["Personal contact","Automated contact","Sale progress"][i]}</small><strong>{e?display(e.at):"None yet"}</strong></div>)}</div>
          <div className="cc-evidence">{progress}<section><div className="cc-history-head"><h3>Contact history</h3><button onClick={()=>showAuto(!auto)} aria-pressed={auto}><span className="lbi-eye cc-eye" data-show={!auto} aria-hidden="true"><Eye/><EyeOff/></span>Automated</button></div>
            <div className="cc-history">{r.events.filter(e=>e.kind!=="progress"&&(auto||e.kind!=="auto")).map((e,i)=><div key={i}>
              <i>{e.kind==="auto"?<ArrowsClockwise/>:e.kind==="incoming"?<ChatCircleText/>:e.kind==="note"?<PencilSimple/>:e.kind==="failed"?<WarningCircle/>:e.title.includes("mail")?<EnvelopeSimple/>:<Phone/>}</i>
              <div><strong>{e.title}</strong>
                {e.actor&&<small className="cc-actor"><ContactAvatar size={21} art={false} shimmer identityRole="progressor" image={e.actor.image} contact={{name:e.actor.name??"Team",roleType:"agent"}}/>{e.actor.name}</small>}
                {e.text&&(e.text.length>130?<details><summary>{e.text.slice(0,100)}…</summary><p>{e.text}</p></details>:<p>{e.text}</p>)}
                {e.emailId&&<button className="cc-link" onClick={()=>readEmail({id:e.emailId!,label:r.address})}>View email</button>}
              </div><small>{display(e.at)}{e.timestamp&&<div>{new Date(e.timestamp).toLocaleTimeString("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit"})}</div>}</small>
            </div>)}</div>
            {!r.events.some(e=>e.kind!=="progress"&&(auto||e.kind!=="auto"))&&<p>No contact history to show.</p>}
            {r.transactionId&&<a className="cc-link" href={"/agent/transactions/"+encodeURIComponent(r.transactionId)}>View property file →</a>}
          </section></div>
        </div>
      </article>:null}
    </div>
    </>}
    {intro&&<IntroCallDrawer glass data={intro.data} focusSide={intro.side} onClose={()=>{setIntro(null);router.refresh()}} onCompleted={()=>{setIntro(null);if(hub?.previewIntro&&r&&!r.transactionId)save({...r,events:[{kind:"personal",at:day,title:"Introduction call completed"},...r.events]},"Introduction completed");else router.refresh()}}/>}
    <SentEmailModal glass email={email} onClose={()=>readEmail(null)}/>
    {discard&&<GlassDrawer open mode="modal" futureGlassForm title="Discard your changes?" onClose={()=>ask(null)} footer={<div className="cc-foot"><Button variant="ghost" onClick={()=>ask(null)}>Keep editing</Button><Button onClick={()=>{dirty.current=false;edit(null);discard();ask(null)}}>Discard changes</Button></div>}>Your changes haven’t been saved.</GlassDrawer>}
    {drafts.map((draft,i)=>{
      const client=rows.find(item=>item.id===draft);
      return client&&<CareEmail key={draft} row={client} save={save} fail={scenario==="Save failure"}
        minimized={activeDraft!==draft} stackIndex={i} minimize={v=>activate(v?null:draft)}
        close={()=>{setDrafts(ids=>ids.filter(item=>item!==draft));if(book)router.refresh()}}/>;
    })}
    {file&&<GlassDrawer open futureGlassForm title={file.address} subtitle={file.town} onClose={()=>setFileId(null)} width={490}>
      <div className="cc-file">
        <div className="cc-property"><PropertyThumb size={64} photoUrl={file.photo}/><div><small>Sample property file</small><h3>{file.address}</h3>{file.town}</div></div>
        {rows.filter(item=>item.address===file.address&&item.town===file.town).map(item=><section key={item.id}>
          <div className="cc-profile"><Faces r={item} size={36}/><strong>{item.side}</strong></div>
          {item.people.map(p=><div key={p.name}><strong>{p.name}</strong><div>{[p.email,p.phone].filter(Boolean).join(" · ")}</div></div>)}
          {!item.people.length&&<p>No contact details yet</p>}
          {item.waiting&&<p>{item.waiting}</p>}
        </section>)}
        <section className="cc-changes"><h3>Sale progress</h3>
          {file.events.filter(e=>e.kind==="progress").map(e=><div key={e.title+e.at}><CheckCircle weight="fill"/>{e.title}<small>{display(e.at)}</small></div>)}
          {!file.events.some(e=>e.kind==="progress")&&<p>No milestones recorded yet.</p>}
        </section>
      </div>
    </GlassDrawer>}
    {editor&&!inline&&<Editor mode={editor} row={r} busy={busy} day={day} interval={interval} close={()=>edit(null)} save={save} fail={scenario==="Save failure"} frequency={frequency}/>}
  </>;
}

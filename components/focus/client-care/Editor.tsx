"use client";

import {useState} from "react";
import {LogUpdateModal} from "@/components/activity/LogUpdateModal";
import {GlassDrawer} from "@/components/ui/GlassDrawer";
import {AgentTextarea} from "@/components/ui/AgentTextarea";
import {GlassTabs} from "@/app/dev/futureglass/liquid-glass";
import {LabelInput} from "@/components/ui/LabelInput";
import {DayRange} from "./DayRange";
import {WorkingDate} from "./WorkingDate";
import {isWorkingDay} from "@/lib/emails/working-hours";
import {date as dayDate,elapsed} from "./care";
import {Pause,CalendarBlank,Plus,Minus} from "@phosphor-icons/react";
import {Button} from "@/components/arc/button/button";
import {FutureGlassSelect as Select} from "@/components/ui/Select";
import {normalizePhone,titleCaseKeepAcronyms} from "@/lib/utils";
import {logCommAction} from "@/app/actions/comms";
import {changeCare,promiseCallback} from "@/app/actions/client-care";
import {useRouter} from "next/navigation";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {useAgentToast} from "@/components/agent/AgentToaster";
import {after as add,display as formatDay,planOf,type Side,type Event,type Person} from "./care";

const titles={call:"Log call",note:"Log an update",frequency:"Contact frequency",preferences:"Contact preferences",later:"Contact later",details:"Contact details"};
export type Mode=keyof typeof titles;
type Props={mode:Mode;day:string;busy:boolean;row?:Side;interval:number;close:()=>void;save:(r:Side,msg:string)=>void;frequency:(n:number)=>void;fail:boolean};
function Choice({values,value,change,label}:{values:string[];value:string;change:(v:string)=>void;label:string}){
  return <Select subtle label={label} value={value} options={values.map(v=>({label:v,value:v}))} onChange={change} height={40} radius={11}/>
}
function Stepper({days,change}:{days:number;change:(n:number)=>void}){
  return <span className="cc-step">
    <button type="button" className="hw-icbtn hw-action-circle cc-circle" aria-label="One fewer working day" disabled={days<=1} onClick={()=>change(days-1)}><Minus/></button>
    <input aria-label="Working days between updates" inputMode="numeric" required value={days||""} onChange={e=>{if(/^\d{0,2}$/.test(e.target.value))change(Number(e.target.value))}}/>
    <button type="button" className="hw-icbtn hw-action-circle cc-circle" aria-label="One more working day" disabled={days>=90} onClick={()=>change(days+1)}><Plus/></button>
  </span>
}
const workingDays=(n:number)=>n+(n===1?" working day":" working days");

function ContactDelay({today,value,change}:{today:string;value:string;change:(day:string)=>void}){
  const days=elapsed(today,value);
  const [limit,setLimit]=useState(()=>Math.max(15,days));
  const setDays=(n:number)=>change(add(n,today));
  const readable=dayDate(value).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"});
  return <div className="cc-delay">
    <div className="cc-delay-control">
      <div className="cc-delay-caption"><span>Contact in</span><strong>{workingDays(days)}</strong></div>
      <DayRange label="Working days from today" position={days} max={limit} change={setDays} description={workingDays(days)+", "+readable}/>
      <div className="cc-stops">
        {(limit===15?[1,3,5,10,15]:[1,Math.round(limit/3),Math.round(2*limit/3),limit]).map(n=>
          <button type="button" key={n} aria-label={"In "+workingDays(n)} aria-pressed={days===n}
            style={{left:((n-1)/(limit-1)*100)+"%"}} onClick={()=>setDays(n)}>{n}</button>)}
      </div>
    </div>
    <WorkingDate key={value} label="Next contact" value={value} min={add(1,today)} change={d=>{setLimit(Math.max(15,elapsed(today,d)));change(d)}}/>
  </div>
}

function Schedule({day,days,change}:{day:string;days:number;change:(days:number)=>void}){
  const valid=Number.isInteger(days)&&days>=1&&days<=90;
  const position=Math.max(1,Math.min(90,Math.round(days)));
  return <div className="cc-schedule">
    <div className="cc-days">Every <Stepper days={days} change={change}/>{days===1?"working day":"working days"}</div>
    <DayRange label="Contact interval" position={position} max={90} change={change}/>
    <div className="cc-scale"><span>1 day</span><span>90 days</span></div>
    <GlassTabs futureGlass size="sm" aria-label="Quick intervals" className="cc-quick"
      options={[3,5,7,10,15].map(n=>({value:String(n),label:n+" days"}))}
      value={[3,5,7,10,15].includes(days)?String(days):null} onValueChange={v=>change(Number(v))}/>
    <div className="cc-example">
      <strong>{valid?"Contact today, next update due "+formatDay(add(days,day),day):"Choose between 1 and 90 working days"}</strong>
      <small>Personal contact restarts the clock. Weekends, bank holidays and office closures are skipped.</small>
    </div>
  </div>
}
export function Editor({mode,row,interval,close,save,frequency,fail,day:today,busy}:Props){
  const router=useRouter(),{toast}=useAgentToast();
  const feedback=useShellFeedback();
  const success=(msg:string)=>{if(!feedback.notify(msg).id)toast.success(msg)};
  const after=(n:number)=>add(n,today),display=(d:string)=>formatDay(d,today);
  const [days,setDays]=useState(mode==="frequency"?interval:row?.interval??interval);
  const [outcome,setOutcome]=useState("Spoke to client");
  const [error,setError]=useState("");
  const [attempt,tried]=useState(false);
  const [later,date]=useState(row?.until&&row.until>today?row.until:after(1));
  const [reason,explain]=useState(row?.reason??"");
  const [pause,hold]=useState(!!row?.paused);
  const [customDays,override]=useState(!!row?.interval);
  const [pref,prefer]=useState(row?.preference??"Any method");
  const [person,primary]=useState(row?.primaryId??"");
  const [people,update]=useState<Person[]>(row?.people.length?row.people:[{name:"",email:"",phone:""}]);
  const [callback,setCallback]=useState(after(1));
  function failure(){
    if(!fail||attempt)return;
    tried(true);
    return "Couldn’t save. Your changes are still here. Try again.";
  }
  const contacts=people.filter(p=>p.name).map((p,i)=>({...p,id:p.id??String(i),roleType:row?.side==="Buyer"?"purchaser":"vendor"})).sort((a,b)=>Number(b.id===person)-Number(a.id===person)||Number(!!b.phone)-Number(!!a.phone));
  if(row&&(mode==="call"||mode==="note"))return <LogUpdateModal glass transactionId={row.transactionId??"preview-"+row.id} contacts={contacts}
    propertyHeader={{line1:row.address,location:row.town,photoUrl:row.photo}} onClose={close}
    clientCare={{method:mode,callOptions:<div className="cc-edit">
        {contacts.filter(c=>c.phone).map(c=><small key={c.id}>{c.name}　{c.phone}</small>)}
        <Choice label="Call outcome" values={["Spoke to client","No answer","Voicemail left","Spoke and promised a call"]} value={outcome} change={setOutcome}/>
        {outcome==="Spoke and promised a call"&&<><WorkingDate key={callback} label="Call back on" value={callback} min={after(1)} change={setCallback}/><small>We’ll add a separate to-do for this call. Sending an email won’t clear it.</small></>}
        {outcome==="No answer"&&!row.paused&&<small>Try again on {display(after(1))}. This won’t count as personal contact.</small>}
        {outcome==="Voicemail left"&&<small>Leaving a message counts as personal contact.</small>}
      </div>,
      async save(method,inbound,ids,text){
        const message=failure(); if(message)return message;
        const retry=after(1);
        const promised=method==="call"&&!inbound&&outcome==="Spoke and promised a call";
        if(promised&&(callback<=today||!isWorkingDay(dayDate(callback))))return "Choose a future working day.";
        const who=contacts.filter(c=>ids.includes(c.id)).map(c=>c.name).join(" & ");
        const missed=method==="call"&&outcome==="No answer";
        const voicemail=method==="voicemail"||method==="call"&&outcome==="Voicemail left";
        const kind=method==="note"?"note":inbound?"incoming":missed?"attempt":"personal";
        const title=kind==="note"?"Team note":inbound?"Incoming "+method+" from "+who:kind==="attempt"?(method==="call"?outcome:"Voicemail")+" for "+who:voicemail?"Voicemail left for "+who:method==="call"?"Spoke to "+who:"Logged "+method+" to "+who;
        if(row.transactionId){
          if(method==="whatsapp")return "Choose a supported method.";
          if(promised){
            await promiseCallback(String(row.id),ids,callback,text);
            success("Call logged. To-do added for "+display(callback));close();router.refresh();return;
          }
          const attempt=kind==="attempt";
          await logCommAction({transactionId:row.transactionId,
            type:method==="note"||attempt?"internal_note":inbound?"inbound":"outbound",
            method:method==="note"?null:attempt||voicemail?"voicemail":method==="call"?"phone":method,
            contactIds:method==="note"?contacts.map(c=>c.id):ids,
            content:attempt?title+". "+text:text,visibleToClient:false});
          if(attempt&&!row.paused){
            try{
              await changeCare({id:String(row.id),version:row.version??0,plan:{...planOf(row),until:retry,reason:"Retry call"}});
              const msg="Attempt logged. Retry "+display(retry);
              const handle=feedback.publish({title:msg,channel:"client-care",kind:"success"});
              const undo=async()=>{
                handle.remove();
                const prior=planOf(row);
                if(prior.until&&prior.until<today){delete prior.until;delete prior.reason}
                try{await changeCare({id:String(row.id),version:(row.version??0)+1,plan:prior});success("Retry date removed");router.refresh()}
                catch{if(!feedback.error("Couldn’t restore the previous date").id)toast.error("Couldn’t restore the previous date")}
              };
              if(handle.id)handle.patch({actions:[{label:"Undo",run:undo}],onUndoTimeout:handle.remove});
              else toast.success(msg,{action:{label:"Undo",onClick:undo}});
            }catch{if(!feedback.error("Attempt logged. Set the retry date manually.").id)toast.error("Attempt logged. Set the retry date manually.")}
          }else success(method==="note"?"Note saved":attempt?"Attempt logged":inbound?"Incoming contact logged":voicemail?"Voicemail logged":"Contact logged");
          close();router.refresh();return;
        }
        const entry:Event={kind,at:today,title,text};
        save({...row,events:[entry,...row.events],...(kind==="personal"?{until:undefined,reason:row.paused?row.reason:undefined}:kind==="attempt"&&!row.paused?{until:retry,reason:"Retry call"}:{})},
          promised?"Call logged. To-do preview for "+display(callback):kind==="personal"?"Contact logged":kind==="attempt"&&!row.paused?"Try again on "+display(retry):"Update logged");
      }}}/>;
  const custom=mode==="frequency"||mode==="preferences";
  function submit(){
    if(custom&&(!Number.isInteger(days)||days<1||days>90))return setError("Choose 1 to 90 working days.");
    if(mode==="later"&&!pause&&(!later||later<=today||!isWorkingDay(dayDate(later))))return setError("Choose a future working day.");
    if(mode==="later"&&pause&&!reason.trim())return setError("Add a reason for pausing check-ins.");
    if(mode==="details"){
      const edits=people.filter((p,i)=>p.name!==row?.people[i]?.name||p.email!==row?.people[i]?.email||p.phone!==row?.people[i]?.phone);
      if(!edits.length)return close();
      if(edits.some(p=>!p.name.trim()||(!p.email.trim()&&!p.phone.trim())))return setError("Add a name and an email or phone number for the contact you’re editing.");
      if(edits.some(p=>p.phone&&(!/^\+?[0-9 ().-]+$/.test(p.phone)||!/^\d{7,15}$/.test(p.phone.replace(/\D/g,"")))))return setError("Check the phone number, including the area or country code.");
    }
    const message=failure(); if(message)return setError(message);
    if(mode==="frequency")return frequency(days);
    if(!row)return;
    if(mode==="preferences")save({...row,preference:pref==="Any method"?undefined:pref,primaryId:person||undefined,primary:people.find((p,i)=>(p.id??String(i))===person)?.name,interval:customDays?days:undefined},"Preferences saved");
    if(mode==="later")save({...row,until:pause?undefined:later,paused:pause,reason:reason.trim()},pause?"Check-ins paused":"Next contact "+display(later));
    if(mode==="details")save({...row,people:people.map((p,i)=>p===row.people[i]?p:({...p,name:titleCaseKeepAcronyms(p.name.trim()),email:p.email.toLowerCase().trim(),phone:normalizePhone(p.phone)||""}))},"Contact details saved");
  }
  const footer=<div className="cc-foot">
    {mode==="later"&&<button type="button" className="cc-link cc-pause" onClick={()=>hold(!pause)}>{pause?<><CalendarBlank/>Choose a return date</>:<><Pause weight="fill"/>Pause until I resume</>}</button>}<Button size="sm" variant="ghost" onClick={close}>Cancel</Button><Button size="sm" loading={busy} disabled={busy} form={"cc-"+mode} type="submit">{mode==="later"?pause?"Pause check-ins":row?.until?"Update date":"Set date":"Save"}</Button></div>;
  const form=<form className="cc-edit" id={"cc-"+mode} onSubmit={e=>{e.preventDefault();submit()}}>
      {mode==="frequency"&&<Schedule day={today} days={days} change={setDays}/>}
      {mode==="preferences"&&<>
        <div className="cc-preferences">
          <div className="cc-picker">Working days between updates<Stepper days={days} change={n=>{override(true);setDays(n)}}/></div>
          <Choice label="Preferred method" values={["Any method","Email only","Phone preferred","Morning calls","Afternoon calls"]} value={pref} change={prefer}/>
        </div>
        {people.length>1&&<Select subtle label="Main contact for calls" value={person} options={[{value:"",label:"Either contact"},...people.map((p,i)=>({value:p.id??String(i),label:p.name}))]} onChange={primary} height={40} radius={11}/>}
        {customDays?<button type="button" className="cc-link" onClick={()=>{override(false);setDays(interval)}}>Use my default ({interval} days)</button>:<small>Using your default. Individual arrangements follow the file.</small>}
      </>}
      {mode==="later"&&<>
        {!pause&&<ContactDelay today={today} value={later} change={date}/>}
        <label>{pause?"Reason":"Reason (optional)"}
          <AgentTextarea resizable maxLength={2000} rows={3} value={reason} placeholder="Add a note for next time" onChange={e=>explain(e.target.value)}/>
        </label>
        {pause&&<small>This pauses check-ins for everyone on this file’s {row?.side.toLowerCase()} side. Automated updates continue.</small>}
      </>}
      {mode==="details"&&people.map((p,i)=>{
        const patch=(key:string,value:string)=>update(people.map((item,j)=>i===j?{...item,[key]:value}:item));
        return <div className="cc-edit cc-person" key={i}>
          <LabelInput fullWidth size="app" label={row?.side+"’s name"} value={p.name} onBlur={e=>patch("name",titleCaseKeepAcronyms(e.target.value))} onChange={e=>patch("name",e.target.value)}/>
          <LabelInput fullWidth size="app" label="Email" type="email" value={p.email} onChange={e=>patch("email",e.target.value.toLowerCase())}/>
          <LabelInput fullWidth size="app" label="Phone" type="tel" value={p.phone} onBlur={e=>{const v=normalizePhone(e.target.value);if(v!==p.phone)patch("phone",v)}} onChange={e=>patch("phone",e.target.value)}/>
        </div>
      })}
      {error&&<div role="alert">{error}</div>}
    </form>;
  if(mode!=="frequency")return <section className="cc-inline" aria-label={titles[mode]}
    onKeyDown={e=>{if(e.key==="Escape"&&!e.defaultPrevented)close()}}>
    <h3>{titles[mode]}</h3>
    {form}
    {footer}
  </section>;
  return <GlassDrawer futureGlassForm mode="modal" open title={titles[mode]} subtitle="Default for clients without their own schedule" width={480} onClose={close} footer={footer}>
    {form}
  </GlassDrawer>
}

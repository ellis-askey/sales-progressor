"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {CaretRight,EnvelopeSimple,Buildings,ArrowBendUpLeft,Tray} from "@phosphor-icons/react";
import {Button} from "@/components/arc/button/button";
import {Select} from "@/components/ui/Select";
import {LabelInput} from "@/components/ui/LabelInput";
import {Skeleton} from "@/components/ui/Skeleton";
import {isValidEmail} from "@/lib/utils";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {beginClientAction} from "./ClientFeedback";
import {Help,Reveal} from "./BrandStudio";
import {DomainGuide,instructionText,type Domain} from "./SenderDNS";
import {senderFixture,simulateSender,responses,type Identity,type Task} from "./sender-simulation";
import {SenderConfirmation,SenderEnvelope,SenderPaths,VerificationWalkthrough,CurrentSender,Recovery} from "./SenderPanels";
import "./sender-studio.css";

type Props={base:string;demo?:string;name:string;logo:ReactNode};
type Step="home"|"choose"|"single"|"domain"|"verify"|"records";
const pause=()=>new Promise(resolve=>setTimeout(resolve,500));
const rejection="We couldn’t confirm this link. Check the inbox and copy the full link from the latest verification email.";
const matched=(data:Identity)=>!!data.domain&&data.senderEmail?.split("@")[1]?.toLowerCase()===data.domain.domain.toLowerCase();
function resume(data:Identity):Step{
 if(data.senderVerified||!data.senderEmail)return "home";
 if(matched(data))return data.domain?.status==="verified"?"home":"records";
 return "verify";
}
export function SenderHelp(){
 return <Help title="How your email works">
  {([[Buildings,"Agency identity","The agency name, logo and branding clients see."],[EnvelopeSimple,"Sending address","Verify one address by email or prove control of a domain through DNS."],[ArrowBendUpLeft,"Reply address","Where a reply goes. It may depend on the sale, the assigned person or the type of email."],[Tray,"Incoming replies","A separate mailbox connection lets us read eligible replies and match them to sales. Sender setup doesn’t connect a mailbox."]] as const).map(([Icon,title,body])=>
    <div className="bs-info" key={title}><Icon size={17}/><div><strong>{title}</strong><p>{body}</p></div></div>)}
 </Help>;
}

export function SenderLoading({records=false}:{records?:boolean}){
 const line=(width:string,height:number)=><Skeleton variant="block" width={width} height={height} style={{backgroundColor:"var(--agent-border-default)"}}/>;
 return <div className="bs-stack" role="status" aria-label="Loading sender settings">
   {records?<><div className="sd-group">{line("35%",18)}{line("55%",28)}{line("75%",38)}</div><div className="sd-record fg-surface-inset">{line("40%",18)}{line("90%",44)}{line("80%",44)}</div></>:<div className="sd-summary"><div className="bs-stack">{line("60%",22)}{line("90%",14)}{line("50%",40)}</div>
    <div className="sd-envelope fg-surface-inset">{line("50%",18)}{line("80%",14)}{line("70%",14)}{line("90%",13)}</div>
   </div>}
 </div>;
}

export function SenderStudio({base,demo,name,logo}:Props){
 const path=base+"/sender";
 const shell=useShellFeedback();
 const [data,set]=useState<Identity>();
 const [step,stage]=useState<Step>("home");
 const [address,edit]=useState("");
 const [link,paste]=useState("");
 const [linkError,reject]=useState("");
 const [error,warn]=useState("");
 const [failure,fail]=useState(0);
 const [busy,work]=useState("");
 const [result,diagnose]=useState("");
 const [message,tell]=useState("");
 const [outcome,choose]=useState(demo==="DNS failure"?"Provider unavailable":demo==="Partial DNS"?"Partial DNS":demo==="DNS pending"?"Not recognised":demo==="Verification failed"?"Link rejected":demo==="IT failure"?"IT failure":demo==="Resend failure"?"Resend failure":"Success");
 const [touched,touch]=useState(false);
 const [uncertain,flag]=useState(false);
 const lock=useRef(false),version=useRef(0),target=useRef<HTMLDivElement>(null);
 const active=useRef<ReturnType<typeof beginClientAction>|null>(null);
 const [away,leave]=useState(false);
 const [handoffError,handoff]=useState("");
 const [checkingDemo,processing]=useState(demo==="Verification processing");
 useEffect(()=>{
   if(!checkingDemo)return;
   const timer=setTimeout(()=>{processing(false);reject(rejection)},2400);
   return ()=>clearTimeout(timer);
 },[checkingDemo]);
 const summary=useRef<HTMLDivElement>(null);
 function move(next:Step){
   stage(next);reject("");warn("");tell("");touch(false);paste("");
   requestAnimationFrame(()=>{
     const panel=next==="home"?summary.current:target.current;
     panel?.focus({preventScroll:true});
     if(panel&& (panel.getBoundingClientRect().top<70||panel.getBoundingClientRect().top>innerHeight*.7))panel.scrollIntoView({block:"start",behavior:"instant"});
   });
 }
 function denied(code:number){
   fail(code);handoff("");set(undefined);paste("");edit("");warn("");tell("");diagnose("");
 }
 async function load(retry=false){
   const id=++version.current;
   fail(0);
   try{
     let next:Identity;
     if(demo){
       if(!retry&&["Loading","DNS loading"].includes(demo))return;
       if(demo==="Restricted"||demo==="Expired session"||!retry&&demo==="Unavailable"){fail(demo==="Restricted"?403:demo==="Expired session"?401:500);return}
       next=senderFixture(demo,name);
     }else{
       const res=await fetch(path+"?example=owner",{cache:"no-store"});
       if(version.current!==id)return;
       if(res.redirected||[401,403].includes(res.status)){denied(res.redirected?401:res.status);return}
       if(!res.ok)throw Error();
       next=await res.json();
       if(!next||typeof next.senderVerified!=="boolean"||next.senderEmail!==null&&typeof next.senderEmail!=="string")throw Error();
     }
     if(version.current!==id)return;
     set(next);flag(false);warn("");
     if(!data||retry){
       if(retry){paste("");diagnose("");handoff("")}
       const initial:Step=demo==="Choose method"?"choose":demo==="Domain entry"?"domain":["Address entry","Invalid address","Replacing sender"].includes(demo??"")?"single":resume(next);
       stage(initial);
       if(!retry||!address)edit(demo==="Invalid address"?"sales@":demo==="Replacing sender"?"office@example.test":next.senderEmail??"");
       touch(demo==="Invalid address");
       if(demo==="Invalid link"||demo==="Verification failed")reject(rejection);
       if(demo==="Resend failure")warn("We couldn’t confirm another request. Wait a moment before retrying.");
       if(demo==="DNS failure")warn("We couldn’t reach the verification service. Your records are still here.");
       if(demo==="DNS pending"||demo==="Partial DNS")diagnose("The sending domain hasn’t been confirmed yet.");
       if(demo==="IT failure")handoff("We couldn’t confirm the instruction email. Check the address and try again.");
     }
     return next;
   }catch{if(version.current===id){if(data){flag(true);warn("We couldn’t refresh the current sender. Reload before continuing.")}else fail(500)}}
 }
 useEffect(()=>{
   void load().then(next=>{
     if(next&&!demo&&next.senderEmail&&!next.senderVerified&&next.method==="single"){
       void run("check",undefined,next);
     }
   });
   return ()=>{version.current++;active.current?.clear()};
 },[]);
 async function run(task:Task,to?:string,input=data,requested=address):Promise<boolean>{
   if(!input||lock.current||uncertain||demo==="Read only")return false;
   const current=input;
   const email=requested.trim().toLowerCase();
   const domain=current.domain;
   const submitted=task==="domain"||task==="single";
   const checking=task==="check";
   const id=version.current;
   lock.current=true;reject("");work(task);handoff("");warn("");tell("");
   if(task==="dns"||submitted)diagnose("");
   const op=beginClientAction(shell,task==="it"?"Sending instructions…":task==="dns"?"Checking DNS…":"Updating sender…",!demo&&!checking);
   active.current=op;
   try{
     let next:Identity|undefined=current;
     let confirmed=false;
     if(demo){
       await pause();
       if(version.current!==id)return false;
       if(demo!=="Start setup")choose("Success");
       if(outcome==="Rate limited"&&task==="it"){handoff("Too many requests. Wait before sending again.");return false}
       if(outcome==="Provider unavailable"||outcome==="IT failure"&&task==="it"||outcome==="Resend failure"&&task==="resend")throw Error();
       if(outcome==="Link rejected"&&task==="confirm-link"){reject(rejection);return false}
       if(submitted&&/^[^@]+@(gmail\.com|outlook\.com)$/i.test(email)){warn("Use an address on the agency’s own domain.");return false}
       next=simulateSender(current,task,email,outcome==="Not recognised"||outcome==="Partial DNS"?outcome:"Success");
       confirmed=next.domain?.status==="verified";
     }else{
       const url=task==="it"?"/api/agent/send-instructions-email":task==="dns"?path+"/domain/"+encodeURIComponent(domain!.id)+"/check":path+(task==="domain"?"/domain":"/single");
       const payload=task==="it"?{to,domain:domain!.domain,records:instructionText(domain!)}:task==="dns"?undefined:task==="domain"?{email}:task==="single"?{action:"create",email}:task==="confirm-link"?{action:task,link:link.trim()}:{action:task};
       const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
       if(id!==version.current)return false;
       if(res.redirected||res.status===401||res.status===403){denied(res.redirected?401:res.status);return false}
       const reply=await res.json();
       if(id!==version.current)return false;
       if(!res.ok){
         if(res.status===429){(task==="it"?handoff:warn)("Too many requests. Wait before trying again.");return false}
         if(res.status===400&&task!=="it"&&typeof reply.error==="string"){(task==="confirm-link"?reject:warn)(reply.error);return false}
         throw Error();
       }
       if(task==="dns"){
         if(typeof reply.valid!=="boolean"||reply.domain?.id!==domain?.id)throw Error();
         confirmed=reply.valid;
         next={...current,domain:reply.domain};
       }else if(task==="confirm-link"||checking){
         if(!reply.verified){if(!checking)reject(rejection);return false}
       }else if(task==="domain"){
         if(!reply.domain?.id)throw Error();
       }else if(reply.ok!==true)throw Error();
       if(submitted||checking||task==="confirm-link"||task==="dns"&&confirmed){
         next=await load();
         if(!next)return false;
         // The summary endpoint may return an older agency domain. Keep the
         // exact record set returned by this request for this session.
         if((task==="domain"||task==="dns")&&reply.domain&&next.domain?.id!==reply.domain.id&&next.senderEmail?.split("@")[1]===reply.domain.domain)next={...next,domain:reply.domain};
       }
     }
     set(next);
     if(task==="dns"&&!confirmed){diagnose("The sending domain hasn’t been confirmed yet. Check the entries or allow more time.");return false}
     if(task!=="resend"&&task!=="it"){
       move(task==="single"&&!next.senderVerified?"verify":resume(next));
       edit(next.senderEmail??"");
     }
     if(checking)return true;
     if(task==="resend")paste("");
     const text=task==="it"?"Instructions submitted":task==="resend"?"Verification email requested again":task==="dns"?"Domain authenticated":task==="domain"?"Domain configuration saved":task==="single"?"Address submitted":"Address verification confirmed";
     if(!demo)op.success(text);else if(task!=="it")tell(text+" (preview)");
     return true;
   }catch{
     if(id===version.current&&!checking){
       (task==="it"?handoff:warn)(task==="it"?"Couldn’t confirm the handoff. Check with your contact before retrying.":task==="dns"?"Couldn’t confirm the DNS check. Check your connection and try again.":task==="resend"?"Couldn’t confirm a new email request. Please wait before retrying.":"Couldn’t confirm the change. Reload the sender before trying again.");
       if(submitted||task==="confirm-link")flag(true);
     }
     return false;
   }finally{op.clear();active.current=null;lock.current=false;work("")}
 }
 if(failure===403||failure===401)return <div className="sd-group"><strong>{failure===401?"Sign in again":"Sender settings are restricted"}</strong>
   <p>{failure===401?"Your session has ended. Sign in again to continue.":"Only the business owner can manage sending for a linked agency."}</p></div>;
 if(failure)return <div className="sd-group"><strong>Sender settings unavailable</strong><p>We couldn’t load the current configuration.</p><div><Button variant="secondary" onClick={()=>void load(true)}>Try again</Button></div></div>;
 if(!data)return <div className="sd-root"><SenderLoading records={demo==="DNS loading"}/></div>;
 const d=data;
 const current=d.example;
 const activeAddress=d.senderVerified&&!!d.senderEmail;
 const activation=!activeAddress&&matched(d)&&d.domain?.status==="verified";
 const pending=!!d.senderEmail&&!activeAddress;
 const domainReady=step==="domain"&&d.domain?.status==="verified"&&d.domain.domain===address.trim().toLowerCase().split("@")[1];
 const same=address.trim().toLowerCase()===d.senderEmail?.toLowerCase();
 const valid=isValidEmail(address)&&address.trim().split("@").length===2;
 // A matching pending domain can also have an inbox request. The API
 // does not persist which route the owner chose.
 const mailbox=step==="single";
 const duplicate=same&&(mailbox?activeAddress||pending&&!matched(d):activeAddress&&domainReady);
 const blocked=!!busy||uncertain||checkingDemo;
 const read=demo==="Read only";
 function start(){move("choose")}
 const home=step==="home";
 const editing=mailbox||step==="domain";
 const explanation=current?.tier===4?"Clients can already receive emails branded for "+name+" through Sales Progressor. Your own sending address is optional.":current?.tier===3?"This example uses an address on the agency’s authenticated domain.":current?.tier===2?"This agency’s verified address is in use. You can set a separate address for your work with them.":activeAddress?"This address is verified for "+name+".":"Check the current sender before making changes.";
 const cancel=<button type="button" className="hw-quiet sd-quiet" disabled={blocked} onClick={()=>move("home")}>{pending?"Close setup":"Cancel"}</button>;
 const recovery=error&&<Recovery title={uncertain?"Check the current sender":step==="records"?"DNS check unsuccessful":step==="verify"?"Email request unsuccessful":"Couldn’t save the address"}>{error}</Recovery>;
 return <div className="sd-root" data-step={step}>
   {demo==="Start setup"&&<div className="sd-test">
     <Select label="Simulated response" height={40} radius={10} value={outcome} options={responses.map(value=>({value,label:value}))} onChange={choose} disabled={!!busy}/>
     <p>Simulation only. Use example data. No messages or DNS changes.</p>
     {pending&&<Button variant="secondary" disabled={blocked} onClick={()=>{paste("");leave(!away);move(resume(d))}}>{away?"Resume saved setup":"Leave setup"}</Button>}
   </div>}
   {away?<p>Setup paused in this example. Resume to see the same pending address and records.</p>:<>
   {demo==="Refreshing"&&<p role="status">Refreshing sender settings…</p>}
   {home?<div ref={summary} tabIndex={-1} className="sd-home">
    <Reveal><div className="sd-summary">
     <div className="sd-intro">
      {activeAddress&&!uncertain?<SenderConfirmation data={d} help={<SenderHelp/>}/>:<>
       <div className="sd-inline"><h3>{uncertain?"Last known sender":current?.tier===4?"Send with Sales Progressor":"Current sending identity"}</h3><SenderHelp/></div>
       {current&&<p>{uncertain?"This example may be out of date.":explanation}</p>}
      </>}
      {pending&&<div className="sd-group"><strong className={activation?"fa-ok":"fa-warn"}>{activation?"Domain authenticated, address awaiting activation":"Awaiting verification"}</strong><strong>{d.senderEmail}</strong></div>}
      {read?<p>Only the business owner can change this configuration.</p>:<div className="fa-actions">
       {pending&&<Button variant="accountPrimary" disabled={blocked} loading={busy==="domain"} onClick={()=>{if(activation)void run("domain",undefined,d,d.senderEmail!);else move(resume(d))}}>{activation?"Use this address":"Resume setup"}</Button>}
       <Button variant={pending||activeAddress?"secondary":"accountPrimary"} disabled={blocked} onClick={start}>{activeAddress?"Change sending address":pending?"Change address":"Set up a sending address"}<CaretRight size={15}/></Button>
      </div>}
     </div>
     <SenderEnvelope data={d} logo={logo}/>
    </div></Reveal>{recovery}
   </div>:<>
    <CurrentSender data={d} stale={uncertain} logo={logo}/>
    <div ref={target} tabIndex={-1} className="sd-work">
     <Reveal key={step}>
      {step==="choose"?<>
       <div className="fa-line sd-stage-title"><h3>Choose how to verify</h3>{cancel}</div>
       <SenderPaths disabled={blocked} select={move}/>
      </>:editing?<form className="sd-form" noValidate onSubmit={e=>{e.preventDefault();touch(true);if(valid&&!blocked&&!duplicate)void run(mailbox?"single":"domain")}}>
       <div className="sd-intro"><small>{mailbox?"Email verification":"Domain authentication"}</small>
       <h3>{mailbox?"Which inbox can you open?":"Which address should appear on emails?"}</h3>
       <p>{mailbox?"Enter a work address on the agency’s domain. You’ll need the verification link from this inbox.":"Enter the full work email. We’ll find or prepare its DNS records. An authenticated domain can activate this address straight away."}</p></div>
       <div className="sd-group">
       <LabelInput label="Sending email address" type="email" fullWidth size="app" density="standard" value={address} invalid={touched&&!valid} locked={blocked} onBlur={()=>touch(true)} onChange={e=>{edit(e.target.value.toLowerCase());warn("")}}/>
       {touched&&!valid&&<p role="alert">Enter a complete work email address.</p>}
       {duplicate&&activeAddress?<p>This is already your verified address.</p>:same&&pending?<p>Resume the existing request without starting again.</p>:d.senderEmail&&<div className="sd-note fg-surface-inset"><strong>Replacing {d.senderEmail}</strong><p>Submitting replaces this address immediately. While verification is pending, another eligible agency or platform address is used. There’s no automatic undo.</p></div>}
       {recovery}
       <div className="fa-actions"><Button type="submit" variant="accountPrimary" disabled={blocked||!valid||duplicate} loading={busy===step}>
         {mailbox?"Request verification":domainReady?"Use this address":"Get DNS records"}</Button>
         {same&&pending&&<Button type="button" variant="secondary" disabled={blocked} onClick={()=>move(resume(d))}>Resume setup</Button>}
         <Button type="button" variant="secondary" disabled={blocked} onClick={()=>move("choose")}>Back</Button>{cancel}</div></div>
      </form>:<>
       <div className="sd-stage-head">
        <div><h3>{step==="verify"?"Verify your email":"Domain setup"}</h3>
         <div className="sd-inline"><span className="fa-warn">Pending</span><strong>{d.senderEmail}</strong></div>
        </div>
        <div className="fa-actions">
         <button type="button" className="hw-quiet sd-quiet" disabled={blocked} onClick={start}>Change address</button>
         {cancel}
        </div>
       </div>
       {step==="records"&&d.domain?<DomainGuide key={d.domain.id} domain={d.domain} demo={demo} busy={busy} error={error} disabled={blocked} handoffError={handoffError} result={result} check={()=>void run("dns")} send={to=>run("it",to)}/>:
        <VerificationWalkthrough link={link} paste={v=>{paste(v);reject("")}} error={linkError} blocked={blocked} busy={checkingDemo?"confirm-link":busy} demo={demo} verify={()=>void run("confirm-link")} resend={()=>void run("resend")}/>}
       {step==="verify"&&recovery}
       {matched(d)&&d.domain?.status!=="verified"&&<button className="hw-quiet sd-quiet sd-alternative" disabled={blocked} onClick={()=>move(step==="records"?"verify":"records")}>{step==="records"?"Already have a verification email? Use the link":"Use saved DNS records"}</button>}
      </>}
     </Reveal>
    </div>
   </>}
   {uncertain&&<div><Button variant="secondary" onClick={()=>void load(true)}>Reload sender</Button></div>}
   {message&&<p role="status">{message}</p>}</>}
 </div>;
}

"use client";
import {useEffect,useState,useRef,type ReactNode} from "react";
import {Button} from "@/components/arc/button/button";
import {LabelInput} from "@/components/ui/LabelInput";
import {Checkbox} from "@/components/ui/Checkbox";
import {DomainAuthFlow} from "@/components/verified-emails/DomainAuthFlow";
import type {SenderStatus} from "./SenderDomainSection";
import type {InboundStatus} from "./ClientInboundSection";
import {BrandSkeleton,Choices,Help,Reveal,Unavailable} from "./BrandStudio";
import {Clock,EnvelopeSimple,ShieldCheck,FolderOpen} from "@phosphor-icons/react";

type Sender=SenderStatus&{example?:{name:string;from:string;replyTo:string;tier:number}};
type Props={base:string;demo?:string;name:string;logo:ReactNode};
const pause=()=>new Promise(r=>setTimeout(r,550));
function useConnection<T>(endpoint:string,demo:string|undefined,fixture:()=>T){
 const [data,set]=useState<T>();
 const [failed,fail]=useState(0);
 const [retry,again]=useState(0);
 const [busy,start]=useState("");
 const [error,warn]=useState("");
 const [message,report]=useState("");
 const sequence=useRef(0);
 async function refresh(){
   const version=++sequence.current;
   fail(0);
   try{
    if(demo){
      await pause();
      if(version!==sequence.current)return;
      if(!retry&&demo==="Loading")return;
      if(!retry&&/Restricted|Unavailable/.test(demo)){fail(demo==="Restricted"?403:500);return}
      const next=fixture();set(next);return next;
    }
    const response=await fetch(endpoint,{cache:"no-store"});
    if(version!==sequence.current)return;
    if(!response.ok){fail(response.status);return}
    const next:T=await response.json();
    if(version===sequence.current){set(next);return next}
   }catch{if(version===sequence.current)fail(500)}
 }
 useEffect(()=>{void refresh();return ()=>{sequence.current++}},[endpoint,retry]);
 async function run(key:string,fn:()=>Promise<void>){
   if(busy)return;
   start(key);warn("");report("");
   try{await fn()}catch{warn("Couldn’t confirm that change. Check your connection and try again.")}
   finally{start("")}
 }
 const view=endpoint.includes("/inbound")?"Replies":"Sender";
 const pending=failed?<Unavailable restricted={failed===403} retry={()=>again(v=>v+1)}/>:<BrandSkeleton view={view}/>;
 return {data,set,pending,failed,refresh,run,busy,error,warn,report,message};
}

function Address({value}:{value:string}){
 const split=value.indexOf("@")+1;
 return split?<>{value.slice(0,split)}<wbr/>{value.slice(split)}</>:<>{value}</>;
}

export function SenderStudio({base,demo,name,logo}:Props){
 const path=base+"/sender";
 const [step,show]=useState("status");
 const [method,choose]=useState("Mailbox");
 const [address,change]=useState("");
 const [link,paste]=useState("");
 const [verified,confirm]=useState(false);
 const model=useConnection<Sender>(path+"?example=owner",demo,()=>{
   const ready=demo==="Verified",waiting=demo==="Pending verification"||demo==="Verification failed";
   const from=ready?"sales@example.test":"updates@thesalesprogressor.co.uk";
   return {senderEmail:waiting||ready?"sales@example.test":null,senderVerified:ready,domain:null,method:waiting||ready?"single":null,
     example:{name:"Alex at "+name,from,replyTo:ready?from:"Sale-specific reply address",tier:ready?1:4}};
 });
 const {data:s,busy,error,message}=model;
 const pending=s?.method==="single"&&s.senderEmail&&!s.senderVerified;
 const checked=useRef(false);
 useEffect(()=>{
   if(!pending||demo||checked.current)return;
   checked.current=true;
   void fetch(path+"/single",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"check"})})
     .then(async r=>{if(r.ok&&(await r.json()).verified)await model.refresh()}).catch(()=>{});
 },[pending,path,demo]);
 if(!s||model.failed)return model.pending;
 const domain=s.domain;
 const editing=step==="edit";
 const mode=editing?"edit":pending?"verify":domain&&domain.status!=="verified"&&!s.senderVerified?"dns":"status";
 const example=s.example;
 const active=s.senderVerified&&s.senderEmail;
 const begin=()=>{paste("");change(s.senderEmail??"");show("edit");model.warn("");model.report("")};
 function send(action:string){
   void model.run(action,async()=>{
     const isDomain=action==="create"&&method==="Domain";
     if(demo){
       await pause();
       if(demo==="Verification failed"||demo==="Action fails"){model.warn("Verification failed. Check the address or request a fresh link.");return}
       if(isDomain){
         model.set({...s!,senderEmail:address.trim(),method:"domain",senderVerified:false,domain:{id:"demo",domain:"example.test",status:"pending",dkimValid:false,spfValid:false,cnameRecords:[]}});
       }else if(action!=="resend"){
         const ok=action==="confirm-link";
         const senderEmail=ok?s!.senderEmail:address.trim();
         model.set({...s!,senderEmail,senderVerified:ok,method:"single",example:ok?{name:"Alex at "+name,from:senderEmail!,replyTo:senderEmail!,tier:1}:example});
       }
     }else{
       const r=await fetch(path+(isDomain?"/domain":"/single"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(isDomain?{email:address.trim()}:{action,...(action==="create"?{email:address.trim()}:action==="confirm-link"?{link:link.trim()}:{})})});
       const result=await r.json();
       if(!r.ok||(action==="confirm-link"&&!result.verified)){model.warn(result.error||"Verification failed. Check the details and try again.");return}
       if(action!=="resend")await model.refresh();
     }
     paste("");show("status");confirm(action==="confirm-link");
     model.report(action==="resend"?"Verification email sent again.":action==="confirm-link"?"Sending address verified.":"");
   });
 }
 return <div className="bs-grid">
  <div className="bs-inset fg-surface-inset">
   <div className="fa-line"><h3>What clients see</h3><Help title="How addresses are selected"><p>This example is for a sale assigned to you. Another progressor’s name or mailbox can differ.</p><p>When replies use a sale-specific address, TSP files them against that sale and forwards them to the progressor.</p></Help></div>
   {example?<div className="bs-paper bs-stack">
     <div className="fa-actions">{logo}<div><p>Sender name</p><strong className="bs-title">{example.name}</strong></div></div>
     <div className="bs-fact"><p>From</p><strong><Address value={example.from}/></strong></div>
     <div className="bs-fact"><p>Reply to</p><strong><Address value={example.replyTo}/></strong></div>
   </div>:<p>Sender details unavailable.</p>}
   {example&&<p>{example.tier===4?"Platform default":example.tier===3?"Authenticated agency domain":"Verified agency address"} for sales assigned to you.</p>}
  </div>
  <Reveal key={mode}>
   {mode==="status"?<>
     <h3>{active?"Verified sending address":"Sending address"}</h3>
     <p>{active||"Using your own sending address is optional. Verify a mailbox or authenticate the agency’s domain."}</p>
     <div><Button variant={active?"secondary":"accountPrimary"} onClick={begin}>{active?"Change email address":"Set up sending address"}</Button></div>
   </>:mode==="edit"?<>
     <h3>Verify a sending address</h3>
     <Choices label="Verification method" options={["Mailbox","Domain"]} value={method} change={choose}/>
     <p>{method==="Mailbox"?"We’ll send a link to the agency mailbox. You’ll need access to that inbox.":"You’ll need someone who can add DNS records to the agency’s domain."}</p>
     <form className="bs-stack" onSubmit={e=>{e.preventDefault();send("create")}}>
       <LabelInput type="email" size="app" fullWidth label="Sending email address" value={address} locked={!!busy} onChange={e=>change(e.target.value)}/>
       <div className="fa-line"><Button type="button" variant="ghost" disabled={!!busy} onClick={()=>show("status")}>Cancel</Button>
       <Button type="submit" variant="accountPrimary" loading={!!busy} disabled={!address.trim()||!!busy}>{method==="Mailbox"?"Send verification email":"Get DNS records"}</Button></div>
     </form>
   </>:mode==="dns"&&domain&&demo?<><h3>Domain verification pending</h3><p>DNS records and verification are disabled in this example.</p><Button variant="secondary" onClick={begin}>Change address</Button></>:mode==="dns"&&domain?<DomainAuthFlow domain={domain} checkBase={path+"/domain"} onVerified={()=>void model.refresh()}/>:<>
     <strong className="fa-warn">Verification pending</strong><h3>{s.senderEmail}</h3>
     <p>Paste the verification link from the email sent to this address.</p>
     <LabelInput type="text" size="app" fullWidth label="Verification link" value={link} locked={!!busy} onChange={e=>paste(e.target.value)}/>
     <div className="fa-actions"><Button variant="accountPrimary" loading={busy==="confirm-link"} disabled={!link.trim()||!!busy} onClick={()=>send("confirm-link")}>Verify address</Button>
       <Button variant="secondary" loading={busy==="resend"} disabled={!!busy} onClick={()=>send("resend")}>Resend email</Button>
       <Button variant="ghost" disabled={!!busy} onClick={begin}>Change address</Button></div>
   </>}
   {(error||demo==="Verification failed")&&<p role="alert">{error||"Verification failed. Request a fresh link."}</p>}
   {message&&<strong role="status" className={verified?"fa-ok":""}>{message}</strong>}
  </Reveal>
 </div>
}

function MailboxChoice({title,children,click,microsoft=false}:{title:string;children:ReactNode;click:()=>void;microsoft?:boolean}){
 return <button className="bs-provider" type="button" onClick={click}>
  {microsoft?<svg width="22" height="22" viewBox="0 0 23 23" aria-hidden><path fill="#f25022" d="M0 0h11v11H0z"/><path fill="#7fba00" d="M12 0h11v11H12z"/><path fill="#00a4ef" d="M0 12h11v11H0z"/><path fill="#ffb900" d="M12 12h11v11H12z"/></svg>:<EnvelopeSimple size={22}/>}
  <span><strong>{title}</strong><small>{children}</small></span>
 </button>
}
export function RepliesStudio({base,demo,name,returned}:{base:string;demo?:string;name:string;returned?:string|null}){
 const url=base+"/inbound";
 const [form,open]=useState(demo==="App password"||demo==="Invalid credentials"?"imap":"");
 const [address,change]=useState<string>();
 const [password,secret]=useState("");
 const [consent,agree]=useState(false);
 const model=useConnection<InboundStatus>(url,demo,()=>{
   const linked=["Connected","First sync","Reconnect","Check failed","Disconnect"].includes(demo??"");
   return {outlookConfigured:true,mailbox:"sales@example.test",connection:linked?{email:"sales@example.test",provider:"outlook",displayName:name,lastSyncedAt:demo==="First sync"?null:new Date(Date.now()-6*60000).toISOString(),needsReconnect:demo==="Reconnect",lastError:demo==="Check failed"?"Sync unavailable":null}:null};
 });
 const [disconnect,ask]=useState(demo==="Disconnect");
 const {data,busy,error,failed,message}=model;
 if(!data||failed)return model.pending;
 const c=data.connection;
 const email=address??data.mailbox??c?.email??"";
 const back=()=>{open("");secret("");agree(false);model.warn("");model.report("")};
 const connect=(method:"outlook"|"imap"|"disconnect")=>model.run(method,async()=>{
   if(demo){
     await pause();
     if(method==="outlook"){model.report("Microsoft sign-in is disabled in this example.");return}
     if(demo==="Invalid credentials"){model.warn("Check your mailbox address and app password.");return}
     model.set({...data,connection:method==="disconnect"?null:{provider:"imap",displayName:null,email,lastError:null,lastSyncedAt:null,needsReconnect:false}});
   }else{
     if(method==="outlook"){window.location.assign(url+"/outlook");return}
     const r=await fetch(url+"/"+method,method==="disconnect"?{method:"POST"}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:email.trim(),password,consent})});
     if(!r.ok){const body=await r.json().catch(()=>({}));model.warn(body.error||"Couldn’t update the mailbox. Try again.");return}
     secret("");await model.refresh();
   }
   ask(false);back();model.report(method==="disconnect"?"Mailbox disconnected.":"Mailbox connected.");
 });
 const reconnect=()=>c?.provider==="outlook"?connect("outlook"):open("imap");
 return <div className="bs-grid">
   <Reveal key={form||c?.email||"choose"}>
     {form==="imap"?<>
       <h3>Connect with IMAP</h3>
       <p>Use an app password from the provider’s security settings. Keep your usual login password private.</p>
       <form className="bs-stack" autoComplete="off" onSubmit={e=>{e.preventDefault();if(!demo&&email.trim()&&password.trim()&&consent)void connect("imap")}}>
         <LabelInput type="email" size="app" fullWidth autoComplete="off" label="Mailbox address" locked={!!busy} value={email} onChange={e=>change(e.target.value)}/>
         {demo?<p>App password entry is disabled in this example.</p>:<LabelInput field="Password" type="password" size="app" fullWidth autoComplete="off" label="App password" locked={!!busy} value={password} onChange={e=>secret(e.target.value)}/>}
         <Checkbox label="I have permission to connect this mailbox and read its incoming mail." checked={consent} disabled={!!busy} onChange={agree}/>
         <div className="fa-line"><Button type="button" variant="ghost" onClick={back} disabled={!!busy}>Back</Button><Button type="submit" variant="accountPrimary" loading={!!busy} disabled={!!demo||!!busy||!consent||!email.trim()||!password.trim()}>Connect mailbox</Button></div>
       </form>
     </>:c?<>
       <div><p>{c.provider==="outlook"?"Microsoft":"IMAP"}</p><strong className="bs-title">{c.email}</strong></div>
       <div className="bs-stack">
        <strong className={c.lastError||c.needsReconnect?"fa-warn":c.lastSyncedAt?"fa-ok":""}>
         {c.needsReconnect?"Authorisation required":c.lastError?"Last check failed":c.lastSyncedAt?"Connected":"Awaiting first check"}</strong>
        <p>{c.lastSyncedAt?"Last successful check "+new Date(c.lastSyncedAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"}):"No successful check recorded yet."}</p>
        {c.lastError&&<p>{/auth|credential|password/i.test(c.lastError)?"The provider rejected the sign-in. Check the account and reconnect.":"We couldn’t check for new replies. Check the connection or try again later."}</p>}
       </div>
       {disconnect?<Reveal><strong>Disconnect this mailbox?</strong><p>New replies will no longer be collected for {name}.</p>
        <div className="fa-actions"><Button variant="ghost" disabled={!!busy} onClick={()=>ask(false)}>Cancel</Button><Button variant="danger" loading={!!busy} disabled={!!busy} onClick={()=>connect("disconnect")}>Disconnect mailbox</Button></div></Reveal>:
        <div className="fa-actions">
         {(c.needsReconnect||c.lastError)&&(c.provider==="imap"||data.outlookConfigured)&&<Button variant="accountPrimary" onClick={reconnect}>Reconnect</Button>}
         <Button variant="ghost" onClick={()=>ask(true)}>Disconnect mailbox</Button>
        </div>}
     </>:<>
       <div><h3>Connect a mailbox</h3><p>{data.mailbox||"Choose the inbox that receives replies for "+name+"."}</p></div>
       {data.outlookConfigured&&<MailboxChoice microsoft title="Microsoft 365 or Outlook" click={()=>connect("outlook")}>Authorise read-only access with Microsoft. Your administrator may need to approve it.</MailboxChoice>}
       <MailboxChoice title={data.outlookConfigured?"Other email provider":"Connect with IMAP"} click={()=>open("imap")}>Connect using IMAP with a mailbox address and app password.</MailboxChoice>
     </>}
     {returned==="error"&&!c&&<p role="alert">Microsoft authorisation wasn’t completed. Check with your administrator or try again.</p>}
     {demo==="Admin approval"&&<p className="fa-warn">Your Microsoft administrator needs to approve access.</p>}
     {(error||demo==="Invalid credentials")&&<p role="alert">{error||"Check your mailbox address and app password."}</p>}
     {message&&<strong role="status">{message}</strong>}
   </Reveal>
   <div className="bs-inset fg-surface-inset">
    <h3>How replies are handled</h3>
    <div className="bs-info"><FolderOpen size={20}/><div><strong>Filed against the sale</strong><p>Matching replies are added to the relevant sale. Each agency needs its own mailbox connection.</p></div></div>
    <div className="bs-info"><ShieldCheck size={20}/><div><strong>Read-only access</strong><p>TSP never moves, changes or deletes your emails. Sending is configured separately under Sender.</p></div></div>
    <div className="bs-info"><Clock size={20}/><div><strong>Every 15 minutes</strong><p>We check for new replies while the mailbox is connected.</p></div></div>
   </div>
 </div>
}

"use client";
import {beginClientAction} from "./ClientFeedback";
import {useEffect,useState,useRef,type ReactNode} from "react";
import {Button} from "@/components/arc/button/button";
import {LabelInput} from "@/components/ui/LabelInput";
import {Checkbox} from "@/components/ui/Checkbox";
import type {InboundStatus} from "./ClientInboundSection";
import {BrandSkeleton,Reveal,Unavailable} from "./BrandStudio";
import {EnvelopeSimple,FolderOpen} from "@phosphor-icons/react";

type Props={base:string;demo?:string;name:string;logo:ReactNode};
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
const pause=()=>new Promise(r=>setTimeout(r,550));
function useConnection<T>(endpoint:string,demo:string|undefined,fixture:()=>T){
 const [data,set]=useState<T>();
 const [failed,fail]=useState(0);
 const [retry,again]=useState(0);
 const [busy,start]=useState("");
 const [error,warn]=useState("");
 const feedback=useShellFeedback();
 const [message,localReport]=useState("");
 const operation=useRef<ReturnType<typeof beginClientAction>|null>(null);
 const report=(title:string)=>{
   if(!title||demo)localReport(title);
   else if(operation.current)operation.current.success(title);
   else feedback.notify(title);
 };
 useEffect(()=>()=>operation.current?.clear(),[]);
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
   if(busy||operation.current)return;
   operation.current=beginClientAction(feedback,endpoint.includes("/inbound")?"Updating mailbox…":"Updating sender…",!demo);
   start(key);warn("");report("");
   try{await fn()}catch{warn("Couldn’t confirm that change. Check your connection and try again.")}
   finally{operation.current?.clear();operation.current=null;start("")}
 }
 const view=endpoint.includes("/inbound")?"Replies":"Sender";
 const pending=failed?<Unavailable restricted={failed===403} retry={()=>again(v=>v+1)}/>:<BrandSkeleton view={view}/>;
 return {data,set,pending,failed,refresh,run,busy,error,warn,report,message};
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
         <LabelInput type="email" size="app" density="standard" fullWidth autoComplete="off" label="Mailbox address" locked={!!busy} value={email} onChange={e=>change(e.target.value)}/>
         {demo?<p>App password entry is disabled in this example.</p>:<LabelInput field="Password" type="password" size="app" density="standard" fullWidth autoComplete="off" label="App password" locked={!!busy} value={password} onChange={e=>secret(e.target.value)}/>}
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
     {returned==="error"&&<p role="alert">Microsoft authorisation wasn’t completed. Check with your administrator or try again.</p>}
     {(demo==="Admin approval"||returned==="approval")&&<p className="fa-warn">Your Microsoft administrator needs to approve access.</p>}
     {(error||demo==="Invalid credentials")&&<p role="alert">{error||"Check your mailbox address and app password."}</p>}
     {message&&<strong role="status">{message}</strong>}
   </Reveal>
   <div className="bs-inset fg-surface-inset">
    <h3>How replies reach a file</h3>
    <div className="ci-route">
      <div><strong>{c?.email||data.mailbox||"Agency inbox"}</strong><p>Read-only · Checked every 15 minutes when connected</p></div>
      <div><strong>Match to a sale</strong><p>Each agency uses its own mailbox connection.</p></div>
      <div><strong>Property file</strong><p>Only matching replies are added to the sale.</p></div>
    </div>
    <p>Messages stay untouched in your inbox. Set up outgoing email under Sender.</p>
   </div>
 </div>
}

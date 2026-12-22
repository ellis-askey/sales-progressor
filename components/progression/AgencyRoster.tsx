"use client";
import { useId, useState } from "react";
import { Check, CopySimple, Plus } from "@phosphor-icons/react";
import { RowActionsMenu, type RowAction } from "@/components/account/chrome/RowActionsMenu";
import { Button } from "@/components/arc/button/button";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { LabelInput } from "@/components/ui/LabelInput";
import { ContactAvatar } from "@/components/ui/Avatar";
import { copyToClipboard } from "@/lib/utils/clipboard";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { Switch } from "@/components/futureglass/liquid-glass/controls/Switch";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { cleanEmail, isValidEmail, titleCaseKeepAcronyms } from "@/lib/utils";
import * as api from "@/app/actions/progression-clients";
import type { AgencyPerson,ClientAgencyDetail } from "@/lib/services/progression-clients";
import type { Run } from "./FutureAgency";
import { expiryText,relTime } from "./ClientPeople";

type Operation="Invite colleague"|"Edit details"|"Make main contact"|"Cancel invite"|"Remove from team";
function PersonEmail({email}:{email:string}){
 const feedback=useShellFeedback();
 const [copied,setCopied]=useState(false);
 return <div className="fa-email">
   <span>{email}</span>
   <Button variant="ghost" icon size="sm" aria-label={"Copy email for "+email}
     onClick={async()=>{
       const ok=await copyToClipboard(email);
       setCopied(ok);
       if(ok)feedback.notify("Email copied");
       else feedback.error("Couldn’t copy email");
     }} onBlur={()=>setCopied(false)} onMouseLeave={()=>setCopied(false)}>
     {copied?<Check size={16}/>:<CopySimple size={16}/>}
   </Button>
 </div>
}

function ColleagueFields({name,rename,email,change,busy,locked=false}:{
 name:string;rename:(value:string)=>void;email:string;change:(value:string)=>void;busy:boolean;locked?:boolean;
}){
 const errorId=useId();
 const invalid=!locked&&!!email.trim()&&!isValidEmail(email);
 return <>
   <LabelInput fullWidth size="app" density="standard" type="text" label="Full name" maxLength={100}
     autoCapitalize="words" required value={name} locked={busy}
     onChange={e=>rename(e.target.value)} onBlur={e=>rename(titleCaseKeepAcronyms(e.currentTarget.value.trim()))}/>
   <div>
     <LabelInput fullWidth size="app" density="standard" type="email" label="Email address" maxLength={255}
       autoCapitalize="none" inputMode="email" required={!locked} value={email} locked={locked||busy}
       invalid={invalid} describedBy={invalid?errorId:undefined} accent={invalid?"var(--agent-danger)":undefined}
       onChange={e=>change(e.target.value)} onBlur={e=>{if(!locked)change(e.currentTarget.value.trim().toLowerCase())}}/>
     {invalid&&<p id={errorId} role="alert" style={{marginTop:6}}>Enter a valid email address.</p>}
   </div>
 </>
}

function InviteForm({id,busy,run,close,error}:{id:string;busy:string;run:Run;close?:()=>void;error?:string}){
 const [name,rename]=useState("");
 const [email,change]=useState("");
 const valid=!!name.trim()&&isValidEmail(email);
 return <form className="fa-stack fa-invite" onSubmit={e=>{
   e.preventDefault();
   if(busy||!valid)return;
   const fd=new FormData();
   fd.set("name",titleCaseKeepAcronyms(name.trim()));
   fd.set("email",cleanEmail(email)!);
   run("Invite colleague",()=>api.inviteClientColleagueAction(id,fd),"Invitation submitted",()=>{rename("");change("");close?.()});
 }}>
   <ColleagueFields name={name} rename={rename} email={email} change={change} busy={!!busy}/>
   {error&&<p role="alert">{error}</p>}
   <div className="fa-line">
     {close?<Button type="button" variant="ghost" disabled={!!busy} onClick={close}>Cancel</Button>:<p>They’ll receive a setup link by email.</p>}
     <Button type="submit" variant="accountPrimary" disabled={!!busy||!valid} loading={busy==="Invite colleague"}>Send invitation</Button>
   </div>
 </form>
}

export function AgencyRoster({d,run,busy,error,part}:{part?:"directors"|"colleagues"|"removed";d:ClientAgencyDetail;run:Run;busy:string;error:string}){
 const {isNight}=usePortalTheme();
 const [op,open]=useState<Operation>();
 const [person,pick]=useState<AgencyPerson>();
 const [name,rename]=useState("");
 const [email,change]=useState("");
 const id=d.agencyId;
 const mutable=!d.independent;
 const fields=op==="Edit details";
 const locked=!!person&&!person.pending;
 const valid=!!name.trim()&&(locked||isValidEmail(email));
 function begin(operation:Operation,p?:AgencyPerson){pick(p);rename(p?.name??"");change(p?.email??"");open(operation)}
 function submit(){
   if(!op||busy||(fields&&!valid))return;
   const clean=titleCaseKeepAcronyms(name.trim()),address=cleanEmail(email)??undefined;
   const finish=()=>open(undefined);
   if(op==="Invite colleague")return;
   if(!person)return;
   const pid=person.id;
   if(op==="Edit details")return run(op,()=>api.editClientPersonAction(id,pid,clean,person.pending?address:undefined),"Details updated",finish);
   if(op==="Make main contact")return run(op,()=>api.makeClientMainContactAction(id,pid),person.name+" is now the main contact",finish);
   if(op==="Cancel invite")return run(op,()=>api.cancelClientInviteAction(id,pid),"Invitation cancelled",finish);
   return run(op,()=>api.removeClientPersonAction(id,pid),"Colleague removed",finish);
 }
 const directors=d.people.filter(p=>p.role==="director");
 const colleagues=d.people.filter(p=>p.role!=="director");
 function renderPerson(p:AgencyPerson){
      const director=p.role==="director";
      const items:RowAction[]=[];
      if(!director&&!p.pending)items.push({label:"Make main contact",onClick:()=>begin("Make main contact",p)});
      items.push({label:"Edit details",onClick:()=>begin("Edit details",p)});
      if(p.pending)items.push({label:"Copy setup link",onClick:()=>run("copy",()=>api.createClientSetupLinkAction(id,p.id),"Setup link copied")});
      if(!director){const action=p.pending?"Cancel invite":"Remove from team";items.push({label:action,danger:true,onClick:()=>begin(action,p)})}

      const expiry=expiryText(p.inviteExpiresAt);
      const role=p.jobTitle?.trim()||(director?"Director":p.role==="negotiator"?"Negotiator":p.role==="sales_progressor"?"Sales progressor":"Colleague");
      return <article className="fa-member" key={p.id}>
        <div className="fa-member-id">
          <ContactAvatar size={director?54:42} identityRole="agent" contact={p} image={p.image}/>
          <div><strong>{p.name}</strong><p>{role}</p></div>
          {mutable&&<RowActionsMenu items={items} label={"Actions for "+p.name}/>}
        </div>
        {p.email&&<PersonEmail email={p.email}/>}
        <div className={director?"fa-line fa-membership fg-surface-inset":"fa-line fa-membership"}>
          <div>
            <strong className={p.pending?"fa-warn":"fa-ok"}>{p.pending?"Setup pending":"Account active"}</strong>
            {p.pending?<p>{!expiry?"No active setup link":expiry==="link expired"?"Setup link expired":"Setup link "+expiry}</p>:
              <p>{p.lastLoginAt?"Last active "+relTime(p.lastLoginAt):"No recorded sign-in"}</p>}
          </div>
          {mutable&&p.pending&&<Button size="sm" variant="secondary" loading={busy==="resend"+p.id} disabled={!!busy} onClick={()=>run("resend"+p.id,()=>api.resendClientPersonInviteAction(id,p.id),"Invitation submitted")}>Resend setup link</Button>}
          {!director&&<div className="fa-actions"><span>{p.canViewAll?"All sales":"Own files"}</span>{mutable&&<Switch size="sm" theme={isNight?"dark":"light"} label="" ariaLabel={"All sales for "+p.name}
          checked={p.canViewAll} disabled={!!busy} onChange={()=>run(p.id,()=>api.setClientPersonFileAccessAction(id,p.id,!p.canViewAll),"File access updated")}/>}</div>}
        </div>
      </article>
 }
 const sections={
   directors:(    <section className="fa-panel fg-surface fa-directors">
      <h2>{directors.length>1?"Main contacts":"Main contact"}</h2>
      {directors.length?directors.map(renderPerson):<p>No main contact on file.</p>}
    </section>),
   colleagues:mutable&&!colleagues.length?<section className="fa-panel fg-surface">
      <div><h2>Invite a colleague</h2><p>Add someone from {d.name} to the team.</p></div>
      <InviteForm id={id} busy={busy} run={run}/>
    </section>:<section className="fa-panel fg-surface">
      <div className="fa-line"><h2>Colleagues</h2>{mutable&&<Button variant="accountPrimary" size="sm" onClick={()=>begin("Invite colleague")}><Plus size={16}/> Invite colleague</Button>}</div>
      {colleagues.length?<div>{colleagues.map(renderPerson)}</div>:<p>No other colleagues on your files.</p>}
    </section>,
   removed:mutable&&d.removedPeople.length>0&&<section className="fa-panel fg-surface"><h2>Removed colleagues</h2>
    {d.removedPeople.map(p=><div key={p.id} className="fa-line"><div className="fa-actions"><ContactAvatar contact={p} image={p.image} identityRole="agent"/><div><strong>{p.name}</strong><p>{p.email}</p></div></div><Button variant="secondary" loading={busy===p.id} disabled={!!busy} onClick={()=>run(p.id,()=>api.reinstateClientPersonAction(id,p.id),"Colleague reinstated")}>Reinstate</Button></div>)}</section>
 };
 return <div className="fa-stack">
  {d.independent&&<p>This agency manages its own team. Only directors and colleagues on your files appear here.</p>}
  {error&&!op&&<p role="alert">{error}</p>}
  {part?sections[part]:<>
    <div className="fa-directory">{sections.directors}{sections.colleagues}</div>
    {sections.removed}
  </>}
  {mutable&&<GlassDrawer mode="modal" width={460} futureGlassForm theme={isNight?"dark":"light"} title={op??""} open={!!op} onClose={()=>{if(!busy)open(undefined)}}>
    {op==="Invite colleague"?<div className="fa-dialog"><p>They’ll receive a setup link by email.</p><InviteForm id={id} busy={busy} run={run} error={error} close={()=>open(undefined)}/></div>:<form className="fa-stack fa-dialog" onSubmit={e=>{e.preventDefault();submit()}}>
    {fields?<><ColleagueFields name={name} rename={rename} email={email} change={change} busy={!!busy} locked={locked}/>
      <p>{locked?"The email address is locked after account setup.":"Resend the invitation after correcting an address."}</p></>:
      <p>{op==="Make main contact"?person?.name+" will replace the current main contact, who will become a colleague.":op==="Cancel invite"?"This will delete the pending account for "+person?.name+".":person?.name+" will lose login access."}</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="fa-actions"><Button variant="ghost" type="button" disabled={!!busy} onClick={()=>open(undefined)}>Cancel</Button>
      <Button type="submit" variant={op==="Cancel invite"||op==="Remove from team"?"danger":"accountPrimary"} loading={!!busy} disabled={!!busy||fields&&!valid}>{op==="Edit details"?"Save changes":op}</Button></div>
    </form>}
  </GlassDrawer>}
 </div>
}

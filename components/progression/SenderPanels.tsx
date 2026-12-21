"use client";
import {useId,useState,type ReactNode} from "react";
import {CaretDown,CaretRight,EnvelopeSimple,Cursor,WarningCircle,Copy,CheckCircle} from "@phosphor-icons/react";
import {Button} from "@/components/arc/button/button";
import {Collapse} from "@/components/ui/Collapse";
import {LabelInput} from "@/components/ui/LabelInput";
import {SenderArt} from "./SenderArt";
import {Help} from "./BrandStudio";
import type {Identity} from "./sender-simulation";

type MailProps={data:Identity;logo:ReactNode};
export function SenderEnvelope({data,logo}:MailProps){
 const e=data.example;
 if(!e)return <p>The current From and Reply-to details couldn’t be confirmed.</p>;
 return <div className="sd-envelope fg-surface-inset">
   <div className="sd-mail fg-surface">
    <div className="sd-subject"><small>Example email</small><strong>An update on your sale at 16 Oak Meadow</strong></div>
    <div className="sd-inline">{logo}<div><strong>{e.name}</strong></div></div>
    <dl><dt>From</dt><dd>{e.from}</dd><dt>Reply to</dt><dd>{e.replyTo}</dd></dl>
   </div>
   <small>Example for a sale assigned to you. Sender and reply details can vary by message.</small>
 </div>;
}

export function Disclosure({label,children,initial=false}:{label:ReactNode;children:ReactNode;initial?:boolean}){
 const [open,toggle]=useState(initial);
 const id=useId();
 return <div className="sd-disclosure">
  <button type="button" className="hw-quiet sd-toggle" aria-controls={id} aria-expanded={open} onClick={()=>toggle(!open)}>{label}<CaretDown size={15}/></button>
  <Collapse open={open}><div id={id} inert={!open} className="sd-group">{children}</div></Collapse>
 </div>;
}
export function CurrentSender({data,logo,stale,expanded}:{stale?:boolean;expanded?:boolean}&MailProps){
 return <div className="sd-current">
  <Disclosure initial={expanded} label={<><EnvelopeSimple size={17}/><span>{stale?"Last known sender":"Current sender"}</span><strong>{!data.example?"Details unavailable":data.example.tier===4?"Sales Progressor":data.example.from}</strong></>}>
    <SenderEnvelope data={data} logo={logo}/>
    {stale&&<p>Reload to confirm which address is in use.</p>}
  </Disclosure>
 </div>;
}

export function SenderPaths({disabled,select}:{disabled:boolean;select:(choice:"single"|"domain")=>void}){
 return <div className="sd-methods">{(["single","domain"] as const).map(route=>{
   const domain=route==="domain";
   return <button className="bs-provider" key={route} disabled={disabled} type="button" onClick={()=>select(route)}>
    <SenderArt kind={domain?"domain":"inbox"}/>
    <strong>{domain?"Authenticate a domain":"Verify an email address"}</strong>
    <small>{domain?"Prove the agency controls its domain by adding DNS records.":"Confirm one work address with a link from its inbox."}</small>
    <span>{domain?"DNS access or IT support":"Access to the inbox"}<CaretRight size={16}/></span>
   </button>
 })}</div>
}
export function Recovery({title,children}:{title:string;children:ReactNode}){
 return <div className="sd-recovery" role="alert"><WarningCircle size={18}/><div><strong>{title}</strong><p>{children}</p></div></div>;
}

type WalkProps={link:string;paste:(s:string)=>void;error:string;blocked:boolean;busy:string;demo?:string;verify:()=>void;resend:()=>void};
export function VerificationWalkthrough({link,paste,error,blocked,busy,demo,verify,resend}:WalkProps){
 const id=useId();
 return <div className="sd-walk">
  <div className="sd-illustration fg-surface-inset" aria-hidden="true">
   <small>Illustration only</small>
   <div className="sd-sample fg-surface"><EnvelopeSimple size={21}/><strong>SendGrid</strong>
     <i/><i/><span>Verify</span>
   </div>
   <div className="sd-copy-demo fg-surface"><Cursor size={21} weight="fill"/><span><Copy size={15}/>Copy link</span></div>
  </div>
  <div className="sd-instructions">
   <div className="sd-step"><span>1</span><div><div className="sd-inline"><strong>Find the SendGrid email</strong><Help title="Can’t find the email?"><p>Allow time for delivery and check your spam folder. Check the address before requesting another email.</p><p>If a link has expired or was already used, copy the full link from the latest email.</p></Help></div><p>Open the latest verification email for this address.</p></div></div>
   <div className="sd-step"><span>2</span><div><strong>Copy the verification link</strong><p>Right-click Verify or press and hold it on a phone. Choose Copy link or the equivalent in your email app. You don’t need to sign in to SendGrid.</p></div></div>
   </div>
   <form className="sd-step sd-paste" onSubmit={e=>{e.preventDefault();if(link.trim()&&!blocked)verify()}}>
    <span>3</span><div className="sd-group"><div className="sd-inline"><strong>Paste the private link here</strong>
    {demo&&<button type="button" disabled={blocked} className="hw-quiet sd-quiet" onClick={()=>paste("https://example.test/verification")}>Use example link</button>}
    </div><div className="sd-link-field"><LabelInput label="Verification link" type="password" autoComplete="off" fullWidth size="app" density="standard" value={link} locked={blocked} invalid={!!error} describedBy={error?id:undefined} onChange={e=>paste(e.target.value)}/></div>
    {error&&<div className="sd-link-error" id={id}><Recovery title="Link not confirmed">{error}</Recovery></div>}
    <div className="fa-actions"><Button type="submit" variant="accountPrimary" loading={busy==="confirm-link"} disabled={blocked||!link.trim()}>Verify address</Button>
    <Button type="button" variant="secondary" loading={busy==="resend"} disabled={blocked} onClick={resend}>Resend email</Button></div></div>
   </form>
 </div>;
}

export function SenderConfirmation({data,help}:{data:Identity;help?:ReactNode}){
 const active=data.example?.tier===1&&data.example.from.toLowerCase()===data.senderEmail?.toLowerCase();
 const authenticated=data.domain?.status==="verified"&&data.domain.domain.toLowerCase()===data.senderEmail?.split("@")[1]?.toLowerCase();
 return <div className="sd-group">
   <strong className="fa-ok"><CheckCircle size={18} weight="fill"/>{active?"Sending address active":"Address verified"}</strong>
   <div className="sd-inline"><h3>{data.senderEmail}</h3>{help}</div>
   <p>{authenticated?"Domain authenticated for "+data.domain?.domain+". ":""}{active?"The example shows how this address appears to clients.":"The sending address can vary by sale and message."}</p>
 </div>
}

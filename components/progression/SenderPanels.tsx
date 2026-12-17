"use client";
import {useId,useState,type ReactNode} from "react";
import {CaretDown,CaretRight,EnvelopeSimple,Cursor,WarningCircle} from "@phosphor-icons/react";
import {Button} from "@/components/arc/button/button";
import {Collapse} from "@/components/ui/Collapse";
import {LabelInput} from "@/components/ui/LabelInput";
import {Help} from "./BrandStudio";
import type {Identity} from "./sender-simulation";

type MailProps={data:Identity;logo:ReactNode};
export function SenderEnvelope({data,logo}:MailProps){
 const e=data.example;
 if(!e)return <p>The current From and Reply-to details couldn’t be confirmed.</p>;
 return <div className="sd-envelope fg-surface-inset">
   <div className="sd-mail fg-surface">
    <div className="sd-inline">{logo}<div><small>Example sender</small><strong>{e.name}</strong></div></div>
    <dl><dt>From</dt><dd>{e.from}</dd><dt>Reply to</dt><dd>{e.replyTo}</dd></dl>
   </div>
   <small>For a sale assigned to you. Addresses can vary by sale and message.</small>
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

function MethodArt({domain}:{domain:boolean}){
 return <svg viewBox="0 0 148 76" width="148" height="76" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
 {domain?<><path d="M74 30V43M24 53V43H124V53M74 43V53" stroke="var(--agent-text-secondary)"/>
 <rect x="29" y="4" width="90" height="26" rx="7"/><circle cx="45" cy="17" r="8"/><ellipse cx="45" cy="17" rx="3" ry="8"/><path d="M37 17H53M62 17H106"/>
 {[5,55,105].map(x=><g key={x}><rect x={x} y="53" width="38" height="18" rx="5"/><circle cx={x+9} cy="62" r="2" fill="currentColor"/><path d={"M"+(x+17)+" 62h12"}/></g>)}</>:
 <><path d="M25 33L70 5Q74 2 78 5L123 33V65Q123 71 117 71H31Q25 71 25 65Z"/>
 <path d="M39 41V14H109V41L74 61Z" fill="var(--agent-surface-elevated)"/><path d="M25 33L74 61L123 33M26 68L56 51M92 51L122 68M49 24H98M49 32H82"/>
 <circle cx="113" cy="55" r="16" fill="var(--agent-surface-elevated)"/><path d="M105 55L111 61L121 49" strokeWidth="2.5"/></>}
 </svg>;
}
export function SenderPaths({disabled,select}:{disabled:boolean;select:(choice:"single"|"domain")=>void}){
 return <div className="sd-methods">{(["single","domain"] as const).map(route=>{
   const domain=route==="domain";
   return <button className="bs-provider" key={route} disabled={disabled} type="button" onClick={()=>select(route)}>
    <MethodArt domain={domain}/>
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
   <div className="sd-copy-demo fg-surface"><Cursor size={21} weight="fill"/><span>Copy link</span></div>
  </div>
  <div className="bs-stack">
   <div className="sd-step"><span>1</span><div><div className="sd-inline"><strong>Find the SendGrid email</strong><Help title="Can’t find the email?"><p>Allow time for delivery and check your spam folder. Check the address before requesting another email.</p><p>If a link has expired or was already used, copy the full link from the latest email.</p></Help></div><p>Open the latest verification email for this address.</p></div></div>
   <div className="sd-step"><span>2</span><div><strong>Copy the link from Verify</strong><p>Right-click or press and hold the button. Choose Copy link or the equivalent in your email app. No SendGrid sign-in needed.</p></div></div>
   <form className="sd-step" onSubmit={e=>{e.preventDefault();if(link.trim()&&!blocked)verify()}}>
    <span>3</span><div className="sd-group"><strong>Paste the private link here</strong>
    {demo&&<button type="button" disabled={blocked} className="hw-quiet fa-link" onClick={()=>paste("https://example.test/verification")}>Use example link</button>}
    <LabelInput label="Verification link" type="password" autoComplete="off" fullWidth size="app" value={link} locked={blocked} invalid={!!error} describedBy={error?id:undefined} onChange={e=>paste(e.target.value)}/>
    {error&&<div id={id}><Recovery title="Link not confirmed">{error}</Recovery></div>}
    <div className="fa-actions"><Button type="submit" variant="accountPrimary" loading={busy==="confirm-link"} disabled={blocked||!link.trim()}>Verify address</Button>
    <Button type="button" variant="secondary" loading={busy==="resend"} disabled={blocked} onClick={resend}>Resend email</Button></div></div>
   </form>
  </div>
 </div>;
}

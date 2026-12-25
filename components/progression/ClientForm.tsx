"use client";

import { useClientReducedMotion } from "./useClientMotion";
import { useId, useState, useRef, useEffect } from "react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import { ArrowRight, CheckCircle, CurrencyGbp, Storefront } from "@phosphor-icons/react";
import { LabelInput } from "@/components/ui/LabelInput";
import { Button } from "@/components/arc/button/button";
import { InformationSteps } from "@/components/ui/InformationSteps";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import { useAddClientForm } from "./useAddClientForm";
import { useConnectAgencyForm } from "./useConnectAgencyForm";
import type { AddClientResult } from "@/app/actions/progression-clients";

export type ClientDemo = "ready" | "failure" | "partial" | "readonly";
export type Outcome = "created" | "partial" | "requested";

export function FeeHelp() {
  const { isNight } = usePortalTheme();
  return <InformationSteps dark={isNight} title="How client fees work" triggerLabel="About client fees"
    subtitle="A fee is optional now and required before you add a sale."
    steps={[
      { tile: CurrencyGbp, label: "Adding the agency", detail: "Enter a flat fee per sale in whole pounds, or leave this field blank." },
      { tile: Storefront, label: "Before the first sale", detail: "Set or change the fee on the agency’s page. You can choose flat, tiered, percentage or tenure pricing." },
    ]}
  />;
}

function IdentityFields({children}:{children:React.ReactNode}){const present=useIsPresent();return <div inert={!present}><fieldset disabled={!present} style={{display:"contents"}}>{children}</fieldset></div>}

export function ClientForm({ demo, complete, busyChanged, firstLayout }: { firstLayout?:(form: React.ReactNode, recipient:{existing:boolean;agency:string;agent:string;email:string})=>React.ReactNode;  busyChanged?:(busy:boolean)=>void } & ({ demo?: ClientDemo; complete:(result:Outcome)=>void } | { demo?: never; complete?: never })) {
  const [mode, setMode] = useState<"new" | "connect">("new");
  const [touched, touch] = useState(false);
  const [success, setSuccess] = useState<Outcome | null>(null);
  const reduced = useClientReducedMotion();
  const attempts = useRef(0);
  const simulate = demo ? async (): Promise<AddClientResult> => {
    await new Promise(resolve => setTimeout(resolve, 650));
    if (demo === "failure" && !attempts.current++) return {ok:false,error:"We couldn’t save this client. Your details are still here."};
    return {ok:true,inviteSent:demo !== "partial"};
  } : undefined;
  function finish(result:Outcome) { setSuccess(result); }
  useEffect(()=>{
    if (!success || !complete) return;
    const timeout = setTimeout(()=>complete(success), reduced ? 0 : 420);
    return ()=>clearTimeout(timeout);
  },[success,complete,reduced]);
  const f = useAddClientForm(undefined, complete ? {simulate, complete:sent=>finish(sent===true ? "created" : "partial")} : undefined);
  const c = useConnectAgencyForm(undefined, complete ? {simulate, complete:()=>finish("requested")} : undefined);
  const fresh = mode === "new";
  const form = fresh ? f : c;
  const busy = f.adding || c.sending;
  useEffect(()=>{busyChanged?.(busy || !!success)},[busy,success,busyChanged]);
  const locked = busy || !!success || demo === "readonly";
  const email = fresh ? f.agentEmail : c.email;
  const badEmail = touched && (fresh ? f.emailInvalid : !!email.trim() && !c.emailValid);
  const fee = form.feePounds;
  const invalidFee = !!fee && !(Number(fee)>0);
  const hintId=useId();
  const field = {density:"standard" as const, fullWidth:true, size:"app" as const, locked, required:true };
  const controls=<form aria-busy={busy} className="cp-form" onSubmit={async event=>{
    event.preventDefault();
    if (locked || !form.canSubmit || invalidFee) return;
    await form.submit();
  }}>
    <fieldset disabled={locked}>
      <GlassTabs futureGlass aria-label="Agency type" value={mode} size="md"
        options={[{value:"new",label:"A new agency"},{value:"connect",label:"Already on Sales Progressor"}]}
        onValueChange={v=>{if(!locked){touch(false);setMode(v)}}}/>
      <div className="cp-fields" data-route={mode}>
        <AnimatePresence initial={false}>
          {fresh && <motion.div className="cp-extra" key="identity" initial={{height:0,opacity:0,overflow:"hidden"}} animate={{height:"auto",opacity:1,transitionEnd:{overflow:"visible"}}}
            exit={{height:0,overflow:"hidden",opacity:0,transition:{duration:reduced?0:.16,ease:[.65,0,.35,1]}}} transition={{duration:reduced?0:.24,ease:[.22,1,.36,1]}}>
            <IdentityFields>
              <LabelInput {...field} label="Agency name" type="text" name="agencyName" autoComplete="organization" maxLength={120}
                value={f.agencyName} onChange={e=>f.setAgencyName(e.target.value)} onBlur={f.blurAgency}/>
              <LabelInput {...field} label="Agent’s name" type="text" name="agentName" autoComplete="name" maxLength={100}
                value={f.agentName} onChange={e=>f.setAgentName(e.target.value)} onBlur={f.blurName}/>
            </IdentityFields>
          </motion.div>}
        </AnimatePresence>
        <LabelInput {...field} label={fresh?"Agent’s email":"Agency email"} type="email" invalid={badEmail} describedBy={badEmail?hintId+"-email":undefined} name="email" autoComplete="email" maxLength={255}
          value={email} onChange={e=>(fresh?f.setAgentEmail:c.setEmail)(e.target.value)} onBlur={()=>{form.blurEmail();touch(true)}}/>
        {badEmail && <p id={hintId+"-email"} role="alert">Enter a valid email address.</p>}
        <div className="cp-fee">
          <LabelInput {...field} invalid={invalidFee} describedBy={invalidFee?hintId+"-fee":undefined} required={false} label="Fee per sale (£), optional" type="text" inputMode="numeric" autoComplete="off"
            value={fee ? Number(fee).toLocaleString("en-GB") : ""} onChange={e=>{
              const next=e.target.value.replace(/[£,\s]/g,"");
              if (/^\d{0,9}$/.test(next)) form.setFeePounds(next);
            }}/>
          <FeeHelp/>
        </div>
        {invalidFee && <p id={hintId+"-fee"} role="alert">Enter a positive whole number or leave the fee blank.</p>}
      </div>
    </fieldset>
    <p className="cp-hint" key={mode}>{fresh?"We’ll invite the agent to set up their login.":"We’ll ask the agency director to approve the connection. Only assigned sales are shared."} Set a fee before adding a sale.</p>
    {form.error && <p role="alert">{form.error}</p>}
    <Button variant={firstLayout ? "primary" : "accountPrimary"} type="submit" loading={busy} disabled={locked || !form.canSubmit || invalidFee}>
      {success?<><CheckCircle size={18}/>{success==="partial"?"Invitation not sent":fresh?"Client added":"Request submitted"}</>:<>{form.error?"Try again":fresh?"Add client and invite":"Request connection"} <ArrowRight size={17}/></>}
    </Button>
  </form>;
  return firstLayout ? firstLayout(controls,{existing:!fresh,agency:fresh?f.agencyName.trim():"",agent:fresh?f.agentName.trim():"",email:email.trim()}) : controls;
}

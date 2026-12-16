"use client";

import { useState, useTransition, useEffect, useRef, type ReactNode, type CSSProperties } from "react";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Buildings, CurrencyGbp, CaretRight, Gear, Plus, UsersThree, WarningCircle, CaretDown } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { buttonClasses } from "@/components/arc/button/button-classes";
import { StackedBar } from "@/components/ui/StackedBar";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { ContactAvatar } from "@/components/ui/Avatar";
import { LabelInput } from "@/components/ui/LabelInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { NeutralCardEmpty, PositiveEmpty } from "@/app/dev/components/align/hub/states";
import { AgencyMeshMark } from "./AgencyMeshMark";
import { ROSTER } from "./ClientsEmptyState";
import { ClientForm, type ClientDemo, type Outcome } from "./ClientForm";
import { fmtCurrencyPence } from "@/lib/utils";
import { feeModelSummary } from "@/lib/progression/client-fees";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { reinstateClientAgencyAction, updateBusinessShortNameAction, withdrawConnectionRequestAction } from "@/app/actions/progression-clients";
import { respondToNetworkRequestAction } from "@/app/actions/progressor-network";
import type { ClientsOverview, ClientOverviewRow, IncomingNetworkRequest, OutgoingConnectionRequest } from "@/lib/services/progression-clients";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import "./future-clients.css";

type Props = {
  data: ClientsOverview;
  pending?: OutgoingConnectionRequest[];
  incoming?: IncomingNetworkRequest[];
  demo?: ClientDemo;
  refreshing?: boolean;
};
const tones = ["#35669d","#28765f","#bc623d"];
function Mark({url,name,color}:{url:string|null;name:string;color?:string|null}) {
  const [failed,fail]=useState("");
  return <span className="cp-logo" style={{backgroundColor:color || undefined}}>
    {url && failed!==url ? <img src={url} alt="" onError={()=>fail(url)}/> : <AgencyMeshMark name={name} size={48}/>}
  </span>;
}
function Share({value,total,color}:{value:number;total:number;color:string}) {
  return <div className="cp-share" aria-hidden><StackedBar height={6} segments={[{pct:total?100*value/total:0,color}]}/></div>;
}

const sampleSales = ROSTER.reduce((sum,r)=>sum+r.sales,0);
export function ExamplePortfolio(){
  return <aside className="cp-samples" aria-label="Illustrative portfolio">
    <div className="cp-line"><h3>Example clients</h3><span>Active sales</span></div>
    {ROSTER.map((r,i)=><div key={r.agency} className="cp-sample fg-surface" style={{"--order":i} as CSSProperties}>
      <Mark url={r.img} name={r.agency}/>
      <div><strong>{r.agency}</strong><p>{r.name}</p></div>
      <AnimatedNumber value={r.sales} animateOnMount className="cp-number"/>
      <Share value={r.sales} total={sampleSales} color={tones[i]}/>
    </div>)}
    <p>Each bar shows the agency’s share of these {sampleSales} example sales.</p>
  </aside>;
}

function Amount({pence,missing,count,kind}:{pence:number;missing:number;count:number;kind?:"price"|"fee"}){
  if (missing && missing===count) return <strong>Not available</strong>;
  return <><strong><AnimatedNumber value={pence} animateOnMount format={fmtCurrencyPence}/></strong>{missing>0 && <small>{missing}{kind ? " "+kind+(missing===1?"":"s") : ""} missing</small>}</>;
}
function Summary({data}:{data:ClientsOverview}){
  const t=data.totals;
  const rows=data.clients.filter(c=>!c.removed);
  const complete=rows.every(c=>c.portfolio);
  const sum=(field:"unexchanged"|"missingPrices"|"expectedPence"|"missingFees")=>rows.reduce((n,c)=>n+(c.portfolio?.[field]??0),0);
  return <div className="cp-totals fg-surface">
    <div><span>Active sales</span><strong><AnimatedNumber value={t.activeSales}/></strong></div>
    <div><span>Agreed value</span>{complete?<Amount count={t.activeSales} pence={t.pipelinePence} missing={sum("missingPrices")}/>:<strong>Unavailable</strong>}</div>
    {complete && <div><span>Expected fees</span><Amount count={sum("unexchanged")} pence={sum("expectedPence")} missing={sum("missingFees")}/></div>}
    <div><span>Exchanged this month</span><strong><AnimatedNumber value={t.exchangedThisMonth}/></strong></div>
  </div>;
}

type DemoLink = (name:string)=>void;
function Destination({href,label,preview,children,className}:{href:string;label:string;preview?:DemoLink;children:ReactNode;className:string}) {
  return preview ? <button type="button" className={className} aria-label={label} onClick={()=>preview(label)}>{children}</button>
    : <Link href={href} aria-label={label} className={className}>{children}</Link>;
}
export function AgencyCard({client:c,total,preview,index=0,readonly=false}:{
  client:ClientOverviewRow; total:number; preview?:DemoLink; index?:number; readonly?:boolean;
}){
  const details=c.portfolio;
  const base="/agent/clients/"+encodeURIComponent(c.agencyId);
  const hasSales=c.hasSales || c.active>0 || c.exchanged>0;
  const contact=c.contact || c.email;
  const setup=contact ? c.pending ? "Setup pending" : "Account active" : "No director on file";
  const mode=hasSales?"sales":!details||readonly?"restricted":details.pricing?"ready":"setup";
  const reduced=useReducedMotion();
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  const needsFee=details && !details.pricing;
  const directors=details?.directors ?? [];
  const share=total ? c.active/total : 0;
  return <motion.article className="cp-agency fg-surface" data-mode={mode} layout={reduced?false:"position"}
    initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}}
    transition={{...transition,delay:reduced?0:Math.min(index,6)*motionTokens.stagger.item,layout:transition}}>
    <Destination preview={preview} href={base} label={"Open "+c.name+" and view files"} className="cp-open">
      <Mark url={c.logoUrl} name={c.name} color={c.tileColor}/>
      <span><strong>{c.name}</strong><span className="cp-status" data-pending={!!contact && c.pending} data-active={!!contact && !c.pending}>
        {setup}</span></span>
      <CaretRight size={18}/>
    </Destination>
    <div className="cp-person">
      {contact && <div className="cp-faces">
        <ContactAvatar size={32} identityRole="agent" art={false} contact={{name:contact}} image={details?.photo}/>
        {directors.slice(1).map((d,i)=><span key={i} title={d.name}><ContactAvatar size={32} identityRole="agent" art={false} contact={{name:d.name}} image={d.photo}/></span>)}
      </div>}
      <div className="cp-person-text">{contact && <strong>{contact}</strong>}
        <p>{contact ? <>Director{c.people>1 && " · +"+(c.people-1)+" more"}</> : <>{c.people>0 && (c.people===1?"1 person · ":c.people+" people · ")}No contact details</>}</p>
      </div>
      {c.email && <ContactInfoPopover identityRole="agent" name={c.contact} firm={c.name} label="Agency director" image={details?.photo} email={c.email}/>}
    </div>
    <div className="cp-body">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div key={mode} initial={{opacity:0,y:reduced?0:3}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={transition}>
          {mode==="sales" ? <>
            <div className="cp-tally">
              <div><AnimatedNumber value={c.active} animateOnMount className="cp-number"/><span>Active sales</span></div>
              <div><AnimatedNumber value={c.exchanged} animateOnMount className="cp-number"/><span>All-time exchanges</span></div>
            </div>
            {c.active>0 && total>0 ? <div className="cp-scale">
              <Share value={c.active} total={total} color={details?.brandColor || "var(--agent-info)"}/>
              <p>{share<0.0005?"<0.1%":share>0.9995&&share<1?">99.9%":share.toLocaleString("en-GB",{style:"percent",maximumFractionDigits:1})} of {total.toLocaleString("en-GB")} active sales</p>
            </div> : <p>No active sales at present</p>}
          </> : mode==="ready" ? <PositiveEmpty heading="Ready for the first sale" text={c.pending && contact?"You can add a sale while the director sets up their account.":"Add a sale to start tracking this agency’s portfolio."}/>
            : mode==="setup" ? <div className="cp-pricing fg-surface-inset">
              <CurrencyGbp size={22} aria-hidden/>
              <div><strong>Set your pricing</strong><p>Required before adding your first sale.</p></div>
            </div> : <p>No sales recorded</p>}
          {details && mode!=="setup" && <div className="cp-finance fg-surface-inset">
            {c.active>0 && <div className="cp-values">
              <div><span>Agreed value</span><Amount kind="price" count={c.active} pence={c.pipelinePence} missing={details.missingPrices}/></div>
              <div><span>Expected fees</span>{needsFee?<strong>Not set</strong>:<Amount kind="fee" count={details.unexchanged} pence={details.expectedPence} missing={details.missingFees}/>}</div>
            </div>}
            <p className="cp-rate">
              <span>Fee basis</span>
              <span>{needsFee?"Set a fee before saving a sale.":feeModelSummary(details.pricing)}</span>
            </p>
          </div>}
        </motion.div>
      </AnimatePresence>
    </div>
    {(hasSales || (details && !readonly)) && <footer className="cp-add">
      {hasSales && <Destination preview={preview} href={base+"?tab=sales"} label={"View sales for "+c.name} className={buttonClasses({variant:"secondary"})}>View sales</Destination>}
      {details && !readonly && <>
        {needsFee && <Destination preview={preview} href={base+"#client-progression-fees"} label={"Set fee for "+c.name} className={buttonClasses({variant:"accountPrimary"})}>Set fee</Destination>}
        {!needsFee && <Destination preview={preview} className={buttonClasses({variant:"accountPrimary"})}
          href={"/agent/transactions/new?clientAgencyId="+encodeURIComponent(c.agencyId)} label={"Add a sale for "+c.name}><Plus size={16}/> Add sale</Destination>}
      </>}
    </footer>}
  </motion.article>;
}

export function ClientLoading({first=false}:{first?:boolean}){
  return <div className="cp-root" role="status" aria-label="Loading clients">
    {first?<div className="cp-hero fg-surface"><div className="cp-stack"><Skeleton width="65%" height={28}/>{[1,2,3,4,5,6].map(i=><Skeleton key={i} variant="block" height={44}/>)}</div>
      <div className="cp-samples">{[1,2,3].map(i=><Skeleton key={i} variant="block" height={100}/>)}</div></div>:
    <><div className="cp-line"><Skeleton width="40%" height={26}/><Skeleton variant="block" width={114} height={40}/></div>
    <Skeleton variant="block" height={104}/><div className="cp-cards">{[1,2,3].map(i=><div key={i} className="cp-stack cp-agency fg-surface">
      <div className="cp-contact"><Skeleton variant="block" width={48} height={48}/><Skeleton width="60%" height={20}/></div><Skeleton width="55%" height={32}/><div className="cp-line"><Skeleton width="32%" height={30}/><Skeleton width="32%" height={30}/></div><Skeleton width="100%" height={6}/><Skeleton width="85%" height={42}/><Skeleton width="45%"/><Skeleton variant="block" height={38}/></div>)}</div></>}
  </div>;
}
export function ClientsUnavailable({retry}:{retry?:()=>void}){
  const router=useRouter();
  const [busy,start]=useTransition();
  return <div className="cp-root"><div className="cp-empty fg-surface">
    <NeutralCardEmpty icon={<WarningCircle size={20}/>} heading="Clients unavailable" text="We couldn’t load your agencies and requests."/>
    <Button variant="secondary" loading={busy} onClick={()=>start(()=>retry?retry():router.refresh())}>Try again</Button>
  </div></div>;
}

export function FutureClients({data,pending=[],incoming=[],demo,refreshing}:Props){
  const router=useRouter();
  const {isNight}=usePortalTheme();
  const [modal,open]=useState<"add"|"settings"|null>(null);
  const [saving,setSaving]=useState(false);
  const [updating,start]=useTransition();
  const [busy,setBusy]=useState("");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const { notify } = useShellFeedback();
  const [formKey,resetForm]=useState(0);
  const [inviteFailed,setInviteFailed]=useState(false);
  const feedbackRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(inviteFailed)feedbackRef.current?.focus()},[inviteFailed]);
  const [query,search]=useState("");
  const [short,edit]=useState(data.business.shortName??"");
  const [hidden,hide]=useState<string[]>([]);
  const [expanded,expand]=useState(false);
  const readonly=demo==="readonly";
  const active=data.clients.filter(c=>!c.removed);
  const archived=data.clients.filter(c=>c.removed&&!hidden.includes(c.linkId));
  const first=data.clients.length===0;
  const shown=active.filter(c=>[c.name,c.contact,c.email].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const preview=demo ? (name:string)=>setNotice("Preview · "+name) : undefined;
  function refresh(){if(!demo)start(()=>router.refresh())}
  function complete(result:Outcome){
    setSaving(false);open(null);setNotice("");setError("");
    resetForm(key=>key+1);
    if(result==="partial"){
      setInviteFailed(true);
    } else if(result==="created"){
      notify("Client added");
      notify("Invitation sent");
    } else {
      notify("Request submitted", "Eligible agencies receive a request for director approval.");
    }
    refresh();
  }
  async function run(key:string,action:()=>Promise<{ok:true}|{ok:false;error:string}>,message:string){
    if (busy||readonly) return;
    setBusy(key);setError("");setNotice("");
    try {
      const result=demo?{ok:true as const}:await action();
      if(!result.ok){setError(result.error);return}
      if(demo)hide(old=>[...old,key.replace(/:(true|false)$/, "")]);
      open(null);setNotice(message);refresh();
    } catch {setError("Couldn’t confirm this change. Check the client before trying again.")}
    finally{setBusy("")}
  }
  const feedback=error?<p role="alert">{error}</p>:notice?<p role="status">{notice}</p>:null;
  const disabled=!!busy||readonly||updating;
  const form=<ClientForm key={formKey} demo={demo} complete={complete} busyChanged={setSaving}/>;
  const requests=[...incoming.map(r=>({...r,direction:"in" as const})),...pending.map(r=>({...r,direction:"out" as const}))].filter(r=>!hidden.includes(r.id));
  return <div className="cp-root" data-appearance="futureglass">
    {(refreshing||updating)&&<p role="status">Refreshing clients…</p>}
    {!modal && feedback}
    {inviteFailed && <div className="cp-result fg-surface" ref={feedbackRef} tabIndex={-1}>
      <NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Client added, invitation not sent" text="Open the agency to resend the invitation or ask the agent to use Forgot password."/>
      <Button variant="ghost" onClick={()=>setInviteFailed(false)}>{first?"Add another client":"Dismiss"}</Button>
    </div>}
    {requests.length>0 && <section className="cp-stack cp-panel fg-surface"><h2>Connection requests</h2>
      {requests.map(r=><div className="cp-line cp-request" key={r.id}>
        <div><strong>{r.agencyName}</strong>
          <p>{r.direction==="in"?"Wants to connect":"Waiting for director approval"} · {new Date(r.createdAt).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</p>
          {r.direction==="in" && <>{r.message && <p>{r.message}</p>}<p>Accepting connects the agency. You still choose which sales to take on.</p></>}
        </div>
        {r.direction==="in" ? <div className="cp-actions">{[false,true].map(accept=><Button key={String(accept)} variant={accept?"secondary":"ghost"} disabled={disabled} loading={busy===r.id+":"+String(accept)}
          onClick={()=>run(r.id+":"+String(accept),()=>respondToNetworkRequestAction({requestId:r.id,accept}),accept?"Agency connected":"Request declined")}>{accept?"Accept":"Decline"}</Button>)}</div>
          :<Button variant="secondary" disabled={disabled} loading={busy===r.id} onClick={()=>run(r.id,()=>withdrawConnectionRequestAction({requestId:r.id}),"Request withdrawn")}>Withdraw</Button>}
      </div>)}</section>}
    {first ? !inviteFailed && <section className="cp-hero fg-surface">
      <div className="cp-stack"><header><h1>Add your first client</h1><p>Bring an estate agency into your workspace. Each agency sees only its own sales.</p></header>{form}</div>
      <ExamplePortfolio/>
    </section> : <>
      <header className="cp-line">
        <div><h1>{data.business.shortName||data.business.name||"Your portfolio"}</h1><p>{active.length} {active.length===1?"agency":"agencies"} in your portfolio</p></div>
        <div className="cp-actions">
          <Destination preview={preview} label="Your team" href="/agent/team" className={buttonClasses({variant:"ghost"})}><UsersThree size={17}/> Team</Destination>
          <Button icon variant="ghost" aria-label="Business settings" disabled={disabled} onClick={()=>{setError("");edit(data.business.shortName??"");open("settings")}}><Gear size={18}/></Button>
          <AccountPrimaryButton disabled={disabled} onClick={()=>{setError("");open("add")}}><Plus size={16}/> Add client</AccountPrimaryButton>
        </div>
      </header>
      {active.length>0 && <Summary data={data}/>}
      <div className="cp-line">
        <div><h2>Agencies</h2>{active.length>1&&data.totals.activeSales>0&&<p>Bars show each agency’s share of active sales.</p>}</div>
        {(active.length>3||query)&&<div className="cp-search"><LabelInput fullWidth type="search" size="app" label="Search agencies or contacts" value={query} onChange={e=>search(e.target.value)}/></div>}
      </div>
      {shown.length?<div className="cp-cards">{shown.map((c,index)=><AgencyCard index={index} readonly={readonly} key={c.linkId} client={c} total={data.totals.activeSales} preview={preview}/>)}</div>
        :<div className="fg-surface cp-empty"><NeutralCardEmpty icon={<Buildings size={20}/>} heading={query?"No matching agencies":"No active agencies"} text={query?"Try another name or email address.":"Add an agency or reinstate a former client."}/>
          {query&&<Button variant="secondary" onClick={()=>search("")}>Clear search</Button>}</div>}
      {archived.length>0 && <section className="cp-panel fg-surface">
        <Button variant="ghost" aria-expanded={expanded} onClick={()=>expand(!expanded)}>Removed clients ({archived.length}) <CaretDown className="cp-caret" size={16}/></Button>
        <div className="cp-disclose" data-open={expanded} inert={!expanded}><div>{archived.map(c=><div key={c.linkId} className="cp-line cp-request">
          <div className="cp-contact"><Mark url={c.logoUrl} name={c.name} color={c.tileColor}/><div><strong>{c.name}</strong><p>{c.contact || "No contact details"} · Removed</p></div></div><Button variant="secondary" disabled={disabled} loading={busy===c.linkId} onClick={()=>run(c.linkId,()=>reinstateClientAgencyAction(c.agencyId),c.name+" reinstated")}>Reinstate</Button>
        </div>)}</div></div>
      </section>}
    </>}
    <GlassDrawer open={!!modal} theme={isNight?"dark":"light"} mode="modal" width={510} futureGlassForm
      title={modal==="settings"?"Business settings":"Add a client"} onClose={()=>{if(!busy&&!saving){setError("");open(null)}}}>
      <div className="cp-root cp-dialog">{modal==="settings"?<>
        <LabelInput type="text" label="Short display name" fullWidth size="app" value={short} onChange={e=>edit(e.target.value)} maxLength={40} locked={!!busy}/>
        <p>Use a shorter name for {data.business.name} in compact spaces. Leave blank to use your full business name.</p>
        {error&&<p role="alert">{error}</p>}
        <AccountPrimaryButton disabled={disabled} loading={busy==="settings"} onClick={()=>run("settings",()=>updateBusinessShortNameAction(short),"Business settings saved")}>Save</AccountPrimaryButton>
      </>:modal==="add"?form:null}</div>
    </GlassDrawer>
  </div>;
}

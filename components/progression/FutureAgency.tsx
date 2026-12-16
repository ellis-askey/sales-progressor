"use client";
import { useState,useEffect,useRef,useTransition,type ComponentProps } from "react";
import { useRouter,useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence,motion,useReducedMotion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { CheckCircle,CaretRight,WarningCircle,PencilSimple,Plus,UsersThree } from "@phosphor-icons/react";
import { usePublishSections } from "@/lib/agent/nav-sections";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { Button } from "@/components/arc/button/button";
import { ContactAvatar,AvatarStack } from "@/components/ui/Avatar";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { StackedBar } from "@/components/ui/StackedBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { LabelInput } from "@/components/ui/LabelInput";
import { SearchField } from "@/components/ui/SearchField";
import { SortableHeading } from "@/components/ui/SortableHeading";
import { NeutralCardEmpty } from "@/app/dev/components/align/hub/states";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { salePill } from "@/lib/progression/sale-pill";
import { fmtCurrencyPence } from "@/lib/utils";
import { withFrom } from "@/lib/agent/back-nav";
import type { ClientAgencyDetail as Detail } from "@/lib/services/progression-clients";
import * as actions from "@/app/actions/progression-clients";
import { AgencyMeshMark } from "./AgencyMeshMark";
import { BusinessSalesActions } from "./BusinessSalesActions";
import { AgencySales, SalesLoading } from "./AgencySales";
import type { InvoiceState } from "@/app/actions/agency-sales-invoice";
import { AgencyPricing } from "./AgencyPricing";
import { AgencyRoster } from "./AgencyRoster";
import { AgencySetup } from "./AgencySetup";
import { BrandSkeleton } from "./BrandStudio";
import { AgencyBrand, type BrandTab } from "./AgencyBrand";
import type { AgencyWorkspace } from "./AgencyWorkspace";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";
import "./future-agency.css";

export const tabs=["Overview","Branding","Sales","People","Access"] as const;
export type Tab=typeof tabs[number];
type Props=ComponentProps<typeof AgencyWorkspace> & {demo?:string;invoiceExample?:InvoiceState;initialTab?:Tab;brandTab?:BrandTab};
type Result={ok:true;url?:string}|{ok:false;error:string};
export type Run=(key:string,call:()=>Promise<Result>,message:string,after?:()=>void)=>Promise<void>;
export function AgencyLoading({tab="Overview"}:{tab?:Tab}){
  return <div className="fa-root" role="status" aria-label="Loading agency">
    <div className="fa-line"><Skeleton variant="block" width={54} height={54}/><Skeleton width="50%" height={24}/></div>
    {tab==="Branding"?<section className="fa-panel fg-surface"><Skeleton height={38} width="65%"/><BrandSkeleton view="Identity"/></section>:tab==="Sales"?<SalesLoading/>:<div className={tab==="People"?"fa-stack":"fa-columns"}>{[0,1].map(i=><div className="fa-panel fg-surface" key={i}>
      <Skeleton height={20} width="40%"/><Skeleton height={40} variant="block"/><Skeleton height={40} variant="block"/><Skeleton width="65%"/>
    </div>)}</div>}
  </div>
}
export function AgencyUnavailable({retry}:{retry?:()=>void}){
  const router=useRouter();const [busy,start]=useTransition();
  return <div className="fa-root"><div className="fa-panel fg-surface"><NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Agency unavailable" text="We couldn’t load this workspace."/>
    <Button variant="secondary" loading={busy} onClick={()=>start(()=>retry?retry():router.refresh())}>Try again</Button></div></div>
}
function Logo({d}:{d:Detail}){
  const [failed,set]=useState("");const [loaded,ready]=useState("");
  return <span className="fa-logo" style={{backgroundColor:d.branding.tileColor||undefined}}>
    {d.logoUrl&&failed!==d.logoUrl?<>{loaded!==d.logoUrl&&<Skeleton className="fa-loading-image" variant="block" width="100%" height="100%"/>}<img ref={el=>{if(el?.complete&&d.logoUrl){if(el.naturalWidth)ready(d.logoUrl);else set(d.logoUrl)}}} key={d.logoUrl} alt="" src={d.logoUrl} data-loaded={loaded===d.logoUrl||undefined} onLoad={()=>ready(d.logoUrl!)} onError={()=>set(d.logoUrl!)}/></>:<AgencyMeshMark name={d.name} size={54}/>}
  </span>
}
function Figures({d}:{d:Detail}){
  const g=d.feeGaps;
  function metric(label:string,value:number|null,missing=0,total=0){
    return <div><p>{label}</p><strong>{value==null||missing&&missing===total?"Unavailable":<AnimatedNumber value={value} format={fmtCurrencyPence}/>}</strong>
      {missing>0&&<p>{missing} without a fee</p>}</div>
  }
  return <>
    <section className="fa-panel fg-surface"><h2>Progression income</h2>
      {!d.feeModel?<p>Set a rate to calculate fees for this agency.</p>:<><div className="fa-metrics">
        {metric("Earned at exchange",d.fees.earnedPence,g?.earned,d.exchanged)}
        {metric("Expected in pipeline",d.fees.pipelinePence,g?.pipeline,g?.pipelineSales)}
        {metric("Earned this month",d.fees.thisMonthPence,g?.month,g?.monthExchanges)}
        {metric("Average per exchange",d.fees.avgPence)}
      </div>{!d.exchanged&&<p>The average will appear after the first exchange.</p>}</>}
    </section>
    <section className="fa-panel fg-surface"><h2>Sales performance</h2>
      <div className="fa-counts">{[["Active",d.active],["Exchanged",d.exchanged],["Completed",d.completed]].map(([label,value])=>
        <div key={label}><p>{label}</p><strong><AnimatedNumber value={Number(value)}/></strong></div>)}</div>
      <div className="fa-line"><p>Average time to exchange</p><strong>{d.avgDaysToExchange==null?"No history":d.avgDaysToExchange+" days"}</strong></div>
      {([["Agreed to exchanged",d.conversionPct,"var(--agent-success)"],["Fall-through rate",d.fallThroughPct,"var(--agent-warning)"]] as const).map(([label,value,color])=>
        <div key={label} className="fa-meter"><div className="fa-line"><p>{label}</p><strong>{value==null?"No history":value+"%"}</strong></div>
          {value!=null&&<StackedBar segments={[{pct:value,color}]} height={6}/>}</div>)}
    </section>
  </>
}
function RecentSales({d,go,demo}:{d:Detail;go:(t:Tab)=>void;demo?:string}){
  const status=(s:Detail["sales"][number])=>salePill(s.status,s.exchanged);
  const rows=d.sales.slice(0,5);
  const feedback=useShellFeedback();
  return <section className="fa-panel fg-surface fa-files">
    <div className="fa-line"><h2>Recent sales</h2><button className="hw-quiet fa-link" data-t="coral" onClick={()=>go("Sales")}>View sales</button></div>
      <div>{rows.map(s=>{
        const [street,...area]=s.address.split(",");
        const body=<><PropertyThumb photoUrl={s.photoUrl} size={42}/><span><strong>{street}</strong><small>{area.join(",").trim()}</small></span><span className="fa-state" data-status={status(s).cls}>{status(s).label}</span><CaretRight size={16}/></>;
        return demo?<button key={s.id} className="fa-file" onClick={()=>feedback.notify("Example property",street)}>{body}</button>:
          <Link key={s.id} className="fa-file" href={withFrom("/agent/transactions/"+s.id,"/agent/clients/"+d.agencyId)}>{body}</Link>
      })}</div>
  </section>
}

export function FutureAgency({detail:source,signature,emailStudio,salesActions,demo,invoiceExample,brandTab,initialTab="Overview"}:Props){
  const router=useRouter(), params=useSearchParams(), feedback=useShellFeedback();
  const root=useRef<HTMLDivElement>(null);

  const [changes,patch]=useState<Partial<Detail>>({});
  const d={...source,...changes};
  useEffect(()=>{if(!demo)patch(prev=>Object.keys(prev).length?{}:prev)},[source,demo]);
  const [preview,select]=useState(initialTab);
  const tab=demo?preview:tabs.find(t=>t.toLowerCase()===params.get("tab")?.toLowerCase())??"Overview";
  const base="/agent/clients/"+encodeURIComponent(d.agencyId);
  const path=(t:Tab)=>base+(t==="Overview"?"":"?tab="+t.toLowerCase());
  const go=(t:Tab)=>demo?select(t):router.push(path(t));
  usePublishSections(demo?null:{key:"agency",title:d.name,titleHref:base,groups:[{items:tabs.map(t=>({id:t,label:t,href:path(t),active:t===tab}))}]});
  const [busy,wait]=useState("");
  const [error,fail]=useState("");
  const [removing,remove]=useState(false);
  const [editing,edit]=useState(false);
  const [name,rename]=useState(d.name);
  const [refreshing,start]=useTransition();
  const reduced=useReducedMotion();
  function focusPanel(selector:string){
    const panel=root.current?.querySelector<HTMLElement>(selector);
    if(!panel)return;
    panel.scrollIntoView({block:"start",behavior:reduced?"instant":"smooth"});
    (panel.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')??panel.querySelector<HTMLElement>("button:not(:disabled)"))?.focus({preventScroll:true});
  }
  function setFee(){
    if(tab!=="Overview"){if(demo){select("Overview");requestAnimationFrame(()=>focusPanel(".fa-pricing"))}else router.push(base+"#client-progression-fees");return}
    focusPanel(".fa-pricing");
  }
  useEffect(()=>{
    remove(false);fail("");
    if(tab==="Overview"&&!demo&&location.hash==="#client-progression-fees"){
      const frame=requestAnimationFrame(()=>focusPanel(".fa-pricing"));
      return ()=>cancelAnimationFrame(frame);
    }
  },[tab,demo]);
  const pendingAction=useRef(false);
  const [resent,sent]=useState(false);
  useEffect(()=>{if(resent){const timer=setTimeout(()=>sent(false),4000);return ()=>clearTimeout(timer)}},[resent]);
  const run:Run=async(key,call,message,after)=>{
    if(pendingAction.current||busy)return;
    pendingAction.current=true;wait(key);fail("");
    try{
      if(demo){
        await new Promise(resolve=>setTimeout(resolve,450));
        if(demo==="Action fails")throw Error();
      }else{
        const res=await call();
        if(!res.ok){fail(res.error);return}
        if(res.url)await navigator.clipboard.writeText(res.url);
      }
      feedback.notify(demo?"Preview":message,demo?message:undefined);
      after?.();
      if(!demo&&key!=="remove"&&key!=="download")start(()=>router.refresh());
    }catch{fail("Couldn’t confirm this action. Check the client before retrying.")}
    finally{pendingAction.current=false;wait("")}
  };
  const id=d.agencyId;

  const main=d.people.find(p=>p.role==="director")??d.people[0];
  const job=main?.jobTitle?.trim()||({director:"Director",negotiator:"Negotiator",sales_progressor:"Sales progressor"} as Record<string,string>)[main?.role];
  const feeAction=<Button variant="accountPrimary" onClick={setFee}>Set fee</Button>;
  const saleActions=(setup=false)=>d.removed?<Button variant="secondary" onClick={()=>go("Access")}>Review removal</Button>:!d.feeModel?feeAction:demo?
    <div className="fa-actions">{["Bring in a sale","Add sale"].map((text,i)=><Button key={text} size={setup?"sm":"md"} variant={i?"accountPrimary":setup?"ghost":"secondary"} onClick={()=>feedback.notify("Preview",text)}>{text}</Button>)}</div>:
    <BusinessSalesActions {...salesActions} agencyId={id} future compact={setup}/>;
  const resend=<Button variant="ghost" size="sm" disabled={!!busy||resent} loading={busy==="resend"} onClick={()=>run("resend",()=>actions.resendClientInviteAction(id),"Setup link resent",()=>sent(true))}>{resent?"Link sent":"Resend setup link"}</Button>;
  const setup=<AgencySetup d={d} demo={demo} studio={emailStudio} logo={<Logo d={d}/>} resend={resend} branding={()=>go("Branding")}
    first={saleActions(true)}
    saved={branding=>{
      patch(prev=>({...prev,branding,logoUrl:branding.logoUrl,brandColor:branding.theme?.buttonColor||branding.theme?.accentColor||branding.tileColor||d.brandColor}));
      if(!demo)start(()=>router.refresh());
    }}/>;
  return <div ref={root} className="fa-root" data-appearance="futureglass">
    <header className="fa-panel fg-surface fa-header">
      <div className="fa-identity">
      <Logo d={d}/>
      <div className="fa-name"><AnimatePresence initial={false} mode="wait"><motion.div key={String(editing)} initial={{opacity:0,y:reduced?0:3}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:reduced?0:motionTokens.duration.fast,ease:motionTokens.ease.standard}}>{editing?<form className="fa-actions" onFocus={e=>{if(e.target instanceof HTMLInputElement)e.target.select()}} onKeyDown={e=>{if(e.key==="Escape"&&!busy){edit(false);fail("")}}} onSubmit={e=>{e.preventDefault();if(name.trim())run("rename",()=>actions.renameClientAgencyAction(id,name.trim()),"Agency renamed",()=>{patch(prev=>({...prev,name:name.trim()}));edit(false)})}}>
        <LabelInput size="app" type="text" label="Agency name" autoFocus locked={!!busy} value={name} onChange={e=>rename(e.target.value)} maxLength={120}/>
        <Button type="submit" variant="secondary" loading={busy==="rename"} disabled={!name.trim()||!!busy}>Save</Button><Button type="button" variant="ghost" disabled={!!busy} onClick={()=>{edit(false);fail("")}}>Cancel</Button></form>:
        <div className="fa-actions"><h1>{d.name}</h1>{d.pending&&!d.independent&&<Button icon size="sm" variant="ghost" aria-label="Rename client" onClick={()=>{rename(d.name);edit(true)}}><PencilSimple size={16}/></Button>}</div>}</motion.div></AnimatePresence>
        <span className={d.removed?"":d.pending?"fa-warn":"fa-ok"}>{d.removed?"Removed":!main?"No contact on file":d.pending?"Account setup pending":"Account active"}</span>
      </div>
      {main&&tab!=="People"&&<div className="fa-actions fa-contact"><button className="fa-actions" title="View agency team" onClick={()=>go("People")}>
        <AvatarStack people={d.people.map(p=>({name:p.name,image:p.image,roleType:"agent"}))} identityRole="agent" sideTint="agent" size={32} max={3}/>
        <span className="fa-contact-name"><strong>{main.name}{d.people.length>1&&" +"+(d.people.length-1)}</strong>{job&&<small>{job}</small>}</span></button>
</div>}
      </div>
      <GlassTabs size="sm" futureGlass className="fa-filters fa-navigation" aria-label="Agency sections" value={tab}
        onValueChange={go} options={tabs.map(value=>({value,label:value}))}/>
    </header>
    {(refreshing||demo==="Refreshing")&&<p role="status">Refreshing agency…</p>}
    {error&&<p role="alert">{error}</p>}
    <div hidden={tab!=="Overview"}>
      <div className={"fa-columns"+(!d.sales.length?" fa-onboarding":"")}>
        <div className="fa-stack"><AgencyPricing agencyId={id} initial={d.feeModel} demo={demo} onSaved={feeModel=>patch(prev=>({...prev,feeModel}))}/>
          {d.sales.length>0&&<RecentSales d={d} go={go} demo={demo}/>}</div>
        <div className="fa-stack">
          {d.sales.length>0&&<Figures d={d}/>}
          {(!d.sales.length||d.pending||!d.logoUrl||!(d.branding.theme?.buttonColor||d.branding.theme?.accentColor))&&setup}
        </div>
      </div>
    </div>
    {tab!=="Overview"&&<motion.div key={tab} initial={reduced?false:{opacity:0,y:3}} animate={{opacity:1,y:0}} transition={{duration:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>
      {tab==="Branding"&&<AgencyBrand initial={brandTab} logo={<Logo d={d}/>} d={d} signature={signature} emailStudio={emailStudio} demo={demo}/>}
      {tab==="Sales"&&<AgencySales d={d} demo={demo} actions={saleActions()} example={invoiceExample} restricted={demo==="Restricted financial access"} importOpen={!!demo||salesActions.migrationWindow.open}/>}
      {tab==="People"&&<AgencyRoster d={d} run={run} busy={busy} error={error}/>}
      {tab==="Access"&&<div className="fa-columns">
        <section className="fa-panel fg-surface"><h2>Account access</h2>
          {main&&<div className="fa-actions"><ContactAvatar identityRole="agent" contact={{name:main.name}} image={main.image}/><div><strong>{main.name}</strong><p>{main.email}</p></div></div>}
          {d.pending?<><p>Waiting for the agent to set up their login. You can also share a setup link directly.</p>
            <div className="fa-actions">{resend}<Button variant="ghost" disabled={!!busy} loading={busy==="copy"} onClick={()=>run("copy",()=>actions.createClientSetupLinkAction(id),"Setup link copied")}>Copy setup link</Button></div></>:
            <p>The account is set up. Agency users can follow their own sales and view the documents they have access to.</p>}
          <p>Other clients and their files stay private.</p>
        </section>
        <section className="fa-panel fg-surface"><h2>{d.removed?"Reinstate client":removing?"Remove "+d.name+"?":"Client relationship"}</h2>
          {d.removed?<><p>Reinstate this agency to start progressing sales for them again.</p><Button variant="secondary" disabled={!!busy} loading={busy==="reinstate"} onClick={()=>run("reinstate",()=>actions.reinstateClientAgencyAction(id),"Client reinstated")}>Reinstate client</Button></>:
          <><p>{removing&&d.inProgress?"Complete or withdraw all "+d.inProgress+" in-progress sales first.":"Removal takes the agency off your active list. Completed files and the agency account are retained. You can reinstate them later."}</p>
            <div className="fa-actions">{removing?<><Button variant="secondary" disabled={!!busy} onClick={()=>remove(false)}>Cancel</Button>
            {!d.inProgress&&<Button variant="danger" disabled={!!busy} loading={busy==="remove"} onClick={()=>run("remove",()=>actions.removeClientAgencyAction(id),"Client removed",()=>demo?remove(false):router.push("/agent/clients"))}>Yes, remove</Button>}</>:<Button variant="secondary" onClick={()=>remove(true)}>Remove client</Button>}</div></>}
        </section>
      </div>}
    </motion.div>}
  </div>
}

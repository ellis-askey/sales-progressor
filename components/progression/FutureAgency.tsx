"use client";
import { useClientReducedMotion } from "./useClientMotion";
import {FirstSale} from "./FirstSale";
import {saleEligibility} from "@/lib/progression/sale-eligibility";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import { CollectionChoiceMenu } from "@/components/ui/CollectionMenus";
import { useId,useState,useEffect,useRef,useTransition,type ComponentProps } from "react";
import { useRouter,useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence,motion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { Gear,Receipt,SquaresFour,HouseLine,ChartBar,CaretDown,CheckCircle,WarningCircle,PencilSimple,Plus,UsersThree } from "@phosphor-icons/react";
import { usePublishSections } from "@/lib/agent/nav-sections";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { Button } from "@/components/arc/button/button";
import { ContactAvatar,AvatarStack } from "@/components/ui/Avatar";
import {RecentSales,SalesRowsLoading} from "./AgencyRows";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import {SettingsDirectory} from "./SettingsDirectory";
import {ExchangeInstrument,ExchangeLoading} from "./ExchangeInstrument";
import "./client-instruments.css";
import { Skeleton } from "@/components/ui/Skeleton";
import { LabelInput } from "@/components/ui/LabelInput";
import { SearchField } from "@/components/ui/SearchField";
import { SortableHeading } from "@/components/ui/SortableHeading";
import { NeutralCardEmpty } from "@/components/futureglass/states";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import { salePill } from "@/lib/progression/sale-pill";
import { fmtCurrencyPence } from "@/lib/utils";
import type { ClientAgencyDetail as Detail } from "@/lib/services/progression-clients";
import * as actions from "@/app/actions/progression-clients";
import { AgencyMeshMark } from "./AgencyMeshMark";
import { BusinessSalesActions } from "./BusinessSalesActions";
import { AgencySales, SalesLoading } from "./AgencySales";
import type { InvoiceState } from "@/app/actions/agency-sales-invoice";
import { AgencyPricing } from "./AgencyPricing";
import { AgencyRoster } from "./AgencyRoster";
import {CommercialContribution,ContributionLoading} from "./CommercialContribution";
import { AgencySetup,AccountAccess,AccountAccessLoading } from "./AgencySetup";
import { BrandSkeleton,Resize } from "./BrandStudio";
import { AgencyBrand, type BrandTab } from "./AgencyBrand";
import type { AgencyWorkspace } from "./AgencyWorkspace";
import "@/components/futureglass/futureglass.css";
import "@/components/futureglass/hub.css";
import "./future-agency.css";

import {AgencyInvoice} from "./AgencyInvoice";
import {agencyTab,agencyPath,sectionFor,sections,type Tab} from "@/lib/progression/agency-navigation";
export type {Tab};
import "./client-workspace.css";
import {beginClientAction} from "./ClientFeedback";
export type AgencyPanel="setup"|"pricing"|"identity"|"launch"|"contribution"|"pending"|"ledger"|"invoice"|"history"|"directory"|"access"|"relationship"|"recent"|"report"|"properties"|"brand"|"people";
type Props=ComponentProps<typeof AgencyWorkspace> & {demo?:string;demoCard?:AgencyPanel;combined?:boolean;onPreview?:(name:string)=>void;rosterPart?:"directors"|"colleagues"|"removed";invoiceExample?:InvoiceState;historyRows?:Pick<import("@/lib/progression/client-invoice-list").LedgerInvoice,"id"|"number"|"periodLabel"|"totalPence">[]|null;initialTab?:Tab;brandTab?:BrandTab};
type Result={ok:true;warning?:string;url?:string}|{ok:false;error:string};
export type Run=(key:string,call:()=>Promise<Result>,message:string,after?:()=>void)=>Promise<void>;
export function AgencyLoading({tab="Overview"}:{tab?:Tab}){
  return <div className="fa-root" role="status" aria-label="Loading agency">
    <AgencyHeaderLoading/>
    {tab==="Overview"?<div className="cx-pair">
      <ExchangeLoading/>
      <SalesRowsLoading/>
      <SalesRowsLoading recent/>
      <div className="fa-stack"><ContributionLoading/><AccountAccessLoading/></div>
    </div>:tab==="Branding"?<section className="fa-panel fg-surface"><Skeleton height={38} width="65%"/><BrandSkeleton view="Identity"/></section>:tab==="Sales"?<SalesLoading/>:<div className={tab==="People"?"fa-stack":"fa-columns"}>{[0,1].map(i=><div className="fa-panel fg-surface" key={i}>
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
    {d.logoUrl&&failed!==d.logoUrl?<>{loaded!==d.logoUrl&&<Skeleton className="fa-loading-image" variant="block" width="100%" height="100%"/>}<img ref={el=>{if(el?.complete&&d.logoUrl){if(el.naturalWidth)ready(d.logoUrl);else set(d.logoUrl)}}} key={d.logoUrl} alt="" src={d.logoUrl} data-loaded={loaded===d.logoUrl||undefined} onLoad={()=>ready(d.logoUrl!)} onError={()=>set(d.logoUrl!)}/></>:<AgencyMeshMark glass name={d.name} size={54}/>}
  </span>
}
import {feeModelSummary} from "@/lib/progression/client-fees";
const exactGBP=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
export function Income({d,compact=false}:{d:Detail;compact?:boolean}){
  const g=d.feeGaps;
  function metric(label:string,value:number|null,missing=0,total=0){
    return <div><p>{label}</p><strong>{value==null||missing&&missing===total?"Unavailable":<AnimatedNumber value={value} format={v=>exactGBP.format(v/100)}/>}</strong>
      {missing>0&&<p>{missing} without a fee</p>}</div>
  }
  return <div className="fa-metrics cx-income">
    {metric("Earned at exchange · all time",d.fees.earnedPence,g?.earned,d.exchanged)}
    {metric("Expected in pipeline",d.fees.pipelinePence,g?.pipeline,g?.pipelineSales)}
    {!compact&&metric("Earned this month",d.fees.thisMonthPence,g?.month,g?.monthExchanges)}
    {!compact&&metric("Average per exchange",d.fees.avgPence)}
  </div>
}
export function Reports({d,demo,logo}:{d:Detail;demo?:string;logo:React.ReactNode}){
  const [period,setPeriod]=useState("Weekly");
  const example=period==="Weekly"?["7–13 December 2026",18,4,2]:period==="Monthly"?["November 2026",27,9,6]:["1 October – 30 November 2026",44,15,11];
  if(!demo||demo==="Not yet available")return <section className="fa-panel fg-surface cx-soon">
    <h2>Client reports</h2><p>Reporting is not available yet. Nothing has been scheduled or shared with {d.name}.</p>
  </section>;
  return <section className="fa-panel fg-surface cx-report">
    <div className="fa-stack">
      <h2>Agency report preview</h2><p>Concept only. All figures and periods are examples.</p>
      <GlassTabs futureGlass className="fa-filters" size="sm" aria-label="Example reporting period" options={["Weekly","Monthly","Custom"].map(value=>({value,label:value}))} value={period} onValueChange={setPeriod}/>
      <p>Only agency activity belongs in this document. Your pricing, fees and invoices stay private.</p>
      <p>Generation, downloads, delivery, schedules and report history are unavailable.</p>
    </div>
    <article className="cx-paper ci-report" style={{borderTopColor:d.brandColor}} aria-live="polite">
      <div className="fa-identity">{logo}<strong>{d.name}</strong></div>
      <h2>{period==="Weekly"?"Weekly pipeline":"Sales performance"}</h2><p>{example[0]} · Example data</p>
      <div className="ci-cover"><strong><AnimatedNumber value={Number(example[1])}/></strong><span>Sales in progress<br/>at period end</span></div>
      <div className="ci-outcomes">{["Exchanges","Completions"].map((label,i)=><div key={label}>{label}<strong><AnimatedNumber value={Number(example[i+2])}/></strong></div>)}</div>
      <footer className="fa-line"><small>Prepared for {d.name}</small><small>Example · 01</small></footer>
    </article>
  </section>
}

const destinations=sections.map(value=>({value,key:value,label:value}));
const destinationIcons={Overview:SquaresFour,Sales:HouseLine,Reports:ChartBar,"Fees & invoices":Receipt,"Agency settings":Gear};
type Section=typeof sections[number];

export function AgencyHeaderLoading(){
  return <header className="aw-header" role="status" aria-label="Loading agency identity">
    <div className="aw-line">
      <div className="aw-profile"><Skeleton variant="block" width={54} height={54}/><div><Skeleton width="72%" height={26}/><Skeleton width="42%" height={14}/></div></div>
      <div className="aw-placeholder"><Skeleton variant="block" width={36} height={36} style={{borderRadius:"50%"}}/><Skeleton width={104} height={18}/></div>
    </div>
    <div className="aw-track"><Skeleton variant="block" height="100%" width="100%"/></div>
  </header>;
}

function AgencyHeader({d,section,navigate,run,busy,demo,refreshing,error,clearError,navigatePeople,renamed}:{
  navigatePeople:()=>void;renamed:(name:string)=>void;d:Detail;section:Section;navigate:(section:Section)=>void;run:Run;busy:string;demo?:string;refreshing:boolean;error:string;clearError:()=>void;
}){
  const reduced=useClientReducedMotion();
  const [editing,edit]=useState(demo==="Editing"||demo==="Validation"||demo==="Processing"||demo==="Failure and retry");
  const [draft,change]=useState(demo==="Validation"?"":editing?d.name+" North":d.name);
  const labelId=useId();
  const input=useRef<HTMLInputElement>(null);
  const pencil=useRef<HTMLButtonElement>(null);
  const restore=useRef(false);
  const allowed=d.pending&&!d.independent&&!d.removed;
  const writing=allowed&&editing;
  const value=draft.trim();
  const validation=!value?"Enter an agency name.":value.length>120?"Use 120 characters or fewer.":"";
  const main=d.people.find(person=>person.role==="director")??d.people[0];
  const role=main?.jobTitle?.trim()||({director:"Director",negotiator:"Negotiator",sales_progressor:"Sales progressor"} as Record<string,string>)[main?.role]||"Agency contact";
  const status=d.removed?"Removed client":d.independent?"Independent agency":!main?"Account details unavailable":d.pending?"Account setup pending":"Account active";
  const tone=d.removed||d.independent||!main?"":d.pending?"fa-warn":"fa-ok";
  const Icon=destinationIcons[section];
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  useEffect(()=>{
    if(!restore.current)return;
    if(writing){input.current?.focus();input.current?.select()}
    else {pencil.current?.focus({preventScroll:true});restore.current=false}
  },[writing]);
  function finish(){
    restore.current=true;edit(false);clearError();
  }
  function save(){
    if(!writing||busy||validation||value===d.name)return;
    void run("rename",()=>actions.renameClientAgencyAction(d.agencyId,value),"Agency renamed",()=>{renamed(value);finish()});
  }
  return <motion.header className="aw-header" aria-busy={refreshing} initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={transition}>
    <div className="aw-line">
      <div className="aw-profile">
        <Logo d={d}/>
        <div className="aw-details">
          <AnimatePresence initial={false} mode="popLayout">
            {writing?<motion.form key="editor" className="aw-editor" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={transition}
              onSubmit={e=>{e.preventDefault();save()}} onKeyDown={e=>{if(e.key==="Escape"&&!busy&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();finish()}}}>
              <LabelInput size="app" density="compact" type="text" fullWidth label="Agency name" inputRef={input} autoFocus={!demo||restore.current} locked={!!busy} value={draft}
                invalid={!!validation||!!error} describedBy={validation||error?labelId:undefined} maxLength={120}
                onChange={e=>{change(e.target.value);clearError()}}/>
              <div className="fa-actions">
                <Button type="submit" variant="secondary" loading={busy==="rename"} disabled={!!validation||value===d.name||!!busy&&busy!=="rename"}>{error?"Retry":"Save"}</Button>
                <Button type="button" variant="ghost" disabled={!!busy} onClick={finish}>Cancel</Button>
              </div>
              {(validation||error)&&<p id={labelId} role="alert">{validation||error}</p>}
            </motion.form>:<motion.div key="title" className="aw-title" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={transition}>
              <h1>{d.name}</h1>
              {allowed&&<Button ref={pencil} icon size="sm" variant="ghost" aria-label="Rename client" onClick={()=>{
                change(d.name);clearError();restore.current=true;edit(true);
              }}><PencilSimple size={16}/></Button>}
            </motion.div>}
          </AnimatePresence>
          <span className={"aw-status "+tone}>{status}</span>
        </div>
      </div>
      {main&&<div className="aw-contact">
        <ContactInfoPopover identityRole="agent" name={main.name} firm={d.name} label={role} image={main.image} email={main.email}
          action={{label:"View agency team",onClick:()=>navigatePeople()}}>
          <span className="aw-person">
            <AvatarStack people={[main,...d.people.filter(person=>person.id!==main.id)].map(person=>({name:person.name,image:person.image,roleType:"agent"}))} identityRole="agent" sideTint="agent" size={34} max={3}/>
            <span><strong>{main.name||main.email||role}{d.people.length>1&&<span className="aw-extra"> +{d.people.length-1}</span>}</strong>
              {(main.name||main.email)&&<small>{role}</small>}</span><CaretDown size={14} aria-hidden/>
          </span>
        </ContactInfoPopover>
      </div>}
    </div>
    <GlassTabs size="md" futureGlass className="aw-nav" aria-label="Agency sections" value={section} onValueChange={navigate} options={destinations}/>
    <div className="aw-compact">
      <CollectionChoiceMenu selected={section} options={destinations} onSelect={navigate} trigger={open=>
        <Button variant="secondary" aria-expanded={open} aria-haspopup="menu"><Icon size={17} aria-hidden/>{section}<CaretDown className="aw-caret" size={15} aria-hidden/></Button>}/>
    </div>
  </motion.header>;
}

export function FutureAgency({detail:source,signature,emailStudio,salesActions,demo,demoCard,combined,onPreview,rosterPart,invoiceExample,historyRows,brandTab,initialTab="Overview"}:Props){
  const router=useRouter(), params=useSearchParams(), feedback=useShellFeedback();
  const root=useRef<HTMLDivElement>(null);

  const [changes,patch]=useState<Partial<Detail>>({});
  const d={...source,...changes};
  useEffect(()=>{if(!demo)patch(prev=>Object.keys(prev).length?{}:prev)},[source,demo]);
  const routeTab=agencyTab(params);
  const [sampleChannel,setSample]=useState<BrandTab>(brandTab??"Sender");
  const routeChannel=params.get("brand")?.toLowerCase();
  const channel:BrandTab=demo?(sampleChannel==="Identity"?"Sender":sampleChannel):
    params.get("inbound")||params.get("outlook")||routeChannel==="replies"?"Replies":routeChannel==="sign-off"?"Sign-off":"Sender";
  type Key="People"|"Branding"|"Access"|Exclude<BrandTab,"Identity">;
  const restricted=demo==="Restricted financial access";
  const requested=routeTab==="Sales"?params.get("status"):null;
  const drilldown=requested&&d.sales.some(s=>salePill(s.status,s.exchanged).label===requested)?requested:"";
  const [selection,pick]=useState<{status:string}>(()=>({status:demo?"":drilldown}));
  useEffect(()=>{
    if(!demo&&routeTab==="Sales")pick({status:drilldown});
  },[demo,routeTab,drilldown]);
  const [tab,select]=useState<Tab>(demo?(brandTab&&brandTab!=="Identity"?"Communications":initialTab):routeTab);
  useEffect(()=>{
    if(demo)return;
    // A later click may already have superseded a deferred router notification.
    const latest=agencyTab(new URLSearchParams(location.search));
    if(routeTab===latest)select(routeTab);
  },[demo,routeTab]);
  const base="/agent/clients/"+encodeURIComponent(d.agencyId);
  const path=(t:Tab)=>agencyPath(base,t);
  const destination=(section:typeof sections[number]):Tab=>section==="Agency settings"?(sectionFor(tab)==="Agency settings"?tab:"People"):section;
  const [pricedOpen,editPricing]=useState(!!demoCard&&!!demo&&(demo==="Save fails"||demo.endsWith(" editor")));
  const [visited,visit]=useState<Partial<Record<Tab,boolean>>>({});
  useEffect(()=>{visit(old=>old[tab]?old:{...old,[tab]:true})},[tab]);
  const openSales=(status="")=>{
    pick({status});
    select("Sales");
    const url=path("Sales")+(status?"&status="+encodeURIComponent(status):"");
    if(!demo&&location.pathname+location.search!==url)window.history.pushState(null,"",url);
  };
  const go=(t:Tab)=>{
    select(t);
    if(!demo && location.pathname+location.search!==path(t)) window.history.pushState(null,"",path(t));
  };
  usePublishSections(demo?null:{key:"agency",title:d.name,titleHref:base,groups:[{label:"Agency shortcuts",items:sections.map(t=>({id:t,label:t,href:path(destination(t)),active:t===sectionFor(tab)}))}]});
  const [busy,wait]=useState("");
  const [error,fail]=useState("");
  const [removing,remove]=useState(false);
  const [nameError,setNameError]=useState("");
  const failedRename=useRef(false);
  const [refreshing,start]=useTransition();
  const reduced=useClientReducedMotion();
  function focusPanel(selector:string){
    const panel=root.current?.querySelector<HTMLElement>(selector);
    if(!panel)return;
    panel.scrollIntoView({block:"start",behavior:reduced?"instant":"smooth"});
    (panel.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')??panel.querySelector<HTMLElement>("button:not(:disabled)"))?.focus({preventScroll:true});
  }
  const beganWithoutSales=useRef(!source.sales.length);
  const returnToFirst=useRef(demoCard==="launch"&&initialTab==="Fees & invoices");
  useEffect(()=>{if(tab!=="Fees & invoices")returnToFirst.current=false},[tab]);
  function setFee(){
    editPricing(true);
    go("Fees & invoices");
    requestAnimationFrame(()=>focusPanel(".fa-pricing"));
  }
  useEffect(()=>{
    remove(false);fail("");
    if(!demo&&location.hash==="#client-progression-fees"){
      editPricing(true);
      if(tab!=="Fees & invoices"){
        window.history.replaceState(null,"",path("Fees & invoices")+"#client-progression-fees");
        select("Fees & invoices");return;
      }
      const frame=requestAnimationFrame(()=>focusPanel(".fa-pricing"));
      return ()=>cancelAnimationFrame(frame);
    }
  },[tab,demo]);
  const pendingAction=useRef(false);
  const [resent,sent]=useState(false);
  const [setupError,setSetupError]=useState("");
  const inviteFailed=useRef(false);
  useEffect(()=>{if(resent){const timer=setTimeout(()=>sent(false),4000);return ()=>clearTimeout(timer)}},[resent]);
  const run:Run=async(key,call,message,after)=>{
    if(pendingAction.current||busy)return;
    pendingAction.current=true;wait(key);fail("");
    const setupInvite=key==="setup-resend"||key==="setup-copy";
    const report=setupInvite?setSetupError:key==="rename"?setNameError:fail;
    if(setupInvite)setSetupError("");
    if(key==="rename")setNameError("");
    const action=beginClientAction(feedback,"Updating agency…",!demo);
    try{
      if(demo){
        await new Promise(resolve=>setTimeout(resolve,(demoCard==="identity"||demoCard==="setup"||demoCard==="pending")&&demo==="Processing"?2400:450));
        if(setupInvite&&demo==="Invitation failure"&&!inviteFailed.current){inviteFailed.current=true;report("Invitation not sent. Please retry.");return}
        if(demoCard==="identity"&&(demo==="Failure and retry"||demo==="Action fails")){
          if(!failedRename.current){failedRename.current=true;throw Error()}
        }else if(demo==="Action fails")throw Error();
      }else{
        const res=await call();
        if(!res.ok){report(res.error);return}
        if(res.warning){after?.();fail(res.warning);start(()=>router.refresh());return}
        if(res.url)await navigator.clipboard.writeText(res.url);
      }
      if(demo)feedback.notify("Preview",message);else action.success(message);
      after?.();
      if(!demo&&key!=="remove"&&key!=="download")start(()=>router.refresh());
    }catch{report(key==="rename"?"Couldn’t confirm the name change. Your draft is still here.":"Couldn’t confirm this action. Check the client before retrying.")}
    finally{action.clear();pendingAction.current=false;wait("")}
  };
  const id=d.agencyId;

  const main=d.people.find(p=>p.role==="director")??d.people[0];
  const feeAction=<Button variant="accountPrimary" onClick={setFee}>Set fee</Button>;
  const eligibility=saleEligibility({...salesActions,priced:!!d.feeModel,removed:d.removed,importOpen:!!demo||salesActions.migrationWindow.open});
  const saleActions=(setup=false)=>d.removed?<Button variant="secondary" onClick={()=>go("Access")}>Review removal</Button>:!d.feeModel?feeAction:
    <BusinessSalesActions {...salesActions} demo={demo?text=>feedback.notify("Preview",text):undefined} agencyId={id} future compact={setup}/>;
  const resend=<Button variant="ghost" size="sm" disabled={!!busy||resent} loading={busy==="resend"} onClick={()=>run("resend",()=>actions.resendClientInviteAction(id),"Invitation submitted",()=>sent(true))}>Resend setup link</Button>;
  const accessProps:ComponentProps<typeof AccountAccess>={
    d,demo,access:()=>go("Access"),pending:busy,problem:setupError,resent,
    invite:(copy,done)=>run(copy?"setup-copy":"setup-resend",()=>copy?actions.createClientSetupLinkAction(id):actions.resendClientInviteAction(id),
      copy?"Setup link copied":"Invitation submitted",()=>{if(!copy)sent(true);done()})
  };
  const setup=<AgencySetup key={id} {...accessProps} studio={emailStudio} logo={<Logo d={d}/>} branding={()=>go("Branding")}

    saved={branding=>{
      patch(prev=>({...prev,branding,logoUrl:branding.logoUrl,brandColor:branding.theme?.buttonColor||branding.theme?.accentColor||branding.tileColor||d.brandColor}));
      if(!demo)start(()=>router.refresh());
    }}/>;
  const compact=!!d.feeModel&&!pricedOpen;
  const pricing=<>
    {compact&&<section className="fa-panel fg-surface ci-agreement"><div className="fa-line"><h2>Pricing agreement</h2>
      <Button variant="ghost" size="sm" onClick={()=>{editPricing(true);requestAnimationFrame(()=>focusPanel(".fa-pricing"))}}>Edit pricing</Button></div>
      <strong>{feeModelSummary(d.feeModel)}</strong><p>Applies to new assignments. Existing sales keep their original terms.</p></section>}
    <div hidden={compact}><AgencyPricing agencyId={id} initial={d.feeModel} demo={demo} onSaved={feeModel=>{
      patch(prev=>({...prev,feeModel,invalidPricing:false}));
      if(returnToFirst.current&&!d.sales.length){
        returnToFirst.current=false;
        go("Overview");
        requestAnimationFrame(()=>focusPanel(".fs-launch"));
      }
    }}/></div>
  </>;
  const cards={
    setup,pricing,
    identity: <AgencyHeader key={id} d={d} section={sectionFor(tab)} navigate={section=>go(destination(section))}
      navigatePeople={()=>go("People")} run={run} busy={busy} demo={demoCard==="identity"?demo:undefined}
      refreshing={refreshing||demo==="Refreshing"} error={nameError} clearError={()=>setNameError("")}
      renamed={name=>patch(prev=>({...prev,name}))}/>,
    launch: <FirstSale key={"first-"+id} d={d} gate={salesActions} demo={demo} preview={onPreview} refreshing={refreshing||demo==="Refreshing"}
      relationship={()=>go("Access")} pricing={()=>{returnToFirst.current=!d.feeModel;setFee()}}/>,
    contribution: restricted?null:<CommercialContribution d={d} fees={()=>go("Fees & invoices")} pricing={setFee}
      readOnly={demo==="Read only"} refreshing={refreshing||demo==="Refreshing"}/>,
    pending:<AccountAccess {...accessProps}/>,
    ledger: (<section className="fa-panel fg-surface ci-ledger"><h2>Progression fees</h2><Income d={d}/><p>Earnings are recorded at exchange. Expected fees cover active sales yet to exchange.</p></section>),
    invoice: (<section className="fa-panel fg-surface ci-document"><h2>Current invoice</h2><p>Uses your billing point and applicable VAT for the invoice period.</p>
            <AgencyInvoice key={id} d={d} demo={demo} example={invoiceExample}/></section>),
    history: (<section className="fa-panel fg-surface"><h2>Invoice history</h2>
            {demo&&historyRows===undefined?<p>Historical documents are unavailable in this preview.</p>:<>
              {historyRows===null?<p>Invoice history unavailable.</p>:historyRows?.length?historyRows.map(row=><a className="cx-history" key={row.id} aria-disabled={demo?true:undefined} href={demo?undefined:"/api/agent/business/invoices/"+encodeURIComponent(row.id)+"/pdf"}>
                <span>{row.number}<small>{row.periodLabel}</small></span><strong>{exactGBP.format(row.totalPence/100)}</strong><span>PDF</span></a>):<p>No invoices recorded.</p>}
              {!demo&&<Link className="hw-quiet" href="/agent/settings/invoices">Open business ledger</Link>}
            </>}
          </section>),
    directory: (<SettingsDirectory<Key> label="Agency settings" value={tab==="Communications"?channel as Key:tab as Key}
        groups={[
          {heading:"Agency",entries:[["People","People"],["Branding","Branding"]]},
          {heading:"Communications",entries:[["Sender","Sender"],["Replies","Incoming replies"],["Sign-off","Signature"]]},
          {heading:"Management",entries:[["Access","Access and relationship"]]}
        ]}
        onSelect={key=>{
          if(key==="People"||key==="Branding"||key==="Access"){go(key);return}
          if(demo)setSample(key);
          else history.pushState(null,"",path("Communications")+"&brand="+key.toLowerCase());
          select("Communications");
        }}/>),
    access: (<section className="fa-panel fg-surface"><h2>Account access</h2>
          {main&&<div className="fa-actions"><ContactAvatar identityRole="agent" contact={{name:main.name}} image={main.image}/><div><strong>{main.name}</strong><p>{main.email}</p></div></div>}
          {d.pending&&d.independent?<p>This agency manages its own logins.</p>:d.pending?<><p>Waiting for the agent to set up their login. You can also share a setup link directly.</p>
            <div className="fa-actions">{resend}<Button variant="ghost" disabled={!!busy} loading={busy==="copy"} onClick={()=>run("copy",()=>actions.createClientSetupLinkAction(id),"Setup link copied")}>Copy setup link</Button></div></>:
            <div><strong className="fa-ok">Account active</strong><p>Agency users can follow their sales and view permitted documents.</p></div>}
          <p>Other clients and their files stay private.</p>
        </section>),
    relationship: (<section className="fa-panel fg-surface ci-relationship"><h2>{d.removed?"Reinstate client":removing?"Remove "+d.name+"?":"Client relationship"}</h2>
          {d.removed?<><p>Reinstate this agency to start progressing sales for them again.</p><Button variant="secondary" disabled={!!busy} loading={busy==="reinstate"} onClick={()=>run("reinstate",()=>actions.reinstateClientAgencyAction(id),"Client reinstated")}>Reinstate client</Button></>:
          <><p>{d.inProgress?"Complete or withdraw all "+d.inProgress+" in-progress sales first.":"Removal takes the agency off your active list. Completed files and the agency account are retained. You can reinstate them later."}</p>
            <div className="fa-actions">{removing?<><Button variant="secondary" disabled={!!busy} onClick={()=>remove(false)}>Cancel</Button>
            {!d.inProgress&&<Button variant="danger" disabled={!!busy} loading={busy==="remove"} onClick={()=>run("remove",()=>actions.removeClientAgencyAction(id),"Client removed",()=>demo?remove(false):router.push("/agent/clients"))}>Yes, remove</Button>}</>:<Button variant="secondary" onClick={()=>remove(true)}>Remove client</Button>}</div></>}
        </section>),
    recent: (<RecentSales d={d} go={()=>openSales()} preview={demo?name=>feedback.notify("Example property",name):undefined}/>),
    report: (<Reports d={d} demo={demo} logo={<Logo d={d}/>}/>),
    properties: (<AgencySales d={d} demo={demo} actions={saleActions()} selection={selection} restricted={restricted} blocked={eligibility.message} importOpen={eligibility.canImport}/>),
    brand: (<AgencyBrand communications={tab==="Communications"} channel={channel} logo={<Logo d={d}/>} d={d} signature={signature} emailStudio={emailStudio} demo={demo}/>),
    people: (<AgencyRoster part={demo?rosterPart:undefined} d={d} run={run} busy={busy} error={error}/>),
  };
  const firstPair=<div className="fa-columns">{cards.launch}{!d.removed&&setup}</div>;
  const firstPreview=demoCard==="launch";
  if(demo&&demoCard){
    return <div ref={root} className="fa-root" data-appearance="futureglass">
      {error&&demoCard!=="people"&&<p role="alert">{error}</p>}
      {(demoCard==="contribution"||demoCard==="pending")&&tab!=="Overview"?<>
        <div><Button variant="contextual" onClick={()=>go("Overview")}>Back to overview</Button></div>
        {tab==="Access"?cards.access:<>{cards.ledger}{demo!=="Read only"&&pricing}</>}
      </>:firstPreview&&tab!=="Overview"?<>
        <div><Button variant="contextual" onClick={()=>{go("Overview");requestAnimationFrame(()=>focusPanel(".fs-launch"))}}>Back to first sale</Button></div>
        {tab==="Fees & invoices"?pricing:tab==="Access"?(d.removed?cards.relationship:cards.access):cards.brand}
      </>:firstPreview&&combined?firstPair:cards[demoCard]}
      {demoCard==="setup"&&tab!=="Overview"&&<small role="status">Preview · {sectionFor(tab)}</small>}
      {demoCard==="identity"&&<small role="status">{demo==="Refreshing"?"Refreshing agency…":"Preview · "+sectionFor(tab)}</small>}
    </div>;
  }
  return <div ref={root} className="fa-root" aria-busy={refreshing} data-appearance="futureglass">
    {cards.identity}
    {demo==="Refreshing"&&<p role="status">Refreshing agency…</p>}
    {error&&tab!=="People"&&<p role="alert">{error}</p>}
    <div hidden={tab!=="Overview"} className="fa-section">
      <Resize>{d.sales.length===0?firstPair:<motion.div className="fa-stack" initial={reduced||!beganWithoutSales.current?false:{opacity:0}} animate={{opacity:1}} transition={{duration:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>
        <div className="cx-pair"><ExchangeInstrument d={d} inspect={openSales}/></div>
        <div className="fa-columns">
          {cards.recent}
          <div className="fa-stack">
            {!restricted&&cards.contribution}
            {!d.removed&&setup}
          </div>
        </div>
      </motion.div>}</Resize>
    </div>
    {tab==="Reports"&&cards.report}
    {(visited["Fees & invoices"]||tab==="Fees & invoices")&&<div className="fa-section" hidden={tab!=="Fees & invoices"}>
      {restricted?<p>Financial information is unavailable.</p>:<div className="fa-columns">
        <div className="fa-stack">{cards.ledger}
          {pricing}
        </div>
        <div className="fa-stack">
          {!d.removed&&cards.invoice}
          {cards.history}
        </div>
      </div>}
    </div>}
    {(visited.Sales||tab==="Sales")&&<div className="fa-section" hidden={tab!=="Sales"}>{cards.properties}</div>}
    <div className="ci-settings" hidden={sectionFor(tab)!=="Agency settings"}>
      {cards.directory}
      <div className="ci-settings-body">
    {(visited.Branding||visited.Communications||tab==="Branding"||tab==="Communications")&&<div className="fa-section" hidden={tab!=="Branding"&&tab!=="Communications"}>{cards.brand}</div>}
    {(visited.People||tab==="People")&&<div className="fa-section" hidden={tab!=="People"}>{cards.people}</div>}
    {tab==="Access"&&<motion.div key={tab} initial={reduced?false:{opacity:0,y:3}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>
      {tab==="Access"&&<div className="fa-columns">
        {cards.access}
        {cards.relationship}
      </div>}
    </motion.div>}
      </div>
    </div>
  </div>
}


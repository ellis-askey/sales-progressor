"use client";

import { FutureGlassSelect } from "@/components/ui/Select";
import {shareLabel} from "./portfolio-share";
import { useClientReducedMotion } from "./useClientMotion";
import { useId, useState, useTransition, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMediaQuery } from "@/lib/hooks/use-drawer-dismiss";
import { Archive, ArrowCounterClockwise, ChatText, CheckCircle, Clock, Tray, PaperPlaneTilt, Buildings, FolderOpen, CaretRight, Gear, Plus, WarningCircle, CaretDown } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { buttonClasses } from "@/components/arc/button/button-classes";
import "./client-instruments.css";
import { ChangingValue } from "./ChangingValue";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { ContactAvatar } from "@/components/ui/Avatar";
import { LabelInput } from "@/components/ui/LabelInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import { Popover } from "@/components/ui/Popover";
import { AnimatePresence, motion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { CompactEmpty, ErrorState, NeutralCardEmpty, PositiveEmpty } from "@/components/futureglass/states";
import { AgencyMeshMark } from "./AgencyMeshMark";
import { ROSTER } from "./ClientsEmptyState";
import { ClientForm, type ClientDemo, type Outcome } from "./ClientForm";
import { fmtCurrencyPence } from "@/lib/utils";
import { feeModelSummary } from "@/lib/progression/client-fees";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { reinstateClientAgencyAction, withdrawConnectionRequestAction } from "@/app/actions/progression-clients";
import { respondToNetworkRequestAction } from "@/app/actions/progressor-network";
import type { ClientsOverview, ClientOverviewRow, IncomingNetworkRequest, OutgoingConnectionRequest } from "@/lib/services/progression-clients";
import "@/components/futureglass/futureglass.css";
import "@/components/futureglass/hub.css";
import "./future-clients.css";
import "./client-workspace.css";
import "./first-client.css";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";

import {saleEligibility} from "@/lib/progression/sale-eligibility";
import {beginClientAction} from "./ClientFeedback";
type Props = {
  gate?: Pick<Parameters<typeof saleEligibility>[0],"needsCard"> & {salesNotice?:{title:string;body?:string}|null};
  data: ClientsOverview;
  pending?: OutgoingConnectionRequest[];
  incoming?: IncomingNetworkRequest[];
  demo?: ClientDemo;
  demoCard?:"hero"|"header"|"form"|"collection";
  refreshing?: boolean;
  requestsUnavailable?:boolean;
};
const tones = ["#35669d","#28765f","#bc623d"];
export function Mark({url,name,color}:{url:string|null;name:string;color?:string|null}) {
  const [failed,fail]=useState("");
  const [loaded,ready]=useState("");
  return <span className="cp-logo" style={{backgroundColor:color || undefined}}>
    {url && failed!==url ? <>{loaded!==url&&<Skeleton variant="block" width="100%" height="100%"/>}<img src={url} alt="" ref={image=>{if(image?.complete&&image.naturalWidth&&loaded!==url)ready(url)}} onLoad={()=>ready(url)} style={{opacity:loaded===url?1:0}} onError={()=>fail(url)}/></> : <AgencyMeshMark glass name={name} size={48}/>}
  </span>;
}

const feeCurrency=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
export function Amount({pence,missing,count,kind}:{pence:number;missing:number;count:number;kind?:"price"|"fee"}){
  if (missing && missing===count) return <strong>Not available</strong>;
  return <><strong><AnimatedNumber value={pence} format={kind==="fee"?v=>feeCurrency.format(v/100):fmtCurrencyPence}/></strong>{missing>0 && <small>{missing}{kind ? " "+kind+(missing===1?"":"s") : ""} missing</small>}</>;
}
type SummaryProps={data:ClientsOverview;preview?:DemoLink;gate:Props["gate"];readonly:boolean};
export function CollectionFooter({shown,total,label,onOpen}:{shown:number;total:number;label:string;onOpen:()=>void}){
  return <footer className="cp-collection-footer">
    <span>Showing {shown} of <AnimatedNumber value={total}/> {label}</span>
    <Button variant="contextual" size="sm" aria-haspopup="dialog" aria-label={"View all "+label} onClick={onOpen}>
      View all<CaretRight data-chevron="" aria-hidden size={13} weight="bold"/>
    </Button>
  </footer>;
}

type RequestDecision="accept"|"decline"|"withdraw";
type InboxProps=Pick<Props,"incoming"|"pending"|"demo"|"refreshing"|"requestsUnavailable"> & {
  loading?:boolean;
  retry?:()=>void;
};

export function ConnectionRequests({incoming=[],pending=[],demo,refreshing,requestsUnavailable,loading,retry}:InboxProps){
  const shell=useShellFeedback();
  const router=useRouter();
  const reduced=useClientReducedMotion();
  const [refreshPending,refresh]=useTransition();
  const [open,setOpen]=useState(false);
  const mobile=useMediaQuery("(max-width: 560px)");
  const drawer=useRef<HTMLDivElement>(null);
  const [tab,select]=useState(incoming.length||!pending.length?"Incoming":"Sent");
  const [resolved,remove]=useState<string[]>([]);
  const [busy,setBusy]=useState<{id:string;decision:RequestDecision}>();
  const [failures,fail]=useState<Record<string,string>>({});
  const lock=useRef(false);
  const failedOnce=useRef(false);
  const card=useRef<HTMLElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const [height,resize]=useState<number>();
  const received=incoming.filter(row=>!resolved.includes(row.id));
  const sent=pending.filter(row=>!resolved.includes(row.id));
  const isIncoming=tab==="Incoming";
  const rows=isIncoming?received:sent;
  const disabled=!!busy||refreshPending;
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  const reload=()=>refresh(()=>{if(retry)retry();else if(!demo)router.refresh()});
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{if(entry.contentRect.width)resize(entry.contentRect.height)});
    observer.observe(body.current!);
    return ()=>observer.disconnect();
  },[]);
  async function decide(id:string,decision:RequestDecision){
    if(lock.current||disabled||demo==="readonly")return;
    lock.current=true;
    const operation=beginClientAction(shell,"Updating connection request…");
    setBusy({id,decision});
    const report=(message:string)=>fail(previous=>({...previous,[id]:message}));
    report("");
    try{
      if(demo){
        await new Promise(resolve=>setTimeout(resolve,850));
        if(demo==="failure"&&!failedOnce.current){
          failedOnce.current=true;
          report("Couldn’t update this request. Try again.");
          return;
        }
      }else{
        const result=decision==="withdraw"
          ?await withdrawConnectionRequestAction({requestId:id})
          :await respondToNetworkRequestAction({requestId:id,accept:decision==="accept"});
        if(!result.ok){report(result.error);reload();return}
      }
      remove(previous=>[...previous,id]);
      operation.success({accept:"Agency connected",decline:"Request declined",withdraw:"Request withdrawn"}[decision]);
      if(!demo)reload();
      const owner=drawer.current??card.current;
      if(document.activeElement===document.body||owner?.contains(document.activeElement)){
        owner?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({preventScroll:true});
      }
    }catch{
      report("Couldn’t confirm the change. Refresh requests before trying again.");
    }finally{
      operation.clear();lock.current=false;setBusy(undefined);
    }
  }
  const limit=2;
  const more=rows.length>limit&&!loading&&!requestsUnavailable;
  const selector=<GlassTabs futureGlass aria-label="Request direction" value={tab} onValueChange={select}
        className="cp-directions" options={[["Incoming",received.length],["Sent",sent.length]].map(([label,count])=>({
          value:String(label),label,indicator:!requestsUnavailable&&<AnimatedNumber value={Number(count)}/>,
          "aria-label":requestsUnavailable?String(label):label+" "+count
        }))}/>;
  const collection=(full:boolean)=>loading?<div className="cp-stack" role="status" aria-label="Loading connection requests">
          <div className="cp-contact"><Skeleton variant="block" height={40} width={40}/><Skeleton height={18} width="58%"/></div>
          <Skeleton variant="block" height={76} width="100%"/><div className="cp-actions"><Skeleton variant="block" height={40} width="40%"/><Skeleton variant="block" height={40} width="26%"/></div>
        </div>:requestsUnavailable?<div className="cp-inbox-empty">
          <ErrorState onRetry={reload}/>
        </div>:<AnimatePresence initial={false} mode="popLayout">
          <motion.div className="cp-inbox-list" key={tab} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            transition={transition} role="region" aria-label={tab+" requests"}>
            <AnimatePresence mode="popLayout">
              {!rows.length&&<motion.div key="empty" className="cp-inbox-empty" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={transition}>
                <CompactEmpty icon={isIncoming?<Tray size={16}/>:<PaperPlaneTilt size={16}/>} heading={isIncoming?"No incoming requests":"No sent requests"}
                  text={isIncoming?"New connection requests from agencies will appear here.":"Requests awaiting agency approval will appear here."}/>
              </motion.div>}
              {rows.slice(0,full?undefined:limit).map((row,index)=>{
                const date=new Date(row.createdAt);
                const processing=busy?.id===row.id?busy.decision:null;
                return <motion.article key={row.id} layout={reduced?false:"position"} className="cp-inbox-row"
                  initial={{opacity:0,y:reduced?0:6}} animate={{opacity:1,y:0,transition:{...transition,delay:reduced?0:Math.min(index,3)*motionTokens.stagger.item}}}
                  exit={{opacity:0}} transition={transition}>
                  <Mark url={row.logoUrl??null} color={row.tileColor} name={row.agencyName}/>
                  <div className="cp-inbox-name">
                    <h3>{row.agencyName}</h3>
                    <time dateTime={date.toISOString()}>{isIncoming?"Received ":"Sent "}{date.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Europe/London"})}</time>
                  </div>
                  <div className="cp-inbox-copy">
                    {isIncoming&&row.message?.trim()&&<motion.div className="fg-surface-inset cp-letter"
                      initial={{opacity:0}} animate={{opacity:1}} transition={transition}>
                      <strong><ChatText size={15} aria-hidden/>Message from agency</strong>
                      <p>{row.message}</p>
                    </motion.div>}
                    {!isIncoming&&<div className="fg-surface-inset cp-progress">
                      <div><CheckCircle size={16} weight="fill" aria-hidden/>Connection requested</div>
                      <div><Clock size={16} weight="bold" aria-hidden/>Awaiting director approval</div>
                      {row.message?.trim()&&<p>{row.message}</p>}
                    </div>}
                    {failures[row.id]&&<div role="alert">{failures[row.id]} {!demo&&<Button variant="ghost" onClick={reload}>Refresh</Button>}</div>}
                  </div>
                  {demo!=="readonly"&&<div className="cp-actions">
                    {isIncoming?<><Popover preset="popover" width={284} placement="bottom-end" restoreTriggerFocus focusFirstOnKeyboardOpen
                      trigger={show=><AccountPrimaryButton aria-expanded={show} aria-haspopup="dialog" disabled={disabled} loading={processing==="accept"}>Accept request</AccountPrimaryButton>}>
                      {close=><div className="cp-confirm-request">
                        <strong>Connect with {row.agencyName}?</strong>
                        <p>You still choose which sales to take on.</p>
                        <div className="cp-actions">
                          <Button variant="ghost" onClick={close}>Cancel</Button>
                          <AccountPrimaryButton disabled={disabled} onClick={()=>{close();void decide(row.id,"accept")}}>Connect</AccountPrimaryButton>
                        </div>
                      </div>}
                    </Popover>
                    <Button variant="secondary" disabled={disabled} loading={processing==="decline"} onClick={()=>decide(row.id,"decline")}>Decline</Button></>:
                    <Popover preset="popover" width={284} placement="bottom-end" restoreTriggerFocus focusFirstOnKeyboardOpen
                      trigger={show=><Button variant="contextual" size="sm" aria-expanded={show} aria-haspopup="dialog" disabled={disabled} loading={processing==="withdraw"}>Withdraw request</Button>}>
                      {close=><div className="cp-confirm-request">
                        <strong>Withdraw the request to {row.agencyName}?</strong>
                        <div className="cp-actions">
                          <Button variant="ghost" onClick={close}>Cancel</Button>
                          <Button variant="danger" disabled={disabled} onClick={()=>{close();void decide(row.id,"withdraw")}}>Withdraw</Button>
                        </div>
                      </div>}
                    </Popover>}
                  </div>}
                </motion.article>
              })}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>;
  return <>
    <section ref={card} className="cp-panel fg-surface cp-inbox" aria-label="Connection requests"
      aria-busy={!!loading||refreshing||refreshPending} data-incoming={received.length>0}>
      <div className="cp-line">
        <h2>Connection requests</h2>
        {(refreshing||refreshPending)&&<span role="status">Refreshing…</span>}
      </div>
      {loading?<Skeleton variant="block" height={40} width="100%"/>:selector}
      <motion.div initial={false} style={{overflow:"clip",overflowClipMargin:"6px"}} animate={{height:height??"auto"}} transition={transition}>
        <div ref={body} className="cp-inbox-body">
          {collection(false)}
          {more&&<CollectionFooter shown={limit} total={rows.length} label={isIncoming?"incoming requests":"sent requests"} onOpen={()=>setOpen(true)}/>}
        </div>
      </motion.div>
    </section>
    <GlassDrawer open={open} onClose={()=>{
      // Escape dismisses the active confirmation before its parent drawer.
      if(!drawer.current?.querySelector('[aria-haspopup="dialog"][aria-expanded="true"]'))setOpen(false);
    }} mode={mobile?"sheet":"side"} width={mobile?undefined:530}
      title="Connection requests" showUnderline={false} showOverlayFeedback futureGlassForm
      onAfterClose={()=>{if(!more)card.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({preventScroll:true})}}>
      <div className="cp-root cp-dialog" data-appearance="futureglass">
        <div className="cp-inbox" ref={drawer}>{selector}{collection(true)}</div>
      </div>
    </GlassDrawer>
  </>;
}



function CommercialAmount({pence,count,missing,kind="fee"}:Parameters<typeof Amount>[0]){
  if(missing>0 && missing===count)return <span className="cx-unknown">Not available<small>{missing} {kind}{missing===1?"":"s"} missing</small></span>;
  return <ChangingValue value={pence}><Amount {...{pence,count,missing,kind}}/></ChangingValue>;
}

function AgencyBreakdown({agencies,total,fees}:{agencies:ClientOverviewRow[];total:number;fees?:Parameters<typeof Amount>[0]}){
  const [open,setOpen]=useState(false);
  const id=useId();
  const reduced=useClientReducedMotion();
  const transition={duration:reduced?0:motionTokens.duration.considered,ease:motionTokens.ease.standard};
  const reconciled=agencies.length>1 && agencies.reduce((sum,row)=>sum+row.active,0)===total;
  return <div className="cx-detail">
    <Button type="button" variant="ghost" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      Agency breakdown <CaretDown size={16} aria-hidden className="cp-caret"/>
    </Button>
    <motion.div id={id} inert={!open} initial={false} style={{overflow:"hidden"}}
      animate={{height:open?"auto":0,opacity:open?1:0}} transition={transition}>
      <div className="cx-scroll" tabIndex={agencies.length>6?0:undefined} role="region" aria-label="Active agencies">
        <table aria-label="Current pipeline by agency">
          <thead><tr><th scope="col">Agency</th><th scope="col">Active sales</th>{fees&&<th scope="col">Expected fees</th>}</tr></thead>
          <tbody>{agencies.map(({linkId,name,active,portfolio})=>
            <tr key={linkId}>
              <th scope="row">{name}</th>
              <td><AnimatedNumber value={active}/></td>
              {fees&&<td>{portfolio&&<CommercialAmount count={portfolio.unexchanged} missing={portfolio.missingFees} pence={portfolio.expectedPence}/>}</td>}
            </tr>
          )}</tbody>
          {reconciled&&<tfoot><tr><th scope="row">Total</th><td><AnimatedNumber value={total}/></td>
            {fees&&<td><CommercialAmount {...fees}/></td>}</tr></tfoot>}
        </table>
      </div>
    </motion.div>
  </div>;
}

export function CommercialLoading(){
  return <div className="cp-stack cp-panel fg-surface" aria-label="Loading commercial performance" role="status">
    <Skeleton height={18} width="40%"/><Skeleton height={54} width="65%"/><Skeleton height={16} width="35%"/>
    <Skeleton height={96} variant="block"/><Skeleton height={24} width="40%"/>
  </div>;
}

export function CommercialPerformance({data}:Pick<SummaryProps,"data">){
  const [period,change]=useState("This month");
  const t=data.totals;
  const rows=data.clients.filter(c=>!c.removed);
  const agencies=rows.filter(c=>c.active>0).sort((a,b)=>b.active-a.active);
  const complete=rows.every(c=>c.portfolio);
  const sum=(field:"unexchanged"|"missingPrices"|"expectedPence"|"missingFees")=>rows.reduce((n,c)=>n+(c.portfolio?.[field]??0),0);
  const fees=complete?{count:sum("unexchanged"),missing:sum("missingFees"),pence:sum("expectedPence")}:undefined;
  const month=period==="This month";
  const earned=data.earned;
  const exchanged=month?t.exchangedThisMonth:rows.reduce((v,c)=>v+c.exchanged,0);
  return <section className="fg-surface cp-panel cx-balance">
    <div className="cp-line"><h2>Fees at exchange</h2>
      <GlassTabs futureGlass size="sm" aria-label="Earnings period" value={period} options={["This month","All time"].map(value=>({value,label:value}))} onValueChange={change}/>
    </div>
    <div className="cx-earned" aria-live="polite">
      {complete&&earned?<CommercialAmount count={exchanged} missing={month?earned.monthMissing:earned.missing} pence={month?earned.month:earned.all}/>:<span>Fee information unavailable</span>}
      <span><AnimatedNumber value={exchanged}/> exchanged {month?"this month":"all time"}</span>
    </div>
    {agencies.length>0?<>
      {fees?<div className="fg-surface-inset cx-pipeline" role="group" aria-label="Current pipeline">
        <div>Expected progression fees<CommercialAmount {...fees}/></div>
        <div>Active sales<ChangingValue value={t.activeSales}><strong><AnimatedNumber value={t.activeSales}/></strong></ChangingValue></div>
        <div>Agreed property value<CommercialAmount kind="price" count={t.activeSales} pence={t.pipelinePence} missing={sum("missingPrices")}/></div>
        <small>Expected fees cover active sales awaiting exchange.</small>
      </div>:<span><AnimatedNumber value={t.activeSales}/> active {t.activeSales===1?"sale":"sales"}</span>}
      <AgencyBreakdown agencies={agencies} total={t.activeSales} fees={fees}/>
    </>:<span>No active sales</span>}
  </section>;
}
export function ClientFollowUp({data,preview,gate,readonly,refreshing,unavailable,retry}:SummaryProps & {
  refreshing?:boolean;unavailable?:boolean;retry?:()=>void;
}){
  const [expanded,expand]=useState(false);
  const reduced=useClientReducedMotion();
  const mobile=useMediaQuery("(max-width: 560px)");
  const body=useRef<HTMLDivElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const [height,resize]=useState<number>();
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      if(entry.contentRect.width)resize(entry.contentRect.height);
    });
    observer.observe(body.current!);
    return ()=>observer.disconnect();
  },[]);
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  const enter={opacity:0,y:reduced?0:6};
  const rows=data.clients.filter(c=>!c.removed);
  const restricted=rows.length>0&&rows.every(c=>!c.portfolio);
  const incomplete=!gate||rows.some(c=>!c.portfolio);
  const billing=!restricted&&(gate?.needsCard||!!gate?.salesNotice);
  const groups=rows.flatMap(agency=>{
    const p=agency.portfolio;
    if(!p)return [];
    const href="/agent/clients/"+encodeURIComponent(agency.agencyId);
    const tasks=[];
    if(!p.pricing)tasks.push({id:"pricing",title:"Pricing required",text:"Required before adding sales.",action:"Set pricing",href:href+"?tab=fees"});
    if(p.managed&&agency.pending&&agency.email)tasks.push({
      id:"access",title:p.expired?"Invitation expired":"Account setup pending",
      text:p.expired?"A new setup link is needed.":"Waiting for the agency to finish setup.",
      action:"Review access",href:href+"?tab=settings&section=access"
    });
    return tasks.length?[{agency,tasks,priced:!!p.pricing}]:[];
  }).sort((a,b)=>Number(a.priced)-Number(b.priced));
  const count=groups.reduce((total,g)=>total+g.tasks.length,Number(billing));
  // Preserve the original three-group preview, including a business blocker.
  const limit=billing?2:3;
  const more=groups.length>limit;
  const pill=(label:string,href:string,context:string)=>!readonly&&
    <Destination preview={preview} href={href} label={label+" for "+context} className={buttonClasses({variant:"contextual",size:"sm"})}>
      {label}<CaretRight data-chevron="" aria-hidden size={13} weight="bold"/>
    </Destination>;
  const collection=(full:boolean)=><>
        {refreshing&&<small role="status">Refreshing follow-ups…</small>}
        {unavailable?<ErrorState onRetry={retry}/>:restricted?
          <NeutralCardEmpty icon={<WarningCircle size={18}/>} heading="Follow-ups restricted" text="You don’t have access to these details."/>:<>
          {incomplete&&<p role="status">Some follow-up information is unavailable.</p>}
          <AnimatePresence mode="popLayout">
            {billing&&<motion.div key="billing" className="fg-surface-inset cf-block" initial={enter} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={transition}>
              <WarningCircle aria-hidden size={18} weight="fill"/>
              <div><strong>{gate?.needsCard?"Payment method required":gate?.salesNotice?.title}</strong>
                <p>{gate?.needsCard?"Add a payment method before adding sales.":gate?.salesNotice?.body}</p>
                {pill(gate?.needsCard?"Add payment method":"Review plan","/agent/settings/billing","business billing")}
              </div>
            </motion.div>}
            {!incomplete&&!count&&<motion.div key="clear" initial={enter} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={transition}>
              <PositiveEmpty heading="You’re all caught up" text="No outstanding client follow-ups."/>
            </motion.div>}
          </AnimatePresence>
          <div className="cf-list">
            <AnimatePresence mode="popLayout">
              {groups.slice(0,full?undefined:limit).map(({agency,tasks},index)=>
                <motion.article key={agency.linkId} layout={reduced?false:"position"} initial={enter} animate={{opacity:1,y:0,transition:{...transition,delay:reduced?0:Math.min(index,2)*motionTokens.stagger.item}}} exit={{opacity:0}} transition={transition}>
                  <header><Mark url={agency.logoUrl} name={agency.name} color={agency.tileColor}/><h3>{agency.name}</h3></header>
                  <AnimatePresence mode="popLayout">
                    {tasks.map(task=><motion.div key={task.id} className="cf-row" data-kind={task.id==="pricing"?"pricing":agency.portfolio?.expired?"expired":"waiting"}
                      initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={transition} layout={reduced?false:"position"}>
                      <div><strong>{task.title}</strong><p>{task.text}</p></div>
                      {pill(task.action,task.href,agency.name)}
                    </motion.div>)}
                  </AnimatePresence>
                </motion.article>)}
            </AnimatePresence>
          </div>
          {!full&&more&&<CollectionFooter shown={limit} total={groups.length} label="agencies" onOpen={()=>expand(true)}/>}
        </>}
  </>;
  return <>
  <motion.section className="fg-surface cp-panel cf-card" aria-label="Client follow-up" aria-busy={refreshing}
    initial={enter} animate={{opacity:1,y:0}} transition={transition}>
    <div className="cp-line"><h2 ref={heading} tabIndex={-1}>Client follow-up</h2>
      {!unavailable&&!restricted&&(!incomplete||count>0)&&<span aria-live="polite">
        <AnimatedNumber value={count}/> {count===1?"requirement":"requirements"}{incomplete?" shown":""}
      </span>}
    </div>
    <motion.div initial={false} animate={{height:height??"auto"}} transition={{...transition,duration:reduced?0:motionTokens.duration.considered}} style={{overflow:"clip",overflowClipMargin:"6px"}}>
      <div ref={body} className="cf-body">{collection(false)}</div>
    </motion.div>
  </motion.section>
  <GlassDrawer open={expanded} mode={mobile?"sheet":"side"} width={mobile?undefined:530} onClose={()=>expand(false)}
    onAfterClose={()=>{if(!more)heading.current?.focus({preventScroll:true})}}
    title="Client follow-up" showUnderline={false} futureGlassForm>
    <div className="cp-root cp-dialog" data-appearance="futureglass">
      <div className="cf-card"><div className="cf-body">{collection(true)}</div></div>
    </div>
  </GlassDrawer>
  </>;
}

export function FollowUpLoading(){
  return <section className="fg-surface cp-panel cf-card" role="status" aria-label="Loading client follow-up">
    <div className="cp-line"><Skeleton height={18} width="38%"/><Skeleton height={14} width="24%"/></div>
    <div className="cp-contact"><Skeleton variant="block" height={36} width={36}/><Skeleton width="47%" height={16}/></div>
    {[1,2].map(i=><div className="cp-line" key={i}><div style={{width:"52%"}}><Skeleton width="68%" height={14}/><Skeleton width="100%" height={12}/></div>
      <Skeleton variant="block" height={32} width="34%" style={{borderRadius:999}}/></div>)}
  </section>;
}
type DemoLink = (name:string)=>void;
function Destination({href,label,preview,children,className}:{href:string;label:string;preview?:DemoLink;children:ReactNode;className:string}) {
  return preview ? <button type="button" className={className} aria-label={label} onClick={()=>preview(label)}>{children}</button>
    : <Link href={href} aria-label={label} className={className}>{children}</Link>;
}
const wholePrice=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:0,minimumFractionDigits:0});
const integer=(value:number)=>Math.round(value).toLocaleString("en-GB");

export function LivePortfolio({active,exchanged,total,name,href,colour,preview}:{
  active:number;exchanged:number;total:number;name:string;href:string;colour?:string|null;preview?:DemoLink;
}){
  const reduced=useClientReducedMotion();
  const shared=active>0&&active<total;
  const title=active?"Live portfolio":"Sales history";
  const brand=colour&&/^#[0-9a-f]{6}$/i.test(colour)?colour:"var(--agent-info)";
  return <Destination href={href} preview={preview} className="ap-sales"
    label={title+" for "+name+", "+integer(active)+" active sales, "+integer(exchanged)+" all-time exchanges"+(shared?", "+shareLabel(active,total)+" of "+integer(total)+" active sales":"")}>
    <span className="ap-material" style={{"--agency":brand} as CSSProperties}>
      <span className="cp-line"><strong>{title}</strong><CaretRight size={15} aria-hidden weight="bold"/></span>
      <span className="ap-counts">
        {active>0?<><span><AnimatedNumber value={active} animateOnMount format={integer}/>Active {active===1?"sale":"sales"}</span>
          <span><AnimatedNumber value={exchanged} animateOnMount format={integer}/>All-time exchanges</span></>:
          <><span><AnimatedNumber value={exchanged} animateOnMount format={integer}/>All-time exchanges</span><span>No active sales</span></>}
      </span>
      {shared&&<span className="ap-share">
        <span aria-hidden><motion.span initial={reduced?false:{width:"0%"}} animate={{width:(active/total*100)+"%"}}
          transition={{duration:reduced?0:.6,ease:motionTokens.ease.inOut}}/></span>
        {shareLabel(active,total)} of {integer(total)} active sales
      </span>}
    </span>
  </Destination>;
}

function PortfolioFigure({label,count,missing,pence,price=false}:{
  label:string;count:number;missing:number;pence:number;price?:boolean;
}){
  const format=(v:number)=>(price&&pence%100===0?wholePrice:feeCurrency).format(v/100);
  const noun=price?"price":"fee";
  const known=missing<count;
  return <div>
    <span>{known&&missing?"Known ":""}{known&&missing?label.toLowerCase():label}</span>
    {!count?<span>All exchanged</span>:known?<ChangingValue value={pence}>
      <strong><AnimatedNumber value={pence} format={format}/></strong>
    </ChangingValue>:<span>Not available</span>}
    {missing>0&&<small>{integer(missing)} {noun}{missing!==1?"s":""} missing</small>}
  </div>;
}

export function AgencyCard({client:c,total,preview,gate,index=0,readonly=false}:{
  gate?:Props["gate"]; client:ClientOverviewRow; total:number; preview?:DemoLink; index?:number; readonly?:boolean;
}){
  const details=c.portfolio;
  const base="/agent/clients/"+encodeURIComponent(c.agencyId);
  const hasSales=c.hasSales || c.active>0 || c.exchanged>0;
  const contact=c.contact || c.email;
  const independent=details?.managed===false;
  const setup=independent?"Independent agency":!contact?"Account details unavailable":c.pending?"Setup pending":"Account active";
  const pricing=details?.pricing;
  const terms=pricing?.type==="tiered"?"Tiered pricing ("+pricing.bands.length+" price "+(pricing.bands.length===1?"band":"bands")+")":
    pricing?feeModelSummary(pricing).replace(" · "," / ").replace("of price","of sale price"):"";
  const reduced=useClientReducedMotion();
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  const eligibility=saleEligibility({...gate,priced:!!pricing,removed:c.removed});
  const editable=!!details&&!readonly&&!c.removed;
  const billing=editable&&pricing&&!eligibility.canAdd;
  const content=useRef<HTMLDivElement>(null);
  const [height,resize]=useState<number>();
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{if(entry.contentRect.width)resize(entry.contentRect.height)});
    observer.observe(content.current!);
    return ()=>observer.disconnect();
  },[]);
  const feesLink=base+"?tab=fees#client-progression-fees";
  const pill=(action:string,href:string)=><Destination href={href} label={action+" for "+c.name} preview={preview} className={buttonClasses({variant:"contextual",size:"sm"})}>
    {action}<CaretRight size={13} weight="bold" data-chevron="" aria-hidden/>
  </Destination>;

  return <motion.article className="cp-agency fg-surface" aria-label={c.name} layout={reduced?false:"position"}
    initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}}
    transition={{...transition,delay:reduced?0:Math.min(index,4)*motionTokens.stagger.item,layout:transition}}>
    <Destination preview={preview} href={base} label={"Open "+c.name} className="ap-identity">
      <Mark url={c.logoUrl} name={c.name} color={c.tileColor}/>
      <span><strong>{c.name} <CaretRight size={15} weight="bold" aria-hidden/></strong>
        <span className="cp-status" data-pending={!independent&&!!contact&&c.pending} data-active={!independent&&!!contact&&!c.pending}>{setup}</span>
      </span>
    </Destination>
    {contact?<div className="ap-contact"><ContactInfoPopover identityRole="agent" name={c.contact} firm={c.name} label="Agency director" image={details?.photo} email={c.email}>
      <span className="ap-person">
        <span className="ap-faces">
          <ContactAvatar size={32} identityRole="agent" art={false} contact={{name:contact}} image={details?.photo}/>
          {details?.directors.slice(1,3).map((d,i)=><span key={i} title={d.name}><ContactAvatar size={32} identityRole="agent" art={false} contact={{name:d.name}} image={d.photo}/></span>)}
        </span>
        <span><strong>{contact}</strong><span>Director{c.people>1&&<span className="ap-more">+{c.people-1} more</span>}</span></span>
      </span>
    </ContactInfoPopover></div>:<p>{c.people>0?integer(c.people)+(c.people===1?" person, ":" people, "):""}No contact details</p>}
    <motion.div className="ap-resize" initial={false} animate={{height:height??"auto"}} transition={{...transition,duration:reduced?0:motionTokens.duration.considered}}>
      <div ref={content} className="ap-content">
        <AnimatePresence initial={false} mode="popLayout">
          {hasSales?<motion.div className="ap-business" key="portfolio" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={transition}>
            <LivePortfolio name={c.name} active={c.active} exchanged={c.exchanged} colour={details?.brandColor} total={total} href={base+"?tab=sales"} preview={preview}/>
            {details&&c.active>0&&<div className="ap-figures">
              <PortfolioFigure label="Agreed value" count={c.active} missing={details.missingPrices} pence={c.pipelinePence} price/>
              <PortfolioFigure label="Expected fees" count={details.unexchanged} missing={details.missingFees} pence={details.expectedPence}/>
            </div>}
          </motion.div>:editable&&eligibility.canAdd?<motion.div key="ready" className="ap-ready fg-surface-inset" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={transition}>
            <FolderOpen size={25} aria-hidden/>
            <div><strong>Ready for the first sale</strong>
              <p>{c.pending&&contact&&!independent?"You can add a sale while the agency finishes setup.":"Add the first property file for "+c.name+"."}</p></div>
          </motion.div>:(!details||readonly)?<p key="none">No sales recorded</p>:null}
        </AnimatePresence>
        {details&&<footer className="ap-agreement" data-configured={!!pricing}>
          {pricing?<>
            <div className="ap-terms"><div><span>Pricing for new sales</span>
              <motion.strong key={terms} initial={{opacity:reduced?1:0}} animate={{opacity:1}} transition={transition}>{terms}</motion.strong>
            </div>{editable&&pill("View terms",feesLink)}</div>
            {billing?<div className="ap-gate"><p>{gate?.needsCard?"Add a payment method before adding sales.":gate?.salesNotice?.title}</p>
              {pill(gate?.needsCard?"Add payment method":"Review plan","/agent/settings/billing")}</div>:
              editable&&eligibility.canAdd&&<Destination preview={preview} className={buttonClasses({variant:"accountPrimary",className:"ap-add"})}
                href={"/agent/transactions/new?clientAgencyId="+encodeURIComponent(c.agencyId)} label={"Add a sale for "+c.name}><Plus size={16}/> Add sale</Destination>}
          </>:<div className="ap-prerequisite fg-surface-inset">
            <div><strong>Pricing for new sales</strong><p>Required before adding {hasSales?"another sale.":"the first sale."}</p></div>
            {editable&&<Destination preview={preview} href={feesLink} label={"Set pricing for "+c.name} className={buttonClasses({variant:"accountPrimary"})}>Set pricing</Destination>}
          </div>}
        </footer>}
      </div>
    </motion.div>
  </motion.article>;
}

export function AgencyCardLoading(){
  return <article className="cp-agency fg-surface" role="status" aria-label="Loading agency">
    <div className="cp-contact"><Skeleton variant="block" width={44} height={44}/><Skeleton width="55%" height={22}/></div>
    <div className="cp-contact"><Skeleton variant="block" width={32} height={32} style={{borderRadius:"50%"}}/><Skeleton width="38%" height={16}/></div>
    <Skeleton variant="block" width="100%" height={148}/>
    <div className="cp-line"><Skeleton width="42%" height={42}/><Skeleton width="42%" height={42}/></div>
    <div className="cp-line"><Skeleton width="46%" height={32}/><Skeleton width={96} height={32}/></div>
    <div className="cp-actions"><Skeleton variant="block" height={40} width={108}/></div>
  </article>
}

export function ClientLoading({first=false}:{first?:boolean}){
  return <div className="cp-root" role="status" aria-label="Loading clients">
    {first?<div className="cp-first-inbox"><ConnectionRequests loading/><div className="cp-hero fg-surface"><div className="cp-stack"><Skeleton width="65%" height={28}/>{[1,2,3,4,5,6].map(i=><Skeleton key={i} variant="block" height={44}/>)}</div>
      <div className="cp-samples">{[1,2,3].map(i=><Skeleton key={i} variant="block" height={100}/>)}</div></div></div>:
    <><div className="cp-line"><Skeleton width="40%" height={26}/><Skeleton variant="block" width={114} height={40}/></div>
    <div className="cx-book"><CommercialLoading/><div className="cp-inbox-side"><ConnectionRequests loading/><FollowUpLoading/></div></div><div className="cp-cards">{[1,2,3].map(i=><AgencyCardLoading key={i}/>)}</div></>}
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

export function AgenciesToolbar({archive,query,search,searchable}:{archive:ReactNode;query:string;search:(value:string)=>void;searchable:boolean}){
  return (<div className="rc-tools">
        <h2>Agencies</h2>
        {archive}
        {searchable&&<div className="cp-search"><LabelInput fullWidth type="search" size="app" density="compact" label="Search agencies or contacts" value={query} onChange={e=>search(e.target.value)}/></div>}
      </div>);
}

type ArchiveProps={
  rows:ClientOverviewRow[];
  readonly?:boolean;
  loading?:boolean;
  refreshing?:boolean;
  retry?:()=>void;
  preview?:DemoLink;
  simulate?:(row:ClientOverviewRow)=>Promise<"success"|"elsewhere"|"failure">;
  initialQuery?:string;
  confirmFirst?:boolean;
};

export function RemovedClientsTrigger({count,show}:{count:number;show:()=>void}){
  return <Button variant="contextual" aria-haspopup="dialog" onClick={show}>
    <Archive size={16} aria-hidden/>Removed clients <AnimatedNumber value={count} format={integer}/>
  </Button>;
}

const removalDay=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Europe/London"});

export function RemovedClients({rows,readonly,loading,refreshing,retry,simulate,preview,initialQuery="",confirmFirst}:ArchiveProps){
  const [open,show]=useState(false);
  const [query,search]=useState(initialQuery);
  const [selected,select]=useState<string>();
  const [pending,setPending]=useState(false);
  const [failure,fail]=useState("");
  const [confirmed,record]=useState<string[]>([]);
  const [example,message]=useState("");
  const lock=useRef(false);
  const panel=useRef<HTMLDivElement>(null);
  const visible=useRef(false);
  const router=useRouter();
  const shell=useShellFeedback();
  const mobile=useMediaQuery("(max-width: 560px)");
  const reduced=useClientReducedMotion();
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  // Keep confirmed rows out of stale snapshots until the server refresh lands.
  const clients=rows.filter(c=>!confirmed.includes(c.linkId)).sort((a,b)=>
    (b.removedAt??"").localeCompare(a.removedAt??"")||a.name.localeCompare(b.name,"en-GB"));
  const term=query.trim().toLowerCase();
  const matches=clients.filter(c=>[c.name,c.contact,c.email].some(s=>s?.toLowerCase().includes(term)));
  const count=clients.length;
  const searchable=count>3||!!query;
  const focusList=()=>requestAnimationFrame(()=>panel.current?.focus({preventScroll:true}));
  useEffect(()=>{
    if(confirmed.some(id=>!rows.some(c=>c.linkId===id)))record(old=>old.filter(id=>rows.some(c=>c.linkId===id)));
  },[rows]);
  useEffect(()=>{
    if(selected&&!pending&&!clients.some(c=>c.linkId===selected)){
      select(undefined);fail("");if(open)focusList();
    }
  },[selected,pending,rows,open]);
  function cancel(){
    if(lock.current)return;
    const id=selected;
    select(undefined);fail("");
    requestAnimationFrame(()=>Array.from(panel.current?.querySelectorAll<HTMLButtonElement>("[data-restore]")??[]).find(b=>b.dataset.restore===id)?.focus());
  }
  function reportFailure(reason:string){
    fail(reason);
    if(!visible.current&&!simulate)shell.error("Couldn’t reinstate client",reason);
  }
  async function reinstate(row:ClientOverviewRow){
    if(lock.current||readonly||selected!==row.linkId||!clients.includes(row))return;
    lock.current=true;setPending(true);fail("");message("");
    const op=beginClientAction(shell,"Reinstating client…",!simulate);
    try{
      const outcome=simulate?await simulate(row):await reinstateClientAgencyAction(row.agencyId);
      if(outcome==="failure"||typeof outcome==="object"&&!outcome.ok){
        reportFailure(typeof outcome==="object"&&!outcome.ok?outcome.error:"Couldn’t reinstate this agency. Try again.");
        if(!simulate)router.refresh();
        return;
      }
      record(ids=>[...ids,row.linkId]);
      select(undefined);
      const text=row.name+(outcome==="elsewhere"?" is already in your portfolio.":" reinstated.");
      if(simulate)message(text);
      else {op.success(text);router.refresh()}
      if(count===1)search("");
      if(panel.current?.contains(document.activeElement))focusList();
    }catch{
      reportFailure("We couldn’t confirm reinstatement. Check your connection and try again.");
      if(!simulate)router.refresh();
    }finally{op.clear();lock.current=false;setPending(false)}
  }
  function openArchive(){
    visible.current=true;
    show(true);
    if(confirmFirst&&!pending)select(matches[0]?.linkId);
  }
  const unavailable=!!retry;
  return <>
    {loading?<Button variant="contextual" onClick={openArchive}><Archive size={16}/>Removed clients <Skeleton width={18}/></Button>:unavailable?
      <Button variant="contextual" onClick={openArchive}><Archive size={16}/>Removed clients</Button>:
      <RemovedClientsTrigger count={count} show={openArchive}/>}
    <GlassDrawer open={open} onClose={()=>{visible.current=false;show(false);if(!lock.current){select(undefined);fail("");message("")}}} mode={mobile?"sheet":"side"} width={mobile?undefined:520}
      showOverlayFeedback showUnderline={false} futureGlassForm flush
      title="Removed clients" subtitle={loading?<Skeleton width={84} height={16}/>:unavailable?undefined:<><AnimatedNumber value={count}/> {count===1?"agency":"agencies"}</>}>
      <div className="cp-root cp-dialog rc-list" ref={panel} tabIndex={-1} role="region" aria-label="Removed agencies" data-appearance="futureglass">
        {loading?<div className="cp-stack" role="status" aria-label="Loading removed clients">
          <Skeleton variant="block" width="100%" height={42}/>
          {[1,2,3].map(n=><div key={n} className="rc-row"><Skeleton variant="block" width={40} height={40}/><div><Skeleton width="75%"/><Skeleton width="52%"/></div><Skeleton variant="block" width={102} height={36}/></div>)}
        </div>:unavailable?<ErrorState onRetry={retry}/>:<>
          {count>0&&<p>{readonly?"Previously removed agencies.":"Previously removed agencies can be reinstated here."}</p>}
          {searchable&&count>0&&<div className="rc-search">
            <fieldset disabled={pending}><LabelInput fullWidth size="app" density="compact" type="search" label="Search agencies or contacts" value={query}
              onChange={e=>{search(e.target.value);select(undefined);fail("")}}/></fieldset>
            {term&&<p role="status">{matches.length} of {count} agencies</p>}
          </div>}
          {refreshing&&<p role="status">Refreshing clients…</p>}
          {example&&<p role="status">{example}</p>}
          <div className="rc-rows">
            <AnimatePresence initial={false} mode="popLayout">
              {matches.map(c=>{
                const confirming=selected===c.linkId;
                const date=c.removedAt?removalDay.format(new Date(c.removedAt)):null;
                return <motion.div key={c.linkId} layout={reduced?false:"position"} transition={transition}
                  initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="rc-entry">
                  <div className="rc-row">
                    <Mark name={c.name} url={c.logoUrl} color={c.tileColor}/>
                    <div><strong>{c.name}</strong>
                      {date?<p>Removed <time dateTime={c.removedAt}>{date}</time></p>:!c.contact&&!c.email&&!c.hasSales?<p>Removal date unavailable</p>:null}
                      {(c.contact||c.email)&&<p>{c.contact||c.email}</p>}
                      {c.hasSales&&<Destination href={"/agent/clients/"+encodeURIComponent(c.agencyId)+"?tab=sales"} label={"View historical sales for "+c.name}
                        preview={preview?label=>message("Preview · "+label):undefined} className={buttonClasses({variant:"ghost",size:"sm",className:"rc-history"})}>View historical sales<CaretRight size={13} aria-hidden/></Destination>}
                    </div>
                    {!readonly&&!confirming&&<Button variant="contextual" disabled={pending} data-restore={c.linkId} aria-label={"Reinstate "+c.name}
                      onClick={()=>{select(c.linkId);fail("");message("")}}><ArrowCounterClockwise size={15} aria-hidden/>Reinstate</Button>}
                  </div>
                  <AnimatePresence initial={false}>
                    {confirming&&<motion.div key="confirm" className="rc-reveal" initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={transition}>
                      <div className="rc-confirm fg-surface-inset" role="group" aria-label={"Reinstate "+c.name+"?"}>
                        <strong>Reinstate {c.name}?</strong>
                        <p>This returns the agency to your active portfolio. Existing files and pricing stay unchanged. No invitation will be sent.</p>
                        {failure&&<p role="alert">{failure}</p>}
                        <div className="cp-actions"><Button variant="ghost" autoFocus disabled={pending} onClick={cancel}>Cancel</Button>
                          <Button variant="accountPrimary" loading={pending} onClick={()=>reinstate(c)}>{failure?"Retry":"Reinstate client"}</Button></div>
                      </div>
                    </motion.div>}
                  </AnimatePresence>
                </motion.div>;
              })}
              {!matches.length&&<motion.div key={count?"filtered":"empty"} transition={transition} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
                <NeutralCardEmpty icon={<Archive size={20}/>} heading={count?"No matching agencies":"No removed clients"}
                  text={count?"Try another agency or contact.":"Agencies you remove from your portfolio will appear here."}/>
                {count>0&&<Button variant="secondary" onClick={()=>{search("");focusList()}}>Clear search</Button>}
              </motion.div>}
            </AnimatePresence>
          </div>
        </>}
      </div>
    </GlassDrawer>
  </>;
}

export function FutureClients({data,gate,pending=[],incoming=[],demo,refreshing,requestsUnavailable,demoCard}:Props){
  const only=demo&&demoCard;
  const router=useRouter();
  const {isNight}=usePortalTheme();
  const [modal,open]=useState<"add"|null>(null);
  const [saving,setSaving]=useState(false);
  const [updating,start]=useTransition();
  const [notice,setNotice]=useState("");
  const shell=useShellFeedback();
  const {notify}=shell;
  const [formKey,resetForm]=useState(0);
  const [inviteFailed,setInviteFailed]=useState(false);
  const feedbackRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(inviteFailed)feedbackRef.current?.focus()},[inviteFailed]);
  const [query,search]=useState("");
  const [restored,restore]=useState<string[]>([]);
  const readonly=demo==="readonly";
  const active=data.clients.filter(c=>!c.removed||restored.includes(c.linkId)).map(c=>c.removed?{...c,removed:false,status:c.pending?"invite" as const:"active" as const}:c);
  const archived=data.clients.filter(c=>c.removed&&!restored.includes(c.linkId));
  const portfolio=restored.length?{...data,clients:[...active,...archived],totals:{...data.totals,agencies:active.length}}:data;
  const first=data.clients.length===0;
  const [scope,filter]=useState("All");
  const shown=active.filter(c=>scope==="All"||scope==="Active sales"&&c.active>0||scope==="Pending"&&c.pending||scope==="No pricing"&&c.portfolio&&!c.portfolio.pricing).filter(c=>[c.name,c.contact,c.email].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const preview=demo ? (name:string)=>setNotice("Preview · "+name) : undefined;
  function refresh(){if(!demo)start(()=>router.refresh())}
  function complete(result:Outcome){
    setSaving(false);open(null);setNotice("");
    resetForm(key=>key+1);
    if(result==="partial"){
      setInviteFailed(true);
    } else if(result==="created"){
      notify("Client added","Setup invitation submitted for delivery.");
    } else {
      notify("Request submitted", "Eligible agencies receive a request for director approval.");
    }
    refresh();
  }
  const feedback=notice?<p role="status">{notice}</p>:null;
  const disabled=readonly||updating;
  const failedOnce=useRef(false);
  const form=<ClientForm key={formKey} demo={demo} complete={complete} busyChanged={setSaving}/>;
  const businessName=data.business.shortName||data.business.name||"Your portfolio";
  const collection=<>
      <AgenciesToolbar query={query} search={search} searchable={active.length>3||!!query} archive={<RemovedClients rows={archived} readonly={readonly} preview={preview} refreshing={updating||refreshing} simulate={demo?async c=>{
          await new Promise(resolve=>setTimeout(resolve,500));
          if(demo==="failure"&&!failedOnce.current){failedOnce.current=true;return "failure"}
          restore(ids=>[...ids,c.linkId]);return "success";
        }:undefined}/>}/>
      {(active.length>3||scope!=="All")&&<GlassTabs futureGlass className="cx-sub" size="sm" aria-label="Agency filter" value={scope} options={["All","Active sales","Pending",...(active.every(c=>c.portfolio)?["No pricing"]:[])].map(value=>({value,label:value}))} onValueChange={filter}/>}
      {shown.length?<div className="cp-cards">{shown.map((c,index)=><AgencyCard gate={gate} index={index} readonly={readonly} key={c.linkId} client={c} total={data.totals.activeSales} preview={preview}/>)}</div>
        :<div className="fg-surface cp-empty"><NeutralCardEmpty icon={<Buildings size={20}/>} heading={query||scope!=="All"?"No matching agencies":"No active agencies"} text={query||scope!=="All"?"Try another filter, name or email address.":"Add an agency or reinstate a former client."}/>
          {(query||scope!=="All")&&<Button variant="secondary" onClick={()=>{search("");filter("All")}}>Clear filters</Button>}</div>}
  </>;
  const businessHeader=(    <header className="cp-line cp-business">
      <div>
        {first?<h2>{businessName}</h2>:<><h1>{businessName}</h1><p>{active.length} {active.length===1?"agency":"agencies"} in your portfolio</p></>}
      </div>
      <div className="cp-actions">
        <Destination preview={preview} label="Business settings" href="/agent/settings/business" className={buttonClasses({variant:"secondary"})}><Gear size={17}/>Business settings</Destination>
        {!first&&<AccountPrimaryButton disabled={disabled} onClick={()=>{open("add")}}><Plus size={16}/> Add client</AccountPrimaryButton>}
      </div>
    </header>);
  const connections=<ConnectionRequests {...{incoming,pending,demo,requestsUnavailable}} refreshing={refreshing||updating}/>;
  const hero=!inviteFailed && <section className="cp-hero fg-surface">
      <ClientForm key={formKey} demo={demo} complete={complete} busyChanged={setSaving} firstLayout={(controls,recipient)=><><div className="cp-stack"><header><h1>Add your first client</h1><p>Bring an estate agency into your workspace. Each agency sees only its own sales.</p></header>{controls}</div><ExamplePortfolio address={recipient}/></>}/>
    </section>;
  return <div className="cp-root" data-first={first} aria-busy={updating} data-appearance="futureglass">
    {refreshing&&<p>Refreshing clients…</p>}
    {!modal && feedback}
    {inviteFailed && <div className="cp-result fg-surface" ref={feedbackRef} tabIndex={-1}>
      <NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Client added, invitation not sent" text="Open the agency to resend the invitation or ask the agent to use Forgot password."/>
      <Button variant="ghost" onClick={()=>setInviteFailed(false)}>Dismiss</Button>
    </div>}
    {only==="hero"?hero:only==="header"?businessHeader:only==="form"?form:only==="collection"?collection:<>
    {businessHeader}
    {first ? <div className="cp-first-inbox">{connections}{hero}</div> : <>
      {!active.length&&<div className="cp-inbox-alone">{connections}</div>}
      {active.length>0 && <div className="cx-book">
        <CommercialPerformance data={portfolio}/>
        <div className="cp-inbox-side">{connections}<ClientFollowUp data={portfolio} {...{gate,preview,readonly}} refreshing={refreshing||updating}/></div>
      </div>}
      {collection}
    </>}
    </>}
    <GlassDrawer open={!!modal} theme={isNight?"dark":"light"} mode="modal" width={510} futureGlassForm
      title="Add a client" onClose={()=>{if(!saving)open(null)}}>
      <div className="cp-root cp-dialog">{modal==="add"?form:null}</div>
    </GlassDrawer>
  </div>;
}

export function ExamplePortfolio({address={existing:false,agency:"",agent:"",email:""}}:{address?:{existing:boolean;agency:string;agent:string;email:string}}={}){
  const trigger=useRef<HTMLButtonElement>(null);
  const id=useId();
  const {isNight}=usePortalTheme();
  const [expanded,setExpanded]=useState(false);
  const [scope,setScope]=useState('');
  const reduced=useClientReducedMotion();
  const {existing,agency,agent,email}=address;
  const empty=!agency&&!agent&&!email;
  const selected=ROSTER.find(row=>row.agency===scope);
  const total=ROSTER.reduce((sum,row)=>sum+row.sales,0);
  const visible=selected?selected.sales:total;
  return <div className="fi-side" data-night={isNight}>
    <section className="fi-letter" data-route={existing?'connect':'invite'} data-empty={empty} aria-label={existing?'Connection request preview':'Invitation preview'}>
      <svg className="fi-paper" viewBox="0 0 480 180" preserveAspectRatio="none" aria-hidden="true">
        <path fill="var(--fi-base)" d="M0 0H480V180H0Z"/>
        <path fill="var(--fi-front)" d="M0 180 218 87Q240 77 262 87L480 180Z"/>
        <path fill="none" stroke="currentColor" strokeOpacity=".085" vectorEffect="non-scaling-stroke" d="M0 180 173 106M480 180 307 106"/>
        <g className="fi-flap">
          <path fill="currentColor" opacity=".035" d="M0 0 218 105Q240 116 262 105L480 0Z"/>
          <path fill="var(--fi-flap)" stroke="currentColor" strokeOpacity=".1" vectorEffect="non-scaling-stroke" d="M-2 -2 218 99Q240 110 262 99L482 -2Z"/>
        </g>
      </svg>
      <svg className="fi-stamp" viewBox="0 0 64 76" aria-hidden="true">
        <defs><mask id={id+'-stamp'}>
          <rect x="5" y="5" width="54" height="66" fill="white"/>
          {Array.from({length:9},(_,i)=><g key={i}><circle cx={8+i*6} cy="5" r="1.45"/><circle cx={8+i*6} cy="71" r="1.45"/></g>)}
          {Array.from({length:11},(_,i)=><g key={i}><circle cx="5" cy={8+i*6} r="1.45"/><circle cx="59" cy={8+i*6} r="1.45"/></g>)}
        </mask></defs>
        <rect width="64" height="76" fill="currentColor" mask={`url(#${id}-stamp)`}/>
        <g fill="none" stroke="var(--fi-base)" strokeLinecap="round" strokeLinejoin="round">
          <rect x="11" y="11" width="42" height="54" opacity=".65"/>
          <path strokeWidth="1.8" d="M16 36 32 22 48 36M19 34V51H45V34M28 51V40H36V51M39 28V22H43V32M16 56H48"/>
          {existing&&<path strokeWidth="1.5" d="M22 40h3v4h-3zM39 40h3v4h-3z"/>}
        </g>
      </svg>
      <div className="fi-address" key={existing?"connection":"invitation"}>
        <span className="fi-kind">{existing?'Connection request':'Personal invitation'}</span>
        {empty?<span className="fi-prompt">{existing?'Check the agency’s email here.':'Check the recipient as you type.'}</span>:<>
          {!existing&&agent&&<strong dir="auto">{agent}</strong>}
          {email&&<span className="fi-email" dir="auto">{email}</span>}
          {!existing&&agency&&<span className="fi-agency" dir="auto">{agency}</span>}
        </>}
      </div>
    </section>
    {existing&&<p className="fi-next">Eligible agencies receive a request for director approval.</p>}
    <section className="fi-book" onKeyDown={event=>{if(event.key==='Escape'&&expanded&&!event.defaultPrevented){setExpanded(false);trigger.current?.focus()}}}>
      <button className="fi-toggle" type="button" ref={trigger} aria-expanded={expanded} aria-controls={id+'-book'} onClick={()=>setExpanded(value=>!value)}>
        <FolderOpen size={20} aria-hidden="true"/>
        <span>Example portfolio<small>Fictional sales kept separate from your book</small></span>
        <CaretDown size={16} aria-hidden="true"/>
      </button>
      <div className="fi-reveal" id={id+"-book"} data-open={expanded} inert={!expanded}><div><div className="fi-content">
        <FutureGlassSelect density="standard" label="View the example as" value={scope} onChange={setScope} options={[{value:"",label:"All agencies"},...ROSTER.map(row=>({value:row.agency,label:row.agency}))]}/>
        <span className="sr-only" role="status">{expanded?(scope||"All agencies")+" "+visible+" active sales":""}</span>
        <div>
          <div className="fi-total"><strong><span aria-hidden="true"><AnimatedNumber value={visible} duration={reduced?0:motionTokens.duration.considered*1000}/></span></strong><div key={scope}>Active sales<small>{selected?`Visible to ${selected.name} at ${selected.agency}`:'Across all example agencies'}</small></div></div>
          <div className="fi-list" data-open={!selected} inert={!!selected}><div>
            <p className="fi-caption">Share of example active sales</p>
            {ROSTER.map((row,index)=><div className="fi-row" key={row.agency} style={{"--step":(index+1)*motionTokens.stagger.item+"s"} as CSSProperties}>
              <div className="fi-mark" aria-hidden="true" style={{'--fi-tone':tones[index%tones.length]} as CSSProperties}>{row.agency.split(/\s+/).filter(Boolean).slice(0,2).map(word=>word.charAt(0)).join('')}</div>
              <div className="fi-detail"><strong>{row.agency}</strong><small>{row.name}</small></div>
              <b>{row.sales.toLocaleString('en-GB')}</b>
              <div className="fi-track" aria-hidden="true"><i style={{width:`${total?row.sales/total*100:0}%`,backgroundColor:tones[index%tones.length]}}/></div>
            </div>)}
          </div></div>
          {selected&&<p className="fi-caption">Only this agency’s sales are visible in its view.</p>}
        </div>
      </div></div></div>
    </section>
  </div>;
}
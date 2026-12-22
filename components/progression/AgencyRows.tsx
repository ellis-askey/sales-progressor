"use client";

import Link from "next/link";
import {CaretRight,HouseLine,ChartBar,WarningCircle} from "@phosphor-icons/react";
import {motion} from "motion/react";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {Button} from "@/components/arc/button/button";
import {NeutralCardEmpty} from "@/components/futureglass/states";
import {Skeleton} from "@/components/ui/Skeleton";
import {PropertyThumb} from "@/components/ui/PropertyThumb";
import {AnimatedNumber} from "@/components/ui/AnimatedNumber";
import {withFrom} from "@/lib/agent/back-nav";
import {salePill} from "@/lib/progression/sale-pill";
import type {AgencySale,ClientAgencyDetail} from "@/lib/services/progression-clients";
import {shareLabel} from "./portfolio-share";
import {Help,Resize} from "./BrandStudio";
import {ChangingValue} from "./ChangingValue";
import {useClientReducedMotion} from "./useClientMotion";
import "./agency-rows.css";

type Data={d:ClientAgencyDetail};
type Availability={loading?:boolean;refreshing?:boolean;unavailable?:boolean;restricted?:boolean;retry?:()=>void};
type Distribution=Data & {inspect:(status:string)=>void};
const transition={duration:motionTokens.duration.standard,ease:motionTokens.ease.standard};
function useReveal(){
  const reduced=useClientReducedMotion();
  return {initial:reduced?false as const:{opacity:0,filter:"blur("+motionTokens.blur.subtle+"px)"},animate:{opacity:1,filter:"blur(0px)"},transition:reduced?{duration:0}:transition};
}
const integer=(n:number)=>Math.round(n).toLocaleString("en-GB");
const date=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Europe/London"});

export function SalesRowsLoading({recent=false}:{recent?:boolean}){
  const block=(width:string|number,height:number)=><Skeleton variant="block" width={width} height={height} style={{backgroundColor:"var(--agent-border-default)"}}/>;
  return <section className="fa-panel fg-surface" role="status" aria-label={recent?"Loading recent sales":"Loading sales by status"}>
    {block(132,20)}
    {!recent&&block(92,36)}
    <div>{Array.from({length:recent?5:4},(_,i)=><div className="ar-loading" key={i}>
      {recent&&block(44,44)}
      <div>{block(i%2?"45%":"62%",14)}{block(recent?"75%":"100%",recent?13:6)}</div>
      {block(48,14)}
    </div>)}</div>
  </section>
}

function Missing({restricted,unavailable,retry,recent,empty}:{recent?:boolean;empty?:boolean}&Availability){
  const title=recent?"Recent sales":"Sales by status";
  if(restricted||unavailable)return <>
    <NeutralCardEmpty icon={<WarningCircle size={22}/>} heading={title+(restricted?" restricted":" unavailable")}
      text={restricted?"You don’t have access to these records.":"We couldn’t load the sales records."}/>
    {!restricted&&retry&&<Button variant="secondary" onClick={retry}>Try again</Button>}
  </>;
  return <NeutralCardEmpty icon={recent?<HouseLine size={22}/>:<ChartBar size={22}/>}
    heading={empty?"No recent sales to show":"No recorded sales"}
    text={recent?"The latest properties added will appear here.":"Current statuses will appear once sales are recorded."}/>;
}

export function SalesStatus({loading,refreshing,...props}:Distribution&Availability){
  const reveal=useReveal();
  if(loading)return <SalesRowsLoading/>;
  return <motion.section {...reveal} className="fa-panel fg-surface ar-card" aria-busy={refreshing}>
    <div className="fa-line"><h2>Sales by status</h2>
      <Help title="How sales are counted">
        <p><strong>Current status</strong><br/>Each recorded sale appears once, under its current status. Drafts are excluded.</p>
        <p><strong>Exchange performance</strong><br/>Completed sales appear separately here. Their recorded exchanges still count towards conversion.</p>
      </Help>
    </div>
    {refreshing&&<small role="status">Refreshing sales…</small>}
    <Resize><StatusDistribution {...props}/></Resize>
  </motion.section>;
}

function Figure({n}:{n:number}){
  return <ChangingValue value={n}><strong><AnimatedNumber value={n} animateOnMount format={integer}/></strong></ChangingValue>;
}

export function StatusDistribution({d,inspect,...state}:Distribution&Availability){
  const reduced=useClientReducedMotion();
  const total=d.sales.length;
  if(state.restricted||state.unavailable||!total)return <Missing {...state}/>;
  const data=new Map<string,{count:number;cls:string}>();
  for(const sale of d.sales){
    const {label,cls}=salePill(sale.status,sale.exchanged);
    data.set(label,{count:(data.get(label)?.count??0)+1,cls});
  }
  const rows=Array.from(data).sort((a,b)=>b[1].count-a[1].count);
  const single=rows.length===1;
  return <div className="ar-distribution">
    {!single&&<div className="ar-total"><Figure n={total}/><span>Recorded sales</span></div>}
    {rows.map(([label,{count,cls}])=>{
      const ratio=count/total;
      const percent=shareLabel(count,total);
      return <motion.button layout={reduced?false:"position"} transition={transition} type="button" key={cls} className={"fa-file ar-status"+(single?" ar-single":"")}
        aria-label={"View "+label+" sales, "+integer(count)+" of "+integer(total)+", "+percent}
        onClick={()=>inspect(label)}>
        <span className="fa-state" data-status={cls}>{label}</span>
        <Figure n={count}/>
        {single?<span className="ar-share">All recorded sales</span>:<>
          <div className="ar-share"><ChangingValue value={ratio}><AnimatedNumber value={ratio} format={n=>shareLabel(n,1)}/></ChangingValue></div>
          <span className="fa-state ar-track" data-status={cls} aria-hidden>
            <motion.span initial={reduced?false:{width:0}} animate={{width:ratio*100+"%"}}
              transition={{duration:reduced?0:motionTokens.duration.considered,ease:motionTokens.ease.standard}}/>
          </span>
        </>}
        <CaretRight size={15}/>
      </motion.button>;
    })}
  </div>;
}

export function RecentProperty({sale,agencyId,preview}:{sale:AgencySale;agencyId:string;preview?:(name:string)=>void}){
  const [street,...place]=sale.address.split(",").map(s=>s.trim()).filter(Boolean);
  const identity=street||"Address not recorded";
  const status=salePill(sale.status,sale.exchanged);
  const added=sale.addedAt==null?null:new Date(sale.addedAt);
  const body=<><PropertyThumb showPlanWhileRetrying photoUrl={sale.photoUrl} size={44}/>
    <span className="ar-address"><strong>{identity}</strong>{place.length>0&&<small>{place.join(", ")}</small>}</span>
    <span className="ar-meta"><span className="fa-state" data-status={status.cls}>{status.label}</span>
      {added&&Number.isFinite(added.getTime())&&<time dateTime={added.toISOString()}>Added {date.format(added)}</time>}
    </span>
    <CaretRight size={15}/>
  </>;
  return preview?<button type="button" className="fa-file ar-property" onClick={()=>preview(identity)}>{body}</button>:
    <Link className="fa-file ar-property" href={withFrom("/agent/transactions/"+sale.id,"/agent/clients/"+agencyId)}>{body}</Link>;
}

export function RecentSales({d,go,preview,loading,refreshing,rows=d.sales.slice(0,5),...state}:Data&Availability&{
  go:()=>void;preview?:(name:string)=>void;rows?:AgencySale[];
}){
  const reveal=useReveal();
  const reduced=useClientReducedMotion();
  if(loading)return <SalesRowsLoading recent/>;
  return <motion.section {...reveal} className="fa-panel fg-surface fa-files ar-card" aria-busy={refreshing}>
    <div className="fa-line"><h2>Recent sales</h2>
      {!state.restricted&&!state.unavailable&&d.sales.length>0&&<button type="button" className="hw-quiet fa-link" data-t="coral" onClick={go}>View sales</button>}
    </div>
    {refreshing&&<small role="status">Refreshing sales…</small>}
    <Resize>{state.restricted||state.unavailable||!rows.length?<Missing recent empty={!!d.sales.length} {...state}/>:
      <div>{rows.map(sale=><motion.div key={sale.id} className="ar-record" layout={reduced?false:"position"}
        initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={transition}>
        <RecentProperty sale={sale} agencyId={d.agencyId} preview={preview}/>
      </motion.div>)}</div>}</Resize>
  </motion.section>;
}

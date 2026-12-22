"use client";

import {SalesStatus} from "./AgencyRows";
import {Clock,Equals,TrendDown,TrendUp,WarningCircle} from "@phosphor-icons/react";
import {motion} from "motion/react";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {Button} from "@/components/arc/button/button";
import {NeutralCardEmpty,NeutralEmpty} from "@/components/futureglass/states";
import {Skeleton} from "@/components/ui/Skeleton";
import {AnimatedNumber} from "@/components/ui/AnimatedNumber";
import {useCountUp} from "@/lib/hooks/useCountUp";
import type {ClientAgencyDetail} from "@/lib/services/progression-clients";
import {useClientReducedMotion} from "./useClientMotion";
import {ChangingValue} from "./ChangingValue";
import {Resize} from "./BrandStudio";
import "./exchange-performance.css";

// Agency Overview compares elapsed days with a fixed benchmark, not the
// individually adjusted predicted exchange dates on property files.
export const exchangeTargetDays=84;
const targetWeeks=exchangeTargetDays/7;
const integer=new Intl.NumberFormat("en-GB",{maximumFractionDigits:0});
const count=(n:number)=>integer.format(n);
const dayUnit=(n:number)=>n===1?"day":"days";

type Detail={d:ClientAgencyDetail};
type Interactive=Detail & {inspect:(status:string)=>void};
export type PerformanceData=Pick<ClientAgencyDetail,"avgDaysToExchange"|"exchangeSampleSize"|"conversionPct"|"fallThroughPct">&{exchanged:number|null;withdrawn:number|null;sales:{length:number}};
type Measure={d:PerformanceData};
type State={loading?:boolean;refreshing?:boolean;restricted?:boolean;unavailable?:boolean;retry?:()=>void};

export function ExchangeInstrument(props:Interactive){
  return <><ExchangePerformance d={props.d}/><SalesStatus {...props}/></>;
}

const shimmer={backgroundColor:"var(--agent-border-default)"};
function OutcomeLoading(){
  return <div className="xp-outcomes">{[0,1].map(i=><div key={i}>
    <Skeleton variant="block" style={shimmer} height={14} width="72%"/><Skeleton variant="block" style={shimmer} width="50%" height={28}/><Skeleton variant="block" style={shimmer} width="64%" height={13}/>
  </div>)}</div>;
}

function BenchmarkLoading(){
  return <div className="xp-inset fg-surface-inset">
    <div className="xp-values"><div><Skeleton variant="block" style={shimmer} height={14} width="75%"/><Skeleton variant="block" style={shimmer} width="60%" height={36}/></div><div><Skeleton variant="block" style={shimmer} width={90} height={14}/><Skeleton variant="block" style={shimmer} width={72} height={26}/></div></div>
    <Skeleton variant="block" style={shimmer} height={18} width="75%"/><Skeleton variant="block" style={shimmer} height={18}/>
    <Skeleton variant="block" style={shimmer} height={16} width="48%"/>
  </div>;
}
export function ExchangeLoading(){
  return <section className="fa-panel fg-surface ci-performance" aria-busy aria-label="Loading exchange performance">
    <div className="fa-line"><Skeleton variant="block" style={shimmer} height={18} width="54%"/><Skeleton variant="block" style={shimmer} width={50} height={13}/></div>
    <BenchmarkLoading/><OutcomeLoading/>
  </section>;
}

export function ExchangePerformance({d,loading,refreshing,restricted,unavailable,retry}:Measure&State){
  const reduced=useClientReducedMotion();
  if(loading)return <ExchangeLoading/>;
  return <motion.section className="fa-panel fg-surface ci-performance" aria-busy={refreshing}
    initial={reduced?false:{opacity:0,filter:"blur("+motionTokens.blur.subtle+"px)"}} animate={{opacity:1,filter:"blur(0px)"}}
    transition={{duration:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>
    <div className="fa-line"><h2>Exchange performance</h2><small>All time</small></div>
    <Resize><div className="xp-body">
      {restricted?<NeutralEmpty heading="Performance restricted" text="You don’t have access to these figures."/>:
        unavailable?<><NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Performance unavailable" text="We couldn’t load the exchange figures."/>
          {retry&&<div className="xp-retry"><Button variant="secondary" onClick={retry}>Retry</Button></div>}</>:
        !d.sales.length?<NeutralCardEmpty icon={<Clock size={22}/>} heading="No recorded sales" text="Performance will appear once sales are recorded."/>:
        <><ExchangeDuration d={d}/><SaleOutcomes d={d}/></>}
      {refreshing&&<small role="status">Refreshing performance…</small>}
    </div></Resize>
  </motion.section>;
}

export function ExchangeDuration({d,loading}:Measure&State){
  if(loading)return <BenchmarkLoading/>;
  if(!d.sales.length)return <NeutralEmpty heading="No recorded sales" text="Exchange timing will appear once sales are recorded."/>;
  if(d.avgDaysToExchange==null||d.exchangeSampleSize===0||!Number.isFinite(d.avgDaysToExchange)||d.avgDaysToExchange<0){
    return <div className="xp-missing fg-surface-inset">
      {d.exchanged===0?<NeutralEmpty icon={<Clock size={18}/>} heading="No exchanges yet" text="Your average will appear once sales exchange."/>:
        <NeutralEmpty icon={<Clock size={18}/>} heading="Exchange timing unavailable" text="Valid file creation and exchange dates are needed to calculate an average."/>}
    </div>;
  }
  return <DurationComparison days={d.avgDaysToExchange} sample={d.exchangeSampleSize} exchanges={d.exchanged}/>;
}

function DurationComparison({days,sample,exchanges}:{days:number;sample?:number;exchanges:number|null}){
  const reduced=useClientReducedMotion();
  // One canonical number driver supplies BOTH lengths, the figure and the difference.
  // Recompute the shared scale on each frame, including when crossing the target.
  const animated=useCountUp(days,{initialSnap:true,duration:reduced?0:600});
  const actual=reduced?days:Math.round(animated);
  const scale=Math.max(actual,exchangeTargetDays);
  const gap=actual-exchangeTargetDays;
  const partial=sample!=null&&exchanges!=null&&sample<exchanges;
  const direction=gap<0?"faster":gap>0?"slower":"equal";
  const Icon=gap<0?TrendDown:gap>0?TrendUp:Equals;
  const difference=gap===0?"On target":count(Math.abs(gap))+" "+dayUnit(Math.abs(gap))+" "+direction;
  return <div className="xp-inset fg-surface-inset" data-result={direction}>
    <div className="xp-values">
      <div>
        <span>Average time to exchange</span>
        <ChangingValue value={days}><div className="xp-actual"><strong>{count(actual)}</strong> {dayUnit(actual)}</div></ChangingValue>
      </div>
      <div>
        <span>Target ({targetWeeks} weeks)</span>
        <div className="xp-target"><strong>{exchangeTargetDays}</strong> days</div>
      </div>
    </div>
    <div className="xp-plot" aria-hidden>
      <span>Actual</span>
      <motion.div className="xp-length" initial={reduced?false:{scaleX:0}} animate={{scaleX:1}} transition={{duration:motionTokens.duration.considered,ease:motionTokens.ease.standard}}>
        <div style={{width:actual/scale*100+"%"}}/>
      </motion.div>
      <span>Target</span>
      <motion.div className="xp-length" initial={reduced?false:{scaleX:0}} animate={{scaleX:1}} transition={{duration:motionTokens.duration.considered,ease:motionTokens.ease.standard}}>
        <div style={{width:exchangeTargetDays/scale*100+"%"}}/>
      </motion.div>
    </div>
    <div className="xp-context">
      <div className="xp-difference"><Icon size={18} weight="bold" aria-hidden/>
        <ChangingValue value={days}><strong>{difference}</strong></ChangingValue>
        {gap!==0&&<span>than target</span>}
      </div>
      {sample!=null&&<small>Based on <AnimatedNumber value={sample} format={count}/>{partial?<> of <AnimatedNumber value={exchanges} format={count}/></>:null} {(exchanges??sample)===1?"exchange":"exchanges"}{partial?" with usable dates":""}</small>}
    </div>
  </div>;
}

export function SaleOutcomes({d,loading}:Measure&State){
  if(loading)return <OutcomeLoading/>;
  const total=d.sales.length;
  if(!total)return <NeutralEmpty heading="No recorded sales" text="Rates need at least one recorded sale."/>;
  const outcomes=[
    ["Agreed to exchange",d.conversionPct,d.exchanged,"exchanged"],
    ["Fall-through rate",d.fallThroughPct,d.withdrawn,"withdrawn"]
  ] as const;
  return <div className="xp-outcomes">{outcomes.map(([label,pct,n,verb])=>
    <div key={label}>
      <div>{label}</div>
      {pct==null||!Number.isFinite(pct)?<span>Unavailable</span>:
        <ChangingValue value={pct}><strong><AnimatedNumber value={pct} format={v=>count(v)+"%"}/></strong></ChangingValue>}
      {n!=null&&Number.isFinite(n)&&<small><AnimatedNumber value={n} format={count}/> of <AnimatedNumber value={total} format={count}/> {verb}</small>}
    </div>
  )}</div>;
}


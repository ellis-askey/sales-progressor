"use client";

import {CaretRight,WarningCircle} from "@phosphor-icons/react";
import {motion} from "motion/react";
import {Button} from "@/components/arc/button/button";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {NeutralCardEmpty} from "@/components/futureglass/states";
import {Skeleton} from "@/components/ui/Skeleton";
import {AnimatedNumber} from "@/components/ui/AnimatedNumber";
import type {ClientAgencyDetail} from "@/lib/services/progression-clients";
import {ChangingValue} from "./ChangingValue";
import {Resize} from "./BrandStudio";
import {useClientReducedMotion} from "./useClientMotion";
import "./commercial-contribution.css";

const currency=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
const money=(pence:number)=>currency.format(Math.round(pence)/100);
const transition={duration:motionTokens.duration.standard,ease:motionTokens.ease.standard};

function Measure({amount,missing,count}:{amount:number;missing:number;count:number}){
  const reduced=useClientReducedMotion();
  const known=Number.isFinite(amount)&&(!missing||missing<count);
  // Fit long GBP amounts to the measure column, keeping pence on the same baseline.
  const size=known?"min(var(--cc-size), "+(158/money(amount).length)+"cqi)":undefined;
  return <>
    {known?<ChangingValue value={amount}>
      <strong style={{fontSize:size}}><AnimatedNumber value={amount} format={money}/></strong>
    </ChangingValue>:<p>Amount unavailable</p>}
    {missing>0&&<motion.p className="cc-gap" initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={transition}>
      {known&&"Known fees only · "}<AnimatedNumber value={missing}/> {missing===1?"fee":"fees"} missing
    </motion.p>}
  </>;
}

export function ContributionLoading(){
  const line=(width:number,height:number)=><Skeleton variant="block" width={width} height={height} style={{backgroundColor:"var(--agent-border-default)"}}/>;
  return <section className="fa-panel fg-surface cc-card" aria-busy aria-label="Loading commercial contribution">
    <div className="fa-line">{line(178,18)}{line(102,14)}</div>
    <div className="cc-statement">
      <div className="cc-measure">{line(142,14)}{line(164,36)}</div>
      <div className="cc-measure fg-surface-inset">{line(135,14)}{line(120,24)}{line(156,13)}</div>
    </div>
  </section>;
}

type Props={
  d:ClientAgencyDetail;fees:()=>void;pricing:()=>void;readOnly?:boolean;refreshing?:boolean;
  unavailable?:boolean;retry?:()=>void;
};

export function CommercialContribution({d,fees,pricing,readOnly,refreshing,unavailable,retry}:Props){
  const reduced=useClientReducedMotion();
  const gaps=d.feeGaps;
  const pipeline=gaps?.pipelineSales??d.sales.filter(s=>s.status==="active"&&!s.exchanged).length;
  const reveal=reduced?false as const:{opacity:0,filter:"blur("+motionTokens.blur.subtle+"px)"};
  return <motion.section className="fa-panel fg-surface cc-card" aria-busy={refreshing}
    initial={reveal} animate={{opacity:1,filter:"blur(0px)"}} transition={transition}>
    <div className="fa-line"><h2>Commercial contribution</h2>
      <button className="hw-quiet fa-link" data-t="coral" type="button" onClick={fees}>Fees &amp; invoices<CaretRight size={14}/></button>
    </div>
    <Resize><div className="cc-content">
      {refreshing&&<p role="status">Refreshing fees…</p>}
      {unavailable?<div className="cc-recovery">
        <NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Contribution unavailable" text="We couldn’t load the fee information."/>
        {retry&&<Button variant="secondary" onClick={retry}>Try again</Button>}
      </div>:<div className="cc-statement">
        <div className="cc-measure">
          <div>Earned at exchange <span>All time</span></div>
          <Measure amount={d.fees.earnedPence} count={d.exchanged} missing={gaps?.earned??0}/>
        </div>
        {pipeline>0?<div className="cc-measure fg-surface-inset">
          <div>Expected in pipeline</div>
          <Measure amount={d.fees.pipelinePence} count={pipeline} missing={gaps?.pipeline??0}/>
          <p>Active sales awaiting exchange</p>
        </div>:<p className="cc-empty">No active sales awaiting exchange</p>}
      </div>}
      {!d.feeModel&&!d.removed&&<motion.div className="cc-pricing fa-line" initial={reduced?false:{opacity:0}} animate={{opacity:1}} transition={transition}>
        <div><strong>Pricing required</strong><p>New sales need a pricing agreement.</p></div>
        {!readOnly&&<Button variant="contextual" onClick={pricing}>Set pricing<CaretRight data-chevron/></Button>}
      </motion.div>}
    </div></Resize>
  </motion.section>;
}

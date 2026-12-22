"use client";

import {useState,type ComponentProps} from "react";
import Link from "next/link";
import {CaretDown,CaretRight,WarningCircle} from "@phosphor-icons/react";
import {motion} from "motion/react";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {Button,buttonClasses} from "@/components/arc/button/button";
import {Skeleton} from "@/components/ui/Skeleton";
import {AnimatedNumber} from "@/components/ui/AnimatedNumber";
import {NeutralCardEmpty} from "@/components/futureglass/states";
import type {ClientAgencyDetail} from "@/lib/services/progression-clients";
import {validatedFeeTerms,type ClientFeeModel} from "@/lib/progression/client-fees";
import {saleEligibility} from "@/lib/progression/sale-eligibility";
import {BusinessSalesActions} from "./BusinessSalesActions";
import {FileDrawing} from "./SalePathways";
import {Resize} from "./BrandStudio";
import {useClientReducedMotion} from "./useClientMotion";

const currency=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",minimumFractionDigits:0,maximumFractionDigits:2});
const money=(pence:number)=>currency.format(pence/100);
const percent=(bps:number)=>(bps/100).toFixed(2)+"%";

function Terms({model}:{model:ClientFeeModel}){
  const [all,show]=useState(false);
  switch(model.type){
    case "flat":return <div className="fs-rate"><strong><AnimatedNumber value={model.pence} format={money}/></strong> per exchange</div>;
    case "percent":return <div className="fs-rate"><strong><AnimatedNumber value={model.bps} format={percent}/></strong> of the agreed sale price</div>;
    case "tenure":return <div className="fs-tenure">{([["Freehold",model.freeholdPence],["Leasehold",model.leaseholdPence]] as const).map(([key,value])=>
      <div key={key}><p>{key}</p><strong><AnimatedNumber value={value} format={money}/></strong></div>)}</div>;
    case "tiered":return <div className="fs-bands">
      <div><strong>Sale price</strong><strong>Fee</strong></div>
      <div className="fs-limits" tabIndex={all&&model.bands.length>6?0:undefined}>
        {model.bands.slice(0,all?undefined:3).map(({uptoPence,pence},i)=><div key={i}>
          <span>{uptoPence!==null?"Up to "+money(uptoPence):i?"Over "+money(model.bands[i-1].uptoPence!):"All prices"}</span>
          <strong><AnimatedNumber value={pence} format={money}/></strong>
        </div>)}
      </div>
      {(all||model.bands.length<=3)&&model.bands[model.bands.length-1].uptoPence!==null&&<p>The final fee also applies above the last band.</p>}
      {model.bands.length>3&&<Button variant="contextual" size="sm" aria-expanded={all} onClick={()=>show(!all)}>
        {all?"Show fewer bands":"All "+model.bands.length+" bands"}<CaretDown size={14}/>
      </Button>}
    </div>;
  }
}

export function FirstSaleLoading({ready=false}:{ready?:boolean}){
  return <section aria-label="Loading first sale" aria-busy className="fa-panel fg-surface fs-launch">
    <Skeleton width={86} height={18}/>
    <div className="fs-agreement fg-surface-inset">
      <Skeleton width="45%" height={16}/><Skeleton width="64%" height={32}/><Skeleton width="85%" height={14}/>
      {!ready&&<Skeleton variant="block" width={126} height={42}/>}
    </div>
    {ready&&<div className="fs-pathways">{[0,1].map(i=><Skeleton key={i} variant="block" height={164}/>)}</div>}
  </section>
}

export function SaleUnavailable({retry}:{retry:()=>void}){
  return <section className="fa-panel fg-surface"><h2>First sale</h2>
    <NeutralCardEmpty icon={<WarningCircle size={22}/>} heading="Sale requirements unavailable" text="We couldn’t check pricing and billing."/>
    <div><Button variant="contextual" onClick={retry}>Retry</Button></div>
  </section>;
}

type Gate=Omit<ComponentProps<typeof BusinessSalesActions>,"agencyId"|"demo">;
export function FirstSale({d,gate,pricing,relationship,demo,preview,refreshing}:{
  d:ClientAgencyDetail;gate:Gate;pricing:()=>void;relationship:()=>void;
  demo?:string;preview?:(name:string)=>void;refreshing:boolean;
}){
  const reduced=useClientReducedMotion();
  const enter=reduced?false as const:{opacity:0,y:3,filter:"blur(3px)"};
  const rest={opacity:1,y:0,filter:"blur(0px)"};
  const transition={duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard};
  const restricted=demo==="Restricted financial access";
  const editable=!restricted&&demo!=="Read only";
  const model=restricted?null:validatedFeeTerms(d.feeModel);
  const incomplete=!model&&(d.invalidPricing||d.feeModel!=null);
  const known=typeof gate.needsCard==="boolean"&&gate.salesNotice!==undefined&&demo!=="Billing unavailable";
  const eligibility=saleEligibility({...gate,priced:!!model,removed:d.removed,importOpen:gate.migrationWindow.open});
  const ready=known&&editable&&eligibility.canAdd;
  const notice=gate.salesNotice;
  const href=notice?notice.actionHref:gate.needsCard?"/agent/settings/billing":undefined;
  return <motion.section className="fa-panel fg-surface fs-launch" initial={enter} animate={rest} transition={transition}>
    <div className="fs-head"><h2>First sale</h2>{refreshing&&<small role="status">Refreshing…</small>}</div>
    <Resize><div className="fs-content">
      {d.removed?<div className="fs-notice fg-surface-inset">
        <div><strong>Relationship inactive</strong><p>This agency has been removed. New sales can’t be added.</p></div>
        {editable&&<Button variant="contextual" onClick={relationship}>Review relationship<CaretRight data-chevron/></Button>}
      </div>:restricted?<p>Financial information is restricted.</p>:<>
        <div className="fs-agreement fg-surface-inset">
          <div className="fs-head">
            <h3>Pricing agreement</h3>
            {model&&editable&&<Button variant="contextual" onClick={pricing}>View terms<CaretRight data-chevron/></Button>}
          </div>
          <motion.div className="fs-contract" key={model?.type??"required"} initial={enter} animate={rest} transition={transition}>
            <div className="fs-terms">
              {model?<Terms model={model}/>:<>
                <strong>{incomplete?"Review your pricing":"Let’s agree your fee"}</strong>
                <p>{incomplete?"The saved terms are incomplete or invalid. Review them before adding sales.":"Set what you’ll charge "+d.name+" before adding a sale."}</p>
                {editable&&<div><Button variant="accountPrimary" onClick={pricing}>Set pricing<CaretRight size={16}/></Button></div>}
              </>}
            </div>
            {model?.type!=="tiered"&&<FileDrawing kind="agreement"/>}
          </motion.div>
          {model&&<p>{model.type==="flat"?"Flat fee for new assignments.":"Applies to new assignments."} Existing sales keep their original terms.</p>}
        </div>
        {!known?<p role="status">Billing details unavailable. We can’t confirm whether sales can be added.</p>:
          (notice||gate.needsCard)?<div className="fs-notice fg-surface-inset" data-warning>
            <div><strong>{notice?.title??"Payment method required"}</strong><p>{notice?.body??"Add a payment method before starting or bringing in sales."}</p></div>
            {editable&&href&&<Link href={href} onClick={e=>{if(demo){e.preventDefault();preview?.("Business billing")}}} className={buttonClasses({variant:"contextual"})}>{notice?"Review plan":"Add payment method"}<CaretRight data-chevron size={14}/></Link>}
          </div>:null}
        {ready&&<motion.div className="fs-start" initial={enter} animate={rest} transition={{...transition,delay:reduced?0:motionTokens.duration.fast}}>
          <BusinessSalesActions {...gate} agencyId={d.agencyId} future launch demo={demo?name=>preview?.(name):undefined}/>
          {d.pending&&<p>You can add sales while the agency completes its account setup.</p>}
        </motion.div>}
      </>}
    </div></Resize>
  </motion.section>;
}

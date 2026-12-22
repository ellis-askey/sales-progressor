"use client";
import { useClientReducedMotion } from "./useClientMotion";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import { Button } from "@/components/arc/button/button";
import { LabelInput } from "@/components/ui/LabelInput";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Plus, X, CheckCircle } from "@phosphor-icons/react";
import { validPricingDraft, calculateClientFee, DEFAULT_FEE_MODEL, type ClientFeeModel as Model } from "@/lib/progression/client-fees";
import { setClientFeeModelAction } from "@/app/actions/progression-clients";
import { fmtCurrencyPence } from "@/lib/utils";
import { DEF } from "./FeeEngine";

import {beginClientAction} from "./ClientFeedback";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
const choices = [
  {value:"flat",label:"Flat fee"}, {value:"tiered",label:"Tiered"},
  {value:"percent",label:"Percentage"}, {value:"tenure",label:"Tenure"}
] as const;
const descriptions = {
  flat:"One fee for each exchanged sale.", tiered:"Set the fee for each sale price band.",
  percent:"Charge a percentage of the agreed sale price.", tenure:"Set separate freehold and leasehold fees."
};
export function Money({label,value,change,locked}:{label:string;value:number;change:(v:number)=>void;locked?:boolean}){
  const [rawInput,set]=useState<string|null>(null);
  return <div><LabelInput size="app" density="compact" fullWidth type="text" inputMode="numeric" locked={locked} label={label+" (£)"}
    value={rawInput??(!Number.isFinite(value)?"":(value/100).toLocaleString("en-GB"))} onBlur={()=>set(null)}
    onChange={e=>{const raw=e.target.value.replaceAll(",","");if(!raw){set("");change(NaN)}else if(/^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw)*100)){set(raw);change(Number(raw)*100)}}}/></div>;
}
export function AgencyPricing({agencyId,initial,demo,onSaved}:{onSaved:(m:Model)=>void;agencyId:string;initial:Model|null;demo?:string}){
  const [model,set]=useState(initial);
  const [saved,save]=useState(initial);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const [success,confirm]=useState(false);
  const [reset,ask]=useState(false);
  const [manual,requireSave]=useState(false);
  const locked=useRef(false);
  const [keys,keyBands]=useState(()=>initial?.type==="tiered"?initial.bands.map((_,i)=>i):[]);
  const seq=useRef(10000);
  const [price,example]=useState(45000000);
  const [pct,percent]=useState(initial?.type==="percent"?String(initial.bps/100):"");
  const feedback=useShellFeedback();
  const router=useRouter();
  const reduced=useClientReducedMotion();
  const dirty=JSON.stringify(model)!==JSON.stringify(saved);
  useEffect(()=>{
    if(!demo && !dirty && !busy && !success && JSON.stringify(initial)!==JSON.stringify(saved)){
      set(initial);save(initial);keyBands(initial?.type==="tiered"?initial.bands.map((_,i)=>i):[]);percent(initial?.type==="percent"?String(initial.bps/100):"");
    }
  },[initial]);
  const valid=model&&validPricingDraft(model);
  const explicit=!saved||model?.type!==saved.type||manual;
  function update(m:Model){if(locked.current)return;fail("");ask(false);confirm(false);set(m)}
  function choose(m:Model){
    if(locked.current)return;
    keyBands(m.type==="tiered"?m.bands.map(()=>seq.current++):[]);
    percent(m.type==="percent"?String(m.bps/100):"");
    requireSave(false);update(m);
  }
  async function persist(retry=false){
    if(!model||!valid||!dirty||locked.current)return;
    const operation=beginClientAction(feedback,"Saving pricing…",!!explicit&&!demo);
    locked.current=true;wait(true);fail("");
    try {
      if(demo){
        await new Promise(resolve=>setTimeout(resolve,500));
        if(["Save fails","Initial save fails"].includes(demo)&&!retry){fail("Pricing wasn’t saved. Please retry.");return}
      }else{
        const result=await setClientFeeModelAction(agencyId,model,saved);
        if(!result.ok){fail(result.error);return}
      }
      save(model);onSaved(model);operation.success("Pricing saved","Applies to new sales.");confirm(!explicit||!!demo);requireSave(false);
      if(!demo)router.refresh();
    }catch{fail("Couldn’t confirm the save. Check your connection and retry.")}
    finally{operation.clear();locked.current=false;wait(false)}
  }
  useEffect(()=>{
    if(!valid||!dirty||busy||error||explicit||reset)return;
    const timer=setTimeout(()=>void persist(),600);
    return ()=>clearTimeout(timer);
  },[model,valid,dirty,busy,error,explicit,reset,agencyId]);
  useEffect(()=>{if(success){const id=setTimeout(()=>confirm(false),2300);return ()=>clearTimeout(id)}},[success]);
  const fee=valid?calculateClientFee(model,Number.isFinite(price)?price:null):null;
  const band=model?.type==="tiered"?model:null;
  const last=band?.bands.filter(b=>b.uptoPence!=null).sort((a,b)=>b.uptoPence!-a.uptoPence!)[0];
  return <section id={demo?undefined:"client-progression-fees"} className="fa-panel fg-surface fa-pricing">
    <div className="fa-line"><h2>Progression fees</h2>
      <span role="status">{busy?"Saving…":error?"Not saved":dirty?"Unsaved changes":success?<span className="fa-ok"><CheckCircle size={16}/> Saved</span>:null}</span>
    </div>
    <GlassTabs className="fa-models" futureGlass size="sm" aria-label="Pricing model" options={choices} value={model?.type??null}
      onValueChange={v=>{if(!busy&&model?.type!==v)choose(saved?.type===v?saved:DEF[v])}}/>
    <p>{model?descriptions[model.type]:"Choose a model to preview suggested rates."} {explicit?(model?"Select Save pricing to apply these rates.":""):"Changes save automatically."}</p>
    <AutoHeight>
    <AnimatePresence initial={false} mode="wait"><motion.div key={model?.type??"none"} className="fa-stack"
      initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:motionTokens.duration.fast}}>
      {model?.type==="flat"&&<Money locked={busy} label="Fee per sale" value={model.pence} change={pence=>update({...model,pence})}/>}
      {model?.type==="percent"&&<LabelInput fullWidth size="app" density="compact" locked={busy} label="Percentage of sale price (%)" type="text" inputMode="decimal" value={pct}
        onChange={e=>{const v=e.target.value;percent(v);update({type:"percent",bps:/^(?:\d+|\d*\.\d{1,2})$/.test(v)?Math.round(Number(v)*100):NaN})}}
        onBlur={()=>{if(valid)percent((model.bps/100).toFixed(2))}}/>}
      {model?.type==="tenure"&&<div className="fa-pair">
        <Money locked={busy} label="Freehold" value={model.freeholdPence} change={freeholdPence=>update({...model,freeholdPence})}/>
        <Money locked={busy} label="Leasehold" value={model.leaseholdPence} change={leaseholdPence=>update({...model,leaseholdPence})}/>
      </div>}
      {band&&<>
        <AnimatePresence initial={false}>{band.bands.map((b,i)=><motion.div className="fa-band" key={keys[i]} initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}} exit={{opacity:0,height:0}} transition={{duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>
          {b.uptoPence==null?<span>Over {fmtCurrencyPence(last?.uptoPence??0)}</span>:<Money locked={busy} label="Up to" value={b.uptoPence} change={uptoPence=>update({...band,bands:band.bands.map((x,j)=>j===i?{...x,uptoPence}:x)})}/>}
          <Money locked={busy} label="Fee" value={b.pence} change={pence=>update({...band,bands:band.bands.map((x,j)=>j===i?{...x,pence}:x)})}/>
          {b.uptoPence!=null&&band.bands.length>1&&<Button icon variant="ghost" aria-label={"Remove band "+(i+1)} disabled={busy} onClick={event=>{const root=event.currentTarget.closest(".fa-pricing");
            const next=root?.querySelectorAll<HTMLElement>(".fa-band")[i+1]?.querySelector("input");
            keyBands(keys.filter((_,j)=>j!==i));
            requestAnimationFrame(()=>next?.focus());update({...band,bands:band.bands.filter((_,j)=>j!==i)})}}><X size={16}/></Button>}
        </motion.div>)}</AnimatePresence>
        <div><Button variant="secondary" disabled={busy||!valid} onClick={()=>{const ids=[...keys];ids.splice(band.bands.filter(b=>b.uptoPence!=null).length,0,seq.current++);keyBands(ids);update({...band,bands:[...band.bands.filter(b=>b.uptoPence!=null),{uptoPence:(last?.uptoPence??30000000)+25000000,pence:(last?.pence??25000)+10000},...band.bands.filter(b=>b.uptoPence==null)]})}}><Plus size={16}/> Add price band</Button></div>
      </>}
      {model&&<div className="fa-example fg-surface-inset">
        {model.type==="tiered"||model.type==="percent"?<Money label="Example sale price" value={price} change={example}/>:<span>{model.type==="tenure"?"Freehold / leasehold":"Per exchange"}</span>}
        {fee!=null&&<strong><AnimatedNumber value={fee} format={fmtCurrencyPence}/>{model.type==="tenure"&&<> / <AnimatedNumber value={model.leaseholdPence} format={fmtCurrencyPence}/></>}</strong>}
      </div>}
    </motion.div></AnimatePresence>
    </AutoHeight>
    {model&&!valid&&<p role="alert">{band?"Complete every fee and enter increasing price limits.":model.type==="percent"?"Enter 0 to 100 with up to two decimal places.":"Enter each fee in whole pounds. Enter 0 for no charge."}</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="fa-line">
      {reset?<><p>Use £300 per sale?</p><div className="fa-actions"><Button variant="secondary" onClick={()=>{choose(DEFAULT_FEE_MODEL);requireSave(JSON.stringify(saved)!==JSON.stringify(DEFAULT_FEE_MODEL))}}>Use default</Button><Button variant="ghost" onClick={()=>ask(false)}>Cancel</Button></div></>:
        <><button className="hw-quiet" disabled={busy} onClick={()=>ask(true)}>Reset to default rate</button>
        {error?<Button variant="secondary" onClick={()=>persist(true)}>Retry</Button>:explicit&&dirty?<Button variant="accountPrimary" disabled={!valid||busy} loading={busy} onClick={()=>persist()}>Save pricing</Button>:saved&&<p>Applies to new sales</p>}</>}
    </div>
  </section>
}


function AutoHeight({children}:{children:React.ReactNode}){
  const node=useRef<HTMLDivElement>(null);
  const [height,resize]=useState<number>();
  const reduced=useClientReducedMotion();
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{if(entry.contentRect.width)resize(entry.contentRect.height)});
    observer.observe(node.current!);
    return ()=>observer.disconnect();
  },[]);
  return <motion.div style={{overflow:"clip",overflowClipMargin:"6px"}} initial={false} animate={{height:height??"auto"}} transition={{duration:reduced?0:motionTokens.duration.standard,ease:motionTokens.ease.standard}}>
    <div ref={node}>{children}</div>
  </motion.div>
}

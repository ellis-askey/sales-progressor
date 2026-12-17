"use client";
import {useEffect, useRef, useState} from "react";
import {DownloadSimple,PaperPlaneTilt,CheckCircle} from "@phosphor-icons/react";
import {Button} from "@/components/arc/button/button";
import {Popover} from "@/components/ui/Popover";
import {Skeleton} from "@/components/ui/Skeleton";
import {AnimatedNumber} from "@/components/ui/AnimatedNumber";
import {checkAgencyInvoice, sendAgencySalesInvoice, type InvoiceState} from "@/app/actions/agency-sales-invoice";
import type {ClientAgencyDetail} from "@/lib/services/progression-clients";

import {beginClientAction} from "./ClientFeedback";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
const gbp=new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"});
const amount=(pence:number)=>gbp.format(pence/100);
type Task="download"|"send";

async function download(id:string,name:string){
  const response=await fetch("/api/agent/clients/"+encodeURIComponent(id)+"/invoice",{cache:"no-store"});
  if(!response.ok||!response.headers.get("content-type")?.includes("application/pdf")){
    const body=await response.json().catch(()=>null);
    return {ok:false,error:body?.error??"Couldn’t generate the invoice."};
  }
  const link=document.createElement("a");
  link.href=URL.createObjectURL(await response.blob());
  link.download="invoice-"+name.replace(/\s+/g,"-").toLowerCase()+".pdf";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  return {ok:true};
}

export function InvoiceSkeleton(){
  return <div className="as-invoice as-loading" role="status" aria-label="Checking invoice">
    <div><Skeleton width={124}/><Skeleton variant="block" width={164} height={34}/></div>
    <Skeleton variant="block" width={214} height={40}/>
  </div>
}

export function AgencyInvoice({d,example,demo}:{d:ClientAgencyDetail;example?:InvoiceState;demo?:string}){
  const feedback=useShellFeedback();
  const [state,set]=useState<InvoiceState>();
  const [attempt,reload]=useState(0);
  const [busy,work]=useState<Task>();
  const [failure,fail]=useState<{task:Task;message:string;refresh?:boolean}>();
  const [done,finish]=useState<Task>();
  const locked=useRef(false);
  const sent=useRef("");
  const failedOnce=useRef(false);
  const id=d.agencyId;
  const version=JSON.stringify(d.feeModel);
  const [checking,check]=useState(false);
  useEffect(()=>{
    if(demo)return;
    let active=true;
    check(true);
    set(prev=>prev?.state==="ready"?prev:undefined);
    checkAgencyInvoice(id).then(result=>{if(active)set(result)},()=>{if(active)set({state:"unavailable"})}).finally(()=>{if(active)check(false)});
    return ()=>{active=false};
  },[id,version,d.sales,attempt,demo]);
  useEffect(()=>{
    if(done==="download"){const t=setTimeout(()=>finish(undefined),2800);return ()=>clearTimeout(t)}
  },[done]);
  const info:InvoiceState|undefined=demo?demo==="Invoice loading"?undefined:demo==="Invoice unavailable"&&!attempt?{state:"unavailable"}:example:state;
  function refresh(){fail(undefined);reload(n=>n+1)}
  if(info?.state==="empty")return null;
  if(!info)return <InvoiceSkeleton/>;
  if(info.state==="unavailable")return <div className="fa-line"><p>Invoice details unavailable</p><Button variant="secondary" onClick={refresh}>Retry</Button></div>;
  if(info.state==="blocked")return <p className="fa-warn">{info.message}</p>;
  const invoice=info;
  const issued=invoice.issued||sent.current===invoice.key;
  async function act(task:Task){
    if(checking||locked.current||task==="send"&&(issued||!invoice.recipient))return;
    const operation=beginClientAction(feedback,task==="send"?"Sending invoice…":"Preparing invoice…",!demo);
    locked.current=true;work(task);fail(undefined);finish(undefined);
    try{
      if(demo){
        await new Promise(resolve=>setTimeout(resolve,500));
        if(demo==="Invoice failure"&&!failedOnce.current){
          failedOnce.current=true;fail({task,message:"The invoice could not be "+(task==="send"?"sent.":"downloaded.")});return;
        }
      }else{
        const res=task==="send"?await sendAgencySalesInvoice(id,invoice):await download(id,d.name);
        if(!res.ok){fail({task,message:res.error,refresh:"refresh" in res&&!!res.refresh});return}
      }
      if(task==="send")sent.current=invoice.key;
      operation.success(task==="send"?"Invoice submitted for delivery":"Invoice download started");
      if(demo)finish(task);
    }catch{
      fail({task,message:task==="send"?"Delivery unconfirmed. Check the invoice ledger before retrying.":"Download interrupted.",refresh:task==="send"});
    }finally{operation.clear();locked.current=false;work(undefined)}
  }
  return <div className="as-invoice" aria-busy={checking||!!busy}>
    <div className="as-statement">
      <div className="as-period"><strong>{invoice.period} {issued?"invoice":"invoice preview"}</strong><span>{invoice.count} {invoice.count===1?"sale":"sales"} in this billing period</span></div>
      <strong className="as-total"><AnimatedNumber value={invoice.amount} animateOnMount format={amount}/></strong>
    </div>
      <div className="fa-actions as-billing">
        <Button variant="secondary" disabled={checking||!!busy} loading={busy==="download"} onClick={()=>act("download")}>{done==="download"?<CheckCircle size={16}/>:<DownloadSimple size={16}/>}{done==="download"?"Downloaded":failure?.task==="download"?"Retry download":"Download invoice"}</Button>
        {issued?<span className="as-issued"><CheckCircle size={18} weight="fill"/>Invoice sent</span>:!invoice.recipient?<span>No director email on file</span>:
          failure?.refresh?<Button variant="secondary" onClick={refresh}>Refresh invoice</Button>:
          <Popover preset="popover" placement="bottom-end" width={280} restoreTriggerFocus focusFirstOnKeyboardOpen
            trigger={open=><Button variant="accountPrimary" aria-haspopup="dialog" aria-expanded={open} loading={busy==="send"} disabled={checking||!!busy}><PaperPlaneTilt size={16}/>{failure?.task==="send"?"Retry send":"Send invoice"}</Button>}>
            {close=><div className="as-confirm"><strong>Send {invoice.period} invoice?</strong>
              <p>{amount(invoice.amount)} to {invoice.recipient}</p>
              <div className="fa-actions"><Button variant="ghost" onClick={close}>Cancel</Button>
                <Button variant="accountPrimary" disabled={!!busy} onClick={()=>{close();void act("send")}}>Confirm send</Button></div></div>}
          </Popover>}
      </div>
    {failure&&<span role="alert">{failure.message}</span>}
  </div>
}

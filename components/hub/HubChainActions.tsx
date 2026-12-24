"use client";

import {SearchField} from "@/components/ui/SearchField";
import {useScrollFade} from "@/components/ui/useScrollFade";
import {useLayoutEffect, useRef, useState, useId} from "react";
import dynamic from "next/dynamic";
import {useRouter} from "next/navigation";
import {ArrowRight,CaretLeft,CaretRight,Check,CheckCircle,Link as LinkIcon,LinkBreak,Plus,Question,SquaresFour,X} from "@phosphor-icons/react";
import {PropertyThumb} from "@/components/ui/PropertyThumb";
import {CompactEmpty} from "@/components/futureglass/states";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {confirmNoChainAction,undoNoChainAction} from "@/app/actions/chains";
import {clearChainSetupPendingAction} from "@/app/actions/transactions";
import type {ChainAction,Position} from "@/lib/hub-chain-actions";
import "./hub-work.css";

const PreviewSaleDrawer=dynamic(()=>import("@/components/chain/AddNodeDrawer").then(m=>m.AddNodeDrawer),{ssr:false});
const ActionDrawer=dynamic(()=>import("./HubChainDrawer"),{ssr:false});
export type ChainPanel="above"|"below"|"view"|"check"|"exchange";
type Props={viewerImage?:string|null;rows:ChainAction[]; viewerId:string; role:string; first?:boolean; preview?:boolean; sampleFiles?:{id:string;propertyAddress:string}[]};
const tones={Setup:"amber","Check-in":"teal",Exchange:"violet"};

function Links(){
  const key=useId();
  return <svg className="hc-links" viewBox="0 0 92 36" aria-hidden="true">
    <defs><linearGradient id={key} x1="0" y1="0" x2="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".48"/><stop offset=".46" stopColor="currentColor" stopOpacity=".95"/>
      <stop offset="1" stopColor="currentColor" stopOpacity=".68"/>
    </linearGradient></defs>
    <g fill="none" strokeWidth="6" stroke={"url(#"+key+")"}>
      <rect x="7" y="8" width="45" height="20" rx="10" transform="rotate(-12 30 18)"/>
      <rect x="40" y="8" width="45" height="20" rx="10" transform="rotate(-12 62 18)"/>
    </g>
  </svg>;
}

function Endpoint({side,position,run}:{side:string;position:Position;run?:()=>void}){
  const Icon=position.state==="needed"?Plus:position.state==="unknown"?Question:position.state==="linked"?LinkIcon:Check;
  const actionLabel=position.state==="needed"?(side==="Buyer’s side"?"Add related sale":"Add onward property")
    :side+", "+position.name+", review chain";
  const body=<><Links/><span className={position.state==="needed" || position.state==="unknown"?"hw-icbtn hw-action-circle":undefined}>{position.photo?<PropertyThumb size={40} photoUrl={position.photo}/>:<Icon size={19} weight="bold"/>}</span>
    <small>{side}</small><strong>{position.state==="needed"?actionLabel:position.name}</strong></>;
  return run?<button className="chain-end" aria-label={actionLabel} title={actionLabel} data-state={position.state} onClick={run}>{body}</button>:
    <div className="chain-end" data-state={position.state}>{body}</div>;
}

function ChainMap({item,open}:{item:ChainAction;open:(panel:ChainPanel)=>void}){
  const action=(p:Position,side:"above"|"below")=>p.state==="known"?undefined:()=>open(p.state==="needed"?side:"view");
  return <div className="chain-map" role="group" aria-label={"Chain position for "+item.title}>
    <Endpoint side="Buyer’s side" position={item.buyer} run={action(item.buyer,"below")}/>
    <div className="chain-home"><PropertyThumb photoUrl={item.photo} size={62}/><strong>{item.title}</strong><small>{item.place}</small></div>
    <Endpoint side="Seller’s side" position={item.seller} run={action(item.seller,"above")}/>
  </div>;
}

function ChainBrowser({items,pos,go}:{items:ChainAction[];pos:number;go:(index:number)=>void}){
  const [query,setQuery]=useState("");
  const viewport=useRef<HTMLDivElement>(null);
  useScrollFade(viewport);
  const term=query.trim().toLowerCase();
  const results=items.map((row,index)=>({row,index})).filter(({row})=>
    [row.title,row.place,row.headline,row.buyer.name,row.seller.name,...(row.checks??[]).map(check=>check.address)].some(value=>value?.toLowerCase().includes(term)));
  useLayoutEffect(()=>{
    const list=viewport.current;
    if(!list)return;
    const current=list.querySelector<HTMLElement>('[aria-current="true"]');
    const reveal=()=>{
      list.scrollTop=term || !current ? 0 : current.offsetTop-(list.clientHeight-current.offsetHeight)/2;
    };
    reveal();
    let width=list.clientWidth;
    const observer=new ResizeObserver(()=>{
      if(width===list.clientWidth)return;
      width=list.clientWidth;
      reveal();
    });
    observer.observe(list);
    return ()=>observer.disconnect();
  },[pos,term]);
  return <div className="chain-browser">
    {items.length>12 && <div className="chain-search"><SearchField futureGlass ariaLabel="Search chain actions" placeholder="Search properties or actions" value={query} onChange={setQuery}/></div>}
    <div ref={viewport} className="chain-scroll scroll-fade">
      <div className="focus-browse">
        {results.map(({row,index},n)=><button key={row.id} style={{animationDelay:Math.min(n,7)*28+"ms"}} aria-current={pos===index} onClick={()=>go(index)}>
          <PropertyThumb size={32} photoUrl={row.photo}/>
          <span>{row.title}<small>{row.headline}</small></span>
        </button>)}
        {!results.length && <p role="status">No matching chain actions</p>}
      </div>
    </div>
  </div>;
}

export function HubChainActions({rows,viewerId,viewerImage,role,preview=false,first=false,sampleFiles=[]}:Props){
  const [removed,remove]=useState<string[]>([]);
  const [selected,select]=useState<string>();
  const [browse,setBrowse]=useState(false);
  useLayoutEffect(()=>{if(rows.length<2)setBrowse(false)},[rows.length]);
  const [panel,setPanel]=useState<{item:ChainAction;type:ChainPanel}|null>(null);
  const [confirm,setConfirm]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [example,setExample]=useState<"above"|"below">();
  const feedback=useShellFeedback();
  const router=useRouter();
  const [simulated,setSimulated]=useState<Record<string,ChainAction>>({});
  const items=rows.filter(r=>!removed.includes(r.id)).map(r=>simulated[r.id]??r);
  const pos=Math.max(0,items.findIndex(r=>r.id===selected));
  const item=items[pos];
  const card=useRef<HTMLElement>(null);
  const browseButton=useRef<HTMLButtonElement>(null);
  function leaveBrowse(){
    setBrowse(false);
    requestAnimationFrame(()=> (browseButton.current ?? card.current)?.focus({preventScroll:true}));
  }
  function go(index:number){
    select(items[index]?.id);
    setConfirm(undefined);
    setExample(undefined);
    if(browse)leaveBrowse();
    else requestAnimationFrame(()=>{
      if(document.activeElement===document.body || document.activeElement?.matches(":disabled"))
        card.current?.focus({preventScroll:true});
    });
  }
  const browsing=browse && items.length>1;
  function open(type:ChainPanel){
    setConfirm(undefined);
    if(preview && (type==="above" || type==="below"))setExample(type);
    else setPanel({item,type});
  }
  function previewSave(value:string,photo?:string|null){
    if((example==="above" || example==="below") && item.directions.length===2){
      const above=example==="above";
      setSimulated(prev=>({...prev,[item.id]:{...item,
        [above?"seller":"buyer"]:{name:value.split(",")[0].trim(),state:"linked",photo},
        directions:[above?"below":"above"],
        linked:true,headline:above?"Related sale needed":"Onward purchase needed",
        detail:above?"Add the buyer’s sale below this property.":"Add the seller’s onward purchase above this property.",
      }}));
      setExample(undefined);
      feedback.notify("Sale added");
      return;
    }
    if(item.category==="Setup" && (item.exchange || item.checks) && example){
      const next={...item,directions:[],[example==="above"?"seller":"buyer"]:{name:value,state:"linked",photo}};
      setSimulated(prev=>({...prev,[item.id]:next as ChainAction}));
      setExample(undefined);
      return;
    }
    void finish(example==="above"||example==="below"?"Sale added":"Preview updated","sample");
  }
  async function finish(message:string,kind:"none"|"review"|"sample"){
    if(busy)return;
    setBusy(true);
    try{
      if(!preview){
        if(kind==="none")await confirmNoChainAction(item.transactionId);
        else if(kind==="review")await clearChainSetupPendingAction(item.transactionId);
      }
      go(pos+1<items.length?pos+1:0);
      if(preview && kind==="review" && item.exchange){
        const exchange=item.exchange;
        setSimulated(prev=>({...prev,[item.id]:{...item,category:"Exchange",pending:false,
          headline:exchange.readyCount+" of "+exchange.total+" properties ready",
          detail:exchange.allReady?"The whole chain is ready. Open the file to arrange exchange.":exchange.push.rows.find(r=>!r.ready)?.address+" still needs to confirm readiness."}}));
        select(item.id);
      }else if(preview)remove(prev=>[...prev,item.id]);
      else router.refresh();
      if(kind!=="none"){feedback.notify(message);return}
      const pill=feedback.publish({kind:"success",title:message,onUndoTimeout:()=>pill.remove(),actions:[{label:"Undo",run:async()=>{
        pill.remove();
        try{
          if(preview)remove(prev=>prev.filter(id=>id!==item.id));
          else {await undoNoChainAction(item.transactionId);router.refresh()}
          select(item.id);
        }catch{feedback.error("Couldn’t reopen the chain. Try again.")}
      }}]});
    }catch{feedback.error(kind==="none"?"Couldn’t confirm chain-free":"Couldn’t save chain review");
      router.refresh()}
    finally{setBusy(false)}
  }
  const prompt=confirm===item?.id;
  return <div className="oc-checks work-card"><section ref={card} tabIndex={-1} className="oc-card fg-surface" aria-label="Chain actions"
    onKeyDown={event=>{
      if(event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || busy || !event.currentTarget.contains(event.target as Node))return;
      if(browsing && event.key==="Escape"){event.preventDefault();leaveBrowse();return}
      if(browsing || prompt || panel || example)return;
      const next=pos+(event.key==="ArrowRight"?1:event.key==="ArrowLeft"?-1:0);
      if(next!==pos && items[next]){
        event.preventDefault();
        go(next);
        card.current?.focus({preventScroll:true});
      }
    }}>
    <header className="oc-head"><h2 className="hw-card-title">Chain actions</h2>
      {items.length>1 && <div className="focus-tools">
        <button disabled={busy} ref={browseButton} aria-label={browsing?"Close chain browser":"Browse chain actions"} aria-expanded={browse} className="hw-icbtn hw-action-circle" onClick={()=>setBrowse(!browse)}>{browse?<X/>:<SquaresFour/>}</button>
        {!browse && <>
          <button className="hw-icbtn hw-action-circle" disabled={!pos||busy} aria-label="Previous chain" onClick={()=>go(pos-1)}><CaretLeft/></button>
          <span aria-live="polite">{pos+1} of {items.length}</span>
          <button className="hw-icbtn hw-action-circle" disabled={pos===items.length-1||busy} aria-label="Next chain" onClick={()=>go(pos+1)}><CaretRight/></button>
        </>}
      </div>}
    </header>
    {!item?<CompactEmpty tone={first?"neutral":"positive"} icon={first?<LinkIcon size={20}/>:<CheckCircle weight="fill" size={20}/>}
      heading={first?"No chains yet":"Chains up to date"} text={first?"Chain decisions will appear here.":"No outstanding chain actions."}/>:
      browsing?<ChainBrowser items={items} pos={pos} go={go}/>:
      <div className="chain-focus" data-tone={tones[item.category]}>
        {item.category==="Exchange" && item.exchange?<div key={item.id} className="hc-readiness">{item.exchange.push.rows.map(link=>
          <span key={link.linkId} data-ready={link.ready} title={link.address}><PropertyThumb size={38} photoUrl={link.photoUrl}/>{link.ready?<CheckCircle weight="fill"/>:<Question/>}
            <small>{link.address.split(",")[0]}</small></span>)}</div>:<ChainMap key={item.id} item={item} open={open}/>}
        <div key={"detail-"+item.id} className="focus-detail oc-detail">
          <div className="focus-meta">{item.category==="Exchange" && <small>{item.title}</small>}{item.headline}</div>
          {prompt?<><strong>{item.canConfirm?"Confirm the buyer has no related sale and the seller has no onward purchase?":"Have you checked the existing chain details?"}</strong>
            <div className="oc-actions"><button className="oc-action" disabled={busy} onClick={()=>void (item.canConfirm?finish("No chain confirmed","none"):finish("Chain reviewed","review"))}><Check/>Confirm</button>
              <button disabled={busy} onClick={()=>setConfirm(undefined)}>Cancel</button></div></>:
          <><p>{item.detail}</p>
            {(!item.directions.length || item.checks || item.exchange) && <div className="oc-actions">
              {item.checks && <button className="oc-action" onClick={()=>open("check")}>{item.checks.length>1?"Check progress ("+item.checks.length+")":"Check progress"} <ArrowRight/></button>}
              {item.exchange && <button className="oc-action" onClick={()=>open("exchange")}>{item.exchange.allReady?"Review ready chain":item.category==="Setup"?"Review readiness ("+item.exchange.readyCount+"/"+item.exchange.total+")":"Review readiness"} <ArrowRight/></button>}
              {!item.directions.length && <button className={item.category==="Setup"?"oc-action":"oc-secondary"} onClick={()=>open("view")}><LinkIcon/>{item.category==="Setup"?"Review chain":"View chain"}</button>}
              {item.canConfirm?<button className="oc-secondary" onClick={()=>setConfirm(item.id)}><LinkBreak/>{item.buyer.state==="unknown" || item.seller.state==="unknown"?"Confirm chain-free":"No chain"}</button>:
                item.pending && !item.directions.length && <button className="oc-secondary" onClick={()=>setConfirm(item.id)}><Check/>Confirm details</button>}
            </div>}</>}
        </div>
        {items.length>1 && items.length<=12 && <div className="chain-stops" style={{width:items.length*24}}>
          <span aria-hidden="true" style={{width:100/items.length+"%",transform:"translateX("+pos*100+"%)"}}/>
          {items.map((row,n)=><button key={row.id} disabled={busy}
          aria-label={row.title+", "+row.headline} title={row.title+", "+row.headline} aria-current={n===pos} onClick={()=>go(n)}><i/></button>)}</div>}
      </div>}
  </section>
  {preview && item && (example==="above" || example==="below") && <PreviewSaleDrawer glass direction={example}
    previewData={{
      files:sampleFiles.filter(f=>![item.title,item.buyer.name,item.seller.name].includes(f.propertyAddress)).map((f,i)=>({
        ...f,chain:i===2?{others:2,joinable:true}:i===3?{others:1,joinable:false}:null,
      })),
      agents:[{agencyName:"Maple Estates",agentName:"Alex Morgan",agentEmail:"alex@example.com",agentPhone:null}],
    }}
    onClose={()=>setExample(undefined)} onSaved={()=>setExample(undefined)}
    onSaveToMemory={data=>previewSave(data.stubPropertyAddress,rows.find(r=>r.title===data.stubPropertyAddress)?.photo)}
  />}
  {panel && <ActionDrawer preview={preview} onSampleAdd={direction=>{setPanel(null);setExample(direction)}} {...panel} viewerImage={viewerImage} viewerId={viewerId} role={role} close={()=>{setPanel(null);if(!preview)router.refresh()}}/>}
  </div>;
}

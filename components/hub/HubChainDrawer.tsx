"use client";

import {clearChainSetupPendingAction} from "@/app/actions/transactions";
import {useShellFeedback} from "@/components/layout/futureglass/shell-feedback";
import {useMemo,useState} from "react";
import {Plus} from "@phosphor-icons/react";
import {DrawerEmptyState} from "@/components/ui/DrawerEmptyState";
import {PropertyThumb} from "@/components/ui/PropertyThumb";
import {ChainDrawer} from "@/components/chain/ChainDrawer";
import {AddNodeDrawer} from "@/components/chain/AddNodeDrawer";
import {useChainAddNode} from "@/components/chain/use-chain-add-node";
import {CheckInsList} from "@/components/chain/CheckInsList";
import {ExchangeChecklist} from "@/components/chain/ExchangeChecklist";
import {GlassDrawer} from "@/components/ui/GlassDrawer";
import type {ChainAction} from "@/lib/hub-chain-actions";
import type {ChainPanel} from "./HubChainActions";

export default function HubChainDrawer({item,type,viewerId,viewerImage,role,close,preview=false,onSampleAdd}:{
  viewerImage?:string|null;onSampleAdd:(direction:"above"|"below")=>void;preview?:boolean;item:ChainAction;type:ChainPanel;viewerId:string;role:string;close:()=>void;
}){
  const feedback=useShellFeedback();
  // A specimen must never open a live contact or transaction from the row menu.
  const checks=useMemo(()=>preview?item.checks?.map(row=>({...row,agentPhone:null,agentEmail:null,
    ourTransactionId:null,transactionId:null})):item.checks,[preview,item.checks]);
  const {addNode,openAddNode,closeAddNode,onNodeSaved,refreshKey}=useChainAddNode();
  if(!preview && !item.linked && (type==="above" || type==="below")){
    return <AddNodeDrawer glass startFor={item.transactionId} direction={type} onClose={close}
      onSaved={()=>{feedback.notify("Sale added");close()}}/>;
  }
  if(type==="check" || type==="exchange")return <GlassDrawer open width={type==="exchange"?640:800} title={type==="exchange"?"Chain readiness":"Chain check-in"}
    subtitle={[item.title,item.place].filter(Boolean).join(", ")}
    showUnderline={false} onClose={close}>
    <div>
      {type==="check" && checks && <CheckInsList currentUserImage={viewerImage} futureGlass specimen={preview} rows={checks} currentUserId={viewerId} currentUserRole={role}/>}
      {type==="exchange" && item.exchange && <ExchangeChecklist futureGlass specimen={preview} push={item.exchange.push}/>}
    </div>
  </GlassDrawer>;
  if(preview)return <SampleChain item={item} close={close} add={onSampleAdd}/>;
  return <>
    <ChainDrawer glass transactionId={item.transactionId} currentUserId={viewerId} currentUserRole={role}
      onClose={close} refreshKey={refreshKey} initialDirection={type==="view"?undefined:type}
      onOpenAddNode={openAddNode}/>
    {addNode && <AddNodeDrawer glass {...addNode} transactionId={item.transactionId} onClose={closeAddNode} onSaved={async result=>{
      // An edit, a cancelled drawer or a partial chain cannot resolve a setup request.
      if(result?.kind==="added" && item.pending && item.directions.length===1 &&
        type===addNode.direction && item.directions[0]===type && !addNode.forkFromLinkId && !addNode.insertBetween){
        try{await clearChainSetupPendingAction(item.transactionId)}
        catch{feedback.error("Sale added. Review the chain to confirm setup.")}
      }
      onNodeSaved(result);
    }}/>}
  </>;
}

// Keep the sample review isolated from the live chain's polling, messaging and invite endpoints.
function SampleChain({item,close,add}:{item:ChainAction;close:()=>void;add:(direction:"above"|"below")=>void}){
  const [created,create]=useState(false);
  const existing=item.buyer.state==="linked" || item.seller.state==="linked" || !!item.exchange;
  const list=item.exchange?.push.rows.map(row=>({name:row.address,photo:row.photoUrl})) ?? [
    ...(item.seller.state==="linked"?[item.seller]:[]),{name:item.title,photo:item.photo},
    ...(item.buyer.state==="linked"?[item.buyer]:[]),
  ];
  return <GlassDrawer open mode="side" width={600} zLayer="escalated" flush title="Chain"
    subtitle={existing?list.length+" linked sales, top to bottom. When one moves, everything below moves with it.":"Every linked sale, in one place"} onClose={close}>
    {!existing && !created ? <DrawerEmptyState title="Build this sale’s chain"
      description="Add the properties above and below this sale to see the full chain and keep track of progress across it."
      action={<button onClick={()=>create(true)} className="agent-btn agent-btn-md agent-btn-primary"><Plus weight="bold"/>Create chain</button>}
      footnote="You can add or change links at any time."/>:
    <div className="oc-checks work-card p-5">
      {!item.exchange && item.seller.state!=="linked" && <button className="oc-action" onClick={()=>add("above")}><Plus/>Add sale above</button>}
      {list.map((row,i)=><div key={i} className="flex items-center gap-3 py-4"><PropertyThumb size={42} photoUrl={row.photo??null}/><strong>{row.name}</strong></div>)}
      {!item.exchange && item.buyer.state!=="linked" && <button className="oc-action" onClick={()=>add("below")}><Plus/>Add sale below</button>}
    </div>}
  </GlassDrawer>;
}

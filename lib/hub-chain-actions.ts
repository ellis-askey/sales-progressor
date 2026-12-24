import {CHECK_IN_STEPS} from "@/lib/chain/check-in-steps";
import type { CheckInRow,NoChainSale } from "@/lib/services/chains";
import type { ExchangePushSummary } from "@/lib/services/exchange-push";

export type Position = {name:string; state:"known"|"unknown"|"needed"|"linked"; photo?:string|null};
export type ChainAction = {
  id:string; transactionId:string; title:string; place:string; photo:string|null;
  buyer:Position; seller:Position; category:"Setup"|"Check-in"|"Exchange";
  headline:string; detail:string; priority:number;
  directions:("above"|"below")[]; canConfirm?:boolean; pending?:boolean; linked?:boolean;
  checks?:CheckInRow[]; exchange?:ExchangePushSummary;
};
type Signals = {
  first:boolean|null; purchase:string|null; selling:boolean|null; saleFunds:boolean;
  onward:boolean|null; above?:Position; below?:Position; linked:boolean;
  pending:boolean; confirmed:boolean;
};
export function setupDecision(s:Signals){
  const related=s.selling===true || s.saleFunds || s.purchase==="cash_from_proceeds";
  const buyer:Position=s.below ?? (related ? {name:"Related sale",state:"needed"}
    : s.first===true ? {name:"First-time buyer",state:"known"}
    : s.selling===false ? {name:s.purchase==="cash_buyer"?"Cash buyer":"No related sale",state:"known"}
    : {name:s.purchase==="cash_buyer"?"Cash buyer, sale unconfirmed":"Not confirmed",state:"unknown"});
  const seller:Position=s.above ?? (s.onward===true ? {name:"Onward purchase",state:"needed"}
    : s.onward===false ? {name:"No onward purchase",state:"known"}
    : {name:"Not confirmed",state:"unknown"});
  const directions:ChainAction["directions"]=[];
  if(seller.state==="needed")directions.push("above");
  if(buyer.state==="needed")directions.push("below");
  const changed=s.confirmed && (related || s.onward===true);
  const canConfirm=!s.linked && !directions.length && !s.confirmed;
  const clear=buyer.state==="known" && seller.state==="known";
  const needed=changed || (!s.confirmed && (!s.linked || s.pending || directions.length>0));
  const headline=changed?"Chain position changed":directions.length===2?"Two properties to link":
    directions[0]==="above"?"Onward purchase needed":directions[0]==="below"?"Related sale needed":
    s.pending && s.linked?"Review the chain":clear?"Both sides appear chain-free":"Check the chain position";
  const detail=changed?"This file was marked as chain-free. New information suggests a linked property.":
    directions.length===2?"The buyer is selling and the seller is buying on. Link each property as it becomes known.":
    directions[0]==="above"?"The seller is buying another property. Add it above this sale.":
    directions[0]==="below"?"The buyer is relying on another sale. Add it below this property.":
    s.linked?"Check the existing links before confirming the chain details.":
    clear?"Check that neither side depends on another transaction before confirming.":
    "Confirm the missing information with the client before deciding whether a chain is needed.";
  return {buyer,seller,directions,changed,canConfirm,needed,headline,detail,priority:changed?1:directions.length || s.pending?2:5};
}

export function checkAge(created:Date,last:string|null,chased:Date|null,now:number){
  const day=86400000;
  const timestamp=last?Date.parse(last):created.getTime();
  if(!Number.isFinite(timestamp))return null;
  const age=Math.floor((now-timestamp)/day);
  return age>=7 && (!chased || now-chased.getTime()>=3*day) ? age : null;
}

export type DueCheck={row:CheckInRow;age:number};
export function dueCheck(row:CheckInRow,link:{createdAt:Date;lastAgentChasedAt:Date|null;exchangeReadyConfirmedAt:Date|null},now:number){
  if(!row.ourTransactionId || link.exchangeReadyConfirmedAt ||
    CHECK_IN_STEPS.every(step=>row.steps.includes(step.key)))return null;
  const age=checkAge(link.createdAt,row.lastUpdateAt,link.lastAgentChasedAt,now);
  return age===null?null:{row,age};
}

type QueueSale=Pick<NoChainSale,"noChainConfirmedAt"|"resurfaced"|"canConfirmNoChain"|"chainSetupPending">;
type ActionInput={
  file:Pick<ChainAction,"transactionId"|"title"|"place"|"photo"|"linked">;
  setup:ReturnType<typeof setupDecision>;
  queueSale?:QueueSale;
  checks?:DueCheck[];
  exchange?:ExchangePushSummary;
  expected:Date|null;
  now:number;
};

// Chains owns setup eligibility, links and readiness. Hub orders the available
// work and keeps secondary actions reachable even when two queues overlap.
export function chainWork({file,setup,queueSale,checks=[],exchange,expected,now}:ActionInput):ChainAction|null{
  const pending=!!file.linked && !!queueSale?.chainSetupPending;
  const setupOpen=!!queueSale && (!queueSale.noChainConfirmedAt || queueSale.resurfaced);
  // The first add can take the sale off the setup list before both sides are linked.
  const missingSide=file.linked && setup.directions.length>0;
  const push=file.linked && exchange && exchange.total>1?exchange:undefined;
  const ready=new Set(push?.push.rows.filter(r=>r.ready).map(r=>r.linkId));
  const stale=checks.filter(c=>!ready.has(c.row.linkId)).sort((a,b)=>b.age-a.age);
  const imminent=push && (push.allReady || (expected && expected.getTime()<=now+3*86400000));
  const base={...file,buyer:setup.buyer,seller:setup.seller,exchange:push,
    checks:stale.length?stale.map(d=>d.row):undefined};
  if(setupOpen || missingSide){
    const canConfirm=!!queueSale?.canConfirmNoChain && setup.canConfirm && !file.linked;
    return {...base,id:"setup-"+file.transactionId,category:"Setup",directions:setup.directions,
      canConfirm,pending,headline:setup.headline,detail:setup.detail,priority:imminent?0:setup.priority};
  }
  if(push){
    const missing=push.push.rows.filter(r=>!r.ready);
    return {...base,id:"exchange-"+file.transactionId,category:"Exchange",directions:[],
      priority:imminent?0:3,headline:push.readyCount+" of "+push.total+" properties ready",
      detail:push.allReady?"The whole chain is ready. Open the file to arrange exchange.":
        missing.length===1?missing[0].address+" still needs to confirm readiness.":"Review the remaining links before agreeing exchange."};
  }
  if(!stale.length)return null;
  const {row,age}=stale[0];
  const contact=row.agentEmail || row.agentPhone;
  return {...base,id:"check-"+file.transactionId,category:"Check-in",directions:[],priority:age>=14?3:4,
    headline:stale.length>1?stale.length+" properties need a check-in":
      row.lastUpdateAt?age+" days since the last update":"No update in "+age+" days",
    detail:stale.length>1?"Longest waiting is "+row.address+" ("+age+" days).":
      !contact?"No contact details for "+row.address+". Review the chain or log an update.":
      row.address+(row.lastUpdateBody?" · "+row.lastUpdateBody:". Check progress with the agent.")};
}

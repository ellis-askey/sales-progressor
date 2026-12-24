import type { CheckInRow } from "@/lib/services/chains";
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
  const age=Math.floor((now-(last?Date.parse(last):created.getTime()))/day);
  return age>=7 && (!chased || now-chased.getTime()>=3*day) ? age : null;
}

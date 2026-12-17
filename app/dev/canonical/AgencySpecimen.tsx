"use client";
import type {InvoiceState} from "@/app/actions/agency-sales-invoice";
import {useState} from "react";
import { FutureAgency, AgencyLoading, AgencyUnavailable, type Tab } from "@/components/progression/FutureAgency";
import type { ClientAgencyDetail } from "@/lib/services/progression-clients";
import { Button } from "@/components/arc/button/button";
import { DEFAULT_TIERS } from "@/lib/progression/client-fees";
const states=["Established","Long exchange","No duration","At target","New agency","Unconfigured pricing","Existing sales without pricing","Initial save fails","Setup pending","No sales","Flat","Tiered","Percentage","Tenure","Historical","Partial data","Zero fees","Independent","Removed","Missing logo","One person","Email studio","Refreshing","Save fails","Action fails","Loading","Unavailable"];
export function example(state:string):ClientAgencyDetail {
  const fresh=["New agency","Unconfigured pricing","Initial save fails","Action fails"].includes(state), pending=fresh||state==="Setup pending";
  const empty=fresh||state==="No sales"||state==="Card required"||state==="Plan paused", historical=state==="Historical"||state==="Removed";
  const logoUrl=fresh||state==="Missing logo"?null:"/clients-preview/riverside.png";
  const independent=state==="Independent", zero=state==="Zero fees",partial=state==="Partial data";
  const sales=empty?[]:["16 Oak Meadow, Bristol, BS6 7DA","Willow Cottage, The Green, Bath, BA1 2AE","8 Park Lane, Bristol, BS8 1AA","4 West Hill, Bath, BA2 3JS","17 Brook Street, Bristol, BS1 5LE","5 Avon Crescent, Bristol, BS7 8TG"].map((address,i)=>({
    id:"example"+i,address,photoUrl:null,status:historical?"completed":["active","active","on_hold","completed","withdrawn","active"][i],exchanged:historical||i===1||i===3
  }));
  const people=(fresh||state==="One person"?["Alex Turner"]:["Alex Turner","Sam Green","Morgan Bell"]).map((name,i)=>({
    name,jobTitle:i?null:"Sales Manager",id:"example"+i,email:name.split(" ")[0].toLowerCase()+"@example.test",image:null,role:i?"negotiator":"director",pending:i===2||(!i&&pending),canViewAll:i===0,lastLoginAt:i===2||(!i&&pending)?null:Date.now()-86400000,inviteExpiresAt:i===2||(!i&&pending)?Date.now()+7*86400000:null
  }));
  const checks=[{label:"Logo added",done:!!logoUrl},{label:"Brand colour",done:!fresh},{label:"Agent joined",done:!pending},{label:"First sale",done:!empty}];
  const earned=empty||zero?0:historical?210000:partial?35000:70000;
  return {agencyId:"example",name:"Riverside Estates",logoUrl,brandColor:"#346796",contact:people[0].name,email:people[0].email,status:pending?"invite":"active",pending,independent,removed:state==="Removed",
    sales,people,checks,completePct:checks.filter(c=>c.done).length*25,active:historical||empty?0:3,inProgress:historical||empty?0:4,
    pipelinePence:historical||empty?0:132000000,exchanged:empty?0:historical?6:2,completed:empty?0:historical?6:1,withdrawn:historical||empty?0:1,
    avgDaysToExchange:empty||state==="No duration"?null:state==="At target"?84:state==="Long exchange"?165:65,conversionPct:empty?null:historical?100:33,fallThroughPct:empty?null:historical?0:17,
    removedPeople:fresh||independent?[]:[{id:"former",name:"Jo Rivers",email:"jo@example.test",image:null}],
    flags:{solicitorChase:false,enquiryChase:false,weeklyUpdate:false,portalKeyDates:true,portalCosts:false,portalProgress:true},
    branding:{logoUrl,tileColor:null,scale:null,align:null,theme:fresh?null:{buttonColor:"#346796"}},
    feeModel:fresh||state==="Existing sales without pricing"?null:state==="Tiered"?{type:"tiered",bands:DEFAULT_TIERS}:state==="Tenure"?{type:"tenure",freeholdPence:35000,leaseholdPence:47500}:partial||state==="Percentage"?{type:"percent",bps:10}:{type:"flat",pence:zero?0:35000},
    feeGaps:partial?{earned:1,month:1,pipeline:1,pipelineSales:2,monthExchanges:1}:undefined,
    fees:{earnedPence:earned,thisMonthPence:partial||empty||zero?0:35000,pipelinePence:zero||historical||empty?0:partial?35000:70000,avgPence:empty?null:zero?0:35000}};
}
const salesStates=["Large portfolio","Card required","Plan paused","Unknown terms","Unconfigured pricing","No sales","Existing sales without pricing","Active only","Historical","Partial data","Zero fees","Missing information","Missing recipient","Removed","Refreshing","Loading","Unavailable"];
const feeStates=["Flat","Tiered","Percentage","Tenure","Unconfigured pricing","Initial save fails","Save fails","Historical","Partial data","Zero fees","Unknown terms","Invoice ready","Invoice loading","Invoice unavailable","Invoice sent","Invoice failure","Missing recipient","Missing completion date","Nothing to invoice","Restricted financial access","Loading","Unavailable"];
export function salesPreview(state:string):ClientAgencyDetail{
 const detail=example(state);
 if(!detail.sales.length)return detail;
 const streets=["Oak Meadow","Willow Cottage","Park Lane","West Hill","Brook Street","Avon Crescent","The Old Coach House, Church Road","Queens Square","Rose Terrace","Royal York Crescent","Northumberland Place","Clifton Park"];
 const areas=["Clifton, Bristol, BS8 3JJ","Bath, BA1 3DE","Redland, Bristol, BS6 6AA","Keynsham, Bristol, BS31 1JP","Bath, BA2 4AB","Southville, Bristol, BS3 1HE"];
 const big=state==="Large portfolio";
 const missing=state==="Missing information";
 const rows=Array.from({length:big?48:detail.sales.length},(_,i)=>{
   const base=detail.sales[i%detail.sales.length];
   const status=state==="Active only"?"active":base.status;
   return {...base,...(state==="Unknown terms"?{termsMissing:true,feePence:null}:{}),id:"file-"+i,status,exchanged:status==="completed"||status==="active"&&i%6===1,
    address:missing&&!i?"":big?(i*7%89+1)+" "+streets[i%streets.length]+", "+areas[(i+Math.floor(i/12))%areas.length]:base.address,
    photoUrl:i%4===2||missing?null:"/dev/workspace-lab/house-"+"abcde"[i%5]+".jpg",
    agentId:missing&&i<2?null:detail.people[i%detail.people.length].id,
    pricePence:(missing||state==="Partial data")&&i%3===1?null:state==="Zero fees"&&!i?0:([425000,635000,315000,560000,285000,475000][i%6]+Math.floor(i/6)*2500)*100};
 });
 return {...detail,...(big?{withdrawn:detail.withdrawn*8,inProgress:detail.inProgress*8,fees:{...detail.fees,earnedPence:detail.fees.earnedPence*8,thisMonthPence:35000*6,pipelinePence:detail.fees.pipelinePence*8}}:{}),sales:rows,active:rows.filter(r=>r.status==="active").length,completed:rows.filter(r=>r.status==="completed").length,exchanged:rows.filter(r=>r.exchanged).length};
}
export function invoicePreview(state:string):InvoiceState{
 if(state==="Unknown terms")return {state:"blocked",message:"Original fee terms need review."};
 if(state==="Partial data")return {state:"blocked",message:"Add the sale price before invoicing Willow Cottage, The Green, Bath, BA1 2AE."};
 if(state==="Missing completion date")return {state:"blocked",message:"Add the completion date before invoicing 4 West Hill, Bath, BA2 3JS."};
 if(["Active only","Nothing to invoice","Missing information","Historical","Independent","New agency","Unconfigured pricing","No sales"].includes(state))return {state:"empty"};
 const count=state==="Large portfolio"?6:1;
 return {state:"ready",period:"December 2026",key:"2026-12",amount:state==="Zero fees"?0:35000*count,count,recipient:state==="Missing recipient"?null:"alex.turner@example.test",issued:state==="Invoice sent"};
}
export function AgencySpecimen({tab,brandTab,examples,compact=false}:{compact?:boolean;tab:Tab;brandTab?:import("@/components/progression/AgencyBrand").BrandTab;examples?:string[]}){
 const options=examples??(tab==="Sales"?salesStates:tab==="Fees & invoices"?feeStates:states);
 const [state,set]=useState(options[0]),[version,reset]=useState(0),[mobile,size]=useState(compact);
 return <>
  <div className="flex flex-wrap gap-2 items-center">
    <select aria-label={tab+" example"} className="rounded-lg p-2 bg-[var(--agent-surface-elevated)] text-[var(--agent-text-primary)]" value={state} onChange={e=>set(e.target.value)}>
      {options.map(s=><option key={s}>{s}</option>)}
    </select>
    <Button size="sm" variant="secondary" onClick={()=>size(!mobile)}>{mobile?"Full width":"Mobile"}</Button>
    <Button size="sm" variant="ghost" onClick={()=>reset(n=>n+1)}>Reset</Button>
    <small>Simulated actions only</small>
  </div>
  <div style={{maxWidth:mobile?340:undefined,marginInline:"auto"}} key={state+version}>
    {!brandTab&&state==="Loading"?<AgencyLoading tab={tab}/>:!brandTab&&state==="Unavailable"?<AgencyUnavailable retry={()=>set(options[0])}/>:
      <FutureAgency brandTab={brandTab} demo={state} initialTab={tab} detail={tab==="Sales"?salesPreview(state):example(state)} invoiceExample={invoicePreview(state)} emailStudio={!!brandTab||state==="Email studio"}
        signature={{mode:state==="Custom"?"CUSTOM":state==="Signature image"?"IMAGE":"BASIC",signOff:"Kind regards,",source:"other",
          imageUrl:state==="Signature image"?"/clients-preview/riverside.png":null,
          customHtml:state==="Custom"?"<strong>Alex Taylor</strong><br/>Sales progressor<br/>Riverside Estates<br/>alex@example.test":null,
          previewHtml:state==="Missing signature"?"":"<strong>Alex Taylor</strong><br/>Riverside Estates<br/>alex@example.test",missing:[]}}
        salesActions={{needsCard:state==="Card required",salesNotice:state==="Plan paused"?{title:"Adding sales is paused",body:"Update your payment method."}:null,publishableKey:"",milestoneDefinitions:[],migrationWindow:{open:false,everStarted:false,hoursLeft:0},cardGatePreview:null}}/>}
  </div>
 </>
}

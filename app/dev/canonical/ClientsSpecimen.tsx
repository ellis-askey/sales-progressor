"use client";
import { useState } from "react";
import { FutureClients, ClientsUnavailable, ClientLoading } from "@/components/progression/FutureClients";
import { ROSTER } from "@/components/progression/ClientsEmptyState";
import type { ClientsOverview, ClientOverviewRow } from "@/lib/services/progression-clients";
import { Button } from "@/components/arc/button/button";

const stages=["Setup pending","Ready for first sale","Ready · setup pending","Active","Historical only","No pricing","Large figures","Zero values","Missing fees","Partial","Tenure","Missing details","Restricted"];
export function sample(state:string):ClientsOverview {
  const mixed=state==="Mixed portfolio";
  const n=mixed?6:state==="One client"||stages.includes(state)?1:state==="Large"?24:state==="Removed only"?0:3;
  const clients:ClientOverviewRow[]=Array.from({length:n},(_,i)=>{
    const r=ROSTER[i%3];
    const stage=mixed?["Active","Partial","Tenure","Active","Ready for first sale","Setup pending"][i]:stages.includes(state)?state:["Active","Partial","Setup pending"][i%3];
    const absent=stage==="Missing details";
    const history=stage==="Historical only";
    const pending=["Setup pending","Ready · setup pending","Partial"].includes(stage);
    const active=state==="Tenure"?9:history||stage.startsWith("Ready")||stage==="Setup pending"?0:mixed?[28,17,9,3][i]:r.sales;
    const missing=stage==="Partial"?Math.min(2,active):0;
    const price=stage==="Large figures"?1250000000:stage==="Zero values"?0:32500000;
    const flat=stage==="Zero values"?0:35000;
    const extra=mixed?["Vale Residential","Bridge & Lane","Oakfield Homes"][i-3]:undefined;
    const main=extra?["Noah Patel","Hannah Reed","Elliot Grant"][i-3]:r.name;
    const name=extra||r.agency+(i>=3?" "+(i+1):"");
    return {
      agencyId:"preview-"+i,linkId:"link-"+i,name,
      logoUrl:absent||extra?null:r.img,tileColor:null,contact:absent?null:main,email:absent?null:"director"+i+"@example.test",
      people:absent?0:stage==="Setup pending"?1:i+2,pending,removed:false,status:pending?"invite":"active",
      active,hasSales:history||active>0,pipelinePence:(active-missing)*price,exchanged:history?12:active?(mixed?[19,6,4,1][i]:4):0,
      portfolio:stage==="Restricted"?undefined:{
        directors:absent?[]:[{name:main,photo:null},...(!i&&!pending?[{name:"Jamie Hill",photo:null}]:mixed&&i===2?[{name:"Ava Kelly",photo:null},{name:"Leo King",photo:null}]:[])],
        brandColor:absent?null:["#35669d","#28765f","#bc623d"][i%3],
        managed:true,expired:mixed&&i===5,photo:null,unexchanged:active,missingPrices:missing,missingFees:stage==="Missing fees"?active:missing,
        pricing:stage==="Tenure"?{type:"tenure",freeholdPence:30000,leaseholdPence:45000}:["Setup pending","No pricing"].includes(stage)?null:stage==="Partial"?{type:"percent",bps:10}:{type:"flat",pence:flat},
        expectedPence:stage==="Missing fees"?0:stage==="Tenure"?6*30000+3*45000:(active-missing)*(stage==="Partial"?32500:flat)}
    };
  });
  const totals={agencies:n,activeSales:clients.reduce((v,c)=>v+c.active,0),pipelinePence:clients.reduce((v,c)=>v+c.pipelinePence,0),exchangedThisMonth:clients.some(c=>c.active)?2:0};
  if(n!==1)clients.push({agencyId:"removed",linkId:"archived",name:"Orchard Estates",logoUrl:null,tileColor:null,contact:null,email:null,pending:false,people:1,active:0,pipelinePence:0,exchanged:0,status:"removed",removed:true});
  const earned={all:clients.reduce((v,c)=>v+c.exchanged*(state==="Zero values"?0:35000),0),month:totals.exchangedThisMonth*(state==="Zero values"?0:35000),missing:0,monthMissing:0};
  return {earned,business:{name:"Hawthorn Progression",shortName:null},clients,totals};
}

export function ClientsSpecimen({first=false}:{first?:boolean}){
  const [state,set]=useState(first?"First use":"Mixed portfolio");
  const [narrow,size]=useState(false);
  const [version,reset]=useState(0);
  const data=sample(state);
  const options=[...(first?["First use"]:["Mixed portfolio","Portfolio",...stages,"One client","Large","Removed only","Refreshing"]),"Requests","Incoming request","Outgoing request","Failure then retry","Invitation failed","Read only","Loading","Unavailable"];
  const date=new Date("2026-12-08T12:00:00Z");
  return <>
    <div className="flex flex-wrap gap-2 items-center text-sm text-[var(--agent-text-primary)]">
      <select aria-label={first?"First use state":"Portfolio state"} className="max-w-full rounded-lg p-2 text-[var(--agent-text-primary)] bg-[var(--agent-surface-elevated)]" value={state} onChange={e=>set(e.target.value)}>
        {options.map(o=><option key={o}>{o}</option>)}
      </select>
      <Button variant="secondary" size="sm" aria-pressed={narrow} onClick={()=>size(!narrow)}>{narrow?"Full width":"Mobile"}</Button>
      <Button variant="ghost" size="sm" onClick={()=>reset(v=>v+1)}>Reset</Button>
      <small>Simulated actions · No invitations sent</small>
    </div>
    <div style={{maxWidth:narrow?350:undefined,marginInline:"auto"}} key={(stages.includes(state)?"stage":state)+version}>
      {state==="Loading"?<ClientLoading first={first}/>:state==="Unavailable"?<ClientsUnavailable retry={()=>set(options[0])}/>:
        <FutureClients data={first?{...data,clients:[],totals:{agencies:0,activeSales:0,pipelinePence:0,exchangedThisMonth:0}}:data}
          demo={state==="Failure then retry"?"failure":state==="Invitation failed"?"partial":state==="Read only"||state==="Restricted"?"readonly":"ready"}
          refreshing={state==="Refreshing"}
          pending={state==="Requests"||state==="Outgoing request"?[{id:"out",agencyId:"xx",agencyName:"Cedar Property",createdAt:date}]:[]}
          incoming={state==="Requests"||state==="Incoming request"?[{id:"in",agencyId:"yy",agencyName:"Riverside Estates",logoUrl:"/clients-preview/riverside.png",message:"Can you help with our new sales?",createdAt:date}]:[]}/>}
    </div>
  </>;
}

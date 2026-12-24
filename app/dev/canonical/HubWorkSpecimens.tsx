"use client";
import {createContext,useContext} from "react";
import { useMemo, useState } from "react";
import { HubChainActions } from "@/components/hub/HubChainActions";
import { HubWorkState } from "@/components/hub/HubWorkState";
import { FutureGlassTodo } from "@/components/todos/FutureGlassTodo";
import { cases, chains, count, homes, photo, places } from "./hub-chain-fixtures";
import type { ManualTaskWithRelations } from "@/lib/services/manual-tasks";
import { toUKDateStr } from "@/lib/utils";
import { StatePicker } from "./HubCardSpecimens";

export const PreviewPhoto=createContext<string|null>(null);
export function PreviewPhotoProvider({image,children}:{image:string|null;children:React.ReactNode}){
  return <PreviewPhoto.Provider value={image}>{children}</PreviewPhoto.Provider>;
}
const common=["Populated","Many items","Last check","First use","All clear","Loading","Unavailable"];
export const workStates=[...common,"Assigned to me","Sent to Jo","Waiting overview","Progress update","Nudged recently","Nudge failed","Owner changed","Reassigned","Completed by Jo","Needs reassignment","Progressor choice","No progressor","Team only","Overdue only","Today only","Requests only","Inbox only","Upcoming only","Delegated only","Completed today","Save error"];
export const chainStates=[...common,...cases];
const files=homes.map((propertyAddress,i)=>({id:String(i),propertyAddress}));

function tasks(state:string,agent:boolean){
  const titles=["Call Sarah about the revised offer","Send the amended sales memo","Check cover for Friday’s handover","Confirm the management pack fee","Book a key collection","Check the title plan","Call the buyer’s solicitor","Arrange the valuation","Forward the survey report","Ask for a completion date"];
  const all=Array.from({length:count(state,10)},(_,i):ManualTaskWithRelations=>{
    const date=new Date(toUKDateStr(new Date())+"T12:00:00Z");
    date.setUTCDate(date.getUTCDate()+(i===0?-1:i===9?2:0));
    const personal=i===2;
    const other={id:"other",name:"Jo Patel",role:i===8?"sales_progressor":"negotiator"};
    return {id:"task-"+i,title:titles[i%titles.length],notes:null,progressorNote:null,progressorNoteAt:null,
      status:i===7?"done":"open",completedAt:i===7?date:null,dueDate:i===5||i===6?null:date,
      createdAt:date,isAgentRequest:i===1||i===6||i===8,isReview:false,isPossible:false,isInternalSelfAssigned:!agent,
      transactionId:personal?null:String(i%6),transaction:personal?null:{propertyAddress:homes[i%6],photoStoragePath:null},
      assignedTo:i===8?other:null,createdBy:i===1||i===6?other:{id:"me",name:"Alex"}};
  });
  const jo={id:"other",name:"Jo Patel",role:agent?"negotiator":"sales_progressor"};
  const me={id:"me",name:"Alex",role:agent?"director":"sales_progressor"};
  if(state==="Assigned to me")return [3,5,9].map(i=>({...all[i],assignedTo:me,createdBy:jo}));
  const ago=(hours:number)=>new Date(Date.now()-hours*3600000);
  const handover=(index:number):ManualTaskWithRelations=>({...all[index],createdBy:me,createdAt:ago(76),
    assignedTo:jo,isAgentRequest:false,handovers:[{kind:"assigned",at:ago(72),actor:me,to:jo}]});
  const waiting=handover(8);
  const updated=handover(0);
  updated.progressorNote="I spoke to Sarah. She’ll confirm the revised figure this afternoon.";
  updated.progressorNoteAt=ago(2);
  updated.handovers?.unshift({kind:"progress",actor:jo,at:updated.progressorNoteAt});
  const nudged=handover(5);
  nudged.handovers?.unshift({kind:"nudge",actor:me,to:jo,at:ago(3)});
  if(state==="Waiting overview")return [waiting,updated,nudged,handover(9)];
  if(state==="Progress update")return [updated];
  if(state==="Nudged recently")return [nudged];
  if(state==="Reassigned"){
    const sam={...jo,id:"sam",name:"Sam Lee"};
    waiting.handovers=[{kind:"assigned",actor:me,to:jo,at:ago(5)},{kind:"assigned",actor:me,to:sam,at:ago(68)}];
    return [waiting];
  }
  if(state==="Completed by Jo"){
    waiting.completedAt=new Date();waiting.status="done";
    waiting.handovers?.unshift({kind:"completed",actor:jo,at:waiting.completedAt});
    return [waiting];
  }
  if(["Sent to Jo","Nudge failed","Owner changed"].includes(state))return [waiting];
  if(state==="Needs reassignment")return [{...all[8],assignedTo:null,routingIssue:true}];
  if(state==="Team only")return [{...all[3],createdBy:jo,assignedTo:{id:"sam",name:"Sam Lee",role:"sales_progressor"}}];
  if(state==="Progressor choice" || state==="No progressor")return [all[3]];
  const pick:Record<string,number[]>={
    "Overdue only":[0],"Today only":[1,2,3,4],"Requests only":[6],"Inbox only":[5],
    "Upcoming only":[9],"Delegated only":[8],"Completed today":[7],
  };
  return pick[state]?.map(i=>all[i]) ?? (agent && state==="Populated"?all.slice(0,8):all);
}

export function SampleWork({state,chain=false,agent=false}:{state:string;chain?:boolean;agent?:boolean}){
  const avatar=useContext(PreviewPhoto);
  if(state==="Progressor choice" || state==="No progressor")agent=true;
  const taskRows=useMemo(()=>tasks(state,agent),[state,agent]);
  const [failed,setFailed]=useState(state==="Unavailable");
  if(failed||state==="Loading")return <HubWorkState chain={chain} error={failed} retry={()=>setFailed(false)}/>;
  if(chain)return <HubChainActions preview sampleFiles={files} first={state==="First use"} rows={chains(state,agent)} viewerId="me" role={agent?"director":"sales_progressor"}/>;
  return <FutureGlassTodo hub preview nudgePreview={state==="Nudge failed"?"failure":state==="Owner changed"?"changed":undefined} failPreview={state==="Save error"} firstUse={state==="First use"} viewerId="me" tasks={taskRows} files={files.map((file,i)=>({...file,propertyAddress:file.propertyAddress+", "+places[i],photoUrl:photo(i)}))} internal={!agent} canRequest={agent}
    previewRecipients={state==="No progressor"?[]:[{id:"sp",name:"Sam Lee",image:null,role:"sales_progressor"},{id:"sp2",name:"Ella West",image:null,role:"sales_progressor"}]}
    previewAssignees={[{id:"me",name:"Alex",image:avatar,role:agent?"director":"sales_progressor"},{id:"other",name:"Jo Patel",image:null,role:agent?"negotiator":"sales_progressor"}]}/>;
}

function Specimen({chain=false}:{chain?:boolean}){
  const [state,setState]=useState("Populated");
  return <><StatePicker label={chain?"Chain actions":"Today’s to-dos"} options={chain?chainStates:workStates} value={state} onChange={setState}/>
    <SampleWork key={state} state={state} chain={chain}/></>;
}
export function AgendaSpecimen(){return <Specimen/>}
export function ChainActionsSpecimen(){return <Specimen chain/>}

import {homes,places,photo} from "../canonical/hub-chain-fixtures";
import {isWorkingDay} from "@/lib/emails/working-hours";
import {today,date,iso,type Event,type Side} from "@/components/focus/client-care/care";
function ago(n:number) {
  const d=date(today);
  while(n>0) {d.setUTCDate(d.getUTCDate()-1); if(isWorkingDay(d)) n--;}
  return iso(d);
}
export const scenarios=["Populated","Joint sellers","Incoming message","Never contacted","Missing details","No progress","Failed delivery","Paused","Many clients","All up to date","First look","Empty","Loading","Error","Save failure","Overdue only","Due today only","All paused","Partial joint details","Phone only","Email only","Postponed","Custom frequency","Voicemail","No answer","Long history","Long names","Introduction complete","Automated only","No matches","Contact later","Edit details","Preferences","Default frequency"];
const names=["Sarah Blake","Tara Castle & Rupert Todd","James Parker","Sofia Khan","Maya Clarke","Daniel Reid","Olivia Patel","Thomas Walker","Sam Miller","Alice Brown","Alex Price","Lucy Wood"];
const notes=["Sarah would like a call as soon as the searches come back. Mornings work best.","Tara and Rupert can move any time after the holidays.","James is waiting for the final report before booking removals.","Sofia asked for a quick email even if nothing changes."];
export function sample(scenario:string):Side[] {
  if(scenario==="First look"||scenario==="Empty") return [];
  return Array.from({length:scenario==="Many clients"?48:12},(_,i):Side=>{
    const n=i%12, home=n%6, side=(n%3===1)!==(n>=6)?"Seller":"Buyer";
    const people=names[n].split(" & ").map((name,j)=>({name,email:name.split(" ")[0].toLowerCase()+"@example.com",phone:"07700 900"+(100+i*2+j)}));
    const age=scenario==="Overdue only"?10:scenario==="Due today only"?5:scenario==="All up to date"?i%5:[12,9,7,6,5,5,4,3,2,1,1,0][n];
    const events:Event[]=[];
    if(!(["Never contacted","Missing details"].includes(scenario)&&i===0)) events.push({kind:"personal",title:"Spoke to "+people[0].name,at:ago(age),text:notes[n]??"Agreed to check in again once the file moves forward."});
    if(scenario!=="No progress"||i!==0) events.push(
      {kind:"progress",title:n%2?"Draft contract issued":"Search results received",at:ago(2)},
      {kind:"progress",title:n%2?"Seller forms returned":"Mortgage offer confirmed",at:ago(4)});
    if(n%3===0&&scenario!=="Missing details") events.push({kind:"auto",title:"Progress email delivered",at:ago(1),text:"Automatic milestone notification."});
    if(n===2||scenario==="Incoming message"&&i===0) events.unshift({kind:"incoming",title:"Message from "+people[0].name,at:today,text:"Have we heard anything about a possible exchange date?"});
    if(scenario==="Failed delivery"&&i===0) events.unshift({kind:"failed",title:"Email bounced",at:today,text:"Check the email address before sending again."});
    if(scenario==="Missing details"&&i===0) people.length=0;
    if(scenario==="Missing details"&&i===1) people.forEach(p=>{p.email="";p.phone=""});
    if(scenario==="Partial joint details"&&i===1){people[1].phone="";people[1].email=""}
    if(!i){
      if(scenario==="Phone only")people[0].email="";
      if(scenario==="Email only")people[0].phone="";
      if(scenario==="Long names")people[0].name="Alexandra Elizabeth Montgomery-Watson";
      if(scenario==="Long history")for(let j=0;j<15;j++)events.push({kind:j%2?"progress":"incoming",title:j%2?"Search update received":"Incoming email",at:ago(j),text:notes[j%4]});
      if(scenario==="No answer")events.unshift({kind:"attempt",at:today,title:"Call attempted"});
      if(scenario==="Automated only")events.splice(0,events.length,{kind:"auto",at:today,title:"Automated email delivered"});
      if(scenario==="Introduction complete"||scenario==="Voicemail")events.unshift({kind:"personal",at:ago(6),title:scenario==="Voicemail"?"Voicemail left":"Introduction call completed"});
    }
    for(const e of events)if(e.kind==="personal")e.actor={name:"Alex Morgan",image:null};
    return {id:i,side,people,started:ago(14),until:scenario==="Postponed"&&!i?"2026-12-16":undefined,interval:scenario==="Custom frequency"&&!i?8:undefined,address:i>=12?(i+2)+" Park Lane":homes[home],town:places[home],photo:photo(home),
      events:events.sort((a,b)=>b.at.localeCompare(a.at)),waiting:n%2?"Waiting for the buyer’s solicitor to raise enquiries.":"Waiting for the seller’s solicitor to reply to enquiries.",
      paused:scenario==="All paused"||scenario==="Paused"&&i===0,reason:scenario==="Postponed"&&!i?"Agreed to call on Wednesday":scenario==="Paused"&&i===0?"Away until January":undefined};
  });
}

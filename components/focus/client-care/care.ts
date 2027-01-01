import {isHolidayOrClosureKey} from "@/lib/dates/closed-days";

// Inputs are already London calendar dates. Stay on date keys through clock changes.
function openDay(d:Date){
  return d.getUTCDay()!==0&&d.getUTCDay()!==6&&!isHolidayOrClosureKey(iso(d));
}
export function elapsed(from:string,to:string){
  let n=0;
  for(let d=date(from),end=date(to);d<end;){
    d.setUTCDate(d.getUTCDate()+1);
    if(openDay(d))n++;
  }
  return n;
}


export const today = "2026-12-14";
export const date = (s:string) => new Date(s+"T12:00:00Z");
export const iso = (d:Date) => d.toISOString().slice(0,10);
export function after(n:number,start=today){
  const d=date(start);
  for(let i=0,limit=Math.max(400,Math.ceil(n)*3);i<limit&&n>0;i++){
    d.setUTCDate(d.getUTCDate()+1);
    if(openDay(d))n--;
  }
  return iso(d);
}
export const display = (s:string,day=today) => s===day ? "Today" : date(s).toLocaleDateString("en-GB",{day:"numeric",month:"short",...(s.slice(0,4)!==day.slice(0,4)?{year:"numeric"}:{})});
export type Event = {kind:"personal"|"incoming"|"auto"|"progress"|"attempt"|"note"|"failed";title:string; at:string; timestamp?:number; emailId?:string; emailStatus?:"incoming"|"failed"|"bounced"|"logged"|"sent"|"delivered"|"opened"; actor?:{name:string|null;image:string|null}; channel?:string; text?:string};
export type Person = {id?:string; name:string;email:string;phone:string};
export type Side = {
  id:number|string; transactionId?:string; people:Person[]; side:"Buyer"|"Seller"; address:string; town:string; photo:string|null;
  started?:string; canIntro?:boolean; version?:number; primaryId?:string; events:Event[]; waiting?:string; interval?:number; until?:string; reason?:string; paused?:boolean;
  preference?:string; primary?:string;
};
export function classifyContact(m:{type:string;method:string|null;isAutomated:boolean;status:string;failedAt:Date|null;externalHandoff:boolean}):Event["kind"]|null{
  if(m.externalHandoff||m.method==="whatsapp"||["draft","scheduled","queued","cancelled"].includes(m.status))return null;
  if(m.type==="internal_note")return m.method==="voicemail"?"attempt":"note";
  if(m.type==="inbound")return "incoming";
  if(m.failedAt||m.status==="failed"||m.status==="bounced")return "failed";
  if(m.isAutomated)return "auto";
  return m.type==="outbound"?"personal":null;
}
export function assess(row:Side, interval:number,day=today) {
  const last=row.events.find(e=>e.kind==="personal");
  const automated=row.events.find(e=>e.kind==="auto");
  const changes=row.events.filter(e=>e.kind==="progress");
  const recent=changes.filter(e=>!last||(e.timestamp&&last.timestamp?e.timestamp>last.timestamp:e.at>last.at));
  const due=row.until??(last?after(row.interval??interval,last.at):after(1,row.started??day));
  const latest=row.events.find(e=>!["note","progress","auto"].includes(e.kind));
  const email=row.events.find(e=>e.kind==="failed"||e.channel==="email"&&["auto","personal"].includes(e.kind));
  const failed=email?.kind==="failed"?email:undefined;
  const partial=row.people.some(p=>!p.email&&!p.phone);
  const late=elapsed(due,day);
  const missing=!row.people.some(p=>p.email||p.phone);
  const state=row.paused?"Paused":due>day?"Up to date":due===day?"Due today":"Overdue";
  const label=row.paused?"Paused":missing?"No details":due<day?late?late+"d overdue":"Overdue":due===day?!last&&!row.until?"First contact":"Today":display(due,day);
  return {row,partial,failed,latest,last,automated,changes,recent,due,late,missing,state,label};
}

type Assessment = ReturnType<typeof assess>;
export function inCareTab(a: Assessment, view:string){
  return view==="Everyone" || view==="Due" && ["Overdue","Due today"].includes(a.state)
    || view==="Upcoming" && a.state==="Up to date" || view===a.state;
}
export function careQueue(found: Assessment[], view:string, searching=false){
  return found.filter(a=>searching||inCareTab(a,view))
    .map(a=>({...a,group:view==="Due"&&!searching&&a.missing?"Missing details":a.state}))
    .sort((a,b)=>Number(a.group==="Missing details")-Number(b.group==="Missing details")||Number(!!a.row.paused)-Number(!!b.row.paused)||a.due.localeCompare(b.due)||Number(!!a.last)-Number(!!b.last)||(a.row.started??"").localeCompare(b.row.started??""));
}

export type CareBook={rows:Side[];day:string;interval:number};
export type CarePlan=Pick<Side,"interval"|"preference"|"primaryId"|"paused"|"until"|"reason"> & {deferredAt?:number};
export const planOf=({interval,preference,primaryId,paused,until,reason}:Side):CarePlan=>({interval,preference,primaryId,paused,until,reason});

export const filters=["All","Overdue","Due today","First contact","Missing details","Failed email","Incoming contact","Contact attempted","Custom frequency"] as const;
export function matches(a:ReturnType<typeof assess>,filter:string){
  switch(filter){
    case "First contact":return !a.last;
    case "Missing details":return a.missing||a.partial;
    case "Failed email":return !!a.failed;
    case "Incoming contact":return a.latest?.kind==="incoming";
    case "Contact attempted":return a.latest?.kind==="attempt";
    case "Custom frequency":return !!a.row.interval;
    default:return filter==="All"||a.state===filter;
  }
}
export function searchSide(row:Side,query:string){
  const q=query.toLowerCase().replace(/\s/g,"");
  const digits=(v:string)=>v.replace(/\D/g,"").replace(/^(0044|44|0)/,"");
  return [row.address,row.town,...row.people.flatMap(p=>[p.name,p.email,p.phone])].join(" ").toLowerCase().replace(/\s/g,"").includes(q)
    || !!digits(q)&&/^[+()0-9-]+$/.test(q)&&row.people.some(p=>digits(p.phone).includes(digits(q)));
}

import {notFound} from "next/navigation";
import {requireSession} from "@/lib/session";
import {hasAdminPowers} from "@/lib/agent-session";
import {getAccessScope,scopeTransactionWhere} from "@/lib/security/access-scope";
import {getAvatarPublicUrl} from "@/lib/supabase-storage";
import {normalizePhone} from "@/lib/utils";
import {resolveAgentVisibility,resolveInternalVisibility} from "./agent";
import {buildTxWhere,splitAddressParts} from "./hub";
import {contactRoundScopedOR,loadActiveRoundIds,roundScopedOR} from "./round-scope";
import {prisma} from "@/lib/prisma";
import type {Prisma} from "@prisma/client";
import {getSignedUrlMap} from "@/lib/supabase-storage";
import {classifyContact,type CareBook,type CarePlan,type Side,type Event} from "@/components/focus/client-care/care";

const london=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"});
export const dayKey=(d:Date)=>london.format(d);
export function canUseClientCare(role:string){
  return ["director","negotiator","sales_progressor","admin","superadmin"].includes(role);
}
export async function careScope(){
  const session=await requireSession(), u=session.user;
  const agency=["director","negotiator"].includes(u.role);
  if(!canUseClientCare(u.role))notFound();
  const vis=agency?await resolveAgentVisibility(u.id,u.agencyId):resolveInternalVisibility(u.id,u.role,hasAdminPowers(session),u.progressionBusinessId,u.progressionBusinessRole,u.canViewAllFiles);
  return {session,agency,userId:u.id,where:{AND:[scopeTransactionWhere(getAccessScope(session)),buildTxWhere(vis)],isDemo:false,status:"active" as const}};
}
export type Settings={interval?:number;plans?:Record<string,CarePlan>};
export function settings(json:unknown):Settings{
  return (json as {clientCare?:Settings}|null)?.clientCare??{};
}
export const sideKey=(id:string,role:string,round:string|null)=>[id,role,role==="vendor"?"file":round??"initial"].join(":");

export async function readCare({summary=false,transactionId}:{summary?:boolean;transactionId?:string}={}):Promise<CareBook>{
  return readCareBook(await careScope(),{summary,transactionId});
}

// Only trusted, server-resolved Client Care books. For an approved update
// keep the snapshot and write on the same connection and locked round.
export async function readCareBook(
  {where:scope,userId,agency}:{where:Prisma.PropertyTransactionWhereInput;userId:string;agency:boolean},
  {summary=false,transactionId,contactSignals=false}:{summary?:boolean;transactionId?:string;contactSignals?:boolean},
  locked?:{db:Prisma.TransactionClient;round:string|null},
):Promise<CareBook>{
  const db = locked?.db ?? prisma;
  // A scoped timing explanation uses the same delivery markers as Client Care,
  // without loading the email subject, body, images or actor.
  const withDelivery=!summary||contactSignals;
  const where=transactionId?{...scope,id:transactionId}:scope;
  const [rounds,user]=await Promise.all([locked ? (locked.round ? [locked.round] : []) : loadActiveRoundIds(where),db.user.findUniqueOrThrow({where:{id:userId},select:{agentPreferences:true}})]);
  const prefs=settings(user.agentPreferences);
  const OR=roundScopedOR(rounds);
  const files=await db.propertyTransaction.findMany({
    where:{...where,milestoneCompletions:{none:{OR,state:"complete",milestoneDefinition:{code:{in:["VM19","PM26"]}}}}},
    select:{id:true,activeBuyerRoundId:true,createdAt:true,serviceType:true,
      activeBuyerRound:{select:{createdAt:true,roundNumber:true}},
      clientCarePlans:{select:{sideKey:true,plan:true,version:true}},
      introCallVendorCompletedAt:true,introCallPurchaserCompletedAt:true,propertyAddress:true,photoStoragePath:true,
      contacts:{where:{isPrincipal:true,roleType:{in:["vendor","purchaser"]},OR:contactRoundScopedOR(rounds)},orderBy:{id:"asc"},
        select:{id:true,roleType:true,name:true,email:true,phone:true}},
      milestoneCompletions:{take:summary?0:undefined,where:{OR,state:"complete",completedAt:{not:null}},orderBy:{completedAt:"desc"},
        select:{completedAt:true,milestoneDefinition:{select:{name:true}}}}
    },orderBy:{id:"asc"}
  });
  const ids=files.map(f=>f.id);
  const contacts=files.flatMap(f=>f.contacts.map(c=>c.id));
  const actor={select:{name:true,image:true}};
  const [photos,messages,portal]=await Promise.all([
    summary?new Map<string,string>():getSignedUrlMap(files.flatMap(f=>f.photoStoragePath?[f.photoStoragePath]:[])),
    db.outboundMessage.findMany({
      where:{transactionId:{in:ids},contactIds:{hasSome:contacts},externalHandoff:false,businessOnly:false,
        OR:[{type:{not:"internal_note"}},{createdById:userId},{method:"voicemail",type:"internal_note"}],
        status:{notIn:["draft","scheduled","queued","cancelled"]}},
      select:{id:true,createdBy:!summary&&actor,providerMessageId:withDelivery,clickedAt:withDelivery,openedAt:withDelivery,deliveredAt:withDelivery,transactionId:true,contactIds:true,method:true,type:true,channel:true,subject:!summary,
        externalHandoff:true,status:true,isAutomated:true,sentAt:true,createdAt:true,failedAt:true,createdById:true}
    }),
    db.portalMessage.findMany({where:{transactionId:{in:ids},contactId:{in:contacts}},
      select:{sentBy:!summary&&actor,contactId:true,transactionId:true,createdAt:true,fromClient:true,sentById:true,content:!summary}})
  ]);
  // Never load sent email bodies into the list. Fetch only notes and call text for recent entries.
  const recentCount=new Map<string,number>();
  const textIds=summary?[]:messages.filter(m=>!m.subject&&m.method!=="email"&&!m.sentAt&&(m.type!=="internal_note"||m.createdById===userId))
    .sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime()).filter(m=>{
      let visible=false;
      for(const id of m.contactIds){
        const n=recentCount.get(id)??0;
        if(n<20)visible=true;
        recentCount.set(id,n+1);
      }
      return visible;
    }).map(m=>m.id);
  const texts=new Map((textIds.length?await db.outboundMessage.findMany({where:{id:{in:textIds},transactionId:{in:ids},businessOnly:false},select:{id:true,content:true}}):[]).map(m=>[m.id,m.content]));
  const byContact=new Map<string,Event[]>();
  function add(tx:string,people:string[],date:Date,kind:Event["kind"],title:string,text?:string,staff?:Event["actor"]|null,channel?:string,emailId?:string,emailStatus?:Event["emailStatus"]){
    const event:Event={kind,channel,emailId,actor:staff?{name:staff.name,image:getAvatarPublicUrl(staff.image)}:undefined,title,at:dayKey(date),timestamp:date.getTime(),text:text?.slice(0,1800)};
    if(emailStatus)event.emailStatus=emailStatus;
    for(const id of people){
      const key=tx+":"+id;
      if(!byContact.has(key))byContact.set(key,[]);
      byContact.get(key)!.push(event);
    }
  }
  for(const m of messages){
    const kind=classifyContact(m);
    if(!m.transactionId||!kind)continue;
    if(m.type==="internal_note"){
      if(m.createdById===userId||kind==="attempt")add(m.transactionId,m.contactIds,m.createdAt,kind,m.method==="voicemail"?"Call attempted":"Note",m.createdById===userId?texts.get(m.id):undefined,m.createdBy);
      continue;
    }
    const method=m.method??m.channel;
    const label=method==="phone"?"Call":method==="email"?"Email":method==="sms"?"Text":method==="post"?"Letter":method==="voicemail"?"Voicemail":null;
    if(!label)continue;
    const recorded=!!(m.sentAt||m.providerMessageId||m.clickedAt||m.openedAt||m.deliveredAt||["delivered","opened","clicked"].includes(m.status));
    const delivery=m.clickedAt||m.openedAt||["clicked","opened"].includes(m.status)?"opened":m.deliveredAt||m.status==="delivered"?"delivered":"sent";
    const title=kind==="incoming"?"Incoming "+label.toLowerCase():kind==="failed"?label+" "+(m.status==="bounced"?"bounced":"failed"):
      (kind==="auto"?"Automated ":"")+(method==="email"&&recorded?"Email "+delivery:method==="voicemail"?"Voicemail left":label+" logged");
    const emailState:Event["emailStatus"]=!contactSignals||method!=="email"?undefined:
      kind==="incoming"?"incoming":kind==="failed"?(m.status==="bounced"?"bounced":"failed"):recorded?delivery:"logged";
    add(m.transactionId,m.contactIds,m.sentAt??m.createdAt,kind,title,m.subject??(m.method&&!m.sentAt?texts.get(m.id):undefined),m.createdBy,method,method==="email"&&recorded&&kind!=="incoming"&&kind!=="failed"?m.id:undefined,emailState);
  }
  for(const m of portal){
    add(m.transactionId,[m.contactId],m.createdAt,m.fromClient?"incoming":m.sentById?"personal":"auto",
      m.fromClient?"Incoming portal message":"Portal update",m.content,m.sentBy,"portal");
  }
  const rows:Side[]=[];
  for(const f of files){
    const {line,location}=splitAddressParts(f.propertyAddress);
    const progress:Event[]=summary?[]:f.milestoneCompletions.map(m=>({kind:"progress",at:dayKey(m.completedAt!),timestamp:m.completedAt!.getTime(),title:m.milestoneDefinition.name}));
    for(const role of ["vendor","purchaser"] as const){
      const people=f.contacts.filter(c=>c.roleType===role).map(c=>({id:c.id,name:c.name,email:c.email??"",phone:normalizePhone(c.phone??"")}));
      const buyer=role==="purchaser";
      const fresh=buyer&&f.activeBuyerRound&&f.activeBuyerRound.roundNumber>1?f.activeBuyerRound.createdAt:null;
      const start=fresh??f.createdAt;
      const intro=buyer?f.introCallPurchaserCompletedAt:f.introCallVendorCompletedAt;
      const id=sideKey(f.id,role,f.activeBuyerRoundId);
      const history=[...new Set(people.flatMap(c=>byContact.get(f.id+":"+c.id)??[]))].filter(e=>!fresh||e.timestamp!>=fresh.getTime());
      if(intro&&intro>=start)history.push({kind:"personal",title:"Introduction call completed",at:dayKey(intro),timestamp:intro.getTime()});
      history.sort((a,b)=>b.timestamp!-a.timestamp!);
      const last=history.find(e=>e.kind==="personal"),auto=history.find(e=>e.kind==="auto");
      const stored=f.clientCarePlans.find(p=>p.sideKey===id);
      const plan:CarePlan & {primary?:string}={...(stored?stored.plan as CarePlan:prefs.plans?.[id])};
      plan.primaryId??=plan.primary;
      delete plan.primary;
      // Removing a former main contact must not block edits to the remaining side.
      if(plan.primaryId&&!people.some(person=>person.id===plan.primaryId))delete plan.primaryId;
      if(!plan.paused&&plan.until&&last&&last.timestamp!>(plan.deferredAt??0)){delete plan.until;delete plan.reason}
      const signals=history.filter(e=>!["auto","note"].includes(e.kind)).slice(0,1);
      const lastMail=history.find(e=>e.kind==="failed"||e.channel==="email"&&["personal","auto"].includes(e.kind));
      const events=[...new Set([...history.slice(0,20),...signals,...(lastMail?[lastMail]:[]),...(last?[last]:[]),...(auto?[auto]:[]),...progress])].sort((a,b)=>b.timestamp!-a.timestamp!);
      rows.push({...plan,id,version:stored?.version??0,started:dayKey(start),
        canIntro:!intro&&(!agency||f.serviceType==="self_managed"),transactionId:f.id,people,side:role==="vendor"?"Seller":"Buyer",events,
        primary:people.find(p=>p.id===plan.primaryId)?.name,address:line,town:location,photo:f.photoStoragePath?photos.get(f.photoStoragePath)??null:null});
    }
  }
  return {day:dayKey(new Date()),interval:prefs.interval??5,rows};
}

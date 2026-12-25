"use server";

import {revalidatePath} from "next/cache";
import {getAccessScope} from "@/lib/security/access-scope";
import {date} from "@/components/focus/client-care/care";
import {isWorkingDay} from "@/lib/emails/working-hours";
import {createManualTask} from "@/lib/services/manual-tasks";
import {writeCareCallback} from "@/lib/services/comms";
import {createContactForScope,updateContactForScope} from "@/lib/services/contacts";
import {logActivity} from "@/lib/services/activity";
import {prisma} from "@/lib/prisma";
import {readCare,careScope,settings,sideKey,dayKey} from "@/lib/services/client-care";
import {contactRoundScopedOR} from "@/lib/services/round-scope";
import {z} from "zod";
import type {CarePlan} from "@/components/focus/client-care/care";

// Scope the file before loading history and recheck the side and buyer round.
export async function readHubCareSide(key:string){
  const id=z.string().min(1).max(256).parse(key);
  const transactionId=id.split(":")[0];
  if(!transactionId)throw Error("Missing file");
  const book=await readCare({transactionId});
  const row=book.rows.find(r=>r.id===id);
  return row?{...book,rows:[row]}:null;
}

const interval=z.number().int().min(1).max(90);
const changes=z.union([
  z.object({interval,prior:interval}).strict(),
  z.object({id:z.string(),version:z.number().int().nonnegative(),plan:z.object({
    interval:interval.optional(),primaryId:z.string().optional(),
    preference:z.enum(["Email only","Phone preferred","Morning calls","Afternoon calls"]).optional(),
    reason:z.string().trim().max(2000).optional(),paused:z.boolean().optional(),until:z.string().date().optional()
  })})
]);

export async function changeCare(input:{interval:number;prior:number}|{id:string;version:number;plan:CarePlan}){
  const {where,userId}=await careScope();
  const data=changes.parse(input);
  await prisma.$transaction(async db=>{
    if("interval" in data){
      const [user]=await db.$queryRaw<{agentPreferences:Record<string,unknown>|null}[]>`SELECT "agentPreferences" FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const prefs=settings(user.agentPreferences);
      if((prefs.interval??5)!==data.prior)throw Error("stale");
      prefs.interval=data.interval;
      await db.user.update({where:{id:userId},data:{agentPreferences:JSON.parse(JSON.stringify({...user.agentPreferences,clientCare:prefs}))}});
      return;
    }
    const [id,role]=data.id.split(":");
    if(!id||!(role==="vendor"||role==="purchaser"))throw Error("Invalid side");
    const file=await db.propertyTransaction.findFirstOrThrow({where:{AND:[where,{id}]},select:{activeBuyerRoundId:true}});
    const round=file.activeBuyerRoundId;
    if(sideKey(id,role,round)!==data.id)throw Error("stale");
    const plan:CarePlan=data.plan;
    if(plan.primaryId)await db.contact.findFirstOrThrow({where:{id:plan.primaryId,propertyTransactionId:id,isPrincipal:true,roleType:role,OR:contactRoundScopedOR(round?[round]:[])},select:{id:true}});
    if(plan.paused&&(!plan.reason||plan.until))throw Error("Invalid pause");
    const stored=await db.clientCarePlan.findUnique({where:{sideKey:data.id}});
    if((stored?.version??0)!==data.version)throw Error("stale");
    const before=stored?.plan as CarePlan|undefined;
    if(plan.until){
      if(plan.until!==before?.until&&(plan.until<dayKey(new Date())||!isWorkingDay(date(plan.until))))throw Error("date");
      plan.deferredAt=plan.until===before?.until?before.deferredAt:Date.now();
    }
    const json=JSON.parse(JSON.stringify(plan));
    if(!stored)await db.clientCarePlan.create({data:{sideKey:data.id,transactionId:id,plan:json}});
    else if(!(await db.clientCarePlan.updateMany({where:{sideKey:data.id,version:data.version,transactionId:id},data:{plan:json,version:{increment:1}}})).count)throw Error("stale");
  });
}

// A promise is a dated personal to-do. Save both parts together so retrying cannot orphan a call.
export async function promiseCallback(key:string,ids:string[],due:string,note:string){
  const {session,where,userId,agency}=await careScope();
  const [id,role]=key.split(":");
  if(!id||!(role==="vendor"||role==="purchaser")||!ids.length||!note.trim())throw Error("Invalid call");
  if(!z.string().date().safeParse(due).success||due<=dayKey(new Date())||!isWorkingDay(date(due)))throw Error("date");
  await prisma.$transaction(async db=>{
    const file=await db.propertyTransaction.findFirstOrThrow({where:{AND:[where,{id}]},select:{agencyId:true,activeBuyerRoundId:true}});
    const round=file.activeBuyerRoundId;
    if(sideKey(id,role,round)!==key)throw Error("stale");
    const clients=await db.contact.findMany({where:{propertyTransactionId:id,isPrincipal:true,roleType:role,id:{in:ids},OR:contactRoundScopedOR(round?[round]:[])},select:{name:true}});
    if(clients.length!==ids.length)throw Error("stale");
    const title="Call "+clients.map(c=>c.name).join(" & ")+" back";
    const msg=await writeCareCallback({transactionId:id,type:"outbound",method:"phone",contactIds:ids,visibleToClient:false,
      content:note,createdById:userId,createdByRole:session.user.role,scope:getAccessScope(session)},db);
    await createManualTask({title,transactionId:id,agencyId:file.agencyId,dueDate:due,assignedToId:userId,createdById:userId,isInternalSelfAssigned:!agency,sourceMessageId:msg.id},db);
  });
  revalidatePath("/agent","layout");
}

export async function updateCareContacts(transactionId:string,key:string,people:unknown){
  const {session,where,userId}=await careScope();
  const scope=getAccessScope(session);
  const edits=z.array(z.object({id:z.string().optional(),name:z.string().trim().min(1),email:z.union([z.literal(""),z.string().email()]),phone:z.string()})
    .refine(p=>p.email||p.phone.trim())).min(1).parse(people);
  const conflict=new Error("duplicate");
  try{
    await prisma.$transaction(async db=>{
      const tx=await db.propertyTransaction.findFirstOrThrow({where:{AND:[where,{id:transactionId}]},select:{activeBuyerRoundId:true}});
      const round=tx.activeBuyerRoundId;
      const role=key===sideKey(transactionId,"vendor",round)?"vendor":"purchaser";
      if(sideKey(transactionId,role,round)!==key)throw Error("Sale changed");
      const scopeSide={propertyTransactionId:transactionId,roleType:role,isPrincipal:true,OR:contactRoundScopedOR(round?[round]:[])} as const;
      if(edits.length===1&&!edits[0].id){
        if(await db.contact.count({where:scopeSide}))throw Error("stale");
        const {name,email,phone}=edits[0];
        const added=await createContactForScope({propertyTransactionId:transactionId,roleType:role,name,email:email||null,phone:phone||null},scope,db);
        if(!added.ok)throw conflict;
        return;
      }
      const count=await db.contact.count({where:{propertyTransactionId:transactionId,roleType:role,isPrincipal:true,id:{in:edits.map(p=>p.id!)},OR:contactRoundScopedOR(round?[round]:[])}});
      if(count!==edits.length)throw Error("Contact changed");
      for(const p of edits){
        const result=await updateContactForScope({...p,id:p.id!,transactionId,phone:p.phone||null,email:p.email||null},scope,db);
        if(!result.ok)throw conflict;
      }
    });
  }catch(error){if(error===conflict)return {ok:false};throw error}
  for(const p of edits)await logActivity(transactionId,p.name+"'s contact details updated.",userId);
  revalidatePath("/agent/transactions/"+transactionId,"layout");
  revalidatePath("/transactions/"+transactionId,"layout");
  return {ok:true};
}

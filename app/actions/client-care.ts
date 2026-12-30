"use server";

import {revalidatePath} from "next/cache";
import {getAccessScope} from "@/lib/security/access-scope";
import {changes, applyCareChange, validateCallback, saveCallback} from "@/lib/services/client-care-changes";
import {createContactForScope,updateContactForScope} from "@/lib/services/contacts";
import {logActivity} from "@/lib/services/activity";
import {prisma} from "@/lib/prisma";
import {readCare,careScope,sideKey} from "@/lib/services/client-care";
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

export async function changeCare(input:{interval:number;prior:number}|{id:string;version:number;plan:CarePlan}){
  const {where,userId}=await careScope();
  const data=changes.parse(input);
  await prisma.$transaction(db=>applyCareChange(db,where,userId,data));
}

// A promise is a dated personal to-do. Save both parts together so retrying cannot orphan a call.
export async function promiseCallback(key:string,ids:string[],due:string,note:string){
  const {session,where,userId,agency}=await careScope();
  const side=validateCallback(key,ids,due,note);
  const context={where,userId,agency,role:session.user.role,scope:getAccessScope(session)};
  await prisma.$transaction(db=>saveCallback(db,context,side,key,ids,due,note));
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

"use server";

import { requireSession } from "@/lib/session";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { assertOwnerOfClient } from "@/lib/services/progression-clients";
import { buildBusinessClientInvoice } from "@/lib/progression/business-client-invoice";
import { periodKeyFor } from "@/lib/progression/client-invoice-send";
import { sendClientInvoiceAction } from "./progression-clients";
import { prisma } from "@/lib/prisma";

export type InvoiceState =
  | { state:"ready"; period:string; key:string; count:number; amount:number; recipient:string|null; issued:boolean }
  | { state:"blocked"; message:string }
  | { state:"unavailable" }
  | { state:"empty" };

// Read only. Keep PDF rendering, delivery and ledger writes in the existing workflows.
export async function checkAgencyInvoice(agencyId:string):Promise<InvoiceState>{
  if(!progressionBusinessesEnabled())return {state:"empty"};
  const owner=await assertOwnerOfClient(await requireSession(),agencyId);
  if(!owner)return {state:"empty"};
  const now=new Date();
  const periodKey=periodKeyFor(now);
  const built=await buildBusinessClientInvoice(owner.businessId,agencyId,now);
  if(!built.ok){
    if(built.reason==="terms_unknown")return {state:"blocked",message:"Original fee terms need review for "+built.addresses.join(", ")+"."};
    if(built.reason==="needs_price"||built.reason==="needs_completion_date"){
      const field=built.reason==="needs_price"?"sale price":"completion date";
      return {state:"blocked",message:"Add the "+field+" before invoicing "+built.addresses.join(", ")+"."};
    }
    return {state:built.reason==="fee_not_set"?"empty":"unavailable"};
  }
  if(built.issuedStatus==="void")return {state:"blocked",message:"This invoice was voided."};
  if(!built.input.lines.length)return {state:"empty"};
  const [director,issued]=await Promise.all([
    prisma.user.findFirst({where:{agencyId,role:"director"},orderBy:{createdAt:"asc"},select:{email:true}}),
    prisma.clientInvoice.findUnique({where:{progressionBusinessId_agencyId_periodKey:{progressionBusinessId:owner.businessId,agencyId,periodKey}},select:{id:true}})
  ]);
  return {state:"ready",period:built.input.periodLabel,key:periodKey,count:built.input.lines.length,
    amount:built.input.totalPence,recipient:director?.email||null,issued:!!issued};
}

// Coalesce overlapping submissions in this server process while the ledger write is pending.
const sending=new Set<string>();
export async function sendAgencySalesInvoice(agencyId:string,expected:Extract<InvoiceState,{state:"ready"}>){
  const current=await checkAgencyInvoice(agencyId);
  if(current.state!=="ready"||current.issued||!current.recipient||current.key!==expected.key||
    current.recipient!==expected.recipient||current.amount!==expected.amount||current.count!==expected.count){
    return {ok:false as const,error:"Invoice details have changed. Refresh before sending.",refresh:true};
  }
  if(sending.has(agencyId))return {ok:false as const,error:"Invoice already sending. Refresh before retrying.",refresh:true};
  sending.add(agencyId);
  try{return await sendClientInvoiceAction(agencyId,expected)}finally{sending.delete(agencyId)}
}

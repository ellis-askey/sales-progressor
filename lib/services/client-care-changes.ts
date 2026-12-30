import type { Prisma, UserRole } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import {date} from "@/components/focus/client-care/care";
import {isWorkingDay} from "@/lib/emails/working-hours";
import {createManualTask} from "@/lib/services/manual-tasks";
import {writeCareCallback} from "@/lib/services/comms";
import {settings, sideKey, dayKey} from "./client-care";
import {contactRoundScopedOR} from "./round-scope";
import {z} from "zod";
import type {CarePlan} from "@/components/focus/client-care/care";

// Shared by the session action and the approved MCP transaction. Only
// callers with a server-derived Client Care book may supply the filter.
const interval=z.number().int().min(1).max(90);
export const changes=z.union([
  z.object({interval,prior:interval}).strict(),
  z.object({id:z.string(),version:z.number().int().nonnegative(),plan:z.object({
    interval:interval.optional(),primaryId:z.string().optional(),
    preference:z.enum(["Email only","Phone preferred","Morning calls","Afternoon calls"]).optional(),
    reason:z.string().trim().max(2000).optional(),paused:z.boolean().optional(),until:z.string().date().optional()
  })})
]);

export async function applyCareChange(db: Prisma.TransactionClient, where: Prisma.PropertyTransactionWhereInput,
  userId: string, data: z.infer<typeof changes>) {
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
}

type CallbackContext = {
  where: Prisma.PropertyTransactionWhereInput;
  userId: string;
  role: UserRole;
  scope: AccessScope;
  agency: boolean;
};
export function validateCallback(key: string, ids: string[], due: string, note: string) {
  const [id,role]=key.split(":");
  if(!id||!(role==="vendor"||role==="purchaser")||!ids.length||!note.trim())throw Error("Invalid call");
  if(!z.string().date().safeParse(due).success||due<=dayKey(new Date())||!isWorkingDay(date(due)))throw Error("date");
  return { id, role } as const;
}

export async function saveCallback(db: Prisma.TransactionClient, context: CallbackContext,
  side: ReturnType<typeof validateCallback>, key: string, ids: string[], due: string, note: string) {
  const {where, userId, agency} = context;
  const {id, role} = side;
  const file=await db.propertyTransaction.findFirstOrThrow({where:{AND:[where,{id}]},select:{agencyId:true,activeBuyerRoundId:true}});
  const round=file.activeBuyerRoundId;
  if(sideKey(id,role,round)!==key)throw Error("stale");
  const clients=await db.contact.findMany({where:{propertyTransactionId:id,isPrincipal:true,roleType:role,id:{in:ids},OR:contactRoundScopedOR(round?[round]:[])},select:{name:true}});
  if(clients.length!==ids.length)throw Error("stale");
  const title="Call "+clients.map(c=>c.name).join(" & ")+" back";
  const msg=await writeCareCallback({transactionId:id,type:"outbound",method:"phone",contactIds:ids,visibleToClient:false,
    content:note,createdById:userId,createdByRole:context.role,scope:context.scope},db);
  await createManualTask({title,transactionId:id,agencyId:file.agencyId,dueDate:due,assignedToId:userId,createdById:userId,isInternalSelfAssigned:!agency,sourceMessageId:msg.id},db);
}

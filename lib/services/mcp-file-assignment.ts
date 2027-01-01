import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { listAssignableAgentsForAgency } from "./agency-team";
import { assignProgressorForScope, reassignOwnerForScope } from "./file-assign";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const ref = z.string().min(1).max(128);
const request = z.object({
  saleRef: ref, action: z.enum(["owner", "progressor", "unassign_progressor", "service"]), userRef: ref.optional(),
  destinationRef: ref.optional(), version: ref.optional(),
}).strict();
export type FileAssignment = z.infer<typeof request>;
const deny = () => new FileRefusal("Check who can handle this sale in TSP. Ask for the latest choices and approve the change separately.");
type Person = { id: string; name: string | null; email: string; role: string };
const plain = (p: Person) => safeActivityInput(p.name ?? "") && !/[<>@\r\n]/.test(p.name ?? "") &&
  safeActivityInput(p.email) && /^[^\s<>@]+@[^\s<>@]+$/.test(p.email) && !/@thesalesprogressor\.co\.uk$/i.test(p.email);
const label = (p: Person) => p.name?.trim() || "Unnamed team member";
const privateLabel = (p: Person) => label(p) + " · " + p.email;
const choice = (p: Person) => ({ userRef: p.id, name: label(p), role: p.role });

// Apply the same two separate pools as the file controls. Never populate
// a progressor picker from all users with no agency.
async function eligible(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const {sale, who} = await currentSale(db, ctx, saleRef);
  if (!["active", "on_hold"].includes(sale.status) || !safeActivityInput(sale.propertyAddress)) throw deny();
  const local = !!who.agencyId && ctx.scope.kind === "agency" && who.agencyId === sale.agencyId &&
    !sale.progressionBusinessId && sale.serviceType === "self_managed" && ["director", "negotiator"].includes(who.role);
  const external = !!who.progressionBusinessId && ctx.scope.kind === "business" && who.role === "sales_progressor" &&
    who.progressionBusinessRole === "owner" && who.progressionBusinessId === sale.progressionBusinessId &&
    sale.serviceType === "outsourced" && progressionBusinessesEnabled();
  if (!local && !external) throw deny();
  const inHouse = local && (await db.agency.findUniqueOrThrow({ where: { id: who.agencyId! },
    select: {inHouseProgressionEnabled: true} })).inHouseProgressionEnabled;
  const canChangeOwner = local && (who.role === "director" || inHouse);
  const canChangeProgressor = external || inHouse;
  if (!canChangeOwner && !canChangeProgressor) throw deny();
  const roster = await db.user.findMany({
    where: {isDemo:false, deactivatedAt:null, ...(local
      ? {agencyId: who.agencyId, role:{in:["director","negotiator"]}, progressionBusinessId:null}
      : {agencyId:null, progressionBusinessId:who.progressionBusinessId, role:"sales_progressor",
        progressionBusiness: {isTsp:false}})},
    select:{id:true, name:true, email:true, role:true, isInHouseProgressor:true},
    orderBy:[{name:"asc"},{id:"asc"}],
  });
  const available = roster.filter(plain);
  const agencyPool = new Set(canChangeOwner ? (await listAssignableAgentsForAgency(who.agencyId!, db)).map(p=>p.id) : []);
  const owners = available.filter(p => p.id !== sale.agentUserId && agencyPool.has(p.id));
  const progressors = available.filter(p => p.id !== sale.assignedUserId && (external || inHouse && p.isInHouseProgressor));
  const owner = available.find(p => p.id === sale.agentUserId);
  const progressor = available.find(p => p.id === sale.assignedUserId);
  const canClear = canChangeProgressor && !!sale.assignedUserId;
  return {sale,who,inHouse,external,owners,progressors,owner,progressor,canClear};
}

export async function assignmentChoices(ctx: SaleClient, saleRef: string) {
  try {
    const a = await prisma.$transaction(db => eligible(db, ctx, saleRef), { isolationLevel:"RepeatableRead" });
    return {saleRef, owner:a.owner ? choice(a.owner) : null, progressor:a.progressor ? choice(a.progressor) : null,
      owners:a.owners.map(choice), progressors:a.progressors.map(choice), canClearProgressor:a.canClear,
      note:"Use the matching userRef for one person. Check the name and work address in TSP, especially if names match. A change may affect file access. No change to the service or fees."};
  } catch { return null; }
}

async function prepare(db: SaleDb, ctx: SaleClient, change: FileAssignment): Promise<SaleReview> {
  if (change.action === "service") {
    const {prepareServiceChange} = await import("./mcp-service-change");
    return prepareServiceChange(db,ctx,change);
  }
  if (change.destinationRef !== undefined || change.version !== undefined) throw deny();
  const a = await eligible(db, ctx, change.saleRef);
  const {sale,who} = a;
  const owner = change.action === "owner", clear = change.action === "unassign_progressor";
  const from = owner ? a.owner : a.progressor;
  const to = (owner ? a.owners : a.progressors).find(p => p.id === change.userRef);
  if (clear ? !a.canClear || change.userRef !== undefined : !to) throw deny();
  const live = !owner && !clear && await isMcpDeliveryLive();
  const earlier = owner ? sale.agentUserId : sale.assignedUserId;
  const destination = to ? privateLabel(to) : "Unassigned";
  const actor = {userId:who.id,name:who.name,role:who.role,agencyId:who.agencyId,scope:ctx.scope,
    progressionBusinessId:who.progressionBusinessId,progressionBusinessRole:who.progressionBusinessRole ?? null};
  return {
    fileAssignment:change, heading:owner ? "Change the file owner" : clear ? "Clear the progressor" : "Assign the progressor",
    rows:[{label:"Property", value:sale.propertyAddress},
      {label:"From", value:from ? privateLabel(from) : earlier ? "Outside the current team" : "Unassigned"},
      {label:"To", value:destination}, {label:"Phone alert",value:owner || clear ? "None" :
        live ? "Subject to their notification choices" : "Held for testing"}],
    body:"This changes who handles the sale and can affect who sees it. TSP records the change in the file history. The service and fees stay the same. No client email.",
    state:{sale,from,to,actor:who.id,role:who.role,inHouse:a.inHouse,external:a.external,live},
    save:async()=>{
      if (owner) {
        if (!to || !(await reassignOwnerForScope(sale.id,to.id,actor,db)).changed) throw deny();
      } else {
        const r = await assignProgressorForScope(sale.id,to?.id ?? null,actor,db);
        if (to ? !r.isNewAssignment || r.assignedUserId !== to.id : r.assignedUserId !== null) throw deny();
      }
      const content = owner ? "File reassigned to " + label(to!) + "." : to ? "File assigned to " + label(to) + "." : "File unassigned.";
      await db.outboundMessage.create({data:{transactionId:sale.id,type:"internal_note",contactIds:[],content,
        createdById:who.id,isAuditNote:true}});
      return {note:content, result:{action:change.action,isNewAssignment:!!to,pushDelivery:owner || clear ? "none" : live ? "unconfirmed" : "held"},
        afterCommit:live && to ? async()=>{
          if (!await isMcpDeliveryLive() || !await prisma.propertyTransaction.findFirst({where:{id:sale.id,
            agencyId:sale.agencyId, progressionBusinessId:sale.progressionBusinessId, assignedUserId:to.id,
            assignedUser:{isDemo:false, deactivatedAt:null, email:to.email, ...(a.external ?
              {progressionBusinessId:sale.progressionBusinessId} : {agencyId:sale.agencyId,isInHouseProgressor:true})}},
            select:{id:true}})) return {pushDelivery:"held"};
          const {pushFileAssigned} = await import("@/lib/agent/push-events");
          await pushFileAssigned({transactionId:sale.id,assigneeUserId:to.id,assignerName:who.name ?? "Your colleague"});
          return {pushDelivery:"unconfirmed"};
        } : undefined};
    },
  };
}

export async function currentAssignmentReview(ctx: SaleClient, input: unknown) {
  return reviewedState(await prepare(prisma,ctx,request.parse(input))).display;
}
export function reviewFileAssignment(ctx: SaleClient, input: FileAssignment, approvalRef?: string) {
  return reviewSaleChange(ctx,"assign_file",input,approvalRef,(db,fresh)=>prepare(db,fresh,request.parse(input)));
}

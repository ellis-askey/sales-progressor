import "server-only";
import { prisma } from "@/lib/prisma";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { partyRequest, removalRequest, type PartyRequest, type RemovalRequest } from "@/lib/mcp/actions/sale-parties";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { associationValues, buyerPositionValues } from "./sale-party-details";
import { deleteContact } from "./contacts";

const refusal = () => new FileRefusal("Check the current people, property and access in TSP. Read the latest details before making a change.");
const display = (v:string|boolean|null) => v===null ? "Not recorded" : typeof v==="boolean" ? (v ? "Yes" : "No") : v;
const safe = (s:string|null) => !s || (safeActivityInput(s) && !/[<>\r\n]/.test(s));
type Section = PartyRequest["section"];
type Read = {saleRef:string; section:Section};

async function inspect(db:SaleDb,ctx:SaleClient,input:Read) {
  const {sale,who}=await currentSale(db,ctx,input.saleRef);
  if (!safe(sale.propertyAddress) || !["active","on_hold"].includes(sale.status)) throw refusal();
  const common={saleRef:sale.id,section:input.section};
  if (input.section==="buyer_position") {
    // Match the file's Intro call control. Monetary fields have no place
    // in either query or payload, including in the approval or audit trail.
    if (who.role!=="sales_progressor" && sale.serviceType!=="self_managed") throw refusal();
    if (!sale.activeBuyerRoundId || sale.activeBuyerRound?.transactionId!==sale.id) throw refusal();
    const buyers=await db.contact.findMany({where:{propertyTransactionId:sale.id,roleType:"purchaser",
      buyerRoundId:sale.activeBuyerRoundId,isPrincipal:true},select:{id:true,name:true},orderBy:{id:"asc"}});
    if (!buyers.length || buyers.some(b=>!safe(b.name))) throw refusal();
    const row=await db.propertyTransaction.findUniqueOrThrow({where:{id:sale.id},
      select:{clientFirstTimeBuyer:true,clientAdditionalProperty:true}});
    const values={firstTimeBuyer:row.clientFirstTimeBuyer,additionalProperty:row.clientAdditionalProperty};
    const reviewRef=hashPayload({sale,buyers,values});
    return {kind:"buyer_position" as const,sale,values,reviewRef,who,
      data:{...common,reviewRef,buyers:buyers.map(b=>b.name),...values,
        note:"Applies to the current buying side. Keep all payment information and amounts in TSP."}};
  }
  const file=await db.propertyTransaction.findFirstOrThrow({where:{id:sale.id,isSharedOwnership:true},
    select:{housingAssociationName:true,housingAssociationContactName:true,housingAssociationPhone:true,housingAssociationEmail:true}});
  const values={name:file.housingAssociationName,contactName:file.housingAssociationContactName,
    phone:file.housingAssociationPhone,email:file.housingAssociationEmail};
  if (!Object.values(values).every(safe)) throw refusal();
  const editable=who.role!=="sales_progressor" || !!who.progressionBusinessId;
  const reviewRef=hashPayload({sale,values,editable});
  return {kind:"housing_association" as const,sale,values,reviewRef,who,editable,
    data:{...common,reviewRef,name:values.name,contactName:values.contactName,phoneRecorded:!!values.phone,
      emailRecorded:!!values.email,editable,note:"Check the actual contact details in TSP. This contact belongs to the shared-ownership property."}};
}

export async function readParty(ctx:SaleClient,input:Read) {
  return (await prisma.$transaction(db=>inspect(db,ctx,input),{isolationLevel:"RepeatableRead"})).data;
}

async function prepare(db:SaleDb,ctx:SaleClient,request:PartyRequest):Promise<SaleReview> {
  const item=await inspect(db,ctx,request);
  if (request.reviewRef!==item.reviewRef) throw refusal();
  const {sale,who}=item;
  const rows=[{label:"Property",value:sale.propertyAddress}];
  const diff=(label:string,from:string|boolean|null,to:string|boolean|null)=>{
    if (from!==to) rows.push({label,value:display(from)+" → "+display(to)});
  };
  const state={reviewRef:item.reviewRef};
  if (item.kind==="buyer_position" && request.section==="buyer_position") {
    rows.push({label:"Current buyers",value:item.data.buyers.join(", ")});
    const {position}=request;
    if (position.firstTimeBuyer!==undefined) diff("First-time buyer",item.values.firstTimeBuyer,position.firstTimeBuyer);
    if (position.additionalProperty!==undefined) diff("Will own another property afterwards",item.values.additionalProperty,position.additionalProperty);
    if (rows.length===2) throw refusal();
    return {partyEdit:request,state,rows,heading:"Update the buyer’s circumstances",
      body:"Updates the buyer information used by TSP and the client portal. A first-time buyer answer may change the chain label. No costs, mortgage steps or call status change.",
      save:async()=>{
        await db.propertyTransaction.update({where:{id:sale.id},data:buyerPositionValues(position)});
        return {note:"Buyer answers saved. Payment details and call status are unchanged.",result:{section:request.section}};
      }};
  }
  if (item.kind!=="housing_association" || request.section!=="housing_association" || !item.editable) throw refusal();
  const patch=request.association;
  const {name,contactName,phone,email}={...item.values,...patch};
  const data=associationValues({name:name??"",contactName:contactName??"",email:email??"",phone:phone??""});
  const original=item.values;
  if (patch.name===undefined) data.housingAssociationName=original.name;
  if (patch.contactName===undefined) data.housingAssociationContactName=original.contactName;
  if (patch.email===undefined) data.housingAssociationEmail=original.email;
  if (patch.phone===undefined) data.housingAssociationPhone=original.phone;
  diff("Association",original.name,data.housingAssociationName);
  diff("Contact",original.contactName,data.housingAssociationContactName);
  diff("Email",original.email,data.housingAssociationEmail);
  diff("Phone",original.phone,data.housingAssociationPhone);
  if (rows.length===1) throw refusal();
  return {partyEdit:request,state,rows,heading:"Update the housing association",
    body:"Changes the shared-ownership contact on this file. No email or invitation is sent.",
    save:async()=>{
      await db.propertyTransaction.update({where:{id:sale.id},data});
      const content="Housing association details "+(original.name?"updated":"added")+".";
      await db.outboundMessage.create({data:{transactionId:sale.id,type:"internal_note",isAuditNote:true,
        createdById:who.id,content,contactIds:[]}});
      return {note:content,result:{section:request.section}};
    }};
}

const protectedContact=()=>new FileRefusal("Keep this contact in TSP. Removing it could affect file history, linked records or the last principal client. Use buyer replacement separately if the buyer has changed.");

async function removal(db:SaleDb,ctx:SaleClient,request:RemovalRequest):Promise<SaleReview> {
  const {sale,who}=await currentSale(db,ctx,request.saleRef);
  if (sale.status!=="active" && sale.status!=="on_hold") throw refusal();
  const id=request.contactId;
  // A concurrent child insert must not be cascaded out after review.
  const match=await db.$queryRaw<{id:string}[]>`SELECT id FROM "Contact" WHERE id=${id} AND "propertyTransactionId"=${sale.id} FOR UPDATE`;
  if (match.length!==1) throw refusal();
  const row=await db.contact.findFirst({where:{id,propertyTransactionId:sale.id,...liveContacts(sale.activeBuyerRoundId)},
    select:{id:true,name:true,roleType:true,email:true,phone:true,isPrincipal:true,portalEligible:true,updatedAt:true,
      personGroupId:true,exchangeAuthorityGivenAt:true,lastVisitedPortalAt:true,welcomeSeenAt:true,
      pwaInstalledAt:true,pwaLastOpenedAt:true,unsubscribedAt:true,emailBouncedAt:true,emailsPausedAt:true,
      stepConfirmPausedAt:true,chasesPausedUntil:true,outsourceIntroSentAt:true,brokerCallbackRequestedAt:true,
      _count:true}});
  if (!row || ![sale.propertyAddress,row.name,row.email,row.phone].every(safe)) throw refusal();
  if (Object.values(row._count).some(n=>n>0) || row.personGroupId || row.exchangeAuthorityGivenAt || row.lastVisitedPortalAt ||
      row.welcomeSeenAt || row.pwaInstalledAt || row.pwaLastOpenedAt || row.unsubscribedAt || row.emailBouncedAt ||
      row.emailsPausedAt || row.stepConfirmPausedAt || row.chasesPausedUntil || row.outsourceIntroSentAt || row.brokerCallbackRequestedAt ||
      await db.outboundMessage.findFirst({where:{transactionId:sale.id,contactIds:{has:id}},select:{id:true}})) throw protectedContact();
  const client=row.roleType==="vendor" || row.roleType==="purchaser";
  const peers=client?await db.contact.findMany({where:{propertyTransactionId:sale.id,roleType:row.roleType,
    id:{not:id},isPrincipal:true,...liveContacts(sale.activeBuyerRoundId)},select:{id:true,name:true},orderBy:{id:"asc"}}):[];
  if (client && row.isPrincipal && !peers.length) throw protectedContact();
  const role=row.roleType==="purchaser"?"Buyer":row.roleType==="vendor"?"Seller":row.roleType;
  return {contactRemoval:request,state:{sale,row,peers},heading:"Permanently remove this contact",
    rows:[{label:"Property",value:sale.propertyAddress},{label:"Contact",value:row.name},
      {label:"Role",value:role+(client?(row.isPrincipal?" · principal":" · helper"):"")},
      {label:"Email",value:display(row.email)},{label:"Phone",value:display(row.phone)},
      ...(client?[{label:"Principal contacts left on this side",value:String(peers.length)}]:[])],
    body:"This permanently removes the contact from this file. Their portal link stops working and they stop receiving updates. This cannot be undone. No email is sent.",
    save:async()=>{
      await deleteContact(id,ctx.scope,db);
      await db.outboundMessage.create({data:{transactionId:sale.id,type:"internal_note",isAuditNote:true,createdById:who.id,
        content:row.name+" removed from the file.",contactIds:[]}});
      return {note:"Contact removed from this file. No email sent.",result:{removed:true}};
    }};
}

export async function currentPartyReview(ctx:SaleClient, input:unknown, remove:boolean) {
  return reviewedState(remove ? await removal(prisma,ctx,removalRequest.parse(input)) :
    await prepare(prisma,ctx,partyRequest.parse(input))).display;
}
export function changeParty(ctx:SaleClient,input:unknown,approvalRef?:string) {
  const parsed=partyRequest.safeParse(input);
  if (!parsed.success) return fileReply(refusal().message,{applicable:false});
  return reviewSaleChange(ctx,"record_handover",parsed.data,approvalRef,(db,fresh)=>prepare(db,fresh,parsed.data));
}
export function removeParty(ctx:SaleClient,input:unknown,approvalRef?:string) {
  const parsed=removalRequest.safeParse(input);
  if (!parsed.success) return fileReply(refusal().message,{applicable:false});
  return reviewSaleChange(ctx,"contact_remove",parsed.data,approvalRef,(db,fresh)=>removal(db,fresh,parsed.data));
}

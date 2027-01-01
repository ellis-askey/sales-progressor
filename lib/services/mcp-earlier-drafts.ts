import "server-only";
import type { Prisma } from "@prisma/client";
import { findContactConflict, phoneToCanonicalDigits } from "@/lib/contacts/dedupe";
import type { AccountPlan } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { draftRef, saleDraftsEnabled, type DraftChange } from "@/lib/mcp/actions/sale-draft-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { money } from "@/lib/sale-intake/input";
import { normaliseAddressString } from "@/lib/utils/address";
import { checkSaleSelections } from "./professional-selection";

type Tx=Prisma.TransactionClient;
type Author=Membership & {id:string};
type Edit=Extract<DraftChange,{operation:"earlierProperty"|"earlierPerson"|"discardEarlier"}>;
const summary={id:true,propertyAddress:true,updatedAt:true} as const;
const clean=(v:string|null)=>!v || (safeActivityInput(v) && !/[\r\n<>]/.test(v));
const target=(author:Author)=>{
  if (!saleDraftsEnabled() || !author.agencyId || author.progressionBusinessId ||
      !["director","negotiator"].includes(author.role)) throw new Error();
  return {agencyId:author.agencyId,agentUserId:author.id,status:"draft" as const,isDemo:false,isMigrated:false,
    saleIntake:{is:null},progressionBusinessId:null,exchangedAt:null,withdrawnAt:null};
};
// New sale takes the ten latest drafts for this account before overlaying
// intake copies. If the boundary is tied, do not guess which tie is visible.
async function visible(db:Tx,author:Author) {
  const {agencyId,agentUserId,status}=target(author);
  const rows=await db.propertyTransaction.findMany({where:{agencyId,agentUserId,status},
    select:{id:true,createdAt:true},orderBy:{createdAt:"desc"},take:11});
  return rows.slice(0,10).filter(r=>r.createdAt.getTime()!==rows[10]?.createdAt.getTime()).map(r=>r.id);
}

function original(ref:string) {
  if (!draftRef.safeParse(ref).success || !ref.startsWith("legacy-")) throw new Error();
  return ref.slice(7);
}
const funding={cash_buyer:"Cash",cash_from_proceeds:"Cash from a sale",mortgage:"Mortgage"} as const;
const tenure={leasehold:"Leasehold",freehold:"Freehold"} as const;
const display=(value:string|null)=>value || "Empty";

// As on the New sale screen, the notebook copy takes precedence over
// PropertyTransaction. Suppress even a completed or inaccessible newer copy.
async function inspect(db:Tx,author:Author,ref:string,lock=false) {
  const id=original(ref);
  const where={id,...target(author)};
  if (!(await visible(db,author)).includes(id)) throw new Error();
  if (lock) {
    const own=await db.$queryRaw<{id:string}[]>`SELECT id FROM "PropertyTransaction"
      WHERE id=${id} AND "agentUserId"=${author.id} AND "agencyId"=${where.agencyId}
        AND status='draft' AND NOT "isDemo" FOR UPDATE`;
    if (own.length!==1) throw new Error();
    await db.$queryRaw`SELECT id FROM "Contact" WHERE "propertyTransactionId"=${id} ORDER BY id FOR UPDATE`;
    await db.$queryRaw`SELECT id FROM "BuyerRound" WHERE "transactionId"=${id} ORDER BY id FOR UPDATE`;
  }
  if (await db.saleIntake.findUnique({where:{id:ref},select:{id:true}})) throw new Error();
  const row=await db.propertyTransaction.findFirstOrThrow({where,select:{
    ...summary,agency:{select:{name:true}},purchasePrice:true,tenure:true,purchaseType:true,chainLinkId:true,
    activeBuyerRoundId:true,activeBuyerRound:{select:{transactionId:true,status:true,roundNumber:true,archivedAt:true,_count:true}},
    vendorSolicitorFirmId:true,vendorSolicitorContactId:true,purchaserSolicitorFirmId:true,purchaserSolicitorContactId:true,
    brokerFirmId:true,brokerContactId:true,onwardBrokerFirmId:true,onwardBrokerContactId:true,
    contacts:{orderBy:[{createdAt:"asc"},{id:"asc"}],select:{id:true,name:true,companyName:true,phone:true,email:true,
      roleType:true,buyerRoundId:true,updatedAt:true,personGroupId:true,lastVisitedPortalAt:true,
      emailsPausedAt:true,unsubscribedAt:true,emailBouncedAt:true,_count:true}},_count:true,
  }});
  const round=row.activeBuyerRound;
  if (!clean(row.propertyAddress) || !clean(row.agency.name) || !round || round.transactionId!==row.id ||
      round.roundNumber!==1 || round.archivedAt || round.status!=="active" || row._count.buyerRounds!==1 ||
      row.contacts.some(c=>![c.name,c.companyName,c.email,c.phone].every(clean) ||
      (c.roleType==="purchaser"?c.buyerRoundId!==row.activeBuyerRoundId:c.roleType!=="vendor" || !!c.buyerRoundId))) throw new Error();
  const plain=!await db.contact.findFirst({where:{propertyTransactionId:id,portalToken:{not:null}},select:{id:true}}) &&
    row.contacts.every(c=>!c.personGroupId && !c.lastVisitedPortalAt && !c.emailsPausedAt &&
    !c.unsubscribedAt && !c.emailBouncedAt && !Object.values(c._count).some(Boolean)) &&
    !Object.entries(round._count).some(([key,n])=>n && key!=="contacts") && !row.chainLinkId &&
    !Object.entries(row._count).some(([key,n])=>n && !["contacts","buyerRounds"].includes(key));
  const version=hashPayload({row,where});
  const data={draftRef:ref,source:"earlier",version,updatedAt:row.updatedAt.toISOString(),address:row.propertyAddress,
    pricePounds:row.purchasePrice==null?"":(row.purchasePrice/100).toFixed(2),tenure:row.tenure?tenure[row.tenure]:"",
    funding:row.purchaseType?funding[row.purchaseType]:"",hasAttachments:row._count.documents>0,canDiscard:plain,
    canEditPeople:plain,people:row.contacts.map(c=>({contactRef:c.id,side:c.roleType==="purchaser"?"buyer":"seller",
      name:c.name,companyName:c.companyName,email:c.email,phone:c.phone})),finishInTsp:true};
  return {where,row,plain,data};
}

export async function earlierDrafts(db:Tx,author:Author,options:{draftRef?:string;offset?:number}) {
  const where=target(author);
  if (options.draftRef) {
    if (options.offset!==undefined) throw new Error();
    return {draft:(await inspect(db,author,options.draftRef)).data};
  }
  if (options.offset) throw new Error();
  const rows=await db.propertyTransaction.findMany({where:{...where,id:{in:await visible(db,author)}},
    select:summary,orderBy:[{createdAt:"desc"},{id:"asc"}]});
  const page=rows.map(r=>({draftRef:"legacy-"+r.id,address:r.propertyAddress,updatedAt:r.updatedAt.toISOString()}));
  const newer=await db.saleIntake.findMany({where:{id:{in:page.map(r=>r.draftRef)}},select:{id:true}});
  return {source:"earlier",drafts:page.filter(r=>draftRef.safeParse(r.draftRef).success && clean(r.address) &&
    !newer.some(n=>n.id===r.draftRef)),nextOffset:null};
}

export async function earlierDraftPlan(db:Tx,author:Author,change:Edit):Promise<AccountPlan> {
  const ref=change.draftRef;
  const {where,row,plain,data}=await inspect(db,author,ref,true);
  if (change.version!==data.version) throw new Error();
  const rows=[{label:"Agency",value:row.agency.name},{label:"Earlier draft",value:display(row.propertyAddress)},
    {label:"Saved",value:row.updatedAt.toISOString()}];
  const paths:[string][]=[["/agent/transactions/new"]];
  const base={rows,state:{draftRef:ref,version:data.version}};
  if (change.operation==="discardEarlier") {
    if (!plain) throw new Error();
    rows.push({label:"People on this draft",value:data.people.map(c=>c.name).join(", ") || "None"},
      {label:"Permanent removal",value:"Remove this draft and all its saved details, including people, notes, professional choices and fees. This cannot be undone."});
    return {...base,heading:"Discard this earlier sale draft",apply:async()=>{
      const result=await db.propertyTransaction.deleteMany({where:{...where,updatedAt:row.updatedAt}});
      if (result.count!==1) throw new Error();
      return {paths,draft:{discarded:true}};
    }};
  }
  await checkSaleSelections(db,row);
  const changed=(label:string,before:string|null,after:string|null)=>{
    if (before===after) return;
    if (!clean(after)) throw new Error();
    rows.push({label,value:display(before)+" → "+display(after)});
  };
  const property:Prisma.PropertyTransactionUpdateManyMutationInput={updatedAt:new Date()};
  let savePerson:(()=>Promise<void>)|undefined;
  if (change.operation==="earlierProperty") {
    if (change.address!==undefined) {
      const address=normaliseAddressString(change.address);
      changed("Address",row.propertyAddress,address);
      property.propertyAddress=address;
    }
    if (change.pricePounds!==undefined) {
      const pence=money(change.pricePounds);
      if (pence!=null && (pence>2147483647 || pence<=0)) throw new Error();
      changed("Price",data.pricePounds?"£"+data.pricePounds:null,pence==null?null:"£"+(pence/100).toFixed(2));
      property.purchasePrice=pence;
    }
    if (change.tenure!==undefined) {
      changed("Tenure",data.tenure,change.tenure);
      property.tenure=change.tenure==="Freehold"?"freehold":change.tenure==="Leasehold"?"leasehold":null;
    }
    if (change.funding!==undefined) {
      changed("Funding",data.funding,change.funding);
      property.purchaseType=change.funding==="Mortgage"?"mortgage":change.funding==="Cash"?"cash_buyer":
        change.funding==="Cash from a sale"?"cash_from_proceeds":null;
    }
  } else {
    if (!plain) throw new Error();
    const c=change.contactRef?row.contacts.find(r=>r.id===change.contactRef):null;
    const roleType=change.side==="buyer"?"purchaser":"vendor";
    if (change.contactRef && (!c || c.roleType!==roleType)) throw new Error();
    if (!c && row.contacts.filter(r=>r.roleType===roleType).length>=4) throw new Error();
    const name=change.name??c?.name;
    const email=change.email===undefined?c?.email??null:change.email||null;
    const phone=change.phone===undefined?c?.phone??null:change.phone||null;
    const companyName=change.companyName===undefined?c?.companyName??null:change.companyName||null;
    if (!name || !clean(name) || (phone && (!/^\+?[\s()\d.-]+$/.test(phone) ||
        !/^\d{7,15}$/.test(phoneToCanonicalDigits(phone)??""))) ||
        findContactConflict({name,phone,email},row.contacts.filter(r=>r.id!==c?.id))) throw new Error();
    changed("Name",c?.name??null,name);
    changed("Company",c?.companyName??null,companyName);
    changed("Phone",c?.phone??null,phone);
    changed("Email",c?.email??null,email);
    if (rows.length===3) throw new Error();
    rows.splice(3,0,{label:change.side==="buyer"?"Buyer":"Seller",value:c?.name??"New contact"});
    savePerson=async()=>{
      const fields={name,email,phone,companyName,isBusiness:!!companyName};
      if (!c) {
        await db.contact.create({data:{...fields,propertyTransactionId:row.id,roleType,
          buyerRoundId:roleType==="purchaser"?row.activeBuyerRoundId:null}});
      } else {
        const result=await db.contact.updateMany({where:{id:c.id,propertyTransactionId:row.id,roleType,updatedAt:c.updatedAt},data:fields});
        if (result.count!==1) throw new Error();
      }
    };
  }
  if (rows.length===3) throw new Error();
  rows.push({label:"Private draft",value:"Saved for you to reopen in New sale. No live sale, invitation, message or charge."});
  return {...base,heading:"Update an earlier sale draft",apply:async()=>{
    const result=await db.propertyTransaction.updateMany({where:{...where,updatedAt:row.updatedAt},data:property});
    if (result.count!==1) throw new Error();
    await savePerson?.();
    const after=await inspect(db,author,ref);
    return {paths,draft:{draftRef:ref,version:after.data.version,source:"earlier"}};
  }};
}

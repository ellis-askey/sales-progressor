"use server";

import {requireSession} from "@/lib/session";
import {prisma} from "@/lib/prisma";
import {getAccessScope,scopeTransactionWhere} from "@/lib/security/access-scope";
import {applyCreateChainV2,applySelfLinkOwnSale} from "@/lib/services/chains";
import {resolveOwnOnwardFileId} from "@/lib/services/onward";
import {tieOwnFilePeople} from "@/lib/services/portal-twin";
import {normaliseAddressString} from "@/lib/utils/address";
import {isInternalStaff} from "@/lib/chain/permissions";
import type {StubFormData} from "@/components/chain/AddNodeDrawer";

// On a file without a chain, commit the first neighbour and origin together.
// Cancelling the form or rejecting a merge must never leave an empty chain.
export async function startHubChain(id:string,direction:"above"|"below",data:StubFormData){
  const session=await requireSession();
  const {role,id:userId}=session.user;
  const internal=isInternalStaff(role);
  if ((!internal && role!=="director" && role!=="negotiator") || !["above","below"].includes(direction))
    return "You can’t add a sale here.";
  const scope=getAccessScope(session);
  const visible=scopeTransactionWhere(scope);
  const other=data.linkTransactionId;
  if (other===id) return "Choose a different property.";
  if (!other && (data.stubPropertyAddress.trim().length<3 || data.stubAgencyName.trim().length<2))
    return "Enter the address and agency name.";
  const changed="The chain has changed. Close this drawer and review the file.";
  const blocked="These sales can’t be joined here. Choose a different file or review both chains.";
  try {
    await prisma.$transaction(async tx=>{
      const origin=await tx.propertyTransaction.findFirst({
        where:{AND:[visible,{id,status:"active",exchangedAt:null,chainLinkId:null,serviceType:internal?"outsourced":"self_managed"}]},
        select:{agencyId:true,chainSetupPending:true,clientMoveInfos:{select:{side:true,buyingOnward:true,sellingRelated:true,fundsSource:true}},purchaseType:true},
      });
      if(!origin) throw new Error(changed);
      const onward=origin.clientMoveInfos.some(m=>m.side==="vendor" && m.buyingOnward);
      const related=origin.purchaseType==="cash_from_proceeds" || origin.clientMoveInfos.some(m=>m.side==="purchaser" && (m.sellingRelated || m.fundsSource==="sale"));
      if(!(direction==="above"?onward:related))throw new Error(changed);
      if(other && !await tx.propertyTransaction.findFirst({where:{AND:[visible,{id:other,status:{in:["active","on_hold"]}}]},select:{id:true}}))
        throw new Error(blocked);
      const chainId=await applyCreateChainV2(tx,{transactionId:id,agencyId:origin.agencyId,userId,
        stubs:other?[]:[{direction,stubPropertyAddress:normaliseAddressString(data.stubPropertyAddress.trim()),
          stubAgencyName:data.stubAgencyName.trim(),stubAgentName:data.stubAgentName.trim()||null,
          stubAgentEmail:data.stubAgentEmail.trim().toLowerCase()||null,stubAgentPhone:data.stubAgentPhone.trim()||null,stubNotes:data.stubNotes.trim()||null}]});
      if(other){
        const result=await applySelfLinkOwnSale(tx,{chainId,userId,transactionId:other,context:{kind:"spine",direction},scope});
        if(!result.ok) throw new Error(blocked);
      }
      if(origin.chainSetupPending && !(onward && related))
        await tx.propertyTransaction.update({where:{id},data:{chainSetupPending:false}});
    },{isolationLevel:"Serializable",timeout:15000});
  } catch(error){
    return error instanceof Error && [changed,blocked].includes(error.message)?error.message:"Couldn’t add the sale. Check the chain and try again.";
  }
  if(other) for(const kind of ["onward_purchase","related_sale"] as const){
    try{
      const neighbour=await resolveOwnOnwardFileId(other,kind);
      if(neighbour)await tieOwnFilePeople(other,neighbour);
    }catch(error){console.error("Unable to match contacts after linking a sale",error)}
  }
  return null;
}

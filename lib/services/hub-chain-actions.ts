import "server-only";
import type {Session} from "next-auth";
import {prisma} from "@/lib/prisma";
import {getAccessScope,scopeTransactionWhere} from "@/lib/security/access-scope";
import {canSeeChains} from "@/lib/chain/chains-access";
import {agencyUserHasSelfManagedFiles} from "@/lib/agent/self-managed-nav";
import {getSignedUrlMap} from "@/lib/supabase-storage";
import {getAvatarPublicUrl} from "@/lib/supabase-storage";
import {setupDecision,chainWork,dueCheck,type DueCheck,type ChainAction,type Position} from "@/lib/hub-chain-actions";
import {buildTxWhere} from "./hub";
import type {AgentVisibility} from "./agent";
import {listCheckInsForScope,listNoChainSalesForScope} from "./chains";
import {listExchangePushForScope} from "./exchange-push";

export async function readChainActions(session:Session,vis:AgentVisibility){
  const user=session.user;
  const enabled=canSeeChains(user.role,user.email,await agencyUserHasSelfManagedFiles(user.role,user.id,user.agencyId));
  if(!enabled)return null;
  const scope=getAccessScope(session);
  const owner=scope.kind==="agency"&&!vis.seeAll?user.id:undefined;
  const [files,setupQueue]=await Promise.all([prisma.propertyTransaction.findMany({
    where:{AND:[scopeTransactionWhere(scope),buildTxWhere(vis),{
      status:"active",exchangedAt:null,serviceType:vis.internalMode?"outsourced":"self_managed",
    }]},
    select:{id:true,propertyAddress:true,photoStoragePath:true,expectedExchangeDate:true,
      clientFirstTimeBuyer:true,purchaseType:true,noChainNeededAt:true,chainSetupPending:true,
      clientMoveInfos:{select:{side:true,sellingRelated:true,fundsSource:true,buyingOnward:true}},
      chainLink:{select:{id:true,chainId:true,branchKey:true,position:true,forkFromLinkId:true}}},
  }),listNoChainSalesForScope(scope,owner)]);
  const setupByFile=new Map(setupQueue.map(sale=>[sale.transactionId,sale]));
  const ids=[...new Set(files.flatMap(f=>f.chainLink?[f.chainLink.chainId]:[]))];
  const [links,checks,pushes,viewer]=ids.length?await Promise.all([
    prisma.chainLink.findMany({where:{chainId:{in:ids}},select:{id:true,chainId:true,position:true,branchKey:true,
      forkFromLinkId:true,createdAt:true,lastAgentChasedAt:true,exchangeReadyConfirmedAt:true}}),
    listCheckInsForScope(scope,owner),
    listExchangePushForScope(scope,{id:user.id,name:user.name??null},owner),
    prisma.user.findUnique({where:{id:user.id},select:{image:true}}).catch(()=>null),
  ]):[[],[],[],null] as const;
  const now=Date.now();
  const actions:ChainAction[]=[];
  const byId=new Map(links.map(link=>[link.id,link] as const));
  const neighbours=new Map(checks.map(row=>[row.linkId,row] as const));
  const exchanges=new Map(pushes.map(row=>[row.transactionId,row] as const));
  const known=new Map(files.flatMap(f=>f.chainLink?[[f.chainLink.id,f.propertyAddress] as const]:[]));
  const positions=new Map(links.map(l=>[[l.chainId,l.branchKey,l.position].join("/"),l.id] as const));
  const forks=new Map(links.flatMap(l=>l.forkFromLinkId?[[l.forkFromLinkId,l.id] as const]:[]));
  function describe(id?:string):Position|undefined {
    if(!id)return;
    const row=neighbours.get(id);
    return {name:(row?.address || known.get(id) || "Linked property").split(",")[0],state:"linked",photo:row?.photoUrl};
  }
  const stale=new Map<string,DueCheck[]>();
  for(const row of checks){
    const l=byId.get(row.linkId);
    if(!l || !row.ourTransactionId)continue;
    const due=dueCheck(row,l,now);
    if(!due)continue;
    const list=stale.get(row.ourTransactionId)??[];
    list.push(due);
    stale.set(row.ourTransactionId,list);
  }
  for(const f of files){
    const l=f.chainLink;
    const buyer=f.clientMoveInfos.find(m=>m.side==="purchaser");
    const seller=f.clientMoveInfos.find(m=>m.side==="vendor");
    const above=l && (positions.get([l.chainId,l.branchKey,l.position-1].join("/")) ?? forks.get(l.id));
    const below=l && (positions.get([l.chainId,l.branchKey,l.position+1].join("/")) ?? l.forkFromLinkId);
    const setup=setupDecision({first:f.clientFirstTimeBuyer,purchase:f.purchaseType,selling:buyer?.sellingRelated??null,
      saleFunds:buyer?.fundsSource==="sale",onward:seller?.buyingOnward??null,
      above:describe(above??undefined),below:describe(below??undefined),linked:!!l,
      pending:f.chainSetupPending,confirmed:!!f.noChainNeededAt && !l});
    const [title,...rest]=f.propertyAddress.split(",");
    const action=chainWork({
      file:{transactionId:f.id,title,place:rest.join(",").trim(),photo:setupByFile.get(f.id)?.photoUrl??null,linked:!!l},
      setup,queueSale:setupByFile.get(f.id),exchange:exchanges.get(f.id),checks:stale.get(f.id),
      expected:f.expectedExchangeDate,now,
    });
    if(action)actions.push(action);
  }
  const paths=new Map(files.map(f=>[f.id,f.photoStoragePath]));
  const signed=await getSignedUrlMap(actions.flatMap(a=>!a.photo && paths.get(a.transactionId)?[paths.get(a.transactionId)!]:[])).catch(()=>new Map<string,string>());
  for(const a of actions)a.photo??=signed.get(paths.get(a.transactionId)??"")??null;
  return {first:files.length===0,viewerImage:getAvatarPublicUrl(viewer?.image),rows:actions.sort((a,b)=>a.priority-b.priority || a.title.localeCompare(b.title,"en",{numeric:true}))};
}

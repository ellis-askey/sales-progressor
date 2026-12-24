import "server-only";
import type {Session} from "next-auth";
import {prisma} from "@/lib/prisma";
import {getAccessScope,scopeTransactionWhere} from "@/lib/security/access-scope";
import {canSeeChains} from "@/lib/chain/chains-access";
import {agencyUserHasSelfManagedFiles} from "@/lib/agent/self-managed-nav";
import {getSignedUrlMap} from "@/lib/supabase-storage";
import {CHECK_IN_STEPS} from "@/lib/chain/check-in-steps";
import {setupDecision,checkAge,type ChainAction,type Position} from "@/lib/hub-chain-actions";
import {buildTxWhere} from "./hub";
import type {AgentVisibility} from "./agent";
import {listCheckInsForScope} from "./chains";
import {listExchangePushForScope} from "./exchange-push";

export async function readChainActions(session:Session,vis:AgentVisibility){
  const user=session.user;
  const enabled=canSeeChains(user.role,user.email,await agencyUserHasSelfManagedFiles(user.role,user.id,user.agencyId));
  if(!enabled)return null;
  const scope=getAccessScope(session);
  const owner=scope.kind==="agency"&&!vis.seeAll?user.id:undefined;
  const files=await prisma.propertyTransaction.findMany({
    where:{AND:[scopeTransactionWhere(scope),buildTxWhere(vis),{
      status:"active",exchangedAt:null,serviceType:vis.internalMode?"outsourced":"self_managed",
    }]},
    select:{id:true,propertyAddress:true,photoStoragePath:true,expectedExchangeDate:true,
      clientFirstTimeBuyer:true,purchaseType:true,noChainNeededAt:true,chainSetupPending:true,
      clientMoveInfos:{select:{side:true,sellingRelated:true,fundsSource:true,buyingOnward:true}},
      chainLink:{select:{id:true,chainId:true,branchKey:true,position:true,forkFromLinkId:true}}},
  });
  const ids=[...new Set(files.flatMap(f=>f.chainLink?[f.chainLink.chainId]:[]))];
  const [links,checks,pushes]=ids.length?await Promise.all([
    prisma.chainLink.findMany({where:{chainId:{in:ids}},select:{id:true,chainId:true,position:true,branchKey:true,
      forkFromLinkId:true,createdAt:true,lastAgentChasedAt:true,exchangeReadyConfirmedAt:true}}),
    listCheckInsForScope(scope,owner),
    listExchangePushForScope(scope,{id:user.id,name:user.name??null},owner),
  ]):[[],[],[]] as const;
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
  const stale=new Map<string,{row:typeof checks[number];age:number}[]>();
  for(const row of checks){
    const l=byId.get(row.linkId);
    if(!l || !row.ourTransactionId || l.exchangeReadyConfirmedAt || row.steps.length>=CHECK_IN_STEPS.length)continue;
    const age=checkAge(l.createdAt,row.lastUpdateAt,l.lastAgentChasedAt,now);
    if(age===null)continue;
    const list=stale.get(row.ourTransactionId)??[];
    list.push({row,age});stale.set(row.ourTransactionId,list);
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
    const base={transactionId:f.id,title,place:rest.join(",").trim(),photo:null,
      buyer:setup.buyer,seller:setup.seller,directions:[],linked:!!l};
    const exchange=exchanges.get(f.id);
    const due=stale.get(f.id)?.sort((a,b)=>b.age-a.age);
    const imminent=exchange && (exchange.allReady || (f.expectedExchangeDate && f.expectedExchangeDate.getTime()<=now+3*86400000));
    if(exchange && exchange.total>1 && (imminent || !setup.needed)){
      const missing=exchange.push.rows.filter(r=>!r.ready);
      actions.push({...base,id:"exchange-"+f.id,category:"Exchange",exchange,priority:imminent?0:3,
        headline:exchange.readyCount+" of "+exchange.total+" properties ready",
        detail:exchange.allReady?"The whole chain is ready. Agree an exchange date with the chain.":
          missing.length===1?missing[0].address+" still needs to confirm readiness.":"Review the remaining links before agreeing exchange."});
    }else if(setup.needed || (l && !above && !below)){
      actions.push({...base,...setup,id:"setup-"+f.id,category:"Setup",pending:f.chainSetupPending});
    }else if(due?.length){
      const {row,age}=due[0];
      actions.push({...base,id:"check-"+f.id,category:"Check-in",checks:due.map(d=>d.row),priority:age>=14?3:4,
        headline:row.lastUpdateAt?age+" days since the last update":"No update in "+age+" days",
        detail:row.address+" — "+(row.lastUpdateBody || "Check progress with the agent.")});
    }
  }
  const paths=new Map(files.map(f=>[f.id,f.photoStoragePath]));
  const signed=await getSignedUrlMap(actions.flatMap(a=>paths.get(a.transactionId)?[paths.get(a.transactionId)!]:[])).catch(()=>new Map<string,string>());
  for(const a of actions)a.photo=signed.get(paths.get(a.transactionId)??"")??null;
  return {first:files.length===0,rows:actions.sort((a,b)=>a.priority-b.priority || a.title.localeCompare(b.title,"en",{numeric:true}))};
}

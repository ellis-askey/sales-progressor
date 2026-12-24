/** @jest-environment node */
import {readChainActions} from "@/lib/services/hub-chain-actions";
import {listNoChainSalesForScope,listCheckInsForScope} from "@/lib/services/chains";
import {listExchangePushForScope} from "@/lib/services/exchange-push";
import {prisma} from "@/lib/prisma";
import {canSeeChains} from "@/lib/chain/chains-access";
jest.mock("server-only",()=>({}));
jest.mock("@/lib/chain/chains-access",()=>({canSeeChains:jest.fn(()=>true)}));
jest.mock("@/lib/agent/self-managed-nav",()=>({agencyUserHasSelfManagedFiles:async()=>true}));
jest.mock("@/lib/security/access-scope",()=>({getAccessScope:()=>({kind:"agency",agencyId:"office"}),scopeTransactionWhere:()=>({agencyId:"office"})}));
jest.mock("@/lib/services/hub",()=>({buildTxWhere:()=>({agentUserId:"me"})}));
jest.mock("@/lib/supabase-storage",()=>({getAvatarPublicUrl:()=>null,getSignedUrlMap:async()=>new Map()}));
jest.mock("@/lib/prisma",()=>({prisma:{
  propertyTransaction:{findMany:jest.fn()},chainLink:{findMany:jest.fn()},user:{findUnique:async()=>null}
}}));
jest.mock("@/lib/services/chains",()=>({listNoChainSalesForScope:jest.fn(),listCheckInsForScope:jest.fn()}));
jest.mock("@/lib/services/exchange-push",()=>({listExchangePushForScope:jest.fn(async()=>[])}));
const read=()=>readChainActions({user:{role:"negotiator",id:"me",agencyId:"office"}} as never,{seeAll:false} as never);
const home={id:"home",propertyAddress:"12 Oak Lane, London",clientMoveInfos:[],chainSetupPending:false,chainLink:null};
const own={chainId:"chain",branchKey:"",position:1,id:"own"};
beforeEach(()=>{
  jest.clearAllMocks();
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([home]);
  (prisma.chainLink.findMany as jest.Mock).mockResolvedValue([own]);
  (listNoChainSalesForScope as jest.Mock).mockResolvedValue([]);
  (listCheckInsForScope as jest.Mock).mockResolvedValue([]);
});
test("a viewer without Chains access never queries chain actions",async()=>{
  (canSeeChains as jest.Mock).mockReturnValueOnce(false);
  expect(await read()).toBeNull();
  expect(prisma.propertyTransaction.findMany).not.toHaveBeenCalled();
});
test("the Chains queue controls whether an unknown file is actionable",async()=>{
  expect((await read())?.rows).toEqual([]);
  (listNoChainSalesForScope as jest.Mock).mockResolvedValue([{transactionId:home.id,canConfirmNoChain:true}]);
  expect((await read())?.rows[0]).toMatchObject({category:"Setup",canConfirm:true});
  expect(listNoChainSalesForScope).toHaveBeenCalledWith({kind:"agency",agencyId:"office"},"me");
});
test("scope is shared across the queues and a single link cannot stick",async()=>{
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([{...home,chainLink:own}]);
  expect((await read())?.rows).toHaveLength(0);
  expect(listExchangePushForScope).toHaveBeenCalledWith({kind:"agency",agencyId:"office"},expect.objectContaining({id:"me"}),"me");
  expect(listCheckInsForScope).toHaveBeenCalledWith({kind:"agency",agencyId:"office"},"me");
});
test("a fork already linked above the sale prevents a duplicate add",async()=>{
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([{...home,chainLink:own,
    clientMoveInfos:[{side:"vendor",buyingOnward:true},{side:"purchaser",sellingRelated:true}]}]);
  (prisma.chainLink.findMany as jest.Mock).mockResolvedValue([own,{...own,branchKey:"fork",id:"second",forkFromLinkId:"own"}]);
  expect((await read())?.rows[0]).toMatchObject({seller:{state:"linked"},directions:["below"]});
});

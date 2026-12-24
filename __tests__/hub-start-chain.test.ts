/** @jest-environment node */
jest.mock("@/lib/session",()=>({requireSession:async()=>({user:{id:"viewer",role:"director"}})}));
jest.mock("@/lib/prisma",()=>({prisma:{$transaction:jest.fn()}}));
jest.mock("@/lib/security/access-scope",()=>({getAccessScope:()=>({kind:"agency"}),scopeTransactionWhere:()=>({agencyId:"agency"})}));
jest.mock("@/lib/services/chains",()=>({applyCreateChainV2:jest.fn(async()=>"new-chain"),applySelfLinkOwnSale:jest.fn()}));
jest.mock("@/lib/services/onward",()=>({resolveOwnOnwardFileId:jest.fn()}));
jest.mock("@/lib/services/portal-twin",()=>({tieOwnFilePeople:jest.fn()}));
import {prisma} from "@/lib/prisma";
import {startHubChain} from "@/app/actions/start-hub-chain";
import {applyCreateChainV2,applySelfLinkOwnSale} from "@/lib/services/chains";

const data={stubPropertyAddress:"7 Green Road",stubAgencyName:"Example Estates",stubAgentName:"",stubAgentPhone:"",stubAgentEmail:"",stubNotes:""};
const origin={agencyId:"agency",chainSetupPending:true,clientMoveInfos:[{side:"vendor",buyingOnward:true}]};
const tx={propertyTransaction:{findFirst:jest.fn(),update:jest.fn()}};
beforeEach(()=>{
  jest.clearAllMocks();
  (prisma.$transaction as jest.Mock).mockImplementation(async run=>run(tx));
});
test("empty, self and inaccessible choices never create a chain",async()=>{
  expect(await startHubChain("a","above",{...data,stubAgencyName:""})).toBeTruthy();
  expect(await startHubChain("a","above",{...data,linkTransactionId:"a"})).toBeTruthy();
  tx.propertyTransaction.findFirst.mockResolvedValueOnce(origin).mockResolvedValueOnce(null);
  expect(await startHubChain("a","above",{...data,linkTransactionId:"b"})).toBeTruthy();
  expect(applyCreateChainV2).not.toHaveBeenCalled();
});
test("a changed direction is rejected before saving",async()=>{
  tx.propertyTransaction.findFirst.mockResolvedValueOnce(origin);
  expect(await startHubChain("a","below",data)).toMatch(/changed/);
  expect(applyCreateChainV2).not.toHaveBeenCalled();
});
test("the first typed sale and its origin share the same transaction",async()=>{
  tx.propertyTransaction.findFirst.mockResolvedValueOnce(origin);
  expect(await startHubChain("a","above",data)).toBeNull();
  expect(applyCreateChainV2).toHaveBeenCalledWith(tx,expect.objectContaining({transactionId:"a",stubs:[expect.objectContaining({direction:"above",stubPropertyAddress:data.stubPropertyAddress})]}));
  expect(tx.propertyTransaction.update).toHaveBeenCalledTimes(1);
});
test("a blocked merge rejects the transaction and never clears setup",async()=>{
  tx.propertyTransaction.findFirst.mockResolvedValueOnce(origin).mockResolvedValueOnce({id:"b"});
  (applySelfLinkOwnSale as jest.Mock).mockResolvedValueOnce({ok:false,reason:"chain_shared"});
  expect(await startHubChain("a","above",{...data,linkTransactionId:"b"})).toMatch(/joined/);
  await expect((prisma.$transaction as jest.Mock).mock.results[0].value).rejects.toThrow(/joined/);
  expect(tx.propertyTransaction.update).not.toHaveBeenCalled();
});
test("linking one side keeps the other pending",async()=>{
  tx.propertyTransaction.findFirst.mockResolvedValueOnce({...origin,purchaseType:"cash_from_proceeds"}).mockResolvedValueOnce({id:"b"});
  (applySelfLinkOwnSale as jest.Mock).mockResolvedValueOnce({ok:true});
  expect(await startHubChain("a","below",{...data,linkTransactionId:"b"})).toBeNull();
  expect(applySelfLinkOwnSale).toHaveBeenCalledWith(tx,expect.objectContaining({chainId:"new-chain",transactionId:"b",context:{kind:"spine",direction:"below"}}));
  expect(tx.propertyTransaction.update).not.toHaveBeenCalled();
});

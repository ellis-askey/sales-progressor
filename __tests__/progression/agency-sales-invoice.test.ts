/** @jest-environment node */
const mockOwner=jest.fn();
const mockBuild=jest.fn();
const mockSend=jest.fn();
const mockDirector=jest.fn();
const mockLedger=jest.fn();
jest.mock("@/lib/session",()=>({requireSession:async()=>({})}));
jest.mock("@/lib/progression/flags",()=>({progressionBusinessesEnabled:()=>true}));
jest.mock("@/lib/services/progression-clients",()=>({assertOwnerOfClient:(...args:unknown[])=>mockOwner(...args)}));
jest.mock("@/lib/progression/business-client-invoice",()=>({buildBusinessClientInvoice:(...args:unknown[])=>mockBuild(...args)}));
jest.mock("@/lib/progression/client-invoice-send",()=>({periodKeyFor:()=>"2026-12"}));
jest.mock("@/app/actions/progression-clients",()=>({sendClientInvoiceAction:(id:string)=>mockSend(id)}));
jest.mock("@/lib/prisma",()=>({prisma:{user:{findFirst:()=>mockDirector()},clientInvoice:{findUnique:()=>mockLedger()}}}));
import {checkAgencyInvoice,sendAgencySalesInvoice} from "@/app/actions/agency-sales-invoice";

const expected={state:"ready" as const,period:"December 2026",key:"2026-12",recipient:"director@example.test",count:1,amount:35000,issued:false};
beforeEach(()=>{
  jest.clearAllMocks();
  mockOwner.mockResolvedValue({businessId:"owner"});
  mockBuild.mockResolvedValue({ok:true,input:{lines:[{}],periodLabel:expected.period,totalPence:expected.amount}});
  mockLedger.mockResolvedValue(null);
  mockDirector.mockResolvedValue({email:expected.recipient});
  mockSend.mockResolvedValue({ok:true});
});
test("does not inspect invoices outside the owner's portfolio",async()=>{
  mockOwner.mockResolvedValue(null);
  expect(await checkAgencyInvoice("other")).toEqual({state:"empty"});
  expect(mockBuild).not.toHaveBeenCalled();
});
test("keeps a real zero distinct from a month without lines",async()=>{
  mockBuild.mockResolvedValueOnce({ok:true,input:{lines:[]}}).mockResolvedValueOnce({ok:true,input:{lines:[{}],totalPence:0}});
  expect(await checkAgencyInvoice("a")).toEqual({state:"empty"});
  expect(await checkAgencyInvoice("a")).toMatchObject({state:"ready",amount:0});
});
test.each(["needs_price","needs_completion_date"])("blocks incomplete lines for %s",async reason=>{
  mockBuild.mockResolvedValue({ok:false,reason,addresses:["1 Lane"]});
  expect(await checkAgencyInvoice("a")).toMatchObject({state:"blocked"});
});
test("rechecks recipient, period, amount and issued ledger before delivery",async()=>{
  mockDirector.mockResolvedValueOnce(null);
  expect(await checkAgencyInvoice("a")).toMatchObject({state:"ready",recipient:null});
  for(const changed of [{recipient:"other@example.test"},{amount:100},{key:"2026-11"}]){
    expect(await sendAgencySalesInvoice("a",{...expected,...changed})).toMatchObject({ok:false});
  }
  mockLedger.mockResolvedValue({id:"issued"});
  expect(await sendAgencySalesInvoice("a",expected)).toMatchObject({ok:false});
  expect(mockSend).not.toHaveBeenCalled();
});
test("simultaneous confirmations only invoke the existing sender once",async()=>{
  await Promise.all([sendAgencySalesInvoice("a",expected),sendAgencySalesInvoice("a",expected)]);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockBuild).toHaveBeenCalledWith("owner","a",expect.any(Date));
});

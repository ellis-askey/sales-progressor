/** @jest-environment node */
import { checkClientBill, finishInvoiceIssue, invoiceIssuePlan } from "@/lib/services/mcp-invoice-issue";
import { sendClientInvoice } from "@/lib/progression/client-invoice-send";

jest.mock("@/lib/prisma", () => ({prisma:{ $transaction: (fn: (db: unknown)=>unknown) => fn(mockDb) }}));
jest.mock("@/lib/services/mcp-controls", () => ({isMcpDeliveryLive: () => mockLive}));
jest.mock("@/lib/progression/flags", () => ({progressionBusinessesEnabled: () => true}));
jest.mock("@/lib/agent/experimental-appearance", () => ({
  resolveAuthorizedUserIds: () => new Set(["owner"]), EXPERIMENTAL_APPEARANCE_PREF_KEY:"appearance",
}));
jest.mock("@/lib/email", () => ({
  isSuppressed: (x?:{suppressedBucket?:string}) => !!x?.suppressedBucket, isNonDeliverableRecipient: () => false,
}));
jest.mock("@/lib/email/agent-log", () => ({sendAgentEmail: (msg:unknown)=>mockSend(msg)}));
jest.mock("@/lib/supabase-storage", () => ({getAgencyLogoUrl:()=>null}));
jest.mock("@/lib/progression/business-client-invoice", () => ({
  periodKeyFor: () => "2026-12", buildBusinessClientInvoice: () => mockBuild(),
}));
jest.mock("@/lib/progression/business-invoice-pdf", () => ({renderBusinessInvoicePdf: () => mockPdf()}));

const mockSend = jest.fn(), mockBuild = jest.fn(), mockPdf = jest.fn(), mockSave = jest.fn();
const mockDb = {
  $queryRaw:jest.fn(),
  user:{findFirst:jest.fn(),findMany:jest.fn(),findUniqueOrThrow:jest.fn()},
  progressionBusiness:{findUnique:jest.fn()}, progressionBusinessClient:{findFirstOrThrow:jest.fn()},
  clientInvoice:{findUnique:jest.fn(),upsert:mockSave}, emailBucketToggle:{findUnique:jest.fn()},
};
let mockLive = true;
const db = mockDb as unknown as Parameters<typeof checkClientBill>[0];
const user = {id:"owner",role:"sales_progressor",agencyId:null,progressionBusinessId:"business",progressionBusinessRole:"owner"};
const director = {id:"d", name:"Example Director",email:"director@fiction.example",createdAt:new Date("2005-01-01")};
const input = {lines:[{date:"7 Dec",description:"32 Test Avenue",amountPence:30000}],issuerName:"Progression Ltd",
  agencyName:"Example",totalPence:30000,subtotalPence:30000,vatPence:0,periodLabel:"December 2026",invoiceLabel:"DEC-2026",
  design:{paymentTermsDays:14,bankName:"private example"}};
const draft = {ok:true,input,logoPath:null};
const saved = {live:true,businessId:"business"};
const mockReload = jest.fn();

beforeEach(()=>{
  jest.resetAllMocks();
  mockLive = true;
  mockDb.$queryRaw.mockResolvedValue([{acquired:true}]);
  mockDb.progressionBusiness.findUnique.mockResolvedValue({name:input.issuerName,isTsp:false,senderVerified:false});
  mockDb.progressionBusinessClient.findFirstOrThrow.mockResolvedValue({id:"link",agency:{name:"Example"}});
  mockDb.user.findMany.mockResolvedValue([director]);
  mockDb.user.findFirst.mockResolvedValue(director);
  mockDb.user.findUniqueOrThrow.mockResolvedValue({agentPreferences:{}});
  mockDb.clientInvoice.findUnique.mockResolvedValue(null);
  mockBuild.mockResolvedValue(draft);
  mockPdf.mockResolvedValue(Buffer.from("test-only"));
  mockSave.mockResolvedValue({id:"ledger"});
  mockSend.mockResolvedValue({accepted:true});
  mockReload.mockResolvedValue(user);
});

async function prepare() {
  const {invoice} = await checkClientBill(db,user,"agency");
  if (!("version" in invoice)) throw new Error("Missing offer");
  const change = {operation:"sendClientInvoice" as const,clientAgencyId:"agency",delivery:invoice.delivery,version:invoice.version};
  const plan = await invoiceIssuePlan(db,user,change);
  expect(JSON.stringify([plan,invoice])).not.toContain("private example");
  expect(plan.rows.some(r=>r.value.includes(director.email))).toBe(true);
  return () => finishInvoiceIssue(change,user.id,saved,mockReload);
}

test("lock, render, fresh approval check and provider acknowledgement precede one ledger write",async()=>{
  const send = await prepare();
  expect(await send()).toBe("provider_accepted");
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({to:director.email,agencyId:"agency",
    subject:"Invoice DEC-2026 from Progression Ltd — £300.00",replyTo:"updates@thesalesprogressor.co.uk",
    attachments:[expect.objectContaining({filename:"invoice-december-2026.pdf",type:"application/pdf"})]}));
  expect(mockSave).toHaveBeenCalledTimes(1);
  const sequence = [mockDb.$queryRaw,mockPdf,mockReload,mockSend,mockSave].map(m=>m.mock.invocationCallOrder[0]);
  expect(sequence).toEqual([...sequence].sort((a,b)=>a-b));
});

test.each(["suppressed","no response","provider error"])("%s does not record an issue or retry",async reason=>{
  if (reason==="provider error") mockSend.mockRejectedValue(new Error("simulated"));
  else mockSend.mockResolvedValue(reason==="suppressed"?{suppressedBucket:"external_progression"}:undefined);
  const send = await prepare();
  expect(await send()).toBe("unconfirmed");
  expect(mockSave).not.toHaveBeenCalled();
  expect(mockSend).toHaveBeenCalledTimes(1);
});

test.each(["changed document","changed recipient","grant lost","held","locked","issued"])("%s blocks dispatch",async reason=>{
  const send = await prepare();
  if (reason==="changed document") mockBuild.mockResolvedValueOnce({...draft,input:{...input,design:{...input.design,bankName:"different"}}});
  if (reason==="changed recipient") mockDb.user.findFirst.mockResolvedValueOnce({email:"different@fiction.example"});
  if (reason==="grant lost") mockReload.mockResolvedValueOnce({...user,progressionBusinessId:"elsewhere"});
  if (reason==="held") mockLive=false;
  if (reason==="locked") mockDb.$queryRaw.mockResolvedValueOnce([{acquired:false}]);
  if (reason==="issued") mockBuild.mockResolvedValue({...draft,issuedStatus:"sent"});
  expect(await send()).toBe("blocked");
  expect(mockSend).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
});

test("an accepted message followed by a ledger failure is uncertain and never retried",async()=>{
  mockSave.mockRejectedValue(new Error("ledger unavailable"));
  const send = await prepare();
  await expect(send()).rejects.toThrow("ledger unavailable");
  expect(mockSend).toHaveBeenCalledTimes(1);
});

test("issued copies require their own offer and follow the owner's active interface",async()=>{
  mockDb.clientInvoice.findUnique.mockResolvedValue({id:"row",status:"sent",recipientEmail:director.email});
  mockBuild.mockResolvedValue({...draft,issuedStatus:"sent"});
  const copy = await prepare();
  expect((await checkClientBill(db,user,"agency")).clientTab).toBe("sales");
  mockDb.user.findUniqueOrThrow.mockResolvedValue({agentPreferences:{appearance:true}});
  expect((await checkClientBill(db,user,"agency")).clientTab).toBe("fees");
  expect((await checkClientBill(db,user,"agency")).invoice).not.toHaveProperty("version");
  expect(await copy()).toBe("blocked");
  expect(mockSend).not.toHaveBeenCalled();
  mockDb.user.findUniqueOrThrow.mockResolvedValue({agentPreferences:{appearance:false}});
  expect(await (await prepare())()).toBe("provider_accepted");
  expect(mockSend).toHaveBeenCalledTimes(1);
});

test("native issue still uses the established invoice path without a connector guard",async()=>{
  expect(await sendClientInvoice("business","agency","owner",new Date(),"unissued")).toMatchObject({ok:true,totalPence:30000});
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockReload).not.toHaveBeenCalled();
});

/** @jest-environment node */
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { POST, DELETE } from "@/app/api/agent/verified-emails/[id]/route";
import { confirmInboxCode, confirmInboxToken, startInboxVerification } from "@/lib/services/verified-emails";

jest.mock("@/lib/prisma",()=>({prisma:{userVerifiedEmail:{
  findUnique:jest.fn(),findFirst:jest.fn(),updateMany:jest.fn(),upsert:jest.fn(),
}}}));
jest.mock("@/lib/session",()=>({requireSession:async()=>({user:{id:"owner",name:"Agent"}})}));
jest.mock("@/lib/email",()=>({
  sendEmail:jest.fn(),isNonDeliverableRecipient:()=>false,isSuppressed:(r?:{suppressedBucket?:string})=>!!r?.suppressedBucket,
}));
jest.mock("@/lib/email/agent-log",()=>({sendAgentEmail:jest.fn()}));
jest.mock("@/lib/services/sendgrid",()=>({}));
jest.mock("@/lib/emails/email-verification",()=>({
  buildEmailVerification:({code,verifyUrl}:{code:string;verifyUrl:string})=>({subject:"Verify",text:code,html:verifyUrl}),
}));

const email="sender@example.invalid";
const own={id:"address",userId:"owner",email,status:"verified",verifiedDomain:{status:"verified"}};
const db=prisma.userVerifiedEmail as unknown as Record<"findUnique"|"findFirst"|"updateMany"|"upsert",jest.Mock>;
const route=(id="address")=>POST({} as never,{params:Promise.resolve({id})});
const remove=()=>DELETE({} as never,{params:Promise.resolve({id:"address"})});
const old=process.env;
beforeEach(()=>{
  jest.resetAllMocks();
  process.env={...old, EMAIL_SANDBOX_MODE:"false",DEV_EMAIL_REDIRECT:"",NEXTAUTH_SECRET:randomUUID()};
  db.findFirst.mockImplementation(async({where})=>where.userId===own.userId && where.id===own.id?own:null);
});
afterEach(()=>{process.env=old;});

it("uses the signed-in owner and row ID, with the same verified recipient and sender",async()=>{
  (sendEmail as jest.Mock).mockResolvedValue([{statusCode:202}]);
  expect(await (await route()).json()).toEqual({ok:true,delivery:"accepted"});
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({to:email,from:"Agent <"+email+">"}));
  expect(db.findFirst.mock.calls[0][0].where).toEqual({userId:"owner",id:"address"});
});

it("rejects another record, an email instead of an ID, lost domain status and unverified addresses",async()=>{
  for(const id of ["colleague",email]) expect((await route(id)).status).toBe(400);
  for(const status of ["pending_inbox_check","expired","legacy_single_sender","revoked"]){
    db.findFirst.mockResolvedValueOnce({...own,status});
    expect((await route()).status).toBe(400);
  }
  db.findFirst.mockResolvedValueOnce({...own,verifiedDomain:{status:"removed"}});
  expect((await route()).status).toBe(400);
  expect(sendEmail).not.toHaveBeenCalled();
});

it("reports holds, suppression, missing confirmation and provider errors without claiming success",async()=>{
  process.env.EMAIL_SANDBOX_MODE="true";
  expect(await (await route()).json()).toEqual({ok:false,delivery:"held"});
  expect(sendEmail).not.toHaveBeenCalled();
  process.env.EMAIL_SANDBOX_MODE="false";
  (sendEmail as jest.Mock).mockResolvedValueOnce({suppressedBucket:"held"}).mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("private detail"));
  for(const delivery of ["suppressed","unconfirmed","unconfirmed"])
    expect(await (await route()).json()).toEqual({ok:false,delivery});
});

it("recognises mailbox acceptance and refuses an incomplete or rejected response",async()=>{
  for (const sendRoute of ["outlook_new","mailbox_smtp"]) {
    (sendEmail as jest.Mock).mockResolvedValueOnce({sendRoute});
    expect(await (await route()).json()).toEqual({ok:true,delivery:"accepted"});
  }
  for (const result of [[],[{statusCode:400}],{}]) {
    (sendEmail as jest.Mock).mockResolvedValueOnce(result);
    expect(await (await route()).json()).toEqual({ok:false,delivery:"unconfirmed"});
  }
});

async function issue(){
  await startInboxVerification("owner",email,"domain","https://example.invalid");
  const {text,html}=(sendAgentEmail as jest.Mock).mock.calls[0][0];
  const pending={id:"address",...db.upsert.mock.calls[0][0].create};
  db.findUnique.mockResolvedValue(pending);
  return {pending,code:()=>confirmInboxCode("owner",email,text),
    link:()=>confirmInboxToken("owner",email,new URL(html).searchParams.get("token")!)};
}

it("clears both pending checks on removal and refuses historical revoked records even before expiry",async()=>{
  const {pending,code,link}=await issue();
  db.updateMany.mockResolvedValue({count:1});
  expect((await remove()).ok).toBe(true);
  expect(db.updateMany).toHaveBeenCalledWith({
    where:{userId:"owner",id:"address",status:{not:"revoked"}},
    data:{status:"revoked",verificationCodeHash:null,verificationToken:null,verificationExpiresAt:null},
  });
  db.findUnique.mockResolvedValue({...pending,status:"revoked"});
  expect(await code()).toHaveProperty("error");
  expect(await link()).toHaveProperty("error");
  expect(db.updateMany).toHaveBeenCalledTimes(1);
  db.updateMany.mockResolvedValue({count:0});
  expect((await remove()).ok).toBe(false);
});

it.each(["code","link"] as const)("finishes the right pending %s only if it is still current at the write",async method=>{
  const check=await issue();
  db.updateMany.mockResolvedValueOnce({count:1}).mockResolvedValueOnce({count:0});
  expect(await check[method]()).toEqual({ok:true});
  expect(await check[method]()).toHaveProperty("error");
  const {verificationToken,verificationCodeHash}=check.pending;
  for(const [args] of db.updateMany.mock.calls){
    expect(args.where).toEqual({userId:"owner",email,id:"address",status:"pending_inbox_check",
      verificationToken,verificationCodeHash,verificationExpiresAt:{gte:expect.any(Date)}});
  }
});

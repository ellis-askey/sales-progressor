/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { ownSetup, resetStylePlan, writingStatus } from "@/lib/services/mcp-account-setup";
import { GET } from "@/app/api/agent/onboarding-progress/route";
import { resetVoiceProfileAction } from "@/app/actions/chase-voice";
import { requireSession } from "@/lib/session";
import { sessionForIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";

jest.mock("next/cache",()=>({revalidatePath:jest.fn()}));
jest.mock("@/lib/session",()=>({requireSession:jest.fn()}));
jest.setTimeout(60_000);

let me:McpIdentityRow;
beforeAll(async()=>{
  if(!process.env.MCP_DEV_MCP_URL) throw new Error("Use the local MCP approval fixture.");
  const user = await prisma.user.create({data:{email:"setup-own@fic.example",agencyId:FIC.agencyA, role:"director",name:"Own setup",
    chaseVoiceProfile:"Fictional writing example",chaseVoiceProfileSamples:12,chaseVoiceProfileBuiltAt:new Date()}});
  me={...user,fileOwners:null};
  jest.mocked(requireSession).mockResolvedValue(sessionForIdentity(me));
});

it("matches the TSP setup checklist without labelling an automatic tick verified or shared",async()=>{
  const tx=await prisma.propertyTransaction.create({data:{agencyId:FIC.agencyA,propertyAddress:"Setup fixture street",
    agentUserId:me.id,status:"active",serviceType:"self_managed"}});
  await prisma.contact.create({data:{propertyTransactionId:tx.id,name:"Sample owner",roleType:"vendor",email:"client@fic.example"}});
  for(const days of [1,15]){
    await prisma.user.update({where:{id:me.id},data:{createdAt:new Date(Date.now()-days*86400000)}});
    const web=await (await GET()).json();
    const {setup}=await ownSetup(prisma,me);
    expect(web.firstTxId).toBe(tx.id);
    expect(setup).toMatchObject({firstSaleRef:tx.id,hasContactEmail:web.progress.hasContactEmail,
      emailStepSatisfied:web.progress.hasVerifiedEmail,themeStepSatisfied:web.progress.hasThemeSet,
      hasVerifiedAddress:false,hasSale:true,hasPhone:web.progress.hasPhone});
    expect(setup.emailStepSatisfied).toBe(days===15);
  }
});

it("updates the same style fields as the signed-in account and never exposes the learned text",async()=>{
  const style={chaseVoiceProfile:"Fictional writing example",chaseVoiceProfileSamples:12,chaseVoiceProfileBuiltAt:new Date()};
  const select={chaseVoiceProfile:true,chaseVoiceProfileSamples:true,chaseVoiceProfileBuiltAt:true};
  const saved=()=>prisma.user.findUniqueOrThrow({where:{id:me.id},select});
  const original=await writingStatus(prisma,me.id);
  expect(original.writingStyle.learned).toBe(true);
  expect(JSON.stringify(original)).not.toContain("Fictional");
  await resetVoiceProfileAction();
  const native=await saved();
  await prisma.user.update({where:{id:me.id},data:style});
  await prisma.$transaction(async tx=>{
    const proposed=await resetStylePlan(tx,me.id,false);
    expect(JSON.stringify(proposed)).not.toContain("Fictional");
    await proposed.apply("local-test");
  });
  expect(await saved()).toEqual(native);
  expect(native).toEqual({chaseVoiceProfile:null,chaseVoiceProfileSamples:0,chaseVoiceProfileBuiltAt:null});
  await expect(resetStylePlan(prisma,me.id,false)).rejects.toThrow();
});

/** @jest-environment node */
// Real routing and alert rows. The test wrapper runs a local disposable database.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { liveWriter } from "@/lib/services/mcp-reviewed-sale";
import { readHandovers, reviewHandover } from "@/lib/services/mcp-task-requests";
import { sendTaskNudge } from "@/lib/services/task-alerts";
import { nudgeTaskAction, listFutureGlassTaskAssignees, createFutureGlassManualTaskAction } from "@/app/actions/manual-tasks";

let mockDb: McpPrisma;
let mockEnabled = true;
const mockSession = () => ({user:{id:actorId, agencyId:FIC.agencyA,role:"director"}});
jest.mock("@/lib/mcp/db/restricted", () => ({ getMcpDb: () => mockDb }));
jest.mock("next-auth", () => ({ getServerSession: () => Promise.resolve(mockSession()) }));
jest.mock("@/lib/auth", () => ({authOptions:{}}));
jest.mock("@/lib/session", () => ({ requireSession: () => Promise.resolve(mockSession()) }));
jest.mock("@/lib/agent/experimental-appearance", () => ({
  get FG_CORE_UNIVERSAL() { return mockEnabled; },
  resolveAuthorizedUserIds: async () => new Set(),
  getExperimentalAppearanceState: async () => ({coreUniversal: mockEnabled}),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/supabase-storage", () => ({getAvatarPublicUrl: () => null}));
jest.setTimeout(60_000);
let actorId: string;
let enabled: boolean;
let grantId: string;
beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Use npm run mcp:confirm-jest.");
  mockDb = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  enabled = (await prisma.agency.findUniqueOrThrow({ where: { id: FIC.agencyA } })).mcpEnabled;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: true } });
  const user = await prisma.user.create({ data: { name: "Task reviewer", role: "director", email: "review-requests@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "review-requests-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "review-requests test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
    codeChallenge: "synthetic-approval-test", scopes: ["sales:read", "sales:write"], consumedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  } });
  grantId = grant.id;
});

afterAll(async () => {
  if (!mockDb) return;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: enabled } });
  await mockDb.end();
});


beforeEach(() => {mockEnabled = true;});
let index = 0;
async function setup() {
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const progressor = () => prisma.user.create({data:{role:"negotiator", agencyId:FIC.agencyA, isInHouseProgressor:true,
    name:"Diary colleague",email:"task"+(++index)+"@fic.example"}});
  const current = await progressor();
  const next = await progressor();
  const {id:saleRef} = await prisma.propertyTransaction.create({data:{propertyAddress:"Fictional Task Street",
    agencyId:FIC.agencyA, status:"active", serviceType:"self_managed", assignedUserId:current.id}});
  const read = () => readHandovers(ctx,saleRef);
  const run = async (handover: object, approvalRef?: string) => {
    const result = await reviewHandover(ctx, {saleRef,handover}, approvalRef);
    return {note: result.content[0].text, ...JSON.parse(result.content[1]?.text ?? "{}")};
  };
  const approve = async (handover: object) => {
    const review = await run(handover);
    if (!review.approvalRef) throw new Error(review.note);
    expect(await activatePersistentApproval((sql, params) => prisma.$queryRawUnsafe(sql, ...params), review.approvalRef, actorId)).toBe(true);
    return (other = {}) => run({...handover,...other}, review.approvalRef);
  };
  const alert = (type:string) => prisma.notification.findMany({where:{type,transactionId:saleRef},orderBy:{createdAt:"asc"}});
  const request = {type:"request",recipientRef:current.id,title:"Compare diary",notes:"Check the dates",dueDate:"2098-11-11"};
  const native = () => createFutureGlassManualTaskAction({transactionId:saleRef, assignedToId:current.id, isAgentRequest:true,
    title:request.title,notes:request.notes,dueDate:request.dueDate});
  const nudge = async (ref:string) => {
    const item = (await read())!.handovers.find(t=>t.taskRef===ref)!;
    return {type:"nudge",recipientRef:item.recipient?.ref, taskRef:item.taskRef,version:item.version};
  };
  return {ctx, current,next, saleRef,read,run,approve,alert,request,native,nudge};
}

test("matches TSP on both recipient lists, task details, assignment alert and reset after a day", async () => {
  const s=await setup();
  const routes=await s.read();
  const names=(items:{id:string}[])=>items.map(p=>p.id).sort();
  expect(routes!.requestRecipients.map(p=>p.ref).sort()).toEqual(names(await listFutureGlassTaskAssignees(s.saleRef,true)));
  expect(routes!.assignable.map(p=>p.ref).sort()).toEqual(names(await listFutureGlassTaskAssignees(s.saleRef,false)));
  const source = await s.native();
  const create = await s.approve(s.request);
  expect((await create({notes:"Changed"})).executed).toBe(false);
  const other = await create();
  expect(other.executed).toBe(true);
  const tasks = await prisma.manualTask.findMany({where:{transactionId:s.saleRef},
    select:{assignedToId:true,createdById:true,isAgentRequest:true,title:true,dueDate:true,notes:true,agencyId:true}});
  expect(tasks).toHaveLength(2);
  expect(tasks[0]).toEqual(tasks[1]);
  expect(tasks[0].assignedToId).toBeNull();
  expect((await s.alert("task_assigned")).map(n=>n.userId)).toEqual([s.current.id,s.current.id]);
  const plan=await s.approve(await s.nudge(source.id));
  expect((await nudgeTaskAction(source.id,s.current.id)).status).toBe("sent");
  expect((await plan()).executed).toBe(false);
  expect(await s.alert("task_nudge")).toHaveLength(1);
  await prisma.notification.updateMany({where:{transactionId:s.saleRef,type:"task_nudge"},
    data:{createdAt:new Date(Date.now()-86_410_000)}});
  expect((await (await s.approve(await s.nudge(source.id)))()).executed).toBe(true);
  expect((await nudgeTaskAction(source.id,s.current.id)).status).toBe("recent");
  expect(await s.alert("task_nudge")).toHaveLength(2);
});

test.each(["disabled","inactive","moved","changed","done","lost","removed","review","possible"] as const)(
  "a change after approval blocks the nudge and creates no extra alert (%s)", async kind => {
    const s=await setup();
    const task=await s.native();
    const apply=await s.approve(await s.nudge(task.id));
    if(kind==="disabled") mockEnabled=false;
    if(kind==="inactive") await prisma.user.update({where:{id:s.current.id},data:{deactivatedAt:new Date()}});
    if(kind==="lost" || kind==="moved") await prisma.propertyTransaction.update({where:{id:s.saleRef},
      data:kind==="lost"?{agencyId:FIC.agencyB}:{assignedUserId:s.next.id}});
    if(kind==="removed") await prisma.manualTask.delete({where:{id:task.id}});
    if(["changed","done","review","possible"].includes(kind)) await prisma.manualTask.update({where:{id:task.id},
      data: kind==="changed"?{title:"Amended"}:kind==="done"?{status:"done"}:kind==="review"?{isReview:true}:{isPossible:true}});
    expect((await apply()).executed).not.toBe(true);
    expect(await s.alert("task_nudge")).toHaveLength(0);
  });

test("the task workspace and an approved assistant reminder compete for the same 24 hour slot", async () => {
  const s=await setup();
  const task=await s.native();
  const send=await s.approve(await s.nudge(task.id));
  await Promise.allSettled([send(),nudgeTaskAction(task.id,s.current.id)]);
  expect(await s.alert("task_nudge")).toHaveLength(1);
  expect((await s.read())?.handovers[0].canNudge).toBe(false);
});

test("only a newly chosen recipient may be reminded after a handover",async()=>{
  const s=await setup();
  const task=await s.native();
  const old=await s.nudge(task.id);
  expect((await (await s.approve(old))()).executed).toBe(true);
  await prisma.propertyTransaction.update({where:{id:s.saleRef},data:{assignedUserId:s.next.id,assignedAt:new Date()}});
  expect((await s.run(old)).approvalRef).toBeUndefined();
  expect((await (await s.approve(await s.nudge(task.id)))()).executed).toBe(true);
  expect((await s.alert("task_nudge")).map(n=>n.userId)).toEqual([s.current.id,s.next.id]);
});

test("personal, review and self tasks never become a colleague nudge", async()=>{
  const s=await setup();
  const record=await prisma.manualTask.create({data:{title:"Mine",transactionId:s.saleRef,agencyId:FIC.agencyA,createdById:actorId}});
  const input={type:"nudge",taskRef:record.id,version:record.updatedAt.toISOString(),recipientRef:s.current.id};
  expect((await s.run(input)).approvalRef).toBeUndefined();
  await prisma.manualTask.update({where:{id:record.id},data:{transactionId:null,assignedToId:s.current.id}});
  expect((await s.run(input)).approvalRef).toBeUndefined();
  expect(await s.alert("task_nudge")).toHaveLength(0);
});

test("a missing rollout permission keeps the request action unavailable", async()=>{
  const s=await setup();
  mockEnabled=false;
  expect((await s.read())!.requestRecipients).toEqual([]);
  expect((await s.run(s.request)).approvalRef).toBeUndefined();
  await expect(listFutureGlassTaskAssignees(s.saleRef,true)).rejects.toThrow("Unauthorised");
  expect(await s.alert("task_assigned")).toHaveLength(0);
});

test("a browser nudge after the assistant read and before its lock cannot be repeated", async () => {
  const s = await setup();
  const task = await s.native();
  const before = await prisma.manualTask.findUniqueOrThrow({ where: { id: task.id } });
  let browser: string | undefined;
  let assistant: string | undefined;
  try {
    // Approval is read in a serializable transaction before the shared
    // task lock. Force the browser to acquire that lock first.
    await prisma.$transaction(async db => {
      await db.manualTask.findFirstOrThrow({ where: { id: task.id } });
      browser = (await nudgeTaskAction(task.id, s.current.id)).status;
      assistant = (await sendTaskNudge(db, actorId, s.ctx.scope, task.id, s.current.id)).status;
    }, { isolationLevel: "Serializable" });
  } catch (e) {
    // A concurrent write may require the approved request to refresh.
    const issue = e as { code?: string; meta?: { code?: string } };
    if (issue.code !== "P2034" && issue.meta?.code !== "40001") throw e;
  }
  expect(browser).toBe("sent");
  expect(assistant).not.toBe("sent");
  expect(await s.alert("task_nudge")).toHaveLength(1);
  expect(await prisma.manualTask.findUniqueOrThrow({ where: { id: task.id } })).toEqual(before);
});

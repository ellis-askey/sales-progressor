/** @jest-environment node */
import { getServerSession } from "next-auth";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { createManualTaskAction, updateManualTaskAction, deleteManualTaskAction, updateFutureGlassManualTaskAction, createFutureGlassManualTaskAction, listFutureGlassTaskAssignees } from "@/app/actions/manual-tasks";
import { createManualTask } from "@/lib/services/manual-tasks";

jest.mock("@/lib/services/activity",()=>({touchLastActivity:jest.fn()}));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/agent/experimental-appearance", () => ({ getExperimentalAppearanceState: jest.fn().mockResolvedValue({ enabled: true }) }));
jest.mock("@/lib/services/manual-tasks", () => ({ createManualTask: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { $transaction: jest.fn(), $queryRaw: jest.fn(), manualTask:{ updateMany:jest.fn(),findFirst:jest.fn(),findUniqueOrThrow:jest.fn(),deleteMany:jest.fn(),update:jest.fn() }, notification: { create: jest.fn() }, propertyTransaction: { findFirst: jest.fn(), findMany:jest.fn(),findUnique:jest.fn() }, user: { findMany: jest.fn() } },
}));

const findFile = prisma.propertyTransaction.findFirst as jest.Mock;
const findPeople = prisma.user.findMany as jest.Mock;
const assignedMember = { id: "colleague", name: "Colleague", role: "sales_progressor", image: null };

beforeEach(() => {
  jest.resetAllMocks();
  (getServerSession as jest.Mock).mockResolvedValue({
    user: { id: "me", role: "sales_progressor", progressionBusinessId: "business-a", progressionBusinessRole: "owner", email: "owner@example.test" },
  });
  (requireSession as jest.Mock).mockImplementation(() => getServerSession());
  (prisma.$transaction as jest.Mock).mockImplementation(run => run(prisma));
  (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);
  const appearance = jest.requireMock("@/lib/agent/experimental-appearance");
  appearance.getExperimentalAppearanceState.mockResolvedValue({ enabled: true });
});

test("viewing another account cannot grant task assignment access", async () => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: "other" } });
  await expect(listFutureGlassTaskAssignees("file")).rejects.toThrow("Unauthorised");
  expect(findFile).not.toHaveBeenCalled();
  expect(findPeople).not.toHaveBeenCalled();
});

test("a linked external-business task offers only eligible members of the same book", async () => {
  findFile.mockResolvedValue({ assignedUserId: "colleague", progressionBusinessId: "business-a", progressionBusiness: { isTsp: false } });
  findPeople.mockResolvedValue([assignedMember]);
  expect(await listFutureGlassTaskAssignees("file")).toEqual([assignedMember]);
  expect(findFile.mock.calls[0][0].where).toMatchObject({ AND: [{ progressionBusinessId: "business-a", isDemo: false }, { id: "file", isDemo: false }] });
  expect(findPeople.mock.calls[0][0].where).toMatchObject({
    isDemo: false, deactivatedAt: null,
    OR: [{ id: "me" }, { role: "sales_progressor", progressionBusinessId: "business-a", OR: [{ id: "colleague" }, { progressionBusinessRole: "owner" }, { canViewAllFiles: true }] }],
  });
});

test("an inaccessible or demo-linked file does not reach the task writer", async () => {
  findFile.mockResolvedValue(null);
  await expect(createFutureGlassManualTaskAction({ title: "Task", transactionId: "hidden", assignedToId: "colleague" })).rejects.toThrow("File unavailable");
  expect(findPeople).not.toHaveBeenCalled();
  expect(createManualTask).not.toHaveBeenCalled();
});

test("unlinked tasks offer just self and reject colleague assignment", async () => {
  findPeople.mockResolvedValue([{ id: "me", name: "Me" }]);
  await expect(createFutureGlassManualTaskAction({ title: "Private", assignedToId: "colleague" })).rejects.toThrow("Recipient changed. Review the assignment.");
  expect(findPeople.mock.calls[0][0].where.OR).toEqual([{ id: "me" }]);
  expect(createManualTask).not.toHaveBeenCalled();
});

test("an eligible colleague assignment uses the existing ManualTask writer", async () => {
  findFile.mockResolvedValue({ agencyId: "agency", assignedUserId: "colleague", progressionBusinessId: "business-a", progressionBusiness: { isTsp: false } });
  findPeople.mockResolvedValue([assignedMember]);
  (createManualTask as jest.Mock).mockResolvedValue({ id: "created", createdBy: { ...assignedMember, id: "me" }, assignedTo: assignedMember });

  await expect(createFutureGlassManualTaskAction({ title: "Property task", transactionId: "file", assignedToId: "colleague" }))
    .resolves.toMatchObject({ id: "created", createdBy: { ...assignedMember, id: "me" }, assignedTo: assignedMember });
  expect(createManualTask).toHaveBeenCalledTimes(1);
  expect(createManualTask).toHaveBeenCalledWith(expect.objectContaining({
    transactionId: "file", createdById: "me", assignedToId: "colleague", isInternalSelfAssigned: true,
  }), prisma);
  expect(prisma.notification.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ userId: "colleague", type: "task_assigned", payload: { taskId: "created", actorId: "me" } }),
  });
});

test("read-only viewers are refused before any task or review change",async()=>{
  (getServerSession as jest.Mock).mockResolvedValue({user:{id:"me",role:"viewer",agencyId:"a"}});
  for(const action of [
    ()=>createManualTaskAction({title:"Review",isReview:true}),
    ()=>createFutureGlassManualTaskAction({title:"New"}),
    ()=>updateManualTaskAction("task",{status:"done"}),
    ()=>updateFutureGlassManualTaskAction("task",{dueDate:null}),
    ()=>deleteManualTaskAction("task")
  ])await expect(action()).rejects.toThrow("Unauthorised");
  expect(prisma.manualTask.findFirst).not.toHaveBeenCalled();
  expect(createManualTask).not.toHaveBeenCalled();
});
const savedTask={id:"task",title:"Call",createdBy:{id:"me",name:"Me"},assignedTo:null,status:"open",updatedAt:new Date(),transactionId:null};
test("stale editors and completed assignments cannot overwrite a task",async()=>{
  (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue(savedTask);
  (prisma.manualTask.findUniqueOrThrow as jest.Mock).mockResolvedValue(savedTask);
  await expect(updateFutureGlassManualTaskAction("task",{title:"Overwrite"},new Date(0).toISOString())).rejects.toThrow("Task changed");
  (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue({...savedTask,status:"done"});
  await expect(updateFutureGlassManualTaskAction("task",{assignedToId:"me"})).rejects.toThrow("Reopen");
  expect(prisma.manualTask.update).not.toHaveBeenCalled();
});
test("deletion checks the author and version again when removing",async()=>{
  (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue({...savedTask,createdBy:{id:"other",name:"Other"}});
  await expect(deleteManualTaskAction("task")).rejects.toThrow("creator");
  expect(prisma.manualTask.deleteMany).not.toHaveBeenCalled();
  (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue(savedTask);
  (prisma.manualTask.deleteMany as jest.Mock).mockResolvedValue({count:1});
  await deleteManualTaskAction("task");
  expect(prisma.manualTask.deleteMany).toHaveBeenCalledWith({where:{id:"task",createdById:"me",updatedAt:savedTask.updatedAt,transactionId:null}});
});

test("a file handover does not let the author complete another person's task",async()=>{
  const linked={...savedTask,transactionId:"file",isInternalSelfAssigned:true,assignedTo:assignedMember};
  (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue(linked);
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([{id:"file",assignedUser:assignedMember}]);
  findPeople.mockResolvedValue([assignedMember]);
  await expect(updateManualTaskAction("task",{status:"done"})).rejects.toThrow("person responsible");
  await expect(updateFutureGlassManualTaskAction("task",{progressorNote:"wrong"})).rejects.toThrow("person responsible");
  expect(prisma.manualTask.update).not.toHaveBeenCalled();
});

test("a completed file request records the actual progressor, including via the property file",async()=>{
  const me={id:"me",role:"sales_progressor",name:"Me",progressionBusinessId:"business-a"};
  const request={...savedTask,assignedToId:null,isAgentRequest:true,createdById:"sender",createdBy:{id:"sender",name:"Sender"},transactionId:"file"};
  const file={id:"file",serviceType:"outsourced",assignedUserId:"me",assignedUser:me,progressionBusinessId:"business-a"};
  (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue(request);
  (prisma.manualTask.findUniqueOrThrow as jest.Mock).mockResolvedValue(request);
  (prisma.propertyTransaction.findMany as jest.Mock).mockResolvedValue([file]);
  (prisma.propertyTransaction.findUnique as jest.Mock).mockResolvedValue(file);
  findFile.mockResolvedValue(file);
  (prisma.manualTask.update as jest.Mock).mockResolvedValue({...request,status:"done"});
  await updateManualTaskAction("task",{status:"done"});
  expect(prisma.manualTask.update).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({assignedToId:"me",status:"done"})}));
  expect(prisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({userId:"sender",type:"task_completed"})}));
});

test("Undo can restore the previous overdue date only on its saved revision",async()=>{
  const before=process.env.NEXTAUTH_SECRET;
  process.env.NEXTAUTH_SECRET="test-only-undo";
  try{
    const old={...savedTask,dueDate:new Date("2020-01-01"),assignedToId:null};
    const next={...old,updatedAt:new Date(+old.updatedAt+1000),dueDate:null};
    (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue(old);
    (prisma.manualTask.findUniqueOrThrow as jest.Mock).mockResolvedValue(old);
    (prisma.manualTask.update as jest.Mock).mockResolvedValue(next);
    const result=await updateFutureGlassManualTaskAction("task",{dueDate:null});
    const version=next.updatedAt.toISOString();
    (prisma.manualTask.findFirst as jest.Mock).mockResolvedValue(next);
    (prisma.manualTask.findUniqueOrThrow as jest.Mock).mockResolvedValue(next);
    await expect(updateFutureGlassManualTaskAction("task",{dueDate:"2020-01-02"},version,result.restoreDateKey)).rejects.toThrow("today");
    await updateFutureGlassManualTaskAction("task",{dueDate:"2020-01-01"},version,result.restoreDateKey);
    expect(prisma.manualTask.update).toHaveBeenCalledTimes(2);
  }finally{if(before===undefined)delete process.env.NEXTAUTH_SECRET;else process.env.NEXTAUTH_SECRET=before}
});

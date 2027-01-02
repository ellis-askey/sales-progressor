import {nudgeTaskAction} from "../app/actions/manual-tasks";
import {prisma} from "@/lib/prisma";
import {revalidatePath} from "next/cache";

jest.mock("next/cache",()=>({revalidatePath:jest.fn()}));
jest.mock("next-auth",()=>({getServerSession:async()=>({user:{id:"sender"}})}));
jest.mock("@/lib/auth",()=>({authOptions:{}}));
jest.mock("@/lib/session",()=>({requireSession:async()=>({user:{id:"sender"}})}));
jest.mock("@/lib/agent/experimental-appearance",()=>({getExperimentalAppearanceState:async()=>({enabled:true})}));
jest.mock("@/lib/security/access-scope",()=>({getAccessScope:()=>({kind:"agency"}),scopeTransactionWhere:()=>({agencyId:"a"})}));
jest.mock("@/lib/services/todo-workspace",()=>({}));
jest.mock("@/lib/services/activity",()=>({}));
jest.mock("@/lib/services/manual-tasks",()=>({}));
jest.mock("@/lib/supabase-storage",()=>({getAvatarPublicUrl:()=>null}));
jest.mock("@/lib/prisma",()=>({prisma:{$transaction:jest.fn()}}));
const owner={id:"jo",name:"Jo",role:"negotiator",agencyId:"a"};
const task={id:"t",status:"open",createdBy:{id:"sender",name:"Alex"},assignedTo:owner,transactionId:"file"};
const events:unknown[]=[];
const db={
  $executeRaw:jest.fn(async()=>1),
  $queryRaw:jest.fn(async()=>events),
  manualTask:{findFirst:jest.fn(async()=>task)},
  propertyTransaction:{findMany:jest.fn(async()=>[{id:"file",agencyId:"a"}])},
  user:{findMany:jest.fn(async()=>[owner])},
  notification:{create:jest.fn(async({data})=>events.push({...data,...data.payload}))}
};
beforeEach(()=>{
  jest.clearAllMocks();
  events.length=0;
  (prisma.$transaction as jest.Mock).mockImplementation(fn=>fn(db));
});
test("a retry reads the persisted nudge and does not issue another alert",async()=>{
  expect((await nudgeTaskAction("t","jo")).status).toBe("sent");
  expect((await nudgeTaskAction("t","jo")).status).toBe("recent");
  expect(db.$executeRaw).toHaveBeenCalledTimes(1);
  expect(db.manualTask.findFirst).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({createdById:"sender",status:"open"})}));
  expect(db.notification.create).toHaveBeenCalledTimes(1);
  expect(db.notification.create).toHaveBeenCalledWith({data:expect.objectContaining({
    type:"task_nudge",userId:"jo",payload:{taskId:"t",actorId:"sender"}})});
  expect(revalidatePath).toHaveBeenCalledTimes(1);
});
test("losing the task claim cannot issue a nudge",async()=>{
  db.$executeRaw.mockResolvedValueOnce(0);
  expect((await nudgeTaskAction("t","jo")).status).toBe("changed");
  expect(db.notification.create).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
test("old recipients and lost file access cannot trigger a nudge",async()=>{
  expect((await nudgeTaskAction("t","sam")).status).toBe("changed");
  db.propertyTransaction.findMany.mockResolvedValueOnce([]);
  expect((await nudgeTaskAction("t","jo")).status).toBe("changed");
  expect(db.notification.create).not.toHaveBeenCalled();
});

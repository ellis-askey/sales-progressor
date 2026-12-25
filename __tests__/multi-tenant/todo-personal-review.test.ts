/** @jest-environment node */
import { listReviews } from "@/lib/services/reviews";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma",()=>({prisma:{transactionHoldPeriod:{findMany:jest.fn()},manualTask:{findMany:jest.fn()}}}));
test("personal reviews stay with the signed-in creator, even on All files",async()=>{
  (prisma.transactionHoldPeriod.findMany as jest.Mock).mockResolvedValue([]);
  (prisma.manualTask.findMany as jest.Mock).mockResolvedValue([
    {id:"personal",createdById:"me",transactionId:null,title:"Call back",status:"open",dueDate:null},
  ]);
  const scope={kind:"agency" as const,agencyIds:["my-agency"]};
  const {items}=await listReviews(scope,undefined,"me");
  expect(items[0]).toMatchObject({title:"Call back",canEditText:true,transactionId:null});
  const query=(prisma.manualTask.findMany as jest.Mock).mock.calls[0][0];
  expect(query.where.OR).toEqual([{transaction:{agencyId:{in:["my-agency"]}}},{transactionId:null,createdById:"me",agencyId:{in:["my-agency"]}}]);
  await listReviews(scope);
  expect((prisma.manualTask.findMany as jest.Mock).mock.calls[1][0].where.OR).toHaveLength(1);
});

jest.mock("next/headers",()=>({cookies:jest.fn()}));
jest.mock("@/lib/session",()=>({requireSession:jest.fn()}));
jest.mock("@/lib/prisma",()=>({prisma:{$queryRaw:jest.fn(),$executeRaw:jest.fn()}}));
import {cookies} from "next/headers";
import {requireSession} from "@/lib/session";
import {prisma} from "@/lib/prisma";
import {issueReferral,referral,recordEnquiry} from "../../../help/enquiries";
const prior=process.env.NEXTAUTH_SECRET;
beforeEach(()=>{
  jest.clearAllMocks();
  process.env.NEXTAUTH_SECRET="fake key only for isolated tests";
  (cookies as jest.Mock).mockResolvedValue({get:()=>({value:"accepted"})});
  (requireSession as jest.Mock).mockResolvedValue({user:{role:"director",id:"a"}});
  (prisma.$queryRaw as jest.Mock).mockResolvedValue([{}]);
});
afterEach(()=>{jest.useRealTimers();if(prior)process.env.NEXTAUTH_SECRET=prior;else delete process.env.NEXTAUTH_SECRET;});
test("a successful conversation can count once without storing any text",async()=>{
  const token=await issueReferral("files.find",2);
  expect(referral(token,"b")).toBeNull();
  expect(prisma.$executeRaw).not.toHaveBeenCalled();
  await recordEnquiry("a",token,"Where is the sale?","PRIVATE NAME");
  const written=JSON.stringify((prisma.$executeRaw as jest.Mock).mock.calls[0]);
  expect(written).toContain("topic:Sales & files");
  expect(written).toContain("files.find");
  expect(written).not.toMatch(/Where is|PRIVATE NAME/);
  jest.useFakeTimers();jest.advanceTimersByTime(16*60000);
  expect(referral(token,"a")).toBeNull();
});
test("opt-out, impersonation and unpublished guides",async()=>{
  (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);
  expect(await issueReferral("unreleased",1)).toBeNull();
  (requireSession as jest.Mock).mockResolvedValueOnce({user:{role:"director",id:"a",viewAsOperatorId:"x"}});
  await recordEnquiry("a",null,"Help","text");
  (cookies as jest.Mock).mockResolvedValue({get:()=>({value:"essential"})});
  await recordEnquiry("a",null,"Help","text");
  expect(prisma.$executeRaw).not.toHaveBeenCalled();
});

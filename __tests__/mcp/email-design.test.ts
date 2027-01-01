/** @jest-environment node */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isNonDeliverableRecipient, sendEmail } from "@/lib/email";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { designOptions, designPlan, finishDesignTest, readDesign } from "@/lib/services/mcp-email-design";
import { sanitizeEmailThemeInput } from "@/lib/email/brand-theme";
import { LOOKS } from "@/lib/email/email-theme-studio";
import { designKeys, emailDesign } from "@/lib/mcp/actions/account-requests";

jest.mock("@/lib/prisma",()=>({prisma:{user:{findFirstOrThrow:jest.fn()},agency:{findUniqueOrThrow:jest.fn(),update:jest.fn()}}}));
jest.mock("@/lib/services/mcp-controls",()=>({isMcpDeliveryLive:jest.fn()}));
jest.mock("@/lib/email",()=>({
  sendEmail:jest.fn(),isNonDeliverableRecipient:jest.fn(),
  isSuppressed:(r?:{suppressedBucket?:string})=>!!r?.suppressedBucket,
}));
jest.mock("@/lib/supabase-storage",()=>({getAgencyLogoUrl:()=>null}));
const actor={id:"director",role:"director",agencyId:"agency",progressionBusinessId:null,progressionBusinessRole:null};
const user={email:"sample@fiction.invalid"};
const row={id:"agency",name:"Example agency",updatedAt:new Date(),emailTheme:null};
const db=prisma as Prisma.TransactionClient;
const send=sendEmail as unknown as jest.Mock;
const mode=isMcpDeliveryLive as unknown as jest.Mock;
const agency=db.agency.findUniqueOrThrow as unknown as jest.Mock;
const address=db.user.findFirstOrThrow as unknown as jest.Mock;
const prepare=async(sample="invite")=>{
  const {emailDesign:{version,target}}=await readDesign(db,actor);
  const change=emailDesign.parse({operation:"emailDesign",version,target,
    edit:{type:"test",sample,draft:{type:"look",key:"electric"}}});
  const plan=await designPlan(db,actor,change);
  const result=await plan.apply("reviewed");
  expect(send).not.toHaveBeenCalled();
  expect(db.agency.update).not.toHaveBeenCalled();
  expect(plan.body).not.toMatch(/https?:|<[^>]+>/i);
  expect(plan.body).toContain("Hi Daniel");
  return ()=>finishDesignTest(change,result.designTest!,async()=>actor);
};

beforeEach(()=>{
  jest.resetAllMocks();
  agency.mockResolvedValue(row);
  address.mockResolvedValue(user);
  mode.mockResolvedValue(true);
});

it("offers the same design choices, enum values and slider boundaries as Email Studio",async()=>{
  expect(Object.keys(designOptions).sort()).toEqual([...designKeys].sort());
  for (const [name,spec] of Object.entries(designOptions)) {
    const values:unknown[]=typeof spec==="string" ? spec==="boolean"?[true,false]:["#abc123"]
      : "min" in spec?[spec.min,spec.max]:[...spec];
    for (const value of values) expect(sanitizeEmailThemeInput({[name]:value})).toEqual({[name]:value});
  }
  const {emailDesign:{version,target,looks}}=await readDesign(db,actor);
  expect(looks.map(item=>item.key)).toEqual(LOOKS.map(item=>item.key));
  for (const {key} of LOOKS) {
    const change=emailDesign.parse({operation:"emailDesign",version,target,edit:{type:"look",key}});
    expect((await designPlan(db,actor,change)).body).toBeTruthy();
  }
});

it.each([["milestone","accepted","provider-id"],["invite","suppressed",{suppressedBucket:"agency"}],
  ["completion","unconfirmed",undefined]] as const)("reports a %s test honestly",async(sample,status,result)=>{
  send.mockResolvedValue(result);
  const act=await prepare(sample);
  await expect(act()).resolves.toBe(status);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toEqual({to:user.email,subject:expect.stringContaining("(test)"),text:expect.any(String),
    html:expect.stringContaining("Hi Daniel")});
  expect(db.agency.update).not.toHaveBeenCalled();
});

it("rechecks recipient, saved brand, eligibility, mode and held runs",async()=>{
  const first=await prepare();
  address.mockResolvedValueOnce({email:"changed@fiction.invalid"});
  await expect(first()).resolves.toBe("blocked");
  const second=await prepare();
  agency.mockResolvedValueOnce({...row,name:"Different group"});
  await expect(second()).resolves.toBe("blocked");
  const third=await prepare();
  (isNonDeliverableRecipient as jest.Mock).mockReturnValueOnce(true);
  await expect(third()).resolves.toBe("blocked");
  const fourth=await prepare();
  mode.mockResolvedValue(false);
  await expect(fourth()).resolves.toBe("blocked");
  const fifth=await prepare();
  mode.mockResolvedValue(true);
  await expect(fifth()).resolves.toBe("held");
  expect(send).not.toHaveBeenCalled();
});

it("withholds unsupported stored details and prevents silent reset",async()=>{
  agency.mockResolvedValue({...row,emailTheme:{brandNewSetting:"private"}});
  await expect(readDesign(db,actor)).rejects.toThrow();
});

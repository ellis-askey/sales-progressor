/** @jest-environment node */
import { finishIntroduction } from "@/lib/services/mcp-client-agencies";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { prisma } from "@/lib/prisma";
import { respondToNetworkRequest } from "@/lib/services/progression-clients";

jest.mock("@/lib/prisma", () => ({ prisma: {
  user: { findUnique: jest.fn(), findFirstOrThrow: jest.fn() },
  progressionConnectionRequest: { findFirstOrThrow: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  progressionBusinessClient: { upsert: jest.fn() }, $transaction: jest.fn(),
} }));
jest.mock("@/lib/services/mcp-controls", () => ({ isMcpDeliveryLive: jest.fn() }));
jest.mock("@/lib/email/agent-log", () => ({ sendAgentEmail: jest.fn() }));
jest.mock("@/lib/auth/create-director-with-agency", () => ({}));
jest.mock("@/lib/emails/client-agent-invite", () => ({}));
jest.mock("@/lib/progression/flags", () => ({ progressionBusinessesEnabled: () => true }));

const reply = { requestRef:"request", businessId:"business", businessName:"Practice", userId:"member",
  agencyId:"agency", requesterUserId:"director", accepted:true, live:true,
  to:{ name:"Director", email:"test@example.invalid" } };
const check = jest.fn(async () => ({role:"sales_progressor", progressionBusinessRole:"owner",
  progressionBusinessId:reply.businessId, agencyId:null}));
const sent = jest.mocked(sendAgentEmail);
const to = prisma.user.findFirstOrThrow as unknown as jest.Mock;
const request = prisma.progressionConnectionRequest.findFirstOrThrow as unknown as jest.Mock;
const live = jest.mocked(isMcpDeliveryLive);
const env = process.env.VERCEL_ENV;
beforeEach(() => {
  jest.clearAllMocks();
  process.env.VERCEL_ENV = "production";
  live.mockResolvedValue(true);
  to.mockResolvedValue(reply.to);
  request.mockResolvedValue({id:reply.requestRef});
});
afterEach(() => {
  if (env === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = env;
});
it.each([true,false])("notifies only the original agency director of the committed response %s", async accepted => {
  await finishIntroduction({...reply,accepted},check);
  expect(request).toHaveBeenCalledWith(expect.objectContaining({ where:expect.objectContaining({
    id:"request", initiatedBy:"agency", requestedByUserId:"director", respondedByUserId:"member",
    progressionBusinessId:"business", status:accepted?"accepted":"declined",
  }) }));
  expect(to).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({
    id:"director", agencyId:"agency", role:"director", isDemo:false, deactivatedAt:null,
  })}));
  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent).toHaveBeenCalledWith(expect.objectContaining({to:reply.to.email,agencyId:"agency",userId:"director",
    kind:accepted?"network_connect_accepted":"network_connect_declined"}));
});
it("holds sends after a changed address, membership, decision, or permission and in preview", async () => {
  to.mockResolvedValueOnce({...reply.to,email:"new@example.invalid"});
  await finishIntroduction(reply,check);
  to.mockRejectedValueOnce(new Error("Moved"));
  await expect(finishIntroduction(reply,check)).rejects.toThrow("Moved");
  request.mockRejectedValueOnce(new Error("Changed"));
  await expect(finishIntroduction(reply,check)).rejects.toThrow("Changed");
  live.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await finishIntroduction(reply,check);
  await finishIntroduction({...reply,live:false},check);
  process.env.VERCEL_ENV="preview";
  await finishIntroduction(reply,check);
  expect(sent).not.toHaveBeenCalled();
});
it.each([true,false])("keeps the native owner action and email outcome %s",async accept=>{
  const row={id:reply.requestRef,status:"pending",createdAt:new Date(),agencyId:reply.agencyId,initiatedBy:"agency",
    progressionBusinessId:reply.businessId,requestedByUserId:reply.requesterUserId,agency:{name:"Agency"},
    progressionBusiness:{name:reply.businessName}};
  (prisma.progressionConnectionRequest.findUnique as unknown as jest.Mock).mockResolvedValue(row);
  (prisma.user.findUnique as unknown as jest.Mock).mockResolvedValue(reply.to);
  (prisma.$transaction as unknown as jest.Mock).mockImplementation(work=>work(prisma));
  const result=await respondToNetworkRequest({requestId:reply.requestRef,accept,owner:{userId:"member",businessId:"business"}});
  expect(result).toEqual({ok:true,accepted:accept,agencyName:"Agency"});
  expect(prisma.progressionBusinessClient.upsert).toHaveBeenCalledTimes(accept?1:0);
  expect(prisma.progressionConnectionRequest.update).toHaveBeenCalledWith({
    where:{id:reply.requestRef},data:{status:accept?"accepted":"declined",respondedAt:expect.any(Date),respondedByUserId:"member"}
  });
  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent).toHaveBeenCalledWith(expect.objectContaining({to:reply.to.email,
    kind:accept?"network_connect_accepted":"network_connect_declined"}));
});

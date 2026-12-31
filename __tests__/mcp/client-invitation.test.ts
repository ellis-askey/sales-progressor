/** @jest-environment node */
import { finishClient } from "@/lib/services/mcp-client-agencies";
import { recordCreatedDirector } from "@/lib/auth/create-director-with-agency";
import { sendClientAgentSetupEmail } from "@/lib/emails/client-agent-invite";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({ prisma: {
  progressionBusinessClient: { findFirst: jest.fn() }, user: { findFirst: jest.fn() },
} }));
jest.mock("@/lib/services/mcp-controls", () => ({ isMcpDeliveryLive: jest.fn() }));
jest.mock("@/lib/progression/flags", () => ({ progressionBusinessesEnabled: () => true }));
jest.mock("@/lib/auth/create-director-with-agency", () => ({ recordCreatedDirector: jest.fn() }));
jest.mock("@/lib/emails/client-agent-invite", () => ({ sendClientAgentSetupEmail: jest.fn() }));

const created = { businessId: "practice", userId: "pending", name: "Example practice",
  senderEmail: "office@example.invalid", live: true, agencyId: "managed" };
const change = { operation: "addClient" as const, agencyName: "Example agency", agentName: "Example director",
  agentEmail: "person@example.invalid" };
const me = { agencyId: null, role: "sales_progressor", progressionBusinessRole: "owner",
  progressionBusinessId: created.businessId } as const;
const send = jest.mocked(sendClientAgentSetupEmail);
const linked = prisma.progressionBusinessClient.findFirst as unknown as jest.Mock;
const pending = prisma.user.findFirst as unknown as jest.Mock;
const delivery = jest.mocked(isMcpDeliveryLive);
const check = jest.fn(async () => me);
const run = () => finishClient(created, change, check);
const env = process.env.VERCEL_ENV;
beforeEach(() => {
  jest.resetAllMocks();
  process.env.VERCEL_ENV = "production";
  check.mockResolvedValue(me);
  jest.mocked(recordCreatedDirector).mockResolvedValue(undefined);
  delivery.mockResolvedValue(true);
  linked.mockResolvedValue({ id: "link" });
  pending.mockResolvedValue({ id: "pending" });
  send.mockResolvedValue(true);
});
afterEach(() => {
  if (env === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = env;
});

it("keeps a preview and an intercepted setup away from invitation delivery", async () => {
  expect(await finishClient({ ...created, live: false }, change, check)).toBe("off");
  process.env.VERCEL_ENV = "preview";
  expect(await run()).toBe("off");
  expect(recordCreatedDirector).toHaveBeenCalledTimes(2);
  expect(check).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it("withholds for a changed connection, owner, live switch, client or pending director", async () => {
  await expect(finishClient(created, change, async () => { throw new Error("Revoked"); })).rejects.toThrow("Revoked");
  await expect(finishClient(created, change, async () => ({ ...me, progressionBusinessRole: "progressor" }))).rejects.toThrow();
  expect(await finishClient(created, change, async () => ({ ...me, progressionBusinessId: "elsewhere" }))).toBe("withheld");
  delivery.mockResolvedValueOnce(false);
  expect(await run()).toBe("withheld");
  linked.mockResolvedValueOnce(null);
  expect(await run()).toBe("withheld");
  expect(pending).not.toHaveBeenCalled();
  pending.mockResolvedValueOnce(null);
  expect(await run()).toBe("withheld");
  expect(send).not.toHaveBeenCalled();
});

it("restricts the account, current names, business sender and exact approved recipient", async () => {
  expect(await run()).toBe("accepted");
  expect(linked).toHaveBeenCalledWith({ where: {
    progressionBusinessId: "practice", agencyId: "managed", removedAt: null, provisionedByBusiness: true,
    progressionBusiness: { mcpEnabled: true, isTsp: false, name: created.name, senderEmail: created.senderEmail },
    agency: { name: change.agencyName },
  }, select: { id: true } });
  expect(pending).toHaveBeenCalledWith({ where: { id: "pending", agencyId: "managed", name: change.agentName,
    role: "director", email: change.agentEmail, deactivatedAt: null, isDemo: false,
    OR: [{ password: null }, { password: "" }] }, select: { id: true } });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({ userId: "pending", businessName: created.name, senderEmail: created.senderEmail,
    email: change.agentEmail });
});

it("never treats a suppressed setup as accepted and never retries a failed handoff", async () => {
  send.mockResolvedValueOnce(false);
  expect(await run()).toBe("unsent");
  expect(send).toHaveBeenCalledTimes(1);
  send.mockRejectedValueOnce(new Error("Provider unavailable"));
  await expect(run()).rejects.toThrow("Provider unavailable");
  expect(send).toHaveBeenCalledTimes(2);
});

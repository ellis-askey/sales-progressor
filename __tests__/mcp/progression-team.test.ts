/** @jest-environment node */
import { finishProgressionTeam, progressionStates } from "@/lib/services/mcp-progression-team";
import { sendTeammateSetupEmail } from "@/lib/emails/teammate-invite";
import { syncBusinessSubscription } from "@/lib/progression/business-stripe";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/services/mcp-controls", () => ({
  isMcpEnabledForUser: async () => true, isMcpDeliveryLive: jest.fn(),
}));
jest.mock("@/lib/emails/teammate-invite", () => ({ sendTeammateSetupEmail: jest.fn() }));
jest.mock("@/lib/progression/business-stripe", () => ({ syncBusinessSubscription: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: jest.fn(), user: { findMany: jest.fn() },
  progressionBusiness: { findFirstOrThrow: async () => ({ name: "Test team" }) },
} }));
jest.mock("@/lib/progression/flags", () => ({
  progressionBusinessesEnabled: () => true, progressionBillingCollectEnabled: () => true,
}));

const owner = async () => ({ id: "owner", role: "sales_progressor", agencyId: null,
  progressionBusinessRole: "owner", progressionBusinessId: "firm" });
const row = { id: "person", email: "example@fic.invalid", name: "Colleague", deactivatedAt: null };
const saved = { businessId: "firm", live: true, collect: true, member: null };
const original = process.env.VERCEL_ENV;
const sync = jest.mocked(syncBusinessSubscription);
const send = jest.mocked(sendTeammateSetupEmail);
let pending: boolean;

async function invitation() {
  const version = (await progressionStates(prisma, "firm")).get(row.id)!.version;
  return { ...saved, member: { id: row.id, version, businessName: "Test team" } };
}

beforeEach(() => {
  jest.resetAllMocks();
  process.env.VERCEL_ENV = "production"; // Only fake services above. No provider or database client.
  pending = true;
  (prisma.$transaction as jest.Mock).mockImplementation(work => work(prisma));
  (prisma.user.findMany as jest.Mock).mockImplementation(({ where }) => where.OR && !pending ? [] : [row]);
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(true);
  sync.mockResolvedValue(true);
  send.mockResolvedValue(true);
});
afterEach(() => {
  if (original === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = original;
});

test("resend hands off to the pending member only and never bills", async () => {
  const result = await finishProgressionTeam({ ...await invitation(), collect: false }, "resend", owner);
  expect(result.setupEmail).toBe("accepted");
  expect(sync).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({ userId: row.id, name: row.name, email: row.email, businessName: "Test team" });
  expect(JSON.stringify(result)).not.toContain(row.email);
});
test("suppressed resend never claims acceptance", async () => {
  send.mockResolvedValue(false);
  expect((await finishProgressionTeam({ ...await invitation(), collect: false }, "resend", owner)).setupEmail).toBe("unconfirmed");
});
test("another business cannot trigger either handoff", async () => {
  await expect(finishProgressionTeam(await invitation(), "invite",
    async () => ({ ...await owner(), progressionBusinessId: "other" }))).rejects.toThrow();
  expect(sync).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
test("no service request when held, disabled or outside production", async () => {
  const args = await invitation();
  await finishProgressionTeam({ ...args, live: false }, "invite", owner);
  jest.mocked(isMcpDeliveryLive).mockResolvedValueOnce(false);
  await finishProgressionTeam(args, "invite", owner);
  process.env.VERCEL_ENV = "preview";
  await finishProgressionTeam(args, "invite", owner);
  expect(send).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
});
test("invite cannot disclose an existing account, even on billing failure", async () => {
  sync.mockRejectedValue(new Error("intercepted"));
  const invited = await finishProgressionTeam(await invitation(), "invite", owner);
  expect(invited).toEqual(await finishProgressionTeam(saved, "invite", owner));
  expect(send).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenCalledTimes(1);
});
test("a change while billing stops a stale invitation", async () => {
  sync.mockImplementation(async () => { pending = false; return true; });
  await expect(finishProgressionTeam(await invitation(), "invite", owner)).rejects.toThrow();
  expect(sync).toHaveBeenCalledWith("firm");
  expect(send).not.toHaveBeenCalled();
});
test.each(["cancel", "remove", "reinstate"] as const)("%s does not imply successful billing", async kind => {
  sync.mockResolvedValueOnce(false);
  expect((await finishProgressionTeam(saved, kind, owner)).billing).toBe("checkBilling");
  expect((await finishProgressionTeam(saved, kind, owner)).billing).toBe("updated");
  expect(send).not.toHaveBeenCalled();
});

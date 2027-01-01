/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { pushNoteMention, pushNoteReply } from "@/lib/agent/push-events";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { getMcpDeliveryMode } from "@/lib/services/mcp-controls";
import { activityAlertOptions, planActivityAlerts } from "@/lib/services/mcp-activity-alerts";
import { extractMentions } from "@/lib/services/activity-mentions";

jest.mock("@/lib/prisma", () => ({ prisma: { user: { findMany: jest.fn() }, notification: { create: jest.fn() },
  propertyTransaction: { findFirst: jest.fn() } } }));
jest.mock("@/lib/services/mcp-controls", () => ({ getMcpDeliveryMode: jest.fn() }));
jest.mock("@/lib/agent/push-events", () => ({ pushNoteReply: jest.fn(), pushNoteMention: jest.fn() }));
jest.mock("@/lib/security/agent-file-access", () => ({ canAgentAccessFile: jest.fn() }));

const users = prisma.user.findMany as unknown as jest.Mock;
const current = prisma.propertyTransaction.findFirst as unknown as jest.Mock;
const eligible = jest.mocked(canAgentAccessFile);
const mode = jest.mocked(getMcpDeliveryMode);
const author = { id: "author", name: "Jo (West)", email: "test-author@example.invalid", role: "director" as const,
  agencyId: "agency", progressionBusinessId: null, progressionBusinessRole: null, sessionVersion: 1,
  canViewAllFiles: false, deactivatedAt: null };
const file = { sale: { id: "sale", propertyAddress: "Test property", agencyId: author.agencyId, status: "active",
  serviceType: "self_managed", assignedUserId: null, agentUserId: author.id, progressionBusinessId: null,
  activeBuyerRoundId: null, activeBuyerRound: null }, who: { ...author, id: "agent", name: "Agent" } } as const;
const audience = { authorId: author.id, businessOnly: false };
const options = () => activityAlertOptions(prisma, file, audience);
const prepare = async (mention = false) => {
  const ref = (await options()).author!.personRef;
  return planActivityAlerts(prisma, file, audience, mention ?
    { content: "@Jo (West), check the file", mentionRefs: [ref] } :
    { content: "Check the file", notifyAuthorRef: ref });
};
beforeEach(() => {
  jest.clearAllMocks();
  users.mockResolvedValue([author]);
  current.mockResolvedValue({ id: file.sale.id });
  mode.mockResolvedValue("live");
  eligible.mockResolvedValue(true);
});

it.each([false, true])("keeps device dispatch after commit and separate from bell recording (mention %s)", async mention => {
  const plan = await prepare(mention);
  await plan.record();
  expect(prisma.notification.create).toHaveBeenCalledTimes(1);
  expect(pushNoteMention).not.toHaveBeenCalled();
  expect(pushNoteReply).not.toHaveBeenCalled();
  expect(await plan.afterCommit()).toEqual({ deviceAlerts: "requested" });
  expect(mention ? pushNoteMention : pushNoteReply).toHaveBeenCalledWith(expect.objectContaining({
    userId: author.id, transactionId: file.sale.id, propertyAddress: file.sale.propertyAddress,
  }));
  expect(mention ? pushNoteReply : pushNoteMention).not.toHaveBeenCalled();
});
it.each(["mode", "lookup", "sale", "access", "member"])("stops when %s changes before dispatch", async reason => {
  const plan = await prepare();
  if (reason === "mode") mode.mockResolvedValueOnce("intercept");
  if (reason === "lookup") mode.mockRejectedValueOnce(new Error("offline"));
  if (reason === "sale") current.mockResolvedValueOnce(null);
  if (reason === "access") eligible.mockResolvedValueOnce(false);
  if (reason === "member") users.mockResolvedValueOnce([]);
  expect((await plan.afterCommit()).deviceAlerts).not.toBe("requested");
  expect(pushNoteReply).not.toHaveBeenCalled();
});
it("never promotes an intercepted preview to a live dispatch", async () => {
  mode.mockResolvedValueOnce("intercept");
  const plan = await prepare();
  expect((await plan.afterCommit()).deviceAlerts).toBe("held");
  expect(pushNoteReply).not.toHaveBeenCalled();
});
it("uses native full names and rejects ambiguous mentions", async () => {
  expect(extractMentions("mail@Jo (West) @Jo West", [author])).toEqual([]);
  expect(extractMentions("@Jo (West), @Jo (West).", [author])).toEqual([author.id]);
  users.mockResolvedValue([author, { ...author, id: "different" }]);
  await expect(prepare(true)).rejects.toThrow("Check the names");
});

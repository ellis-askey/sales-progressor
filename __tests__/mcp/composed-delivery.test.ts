/** @jest-environment node */
import { drainOutboundQueue } from "@/lib/email/outboundQueue";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { matchesReviewedCompose } from "@/lib/services/mcp-composed-mail";

jest.mock("@sentry/nextjs", () => ({ captureMessage: jest.fn() }));
jest.mock("@/lib/command/events/write", () => ({}));
jest.mock("@/lib/prisma", () => ({ prisma: {
  outboundEmailQueue: { findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
  outboundMessage: { create: jest.fn() },
} }));
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn(), isTransientSendError: () => false,
  isNonDeliverableRecipient: () => false, MAX_SEND_RETRY_MS: 86400000 }));
jest.mock("@/lib/integrations/mail/outbound-attachments", () => ({ storeOutboundEmailAttachments: async () => [] }));
jest.mock("@/lib/services/mcp-composed-mail", () => ({ matchesReviewedCompose: jest.fn() }));
jest.mock("@/lib/services/mcp-controls", () => ({ isMcpDeliveryLive: jest.fn() }));
jest.mock("@/lib/services/mcp-confirm/system-effects-runner", () => ({ processConfirmationEffects: async () => ({ claimed: 0 }) }));
jest.mock("@/lib/services/mcp-confirm/client-notification", () => ({
  resolveHeldMilestoneNotifications: async () => ({ shortened: 0, fullDelegated: 0 }),
}));

const payload = { transactionId: "sample", createdById: "sender", createdByRole: "director",
  to: ["buyer@example.invalid", "joint@example.invalid"], cc: ["seller@example.invalid"], bcc: ["other@example.invalid"],
  subject: "Update", text: "Example", html: "<p>Example</p>", from: "sender@example.invalid", replyTo: "sender@example.invalid",
  contactIds: ["a", "b"], outboundMessageId: "<current@example.invalid>", inReplyTo: "<previous@example.invalid>",
  references: "<first@example.invalid> <previous@example.invalid>", replyToConversationId: "previous-conversation",
  recipientEmails: ["buyer@example.invalid", "joint@example.invalid"] };
const row = { id: "item", sourceId: "mcp-compose:review", recipientUserId: "sender", scheduledFor: new Date(),
  emailType: "AGENT_COMPOSE", payload };
const db = prisma.outboundEmailQueue;
const log = prisma.outboundMessage.create;
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  (db.findMany as jest.Mock).mockResolvedValue([row]);
  (db.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
  (db.update as jest.Mock).mockResolvedValue({});
  (log as jest.Mock).mockResolvedValue({});
  jest.mocked(matchesReviewedCompose).mockResolvedValue(true);
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(true);
  (sendEmail as jest.Mock).mockResolvedValue({ outlookConversationId: "continued", sendRoute: "outlook_reply" });
});
afterEach(() => { jest.restoreAllMocks(); });

test("a held composer row never reaches claim, provider or sent history", async () => {
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(false);
  expect(await drainOutboundQueue()).toEqual({ sent: 0, skipped: 1, failed: 0 });
  expect(db.updateMany).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

test("a changed decision cannot reach the provider or become a sent message", async () => {
  jest.mocked(matchesReviewedCompose).mockResolvedValue(false);
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(db.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ errorAt: expect.any(Date) }) }));
  expect(sendEmail).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

test("another worker or cancellation winning the claim prevents delivery", async () => {
  (db.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(db.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
    payload: { equals: payload }, sourceId: row.sourceId, sentAt: null, errorAt: null, scheduledFor: row.scheduledFor,
  }) }));
  expect(sendEmail).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

test("dispatch passes addresses and reply headers and records the actual conversation without Bcc in file history", async () => {
  expect(await drainOutboundQueue()).toEqual({ sent: 1, skipped: 0, failed: 0 });
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: payload.to, cc: payload.cc, bcc: payload.bcc,
    messageId: payload.outboundMessageId, inReplyTo: payload.inReplyTo, references: payload.references,
    replyToConversationId: payload.replyToConversationId, from: payload.from, replyTo: payload.replyTo }));
  expect(log).toHaveBeenCalledWith({ data: expect.objectContaining({ conversationId: "continued", status: "sent",
    internetMessageId: payload.outboundMessageId, inReplyTo: payload.inReplyTo, recipientEmails: payload.to,
    emailReferences: payload.references, threadSendRoute: "outlook_reply", visibleToClient: false }) });
  expect(JSON.stringify((log as jest.Mock).mock.calls)).not.toContain(payload.bcc[0]);
});

test("an audience suppression is withheld even after claim", async () => {
  (sendEmail as jest.Mock).mockResolvedValue({ suppressedBucket: "test" });
  expect(await drainOutboundQueue()).toEqual({ sent: 0, skipped: 1, failed: 0 });
  expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ sentAt: null, errorAt: expect.any(Date) }) }));
  expect(log).not.toHaveBeenCalled();
});

test("a rejected send has no sent timestamp or correspondence", async () => {
  (sendEmail as jest.Mock).mockRejectedValue(new Error("Synthetic permanent refusal"));
  expect((await drainOutboundQueue()).failed).toBe(1);
  expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ sentAt: null, errorAt: expect.any(Date) }) }));
  expect(log).not.toHaveBeenCalled();
});

test("ordinary TSP scheduled mail remains independent of the assistant controls", async () => {
  (db.findMany as jest.Mock).mockResolvedValue([{ ...row, sourceId: "compose:direct" }]);
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(false);
  expect((await drainOutboundQueue()).sent).toBe(1);
  expect(matchesReviewedCompose).not.toHaveBeenCalled();
  expect(sendEmail).toHaveBeenCalledTimes(1);
});

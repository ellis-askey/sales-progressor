/** @jest-environment node */
import { composeCheck } from "@/lib/email/compose-check";
import { drainOutboundQueue } from "@/lib/email/outboundQueue";
import { prisma } from "@/lib/prisma";
import { sendEmail, sendChainEmail } from "@/lib/email";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { resolveNudgeDelivery } from "@/lib/services/mcp-onward-mail";
import { matchesReviewedCompose } from "@/lib/services/mcp-composed-mail";

jest.mock("@sentry/nextjs", () => ({ captureMessage: jest.fn() }));
jest.mock("@/lib/command/events/write", () => ({}));
jest.mock("@/lib/prisma", () => ({ prisma: {
  outboundEmailQueue: { findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
  contact: { findUnique: jest.fn() },
  outboundMessage: { create: jest.fn() },
} }));
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn(), sendChainEmail: jest.fn(), isTransientSendError: (err: Error) => err.message === "timeout",
  isContactEmailSuppressed: async () => false, isNonDeliverableRecipient: () => false, MAX_SEND_RETRY_MS: 86400000 }));
jest.mock("@/lib/integrations/mail/outbound-attachments", () => ({ storeOutboundEmailAttachments: async () => [] }));
jest.mock("@/lib/services/mcp-onward-mail", () => ({ resolveNudgeDelivery: jest.fn() }));
jest.mock("@/lib/services/mcp-composed-mail", () => ({ matchesReviewedCompose: jest.fn() }));
jest.mock("@/lib/email/compose-check", () => ({ composeCheck: jest.fn() }));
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

test("held mail has a separate recovery query and consumes no ordinary delivery slots", async () => {
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(false);
  jest.mocked(composeCheck).mockResolvedValue("matches");
  (db.findMany as jest.Mock).mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...row,
    sourceId: "compose:sample:sender:" + row.scheduledFor.getTime(), payload: { ...payload, recipientCheck: "matches" } }]);
  expect((await drainOutboundQueue()).sent).toBe(1);
  expect(db.findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
    take: 50, where: expect.objectContaining({ NOT: [
      { emailType: { startsWith: "MCP_" } },
      { emailType: "AGENT_COMPOSE", sourceId: { startsWith: "mcp-compose:" } },
    ] }),
  }));
  expect(sendEmail).toHaveBeenCalledTimes(1);
});

const contactMail = { ...row, emailType: "READY_TO_EXCHANGE", recipientUserId: null,
  recipientContactId: "contact", recipientEmail: "client@example.invalid", sourceId: "sale:contact" };
test.each([row, contactMail])("a receipt timeout never releases an accepted $emailType", async mail => {
  (prisma.contact.findUnique as jest.Mock).mockResolvedValue({ email: contactMail.recipientEmail, roleType: "vendor",
    transaction: { activeBuyerRoundId: null } });
  (db.findMany as jest.Mock).mockResolvedValue([mail]);
  (db.update as jest.Mock).mockRejectedValueOnce(new Error("timeout"));
  expect((await drainOutboundQueue()).sent).toBe(1);
  expect((sendEmail as jest.Mock).mock.calls.length + (sendChainEmail as jest.Mock).mock.calls.length).toBe(1);
  expect(db.update).toHaveBeenCalledTimes(1);
  expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ data: { sentAt: expect.any(Date) } }));
});

test("a withdrawn sale cannot send its pending client chase", async () => {
  (prisma.contact.findUnique as jest.Mock).mockResolvedValue({ email: contactMail.recipientEmail, roleType: "vendor",
    transaction: { status: "withdrawn" } });
  (db.findMany as jest.Mock).mockResolvedValue([{ ...contactMail, emailType: "CLIENT_CHASE" }]);
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(sendChainEmail).not.toHaveBeenCalled();
  expect(db.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    data: { errorAt: expect.any(Date), errorMessage: "withheld:sale_inactive" },
  }));
});
test.each(["old", undefined])("withholds scheduled mail if the recipient check is stale or absent (%s)", async recipientCheck => {
  jest.mocked(composeCheck).mockResolvedValue("current");
  (db.findMany as jest.Mock).mockResolvedValue([{ ...row,
    sourceId: "compose:sample:sender:" + row.scheduledFor.getTime(), payload: { ...payload, recipientCheck } }]);
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

test("a corrected contact address stops the scheduled send", async () => {
  (prisma.contact.findUnique as jest.Mock).mockResolvedValue({ email: "changed@example.invalid", roleType: "vendor" });
  (db.findMany as jest.Mock).mockResolvedValue([contactMail]);
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(sendChainEmail).not.toHaveBeenCalled();
  expect(db.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    data: { errorAt: expect.any(Date), errorMessage: "suppressed:recipient_changed" },
  }));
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

const nudge = { ...row, sourceId: "mcp-compose:nudge:review", payload: {
  ...payload, to: ["buyer@example.invalid"], cc: [], bcc: [], text: "Review [private link]", html: "Review",
} };

test("only the provider receives the portal link. History records one notification without that link", async () => {
  (db.findMany as jest.Mock).mockResolvedValue([nudge]);
  jest.mocked(resolveNudgeDelivery).mockResolvedValue({ text: "Review /portal/sample", html: "<a href='/portal/sample'>Review</a>", audienceBucket: "free_agency" });
  expect((await drainOutboundQueue()).sent).toBe(1);
  expect(matchesReviewedCompose).not.toHaveBeenCalled();
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ text: "Review /portal/sample", to: nudge.payload.to, audienceBucket: "free_agency" }));
  expect(log).toHaveBeenCalledWith({ data: expect.objectContaining({ purpose: "notification", status: "sent",
    visibleToClient: true, sentEmailHtml: "Review" }) });
  expect(JSON.stringify((log as jest.Mock).mock.calls)).not.toContain("/portal/");
});

test("held, withdrawn and suppressed reminders cannot become sent correspondence", async () => {
  (db.findMany as jest.Mock).mockResolvedValue([nudge]);
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(false);
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(resolveNudgeDelivery).not.toHaveBeenCalled();
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(true);
  jest.mocked(resolveNudgeDelivery).mockResolvedValue(null);
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(sendEmail).not.toHaveBeenCalled();
  jest.mocked(resolveNudgeDelivery).mockResolvedValue({ text: "Private", html: "Private", audienceBucket: "free_agency" });
  (sendEmail as jest.Mock).mockResolvedValue({ suppressedBucket: "test" });
  expect((await drainOutboundQueue()).skipped).toBe(1);
  expect(log).not.toHaveBeenCalled();
});

test("a reminder provider error cannot echo its private link into the queue or logs", async () => {
  (db.findMany as jest.Mock).mockResolvedValue([nudge]);
  jest.mocked(resolveNudgeDelivery).mockResolvedValue({ text: "Private", html: "Private", audienceBucket: "free_agency" });
  (sendEmail as jest.Mock).mockRejectedValue(new Error("Could not send /portal/sample"));
  expect((await drainOutboundQueue()).failed).toBe(1);
  expect(log).not.toHaveBeenCalled();
  expect(JSON.stringify([(db.update as jest.Mock).mock.calls, (console.error as jest.Mock).mock.calls])).not.toContain("/portal/");
});

test("ordinary TSP scheduled mail remains independent of the assistant controls", async () => {
  jest.mocked(composeCheck).mockResolvedValue("confirmed");
  (db.findMany as jest.Mock).mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...row,
    sourceId: "compose:sample:sender:" + row.scheduledFor.getTime(), payload: { ...payload, recipientCheck: "confirmed" } }]);
  jest.mocked(isMcpDeliveryLive).mockResolvedValue(false);
  expect((await drainOutboundQueue()).sent).toBe(1);
  expect(matchesReviewedCompose).not.toHaveBeenCalled();
  expect(sendEmail).toHaveBeenCalledTimes(1);
});

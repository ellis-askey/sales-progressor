/**
 * @jest-environment node
 *
 * Milestone digest double-send protection (audit P1-6, drain side).
 *
 * Both the 5-minute cron (drainMilestoneDigests) and the agent "Send now" button
 * (drainMilestoneDigestsForFile) select sentAt=null rows and send. Before the fix
 * there was no atomic claim, so two overlapping runs could both hand the same
 * group to SendGrid — a duplicate client email. The fix flips sentAt null→now in a
 * single conditional updateMany BEFORE sending; only the run whose claim matches
 * rows proceeds.
 */

jest.mock("@/lib/prisma", () => ({
  prisma: {
    outboundEmailQueue: { findMany: jest.fn(), updateMany: jest.fn() },
    contact: { findFirst: jest.fn() },
  },
}));
jest.mock("@/lib/email", () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
  isNonDeliverableRecipient: () => false,
  // The P3 retry bound imports these from lib/email too. A partial mock left
  // MAX_SEND_RETRY_MS undefined, which made the drain's age cutoff NaN and
  // silently filtered every row out of the run — 0 sends, green-looking LOSE
  // case, broken WIN case.
  isTransientSendError: jest.fn().mockReturnValue(false),
  MAX_SEND_RETRY_MS: 24 * 60 * 60 * 1000,
}));
jest.mock("@/lib/email/agency-sender", () => ({
  resolveAgencySenderForTransaction: jest.fn().mockResolvedValue({
    from: "agency@x.com", replyTo: "reply@x.com", logoUrl: null, tileColor: null, scale: null, align: null, theme: null,
  }),
}));
jest.mock("@/lib/email/logo-header", () => ({ agencyLogoHeaderHtml: jest.fn(() => "") }));
jest.mock("@/lib/services/portal", () => ({ logAutomatedEmail: jest.fn().mockResolvedValue(undefined) }));

import { drainMilestoneDigests } from "@/lib/email/milestone-digest-drain";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";

const p = prisma as any;
const mockSend = sendEmail as jest.Mock;

const dueRow = {
  id: "q1", emailType: "MILESTONE_CONFIRMATION",
  recipientContactId: "c1",
  recipientEmail: "client@x.com",
  sourceId: "t1:VM1",
  // The P3 retry bound splits rows by age at drain time (from scheduledFor,
  // which is NOT NULL in the schema). A fixture missing either stamp crashes
  // the split. Both "now" → fresh row → normal single-send path.
  createdAt: new Date(),
  scheduledFor: new Date(),
  payload: { subject: "Step confirmed", text: "body", html: "<p>body</p>", milestoneCode: "VM1", recipientSide: "vendor", address: "1 High St", firstName: "Pat", portalUrl: "https://x/portal/u" },
};

beforeEach(() => {
  jest.clearAllMocks();
  p.outboundEmailQueue.findMany.mockResolvedValue([dueRow]);
  // vendor recipient, not a dead round
  p.contact.findFirst.mockResolvedValue({ email: "client@x.com", roleType: "vendor", buyerRoundId: null, transaction: { activeBuyerRoundId: null } });
});

describe("drainMilestoneDigests step-confirm toggle re-check", () => {
  it("does NOT send when the recipient's step-confirmation emails are paused", async () => {
    p.contact.findFirst.mockResolvedValue({
      email: "client@x.com", roleType: "vendor",
      buyerRoundId: null,
      stepConfirmPausedAt: new Date(),
      transaction: { activeBuyerRoundId: null, suppressPortalConfirmEmails: false },
    });
    const res = await drainMilestoneDigests();
    expect(mockSend).not.toHaveBeenCalled();
    expect(res.singleSends).toBe(0);
    // Held with a reason, never marked sent.
    expect(p.outboundEmailQueue.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ errorMessage: "suppressed:step_confirm_paused" }) })
    );
  });

  it("does NOT send when the file-wide master switch is off", async () => {
    p.contact.findFirst.mockResolvedValue({
      email: "client@x.com", roleType: "vendor",
      buyerRoundId: null,
      stepConfirmPausedAt: null,
      transaction: { activeBuyerRoundId: null, suppressPortalConfirmEmails: true },
    });
    const res = await drainMilestoneDigests();
    expect(mockSend).not.toHaveBeenCalled();
    expect(res.singleSends).toBe(0);
  });
});

test.each([
  { email: "corrected@example.invalid" },
  { emailsPausedAt: new Date() },
  { transaction: { vendorEmailsPaused: true } },
  { roleType: "purchaser", buyerRoundId: "old", transaction: { activeBuyerRoundId: "current" } },
])("blocks the entire scheduled group when eligibility changes (%j)", async change => {
  p.contact.findFirst.mockResolvedValue({ email: dueRow.recipientEmail, roleType: "vendor", buyerRoundId: null,
    transaction: { activeBuyerRoundId: null }, ...change });
  p.outboundEmailQueue.findMany.mockResolvedValue([dueRow, { ...dueRow, id: "q2" }]);
  await drainMilestoneDigests();
  expect(mockSend).not.toHaveBeenCalled();
  expect(p.outboundEmailQueue.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { OR: [expect.objectContaining({ id: "q1" }), expect.objectContaining({ id: "q2" })] },
    data: { errorAt: expect.any(Date), errorMessage: expect.any(String) },
  }));
});

describe("drainMilestoneDigests atomic claim", () => {
  it("sends when it WINS the claim (updateMany matches the row)", async () => {
    p.outboundEmailQueue.updateMany.mockResolvedValue({ count: 1 });
    const res = await drainMilestoneDigests();
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(res.singleSends).toBe(1);
  });

  it("does NOT send when it LOSES the claim (row already claimed by another run → count 0)", async () => {
    p.outboundEmailQueue.updateMany.mockResolvedValue({ count: 0 });
    const res = await drainMilestoneDigests();
    expect(mockSend).not.toHaveBeenCalled();
    expect(res.singleSends).toBe(0);
  });
});

/** @jest-environment node */
import mail from "@sendgrid/mail";
import { prisma } from "@/lib/prisma";
import { finishFeedback } from "@/lib/services/mcp-help-feedback";
import { sendFeedbackEmail } from "@/lib/services/feedback-submission";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { recordEvent } from "@/lib/services/record-event";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";

jest.mock("@/lib/prisma", () => ({ prisma: {
  user: { findFirstOrThrow: jest.fn() }, feedbackSubmission: { update: jest.fn() },
} }));
jest.mock("@/lib/services/mcp-controls", () => ({ isMcpDeliveryLive: jest.fn() }));
jest.mock("@/lib/services/record-event", () => ({ recordEvent: jest.fn() }));
jest.mock("@sendgrid/mail", () => ({ setApiKey: jest.fn(), send: jest.fn() }));

const original = { vercel: process.env.VERCEL_ENV, sender: process.env.SENDGRID_API_KEY };
const me: McpIdentityRow = {
  id: "member", name: "Tester", agencyId: "example", email: "test@example.invalid",
  progressionBusinessId: null, progressionBusinessRole: null, role: "director",
  canViewAllFiles: true, deactivatedAt: null, sessionVersion: 1,
};
const report = {
  id: "report", category: "bug" as const, field1: "Read a <date>", field2: "Blank sample",
  live: true, sender: { userName: "Tester", userId: me.id, userEmail: me.email,
    userRole: me.role, agencyId: me.agencyId, agencyName: "Example" },
};
const live = jest.mocked(isMcpDeliveryLive);
const lookup = prisma.user.findFirstOrThrow as unknown as jest.Mock;
const updated = prisma.feedbackSubmission.update as unknown as jest.Mock;
const check = jest.fn(async () => me);
const run = () => finishFeedback(report, check);
beforeEach(() => {
  jest.resetAllMocks();
  process.env.VERCEL_ENV = "production";
  process.env.SENDGRID_API_KEY = "dummy-transport";
  live.mockResolvedValue(true);
  check.mockResolvedValue(me);
  lookup.mockResolvedValue({ ...me, agency: { name: "Example" } });
});
afterEach(() => {
  for (const [name,value] of [["VERCEL_ENV", original.vercel],["SENDGRID_API_KEY",original.sender]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

it("sends the exact report to TSP with a reply address only after the final check", async () => {
  await run();
  expect(check).toHaveBeenCalledTimes(1);
  expect(mail.send).toHaveBeenCalledTimes(1);
  const msg = jest.mocked(mail.send).mock.calls[0][0] as unknown as Record<string, unknown>;
  expect(msg.to).toEqual("inbox@thesalesprogressor.co.uk");
  expect(msg.replyTo).toEqual(me.email);
  expect(msg.html).toContain("Read a &lt;date&gt;");
  expect(msg.text).toContain(report.field2);
  expect(msg.attachments).toBeUndefined();
  expect(updated).toHaveBeenCalledWith({where:{id:report.id},data:{ emailSent:true, emailSentAt:expect.any(Date) }});
});
it("preserves the web form’s optional image and text-only suggestion", async () => {
  const fields = { ...report.sender, id:"web", category:"suggestion" as const, field1:"Please add a filter" };
  await sendFeedbackEmail({ ...fields, screenshotFilename:"sample.png", screenshotBase64:"U2FtcGxl" });
  await sendFeedbackEmail(fields);
  const sent = jest.mocked(mail.send).mock.calls;
  expect(sent[0][0]).toMatchObject({attachments:[{filename:"sample.png",type:"image/png"}]});
  expect(sent[1][0]).not.toHaveProperty("attachments");
});
it("records the event but never emails from a preview or a held approval", async () => {
  process.env.VERCEL_ENV = "preview";
  await run();
  process.env.VERCEL_ENV = "production";
  await finishFeedback({...report,live:false},check);
  live.mockResolvedValue(false);
  await run();
  expect(recordEvent).toHaveBeenCalledTimes(3);
  expect(check).not.toHaveBeenCalled();
  expect(mail.send).not.toHaveBeenCalled();
  expect(updated).not.toHaveBeenCalled();
});
it("refuses a different reporter, a late suspension and loss of access", async () => {
  lookup.mockResolvedValueOnce({ ...me, email:"different@example.invalid",agency:{name:"Example"} });
  await run();
  live.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await run();
  check.mockRejectedValueOnce(new Error("Disconnected"));
  await expect(run()).rejects.toThrow("Disconnected");
  expect(mail.send).not.toHaveBeenCalled();
  expect(updated).not.toHaveBeenCalled();
});
it("a rejected notification does not mark the stored report as emailed", async () => {
  (mail.send as unknown as jest.Mock).mockRejectedValueOnce(new Error("Provider refused"));
  await expect(run()).rejects.toThrow("Provider refused");
  expect(mail.send).toHaveBeenCalledTimes(1);
  expect(updated).not.toHaveBeenCalled();
});

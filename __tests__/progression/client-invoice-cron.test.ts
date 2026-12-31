import { runCompletionReminders } from "@/lib/progression/client-invoice-cron";
import { prisma } from "@/lib/prisma";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { sendClientInvoice } from "@/lib/progression/client-invoice-send";

jest.mock("@/lib/prisma", () => ({ prisma: {
  progressionBusiness: { findMany: jest.fn() },
  propertyTransaction: { findMany: jest.fn() },
  user: { findFirst: jest.fn() },
} }));
jest.mock("@/lib/email/agent-log", () => ({ sendAgentEmail: jest.fn() }));
jest.mock("@/lib/email/from-name", () => ({ buildFrom: () => "Office <office@example.invalid>" }));
jest.mock("@/lib/progression/identity", () => ({ clientFacingIdentity: () => ({ senderEmail: "office@example.invalid" }) }));
jest.mock("@/lib/progression/client-invoice-send", () => ({ sendClientInvoice: jest.fn() }));

const now = new Date(2027, 0, 3, 7);
beforeEach(() => {
  jest.resetAllMocks();
  (prisma.progressionBusiness.findMany as jest.Mock).mockResolvedValue([{ id: "office", name: "Office" }]);
});

it("confirms tomorrow’s sales once per agency without promising another bill for an earlier exchange", async () => {
  const completing = new Date(2027, 0, 4, 14);
  const sales = [
    { agencyId: "first", propertyAddress: "Alder Lodge", completionDate: completing, billedAt: new Date(2026, 11, 20) },
    { agencyId: "first", propertyAddress: "Willow Close", completionDate: completing, billedAt: null },
    { agencyId: "second", propertyAddress: "Cedar House", completionDate: completing, billedAt: null },
    { agencyId: "first", propertyAddress: "Another day", completionDate: new Date(2027, 0, 5), billedAt: null },
    { agencyId: "missing", propertyAddress: "No director", completionDate: completing, billedAt: null },
  ];
  (prisma.propertyTransaction.findMany as jest.Mock).mockImplementation(async ({ where }) => {
    const { gte, lt } = where.completionDate;
    return sales.filter(s => s.completionDate >= gte && s.completionDate < lt)
      .map(({ propertyAddress, agencyId }) => ({ propertyAddress, agencyId }));
  });
  (prisma.user.findFirst as jest.Mock).mockImplementation(async ({ where }) =>
    where.agencyId === "missing" ? null : { email: where.agencyId + "@example.invalid" });
  expect(await runCompletionReminders(now)).toEqual({ businesses: 1, emails: 2 });
  expect(prisma.progressionBusiness.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { invoiceRemindDayBefore: true, isTsp: false },
  }));
  expect(prisma.propertyTransaction.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { progressionBusinessId: "office", isDemo: false, status: "active",
      completionDate: { gte: new Date(2027, 0, 4), lt: new Date(2027, 0, 5) } },
    select: { agencyId: true, propertyAddress: true },
  }));
  expect(sendAgentEmail).toHaveBeenCalledTimes(2);
  for (const [agencyId, subject, addresses, absent] of [
    ["first", "2 sales completing tomorrow", ["Alder Lodge", "Willow Close"], /Cedar House/],
    ["second", "Completing tomorrow: Cedar House", ["Cedar House"], /Alder Lodge|Willow Close/],
  ] as const) {
    expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: { agencyId, role: "director" },
      orderBy: { createdAt: "asc" }, select: { email: true } });
    const email = (sendAgentEmail as jest.Mock).mock.calls.find(([m]) => m.agencyId === agencyId)?.[0];
    expect(email).toMatchObject({ to: agencyId + "@example.invalid", subject, replyTo: "office@example.invalid",
      emailType: "completion_reminder", kind: "completion_reminder" });
    for (const body of [email.text, email.html]) {
      for (const address of addresses) expect(body).toContain(address);
      expect(body).toContain("tomorrow");
      expect(body).not.toMatch(absent);
      expect(body).not.toMatch(/invoice|bill|paid|charge|another day|no director/i);
    }
  }
  expect(sendClientInvoice).not.toHaveBeenCalled();
});

it("leaves an opted-out business and its clients alone", async () => {
  (prisma.progressionBusiness.findMany as jest.Mock).mockResolvedValue([]);
  expect(await runCompletionReminders(now)).toEqual({ businesses: 0, emails: 0 });
  expect(prisma.propertyTransaction.findMany).not.toHaveBeenCalled();
  expect(sendAgentEmail).not.toHaveBeenCalled();
  expect(sendClientInvoice).not.toHaveBeenCalled();
});

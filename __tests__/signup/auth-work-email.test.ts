/** @jest-environment node */
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/email", () => ({ isSuppressed: () => false }));
jest.mock("@/lib/email/agent-log", () => ({ sendAgentEmail: jest.fn() }));
jest.mock("@/lib/ratelimit", () => ({ checkAuthLimit: async () => ({ success: true }) }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: jest.fn(), updateMany: jest.fn() },
    verificationToken: {
      deleteMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));
import { verifyWorkEmail } from "@/app/actions/verify-work-email";
import { getServerSession } from "next-auth";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { prisma } from "@/lib/prisma";

const db = prisma as any;
const email = "alex@example.com";
const apple = { accounts: [{ id: "a" }], email: "abc@privaterelay.appleid.com", role: "viewer" };
beforeEach(() => {
  jest.resetAllMocks();
  (getServerSession as jest.Mock).mockResolvedValue({ user: { id: "u", needsSignupCompletion: true } });
  db.user.findUnique.mockResolvedValue(apple);
  db.$transaction.mockImplementation((arg: any) => (typeof arg === "function" ? arg(db) : Promise.all(arg)));
});
test("only an unassigned Apple signup can request a work code", async () => {
  for (const person of [
    { ...apple, accounts: [] },
    { ...apple, agencyId: "agency" },
    { ...apple, email },
  ]) {
    db.user.findUnique.mockResolvedValueOnce(person);
    expect(await verifyWorkEmail(email)).toMatch(/Sign in again/);
  }
  expect(sendAgentEmail).not.toHaveBeenCalled();
});
test("code belongs to one address and is consumed before the update", async () => {
  expect(await verifyWorkEmail(email)).toBeNull();
  const code = (sendAgentEmail as jest.Mock).mock.calls[0][0].text.match(/\b\d{6}\b/)[0];
  const active = db.verificationToken.create.mock.calls[0][0].data;
  db.verificationToken.findFirst.mockResolvedValue(active);
  expect(await verifyWorkEmail("other@example.com", code)).toMatch(/Incorrect/);
  expect(db.user.updateMany).not.toHaveBeenCalled();
  db.verificationToken.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  db.user.findUnique.mockResolvedValueOnce(apple).mockResolvedValueOnce(null);
  db.user.updateMany.mockResolvedValue({ count: 1 });
  expect(await verifyWorkEmail(email, code)).toBeNull();
  expect(await verifyWorkEmail(email, code)).toMatch(/Incorrect/);
  expect(db.user.updateMany).toHaveBeenCalledTimes(1);
});
test("a verified address cannot take over an existing account", async () => {
  await verifyWorkEmail(email);
  const code = (sendAgentEmail as jest.Mock).mock.calls[0][0].text.match(/\b\d{6}\b/)[0];
  db.verificationToken.findFirst.mockResolvedValue(db.verificationToken.create.mock.calls[0][0].data);
  db.verificationToken.deleteMany.mockResolvedValue({ count: 1 });
  db.user.findUnique.mockResolvedValueOnce(apple).mockResolvedValueOnce({ id: "someone-else" });
  expect(await verifyWorkEmail(email, code)).toMatch(/already has an account/);
  expect(db.user.updateMany).not.toHaveBeenCalled();
});

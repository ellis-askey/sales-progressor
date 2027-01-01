/** @jest-environment node */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { resolveAgencySender } from "@/lib/email/agency-sender";
import { getMcpDeliveryMode } from "@/lib/services/mcp-controls";
import { finishSignatureTest, signaturePlan } from "@/lib/services/mcp-signature";

jest.mock("@/lib/prisma", () => ({ prisma: {
  user: { findFirstOrThrow: jest.fn(), findUnique: jest.fn() }, progressionBusinessClient: { findFirstOrThrow: jest.fn() },
} }));
jest.mock("@/lib/services/mcp-reviewed-sale", () => ({}));
jest.mock("@/lib/services/mcp-controls", () => ({ getMcpDeliveryMode: jest.fn() }));
jest.mock("@/lib/email/agency-sender", () => ({ resolveAgencySender: jest.fn() }));
jest.mock("@/lib/email", () => ({
  sendEmail: jest.fn(), isNonDeliverableRecipient: () => false, isSuppressed: (r?: {suppressedBucket?: string}) => !!r?.suppressedBucket,
}));
jest.mock("@/lib/supabase-storage", () => ({ getAgencyLogoUrl: () => null, getSignatureImageUrl: () => null }));
jest.mock("@/lib/progression/flags", () => ({ progressionBusinessesEnabled: () => true }));
const actor = { id: "person", role: "director", agencyId: "agency", progressionBusinessId: null, progressionBusinessRole: null };
const user = { name: "Test Director", email: "self@example.invalid", emailSignatureMode: "CUSTOM", emailSignOff: "Kind regards,",
  emailSignatureHtml: "<div>The office</div>", agency: { name: "Test Agency" } };
const db = prisma as Prisma.TransactionClient;
const change = { operation: "signature", option: { type: "sendTest" } } as const;
const reload = jest.fn(async () => actor);
const send = sendEmail as unknown as jest.Mock;
const sender = resolveAgencySender as unknown as jest.Mock;
const mode = getMcpDeliveryMode as unknown as jest.Mock;
const read = db.user.findFirstOrThrow as unknown as jest.Mock;
const prepare = async () => {
  const review = await signaturePlan(db, actor, change);
  const result = await review.apply("confirmed");
  expect(send).not.toHaveBeenCalled();
  return () => finishSignatureTest(change, result.signatureTest!, reload);
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers().setSystemTime(new Date("2027-01-03T10:00:00Z"));
  reload.mockResolvedValue(actor);
  read.mockResolvedValue(user);
  (db.user.findUnique as unknown as jest.Mock).mockResolvedValue(user);
  sender.mockResolvedValue({ from: "director@example.invalid", replyTo: "office@example.invalid" });
  mode.mockResolvedValue("live");
});
afterEach(() => { jest.useRealTimers(); });

it.each([
  ["accepted", "provider-id"], ["suppressed", { suppressedBucket: "agency" }], ["unconfirmed", undefined],
] as const)("reports %s without inferring receipt and addresses only the account", async (outcome, response) => {
  send.mockResolvedValue(response);
  const run = await prepare();
  await expect(run()).resolves.toBe(outcome);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: user.email, subject: "Your email signature (test)",
    emailType: "signature_test", html: expect.stringContaining("The office") }));
});

it.each(["address", "signature", "sender", "delivery", "greeting"])("blocks a change to %s before handoff", async field => {
  const run = await prepare();
  if (field === "address") read.mockResolvedValue({ ...user, email: "other@example.invalid" });
  if (field === "signature") read.mockResolvedValue({ ...user, emailSignatureHtml: "Other" });
  if (field === "sender") sender.mockResolvedValue({ from: "different@example.invalid" });
  if (field === "delivery") mode.mockResolvedValue("intercept");
  if (field === "greeting") jest.setSystemTime(new Date("2027-01-03T19:00:00Z"));
  await expect(run()).resolves.toBe("blocked");
  expect(send).not.toHaveBeenCalled();
});

it("a held decision cannot send after an environment change", async () => {
  mode.mockResolvedValue("intercept");
  const run = await prepare();
  mode.mockResolvedValue("live");
  await expect(run()).resolves.toBe("held");
  expect(send).not.toHaveBeenCalled();
});

it("lost membership stops a test, and a provider failure cannot claim receipt", async () => {
  const run = await prepare();
  reload.mockRejectedValueOnce(new Error("revoked"));
  await expect(run()).rejects.toThrow("revoked");
  expect(send).not.toHaveBeenCalled();
  const retry = await prepare();
  send.mockRejectedValueOnce(new Error("provider"));
  await expect(retry()).rejects.toThrow("provider");
  expect(send).toHaveBeenCalledTimes(1);
});

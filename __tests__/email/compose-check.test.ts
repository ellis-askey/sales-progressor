/** @jest-environment node */
import { classifyChainSendError } from "@/lib/email";
import { composeCheck } from "@/lib/email/compose-check";
import { sameDigestWindow } from "@/lib/services/confirm-review-queue";
import type { ComposeQueuePayload } from "@/lib/email/compose-queue";
import { prisma } from "@/lib/prisma";

jest.mock("@sendgrid/mail", () => ({ setApiKey: jest.fn() }));
jest.mock("@/lib/email/agency-sender", () => ({}));
jest.mock("@/lib/prisma", () => ({ prisma: {
  propertyTransaction: { findUnique: jest.fn() }, user: { findUnique: jest.fn() },
} }));
jest.mock("@/lib/services/compose-recipients", () => ({
  getComposeContext: async () => ({ fromEmail: "agent@example.invalid", recipients: [] }),
}));

test("confirmed provider rejection permits a fresh chase, ambiguous responses retain the claim", () => {
  expect(classifyChainSendError({ response: { statusCode: 400 } })).toBe("not_sent");
  expect(classifyChainSendError({ code: 429 })).toBe("not_sent");
  expect(classifyChainSendError({ response: { statusCode: 500 } })).toBe("uncertain");
  expect(classifyChainSendError({ code: "ETIMEDOUT" })).toBe("uncertain");
});

const buyer = { id: "buyer", roleType: "purchaser", buyerRoundId: "current", email: "buyer@example.invalid" };
const sale = { status: "active", activeBuyerRoundId: "current", contacts: [buyer] };
const file = prisma.propertyTransaction.findUnique as jest.Mock;
const mail = { createdByRole: "director", createdById: "agent", transactionId: "sale",
  to: ["other@example.invalid"], cc: [], bcc: [], from: "agent@example.invalid",
  attachments: [{ filename: "example.txt", content: "example", type: "text/plain" }] } as unknown as ComposeQueuePayload;
beforeEach(() => {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: "director", agencyId: "agency" });
  file.mockResolvedValue(sale);
});
test.each(["to", "cc", "bcc"])("the %s list is checked against the current people and attachments", async list => {
  const message = { ...mail, [list]: [buyer.email] };
  const scheduled = await composeCheck(message);
  expect(scheduled).toBeTruthy();
  expect(await composeCheck({ ...message, recipientCheck: scheduled! })).toEqual(scheduled);
  expect(await composeCheck({ ...message, attachments: [] })).not.toEqual(scheduled);
  file.mockResolvedValue({ ...sale, contacts: [{ ...buyer, email: "corrected@example.invalid" }] });
  expect(await composeCheck(message)).not.toEqual(scheduled);
  file.mockResolvedValue({ ...sale, purchaserEmailsPaused: true });
  expect(await composeCheck(message)).toBeNull();
  file.mockResolvedValue({ ...sale, activeBuyerRoundId: "replacement" });
  expect(await composeCheck(message)).toBeNull();
  file.mockResolvedValue({ ...sale, activeBuyerRoundId: "replacement", contacts: [buyer, { ...buyer, id: "returning", buyerRoundId: "replacement" }] });
  expect(await composeCheck(message)).not.toEqual(scheduled);
});
test("a combined wording edit cannot postpone a message to another delivery window", () => {
  const times = ["2027-01-05T10:02:00Z", "2027-01-05T10:02:01Z"].map(t => ({ scheduledFor: new Date(t) }));
  expect(sameDigestWindow(times)).toBe(true);
  expect(sameDigestWindow([...times, { scheduledFor: new Date("2027-01-08T10:02:01Z") }])).toBe(false);
});

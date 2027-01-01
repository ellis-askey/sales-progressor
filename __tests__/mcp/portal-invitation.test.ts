/** @jest-environment node */
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { executePortalInviteWithApproval, preparePortalInvite } from "@/lib/services/mcp-invite";
import { sendPortalInviteByToken } from "@/lib/services/portal-invite";

jest.mock("@/lib/prisma", () => ({ prisma: {
  propertyTransaction: { findFirst: jest.fn() },
  contact: { findFirst: jest.fn(), findUnique: jest.fn() },
  outboundMessage: { create: jest.fn() },
  $transaction: (fn: (db: unknown) => Promise<unknown>) => fn(jest.requireMock("@/lib/prisma").prisma),
} }));
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn(), isNonDeliverableRecipient: () => false }));
jest.mock("@/lib/analytics/posthog-server", () => ({ trackServerEvent: jest.fn() }));
jest.mock("@/lib/services/mcp-controls", () => ({ isMcpDeliveryLive: jest.fn() }));
jest.mock("@/lib/email/agency-sender", () => ({ resolveAgencySenderForTransaction: async () => ({ from: "agency@example.invalid" }) }));
jest.mock("@/lib/email/logo-header", () => ({ agencyLogoHeaderHtml: () => "" }));
jest.mock("@/lib/email/brand-theme", () => ({ resolveEmailTheme: () => ({}) }));
jest.mock("@/lib/email/portal-invite", () => ({
  buildPortalInviteEmail: ({ portalUrl }: { portalUrl: string }) => ({ subject: "Invitation", text: "Open " + portalUrl, html: portalUrl }),
}));
jest.mock("@/lib/agency-email/templates", () => ({ resolvePortalInviteContent: jest.fn() }));
jest.mock("@/lib/supabase-storage", () => ({ getAgencyLogoUrl: () => "" }));
jest.mock("@/lib/portal-copy", () => ({ buildGreeting: () => "Hello" }));
jest.mock("@/lib/services/chain-intel", () => ({}));
jest.mock("@/lib/chain/invite", () => ({}));
jest.mock("@/lib/services/chains", () => ({}));
jest.mock("@/lib/mcp/actions/persistence", () => ({
  hashPayload: jest.requireActual("@/lib/mcp/actions/approval").hashPayload,
  consumeApprovalOnTx: async (db: unknown, _: unknown, save: (db: unknown) => Promise<void>) => {
    await save(db);
    return { executed: true };
  },
}));

const file = { id: "file", propertyAddress: "Example Street", agencyId: "agency", agency: { name: "Example" } };
const person = { id: "seller", name: "Sam Sample", roleType: "vendor", email: "client@example.invalid",
  portalToken: "private-token-value", transaction: file };
const selection = { action: "resend" as const, saleId: file.id, contactId: person.id };
const scope = { kind: "agency" as const, agencyIds: ["agency"] };
const origin = "https://portal.example.invalid";
const send = jest.mocked(sendEmail);
const log = prisma.outboundMessage.create as jest.Mock;
const delivery = jest.mocked(isMcpDeliveryLive);

beforeEach(() => {
  jest.resetAllMocks();
  (prisma.propertyTransaction.findFirst as jest.Mock).mockResolvedValue(file);
  (prisma.contact.findFirst as jest.Mock).mockResolvedValue(person);
  (prisma.contact.findUnique as jest.Mock).mockResolvedValue(person);
  log.mockResolvedValue({});
  delivery.mockResolvedValue(true);
});

async function reviewed() {
  const review = await preparePortalInvite(selection, scope, origin, true);
  expect(JSON.stringify(review?.display)).not.toContain(person.portalToken);
  const expected = { action: "invite_to_portal", saleId: file.id, agencyId: "agency", stateVersion: review!.stateVersion,
    payloadHash: hashPayload({ contactId: person.id, action: selection.action }) };
  return { ...selection, scope, expected, ref: "review", token: person.portalToken, idempotencyKey: "once",
    actorUserId: "staff", actorRole: "director", origin, deliveryLive: true };
}

it("records a provider failure once and withholds its raw details", async () => {
  send.mockRejectedValue(new Error("Private provider detail " + person.portalToken));
  const reply = await executePortalInviteWithApproval(await reviewed());
  expect(reply).toEqual({ error: expect.stringMatching(/could not be sent/) });
  expect(JSON.stringify(reply)).not.toMatch(/private|token|provider/i);
  expect(send).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0][0].data).toMatchObject({ status: "failed" });
  expect(log.mock.calls[0][0].data.sentAt).toBeUndefined();
});

it("refuses the last render if it no longer matches the approved copy", async () => {
  const result = await sendPortalInviteByToken(person.portalToken, { origin, actingUserId: "staff",
    actingUserRole: "director", matchesReview: () => false });
  expect(result.ok).toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

it("rechecks the live delivery setting before dispatch", async () => {
  const plan = await reviewed();
  delivery.mockResolvedValue(false);
  expect(await executePortalInviteWithApproval(plan)).toHaveProperty("error");
  expect(send).not.toHaveBeenCalled();
});

it("keeps missing history distinct from an accepted send", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    log.mockRejectedValueOnce(new Error("Test history failure"));
    expect(await executePortalInviteWithApproval(await reviewed())).toMatchObject({ ok: true, held: false, recorded: false });
    expect(send).toHaveBeenCalledTimes(1);
  } finally { error.mockRestore(); }
});

it("records a successful handoff once with no delivery assertion", async () => {
  expect(await executePortalInviteWithApproval(await reviewed())).toEqual({ ok: true, firstName: "Sam", held: false, recorded: true });
  expect(send).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0][0].data).toMatchObject({ status: "sent" });
});

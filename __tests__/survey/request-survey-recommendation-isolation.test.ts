// Finding E: establishes the security coverage for the portal-token authorisation in
// requestSurveyRecommendationAction BEFORE it is allow-listed out of the generic
// access-scope-coverage grep. The token (an unguessable @unique randomUUID v4) is the
// scoping mechanism: it resolves to exactly one Contact, and the transaction is read
// strictly by that contact's own FK — so there is no path from one buyer's token to
// another buyer's records. These tests assert that structurally.

import { requestSurveyRecommendationAction } from "@/app/actions/request-survey-recommendation";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { txOffersTspProviders, hasRequestedSurveyReco } from "@/lib/services/survey-providers";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    contact: { findFirst: jest.fn() },
    propertyTransaction: { findUnique: jest.fn() },
    outboundMessage: { create: jest.fn() },
  },
}));
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn() }));
jest.mock("@/lib/email/agency-sender", () => ({ resolveAgencySenderForTransaction: jest.fn() }));
jest.mock("@/lib/services/survey-providers", () => ({
  txOffersTspProviders: jest.fn(),
  hasRequestedSurveyReco: jest.fn(),
  SURVEY_RECO_REQUEST_SUBJECT: "Surveyor recommendation requested",
}));

const mockContact = prisma.contact.findFirst as jest.Mock;
const mockTx = prisma.propertyTransaction.findUnique as jest.Mock;
const mockOutbound = prisma.outboundMessage.create as jest.Mock;
const mockSend = sendEmail as unknown as jest.Mock;
const mockSender = resolveAgencySenderForTransaction as unknown as jest.Mock;
const mockTsp = txOffersTspProviders as unknown as jest.Mock;
const mockAsked = hasRequestedSurveyReco as unknown as jest.Mock;

const CONTACT_A = { id: "cA", name: "Alex Buyer", email: "alex@example.invalid", phone: null, propertyTransactionId: "txA" };
const TX_A = { id: "txA", propertyAddress: "1 A Road", assignedUser: { id: "uA", name: "Jane Agent", email: "jane@agency.invalid" }, agentUser: null };

beforeEach(() => {
  jest.clearAllMocks();
  mockSender.mockResolvedValue({ from: "agency@agency.invalid" });
  mockTsp.mockResolvedValue(false);
  mockAsked.mockResolvedValue(false);
  mockSend.mockResolvedValue(undefined);
  mockOutbound.mockResolvedValue({});
});

describe("request-survey-recommendation — portal-token isolation", () => {
  test("invalid/empty token: rejected, no DB read, no email", async () => {
    expect(await requestSurveyRecommendationAction("")).toEqual({ ok: false, error: "Invalid token." });
    // @ts-expect-error — exercising a non-string token at the boundary
    expect(await requestSurveyRecommendationAction(undefined)).toEqual({ ok: false, error: "Invalid token." });
    expect(mockContact).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });

  test("contact is resolved ONLY by portalToken — the scoping mechanism", async () => {
    mockContact.mockResolvedValue(null);
    await requestSurveyRecommendationAction("tok-unknown");
    expect(mockContact).toHaveBeenCalledWith(expect.objectContaining({ where: { portalToken: "tok-unknown" } }));
  });

  test("unknown / revoked token (no matching contact): rejected, no transaction read, no email", async () => {
    mockContact.mockResolvedValue(null);
    const r = await requestSurveyRecommendationAction("tok-stale");
    expect(r).toEqual({ ok: false, error: "We couldn't find your details." });
    expect(mockTx).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });

  test("valid token: reads ONLY the token-holder's own transaction (correct association, no cross-tenant path)", async () => {
    mockContact.mockResolvedValue(CONTACT_A);
    mockTx.mockResolvedValue(TX_A);
    const r = await requestSurveyRecommendationAction("tok-A");
    // the transaction is fetched strictly by the matched contact's own FK — never any other id
    expect(mockTx).toHaveBeenCalledTimes(1);
    expect(mockTx).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "txA" } }));
    // permitted action + ownership: emails the file's OWN agent, reply-to the requesting buyer,
    // audit note recorded on the SAME transaction + contact
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ to: "jane@agency.invalid", replyTo: "alex@example.invalid" }));
    expect(mockOutbound).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ transactionId: "txA", contactIds: ["cA"], isAuditNote: true }) }));
    expect(r).toEqual({ ok: true, alreadyAsked: false });
  });

  test("already asked: idempotent, no second email", async () => {
    mockContact.mockResolvedValue(CONTACT_A);
    mockTx.mockResolvedValue(TX_A);
    mockAsked.mockResolvedValue(true);
    const r = await requestSurveyRecommendationAction("tok-A");
    expect(r).toEqual({ ok: true, alreadyAsked: true });
    expect(mockSend).not.toHaveBeenCalled();
    expect(mockOutbound).not.toHaveBeenCalled();
  });

  test("TSP-provider file: not applicable, no email (defence in depth)", async () => {
    mockContact.mockResolvedValue(CONTACT_A);
    mockTx.mockResolvedValue(TX_A);
    mockTsp.mockResolvedValue(true);
    const r = await requestSurveyRecommendationAction("tok-A");
    expect(r).toEqual({ ok: false, error: "Not applicable on this sale." });
    expect(mockSend).not.toHaveBeenCalled();
  });

  test("contact resolved but its transaction is gone: rejected, no email", async () => {
    mockContact.mockResolvedValue(CONTACT_A);
    mockTx.mockResolvedValue(null);
    const r = await requestSurveyRecommendationAction("tok-A");
    expect(r).toEqual({ ok: false, error: "We couldn't find your sale." });
    expect(mockSend).not.toHaveBeenCalled();
  });
});

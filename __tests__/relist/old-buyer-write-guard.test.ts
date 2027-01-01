/**
 * @jest-environment node
 *
 * Old-buyer write protection (audit P1-4).
 *
 * Relist does NOT rotate a superseded buyer's portal token, so their token still
 * resolves. The server actions behind the portal must refuse to let that
 * fallen-through buyer mutate the CURRENT buyer's live round. assertLivePortalRound
 * is the shared guard applied to all six write paths; these tests cover the guard
 * directly plus wiring on two representative actions (one that returns {ok:false},
 * one that throws).
 */

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/command/events/write", () => ({ recordEvent: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    contact: { findUnique: jest.fn(), findFirst: jest.fn() },
    propertyTransaction: { findUnique: jest.fn(), update: jest.fn() },
    portalMessage: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));
// The portal action chain imports lib/email (runs sgMail.setApiKey at module load,
// which throws without a key) and lib/portal/preview (uses React cache(), undefined
// under the jest node env). Mock both to the single export each is used for.
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/lib/services/push", () => ({ pushToContact: jest.fn() }));
jest.mock("@/lib/analytics/posthog-server", () => ({ trackServerEvent: jest.fn() }));
jest.mock("@/lib/email/agency-sender", () => ({
  resolveAgencySenderForTransaction: jest.fn(async () => ({ from: "team@example.invalid" })),
}));
jest.mock("@/lib/portal/preview", () => ({ isAgentPortalView: jest.fn().mockResolvedValue(false) }));

import { assertLivePortalRound, PORTAL_DEAD_ROUND_ERROR } from "@/lib/portal/round-guard";
import { portalSaveCostsAction } from "@/app/actions/portal";
import { sendClientPortalMessage, sendProgressorPortalReply } from "@/lib/services/portal-messages";
import { sendEmail } from "@/lib/email";
import { pushToContact } from "@/lib/services/push";
import { prisma } from "@/lib/prisma";

const p = prisma as any;

function supersededPurchaser() {
  p.contact.findUnique.mockResolvedValue({
    roleType: "purchaser", buyerRoundId: "round_OLD", propertyTransactionId: "t1",
    id: "c_old", name: "Old Buyer", transaction: { id: "t1", activeBuyerRoundId: "round_NEW" },
  });
  p.propertyTransaction.findUnique.mockResolvedValue({ activeBuyerRoundId: "round_NEW" });
}

beforeEach(() => jest.clearAllMocks());

describe("professional replies stay with their named current client", () => {
  const contact = {
    id: "chosen", roleType: "purchaser", name: "Test Buyer", email: "chosen@example.invalid",
    portalToken: "local-token", buyerRoundId: "new", emailBouncedAt: null, unsubscribedAt: null,
    transaction: { activeBuyerRoundId: "new", propertyAddress: "1 Sample Road", agency: { name: "Example" },
      activeBuyerRound: { transactionId: "sale", status: "active" }, buyerRounds: [{ id: "new" }] },
  };
  const post = () => sendProgressorPortalReply("sale", "chosen", "Confirmed wording", "staff", "Team", "Private draft");
  beforeEach(() => {
    p.$transaction.mockImplementation((save: (db: unknown) => unknown) => save(p));
    p.portalMessage.create.mockResolvedValue({ id: "copy" });
    p.contact.findFirst.mockReset().mockResolvedValue(contact);
    (pushToContact as jest.Mock).mockReset().mockResolvedValue({ delivered: 0 });
  });
  it("creates one record and stops after a successful device alert", async () => {
    (pushToContact as jest.Mock).mockResolvedValue({ delivered: 1 });
    await post();
    expect(p.portalMessage.create).toHaveBeenCalledTimes(1);
    expect(p.portalMessage.create.mock.calls[0][0].data).toMatchObject({
      contactId: "chosen", buyerRoundId: "new", content: "Confirmed wording", fromClient: false,
    });
    expect(pushToContact).toHaveBeenCalledWith("chosen", expect.objectContaining({ body: "Confirmed wording" }));
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("uses one backup email to the same buyer only when a device did not receive the alert", async () => {
    await post();
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: contact.email }));
    expect(JSON.stringify((sendEmail as jest.Mock).mock.calls)).not.toContain("Private draft");
  });
  it.each([{ unsubscribedAt: new Date() }, { emailBouncedAt: new Date() }, { portalToken: "replaced" },
    { buyerRoundId: "former" }, { email: "changed@example.invalid" }])("rechecks the backup address and eligibility %o", async changed => {
    p.contact.findFirst.mockResolvedValueOnce(contact).mockResolvedValueOnce(contact).mockResolvedValue({ ...contact, ...changed });
    await post();
    expect(p.portalMessage.create).toHaveBeenCalledTimes(1);
    expect(pushToContact).toHaveBeenCalledTimes(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("keeps the saved post and stops before push if the client loses access", async () => {
    p.contact.findFirst.mockResolvedValueOnce(contact).mockResolvedValue(null);
    await post();
    expect(p.portalMessage.create).toHaveBeenCalledTimes(1);
    expect(pushToContact).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
  it("rejects a withdrawn round even if its pointer has not been replaced yet", async () => {
    p.contact.findFirst.mockResolvedValue({ ...contact, transaction: { ...contact.transaction,
      activeBuyerRound: { transactionId: "sale", status: "withdrawn" } } });
    await expect(post()).rejects.toThrow("Check the current buyer");
    expect(p.portalMessage.create).not.toHaveBeenCalled();
    expect(pushToContact).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("assertLivePortalRound (shared dead-round guard)", () => {
  it("throws for a superseded purchaser (round no longer active)", async () => {
    supersededPurchaser();
    await expect(assertLivePortalRound("tok")).rejects.toThrow(PORTAL_DEAD_ROUND_ERROR);
  });

  it("allows the live purchaser (round matches active)", async () => {
    p.contact.findUnique.mockResolvedValue({ roleType: "purchaser", buyerRoundId: "round_NEW", propertyTransactionId: "t1" });
    p.propertyTransaction.findUnique.mockResolvedValue({ activeBuyerRoundId: "round_NEW" });
    await expect(assertLivePortalRound("tok")).resolves.toBeUndefined();
  });

  it("is a no-op for a vendor (file-level, no round)", async () => {
    p.contact.findUnique.mockResolvedValue({ roleType: "vendor", buyerRoundId: null, propertyTransactionId: "t1" });
    await expect(assertLivePortalRound("tok")).resolves.toBeUndefined();
    expect(p.propertyTransaction.findUnique).not.toHaveBeenCalled();
  });

  it("is a no-op for an unknown token", async () => {
    p.contact.findUnique.mockResolvedValue(null);
    await expect(assertLivePortalRound("tok")).resolves.toBeUndefined();
  });
});

describe("portal write actions reject a superseded buyer", () => {
  it("portalSaveCostsAction returns {ok:false} and does NOT overwrite the live buyer's figures", async () => {
    supersededPurchaser();
    const res = await portalSaveCostsAction({ token: "tok", depositGBP: 50000, mortgageGBP: 200000 });
    expect(res).toEqual({ ok: false });
    expect(p.propertyTransaction.update).not.toHaveBeenCalled();
  });

  it("sendClientPortalMessage throws and does NOT create a message on the live round", async () => {
    supersededPurchaser();
    await expect(sendClientPortalMessage("tok", "hello from the old buyer")).rejects.toThrow(PORTAL_DEAD_ROUND_ERROR);
    expect(p.portalMessage.create).not.toHaveBeenCalled();
  });
});

/**
 * @jest-environment node
 *
 * Relist clears the manual exchange-date override (audit P2/B2, Fix 10A).
 *
 * overridePredictedDate belongs to the PREVIOUS buyer and the portal reads it in
 * preference to expectedExchangeDate. The relist STEP 9 reset cleared
 * expectedExchangeDate / twelveWeekTarget / completionDate but left
 * overridePredictedDate, so the new buyer saw the old buyer's manual target. This
 * drives relistTransactionImpl and asserts the STEP 9 update now nulls it.
 */

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@/lib/command/events/write", () => ({ recordEvent: jest.fn() }));
jest.mock("@/lib/services/reminders", () => ({
  evaluateTransactionReminders: jest.fn().mockResolvedValue(undefined),
  setUkChaseTime: jest.fn(),
}));
jest.mock("@/lib/prisma", () => {
  const prisma: any = {
    propertyTransaction: { findFirst: jest.fn(), update: jest.fn().mockResolvedValue({}) },
    $queryRaw: jest.fn().mockResolvedValue([{ id: "t1" }]),
    buyerRoundIntroArchive: { create: jest.fn().mockResolvedValue({}) },
    buyerRound: { findFirst: jest.fn().mockResolvedValue({ id: "r1" }), findUnique: jest.fn(), update: jest.fn().mockResolvedValue({}), create: jest.fn() },
    milestoneDefinition: { findMany: jest.fn().mockResolvedValue([]) },
    milestoneCompletion: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn().mockResolvedValue({}), createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    contact: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    priceHistory: { create: jest.fn().mockResolvedValue({}) },
    chaseTask: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    reminderLog: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    clientChaseState: { updateMany: jest.fn().mockResolvedValue({ count: 0 }), deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    solicitorChaseState: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    chaseEmailOverride: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    // Previous-buyer resets added with the reactivation/relist work; the relist
    // impl now deletes these for the outgoing buyer (transactions.ts).
    clientMoveInfo: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    advisorChaseState: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    brokerNotification: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
    enquiryTracker: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    enquiryRaiseChase: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    chainLink: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue({}) },
    quoteRequest: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    referral: { findFirst: jest.fn().mockResolvedValue(null), delete: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    transactionHoldPeriod: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    outboundMessage: { create: jest.fn().mockResolvedValue({}) },
    notification: { create: jest.fn().mockResolvedValue({}), createMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };
  prisma.$transaction = jest.fn((cb: any) => cb(prisma));
  return { prisma };
});

import { relistTransactionImpl } from "@/lib/services/relist-transaction";
import { prisma } from "@/lib/prisma";

const p = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
  p.propertyTransaction.findFirst.mockResolvedValue({
    id: "t1", propertyAddress: "1 High St", status: "withdrawn", exchangedAt: null,
    introCallPurchaserNotes: "Call back later", introCallPurchaserNotesAt: null,
    activeBuyerRoundId: "r1", fallThroughReason: "buyer pulled out", purchasePrice: 300000,
    tenure: "freehold", purchaseType: "mortgage", serviceType: "self_managed",
    agencyId: "A", agentUserId: "u1", assignedUserId: null, chainLinkId: null,
  });
  p.buyerRound.findUnique.mockResolvedValue({ id: "r1", roundNumber: 1 });
  p.buyerRound.create.mockResolvedValue({ id: "r2", roundNumber: 2, createdAt: new Date("2026-03-01T00:00:00.000Z") });
  p.contact.create.mockResolvedValue({ id: "c2" });
});

describe("relist STEP 9 reset", () => {
  it("nulls overridePredictedDate alongside the other forecast resets", async () => {
    await relistTransactionImpl(
      { transactionId: "t1", newBuyer: { name: "New Buyer" }, onwardSale: null },
      { scope: { kind: "all" }, userId: "u1", userName: "Agent" } as any,
    );

    // The STEP 9 update is the one that flips status back to active.
    const step9 = p.propertyTransaction.update.mock.calls
      .map((c: any[]) => c[0])
      .find((arg: any) => arg?.data?.status === "active");

    expect(step9).toBeTruthy();
    expect(step9.data.overridePredictedDate).toBeNull();
    // The adjacent forecast resets are still present (regression guard).
    expect(step9.data.completionDate).toBeNull();
    expect(step9.data.expectedExchangeDate).toBeInstanceOf(Date);
  });

  it("clears the previous buyer's carried-over fields on relist (2026-09-28)", async () => {
    await relistTransactionImpl(
      { transactionId: "t1", newBuyer: { name: "New Buyer" }, onwardSale: null },
      { scope: { kind: "all" }, userId: "u1", userName: "Agent" } as any,
    );

    const step9 = p.propertyTransaction.update.mock.calls
      .map((c: any[]) => c[0])
      .find((arg: any) => arg?.data?.status === "active");
    expect(step9).toBeTruthy();

    // Buyer money / circumstances no longer bleed into the new sale.
    expect(step9.data.clientDepositGBP).toBeNull();
    expect(step9.data.clientMortgageGBP).toBeNull();
    expect(step9.data.clientFirstTimeBuyer).toBeNull();
    expect(step9.data.clientAdditionalProperty).toBeNull();
    expect(step9.data.clientCompletionFundsSent).toBeNull();
    expect(step9.data.clientOtherFundsSentGBP).toBeNull();
    // Surveyor/valuer names, buyer intro flag, WhatsApp link, enquiry pause.
    expect(step9.data.bookedSurveyorName).toBeNull();
    expect(step9.data.bookedValuerName).toBeNull();
    expect(step9.data.introCallPurchaserCompletedAt).toBeNull();
    expect(step9.data.introCallPurchaserNotes).toBeNull();
    expect(step9.data.introCallPurchaserNotesAt).toBeNull();
    expect(p.buyerRoundIntroArchive.create).toHaveBeenCalledWith({
      data: { buyerRoundId: "r1", notes: "Call back later", notesAt: null },
    });
    expect(step9.data.introCallVendorNotes).toBeUndefined();
    expect(step9.data.introCallVendorNotesAt).toBeUndefined();
    expect(step9.data.whatsappGroupInviteUrl).toBeNull();
    expect(step9.data.enquiryChasePaused).toBe(false);
    // Seller's intro is NOT touched (seller carries across buyers).
    expect(step9.data.introCallVendorCompletedAt).toBeUndefined();

    // Solicitor-chase rows + solicitor chase-edits swept; open quotes expired.
    expect(p.solicitorChaseState.deleteMany).toHaveBeenCalled();
    expect(p.chaseEmailOverride.deleteMany).toHaveBeenCalled();
    expect(p.quoteRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "expired" }) }),
    );
  });
});

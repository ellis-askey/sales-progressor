/**
 * @jest-environment node
 *
 * Dead-round SEND guard (2026-12-22 breach audit). After a relist, the previous
 * (fallen-through) buyer stays on the file as a purchaser Contact carrying the
 * OLD round's buyerRoundId, still portalEligible with a live email + portalToken
 * (and potentially a push subscription). A confirmed breach reached that past
 * buyer because a client-send path didn't exclude archived rounds.
 *
 * `pushToTransaction` is the single root cause behind the push leak class — six
 * callers fan out through it (milestone confirm, exchange/completion, visible
 * update, portal self-confirm, provisional-booking). This locks the central
 * guard: a superseded-round purchaser is never a push recipient, while the
 * vendor and the active-round buyer always are.
 *
 * If a future edit drops the active-round filter in pushToTransaction, this test
 * fails before it ships.
 */

jest.mock("web-push", () => ({
  __esModule: true,
  default: { setVapidDetails: jest.fn(), sendNotification: jest.fn().mockResolvedValue({}) },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    propertyTransaction: { findUnique: jest.fn() },
    contact: { findMany: jest.fn() },
    portalPushSubscription: { findMany: jest.fn() },
  },
}));

import { pushToTransaction } from "@/lib/services/push";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { prisma } from "@/lib/prisma";

const p = prisma as unknown as {
  propertyTransaction: { findUnique: jest.Mock };
  contact: { findMany: jest.Mock };
  portalPushSubscription: { findMany: jest.Mock };
};

const ACTIVE = "round-2";
const ARCHIVED = "round-1";

beforeAll(() => {
  // getWebPush() reads these at call time; with web-push mocked the values are
  // never validated, they just need to be present so getWebPush() is non-null.
  process.env.VAPID_PUBLIC_KEY = "test-pub";
  process.env.VAPID_PRIVATE_KEY = "test-priv";
});

beforeEach(() => {
  jest.clearAllMocks();
  // No device subscriptions: pushToContact short-circuits after the per-contact
  // lookup, so the lookup's contactId args tell us exactly who was targeted.
  p.portalPushSubscription.findMany.mockResolvedValue([]);
});

describe("pushToTransaction dead-round guard", () => {
  it("never pushes to a superseded previous-round buyer, but does reach the vendor + active-round buyer", async () => {
    p.propertyTransaction.findUnique.mockResolvedValue({ activeBuyerRoundId: ACTIVE });
    p.contact.findMany.mockResolvedValue([
      { id: "vendor-1", portalToken: "tok-v", roleType: "vendor", buyerRoundId: null },
      { id: "buyer-active", portalToken: "tok-a", roleType: "purchaser", buyerRoundId: ACTIVE },
      { id: "buyer-old", portalToken: "tok-o", roleType: "purchaser", buyerRoundId: ARCHIVED },
    ]);

    await pushToTransaction("tx-1", { title: "Contracts exchanged!", body: "x", urlPath: "/progress" });

    const targeted = p.portalPushSubscription.findMany.mock.calls.map((c) => c[0].where.contactId);
    expect(targeted).toContain("vendor-1");
    expect(targeted).toContain("buyer-active");
    expect(targeted).not.toContain("buyer-old"); // the breach: must never be pushed
  });

  it("honours an explicit audience AND still excludes the archived buyer", async () => {
    p.propertyTransaction.findUnique.mockResolvedValue({ activeBuyerRoundId: ACTIVE });
    p.contact.findMany.mockResolvedValue([
      { id: "buyer-active", portalToken: "tok-a", roleType: "purchaser", buyerRoundId: ACTIVE },
      { id: "buyer-old", portalToken: "tok-o", roleType: "purchaser", buyerRoundId: ARCHIVED },
    ]);

    // Even if a stale audience list names the old buyer, the round filter wins.
    await pushToTransaction("tx-1", { title: "t", body: "b", urlPath: "/progress" }, ["buyer-old", "buyer-active"]);

    const targeted = p.portalPushSubscription.findMany.mock.calls.map((c) => c[0].where.contactId);
    expect(targeted).toEqual(["buyer-active"]);
  });

  it("legacy pre-rounds files (null active round) still notify everyone", async () => {
    p.propertyTransaction.findUnique.mockResolvedValue({ activeBuyerRoundId: null });
    p.contact.findMany.mockResolvedValue([
      { id: "vendor-1", portalToken: "tok-v", roleType: "vendor", buyerRoundId: null },
      { id: "buyer-1", portalToken: "tok-b", roleType: "purchaser", buyerRoundId: null },
    ]);

    await pushToTransaction("tx-1", { title: "t", body: "b", urlPath: "/progress" });

    const targeted = p.portalPushSubscription.findMany.mock.calls.map((c) => c[0].where.contactId);
    expect(targeted).toEqual(expect.arrayContaining(["vendor-1", "buyer-1"]));
  });
});

describe("manual-send dead-round email set (compose + manual-chase routes)", () => {
  // Both the manual compose action (sendComposedEmail) and the manual chase route
  // (/api/chase/send-email) send to a free-chosen To/Cc, so they build a set of
  // "archived-round purchaser" emails and refuse to send to any of them. This
  // locks the derivation those guards use: a fallen-through buyer's address lands
  // in the blocked set; the active buyer's and the seller's never do.
  const activeRound = ACTIVE;
  const fileContacts = [
    { email: "seller@x.com", roleType: "vendor", buyerRoundId: null },
    { email: "current-buyer@x.com", roleType: "purchaser", buyerRoundId: ACTIVE },
    { email: "OLD-buyer@x.com", roleType: "purchaser", buyerRoundId: ARCHIVED },
  ];

  const deadRoundEmails = new Set(
    fileContacts
      .filter((c) => !isActiveRoundContact({ roleType: "purchaser", buyerRoundId: c.buyerRoundId }, activeRound))
      .filter((c) => c.roleType === "purchaser")
      .map((c) => c.email.toLowerCase()),
  );

  it("blocks the fallen-through buyer's address (case-insensitive)", () => {
    expect(deadRoundEmails.has("old-buyer@x.com")).toBe(true);
  });
  it("never blocks the current buyer or the seller", () => {
    expect(deadRoundEmails.has("current-buyer@x.com")).toBe(false);
    expect(deadRoundEmails.has("seller@x.com")).toBe(false);
  });
});

describe("isActiveRoundContact (shared send-guard helper)", () => {
  it("drops a purchaser on an archived round", () => {
    expect(isActiveRoundContact({ roleType: "purchaser", buyerRoundId: ARCHIVED }, ACTIVE)).toBe(false);
  });
  it("keeps the active-round purchaser, vendors, and legacy null-round contacts", () => {
    expect(isActiveRoundContact({ roleType: "purchaser", buyerRoundId: ACTIVE }, ACTIVE)).toBe(true);
    expect(isActiveRoundContact({ roleType: "vendor", buyerRoundId: null }, ACTIVE)).toBe(true);
    expect(isActiveRoundContact({ roleType: "purchaser", buyerRoundId: null }, ACTIVE)).toBe(true);
    expect(isActiveRoundContact({ roleType: "purchaser", buyerRoundId: ARCHIVED }, null)).toBe(true);
  });
});

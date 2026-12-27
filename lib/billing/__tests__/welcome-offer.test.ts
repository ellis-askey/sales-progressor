/** @jest-environment node */
import type { Prisma } from "@prisma/client";
import { getDefaultCard } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import {
  AgencyCardRequired,
  requireCardForAdditionalSale,
  readEnrolment,
  claimFirstExchange,
} from "../welcome-offer";
import { WELCOME_EXCHANGE_VERSION, isFlatFiftyVersion, CURRENT_PRICING_VERSION } from "../pricing-version";
jest.mock("@/lib/prisma", () => ({ prisma: { agencyExchangeOffer: { findUnique: jest.fn() } } }));
jest.mock("@/lib/stripe", () => ({ getDefaultCard: jest.fn() }));

test("the offer does not reprice historic sales or an existing agency", async () => {
  expect(isFlatFiftyVersion(CURRENT_PRICING_VERSION)).toBe(false);
  expect(isFlatFiftyVersion(WELCOME_EXCHANGE_VERSION)).toBe(true);
  const find = prisma.agencyExchangeOffer.findUnique as jest.Mock;
  find.mockResolvedValueOnce(null);
  expect(await readEnrolment("old")).toBeNull();
  find.mockResolvedValue({ agency: { feeTier: "standard", stripeCustomerId: "cus" } });
  (getDefaultCard as jest.Mock)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ expYear: 2000, expMonth: 1 })
    .mockResolvedValueOnce({ expYear: 2099, expMonth: 12 });
  expect(await readEnrolment("new")).toEqual({ customer: null });
  expect(await readEnrolment("new")).toEqual({ customer: null });
  expect(await readEnrolment("new")).toEqual({ customer: "cus" });
});
test("a first file can start without a card, a second requires this agency’s current card", async () => {
  const count = jest.fn().mockResolvedValueOnce(0).mockResolvedValue(1);
  const check = jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1);
  const lock = jest.fn().mockResolvedValue([{ awardedSaleId: null }]);
  const db = {
    $queryRaw: lock,
    agency: { count: check },
    propertyTransaction: { count },
  } as unknown as Prisma.TransactionClient;
  await requireCardForAdditionalSale(db, "a", null);
  expect(count).toHaveBeenCalledWith({
    where: {
      agencyId: "a",
      isDemo: false,
      progressionBusinessId: null,
      status: { in: ["active", "on_hold"] },
    },
  });
  await expect(requireCardForAdditionalSale(db, "a", null)).rejects.toThrow(AgencyCardRequired);
  await expect(requireCardForAdditionalSale(db, "a", "old")).rejects.toThrow(AgencyCardRequired);
  await requireCardForAdditionalSale(db, "a", "new");
  lock.mockResolvedValueOnce([{ awardedSaleId: "used" }]);
  count.mockResolvedValue(0);
  await expect(requireCardForAdditionalSale(db, "a", null)).rejects.toThrow(AgencyCardRequired);
});
test("only the winning file receives the allowance, including retries", async () => {
  const mark = jest.fn(),
    claim = jest.fn();
  const db = {
    agencyExchangeOffer: { updateMany: claim, findUniqueOrThrow: async () => ({ awardedSaleId: "first" }) },
    propertyTransaction: { updateMany: mark },
  } as unknown as Prisma.TransactionClient;
  const when = new Date();
  expect(await claimFirstExchange(db, "a", "second", when)).toBe(false);
  expect(mark).not.toHaveBeenCalled();
  expect(await claimFirstExchange(db, "a", "first", when)).toBe(true);
  expect(claim).toHaveBeenLastCalledWith({
    where: { agencyId: "a", awardedSaleId: null },
    data: { awardedSaleId: "first", awardedAt: when },
  });
  expect(mark).toHaveBeenCalledWith({
    where: { id: "first", billedAtExchange: null },
    data: { freeOnExchange: true },
  });
});

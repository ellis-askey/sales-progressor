/** @jest-environment node */
import type { Prisma } from "@prisma/client";
import { businessChange, personalChange } from "@/lib/mcp/actions/account-requests";
import { clientPlan, readClientAgencies, rateReview } from "@/lib/services/mcp-client-agencies";
import { validatedFeeTerms } from "@/lib/progression/client-fees";

const admin = { role: "director", agencyId: "office", progressionBusinessId: null, progressionBusinessRole: null };
const member = { role: "sales_progressor", agencyId: null, progressionBusinessId: "business", progressionBusinessRole: "progressor" };
const change = { operation: "removeClient", clientRef: "client" } as const;

it("never treats a director or a progressor as the owner of a client or looks up the requested client", async () => {
  const query = jest.fn();
  const db = { $queryRaw: query, progressionBusinessClient: { findMany: query } } as unknown as Prisma.TransactionClient;
  for (const role of [admin, member, { ...member, progressionBusinessRole: "owner", agencyId: "office" }]) {
    await expect(clientPlan(db, { ...role, id: "unrelated" }, change)).rejects.toThrow();
    await expect(readClientAgencies(db, role, {})).rejects.toThrow();
  }
  expect(query).not.toHaveBeenCalled();
});

it("restricts client inputs to one business action with no role, login, recipient or flag overrides", () => {
  expect(businessChange.safeParse(change).success).toBe(true);
  expect(personalChange.safeParse(change).success).toBe(false);
  const name = { operation: "contactName", contactRef: "contact", clientRef: "agency", name: "Test" };
  expect(businessChange.safeParse(name).success).toBe(true);
  for (const override of [{ role: "director" }, { email: "unrelated@example.invalid" }, { password: "x" },
      { name: "a".repeat(101) }, { provisionedByBusiness: true }, { seeAllFiles: true }, { contactRef: "" }]) {
    expect(businessChange.safeParse({ ...name, ...override }).success).toBe(false);
  }
});

it("only accepts explicit managed creation, existing agency request or pending withdrawal", () => {
  const brand = { operation: "addClient", agentName: "Example Test", agentEmail: " user@fixture.example ", agencyName: "Agency" };
  const connect = { operation: "requestClient", email: "Owner@EXAMPLE.invalid", feePence: 20001 };
  const withdraw = { operation: "withdrawClientRequest", requestRef: "pending" };
  expect(businessChange.parse(brand)).toMatchObject({ agentEmail: "user@fixture.example" });
  expect(businessChange.parse(connect)).toMatchObject({ email: "owner@example.invalid" });
  expect(businessChange.parse(withdraw)).toEqual(withdraw);
  for (const form of [brand, connect, withdraw]) {
    expect(personalChange.safeParse(form).success).toBe(false);
    for (const extra of [{ role: "director" }, { clientRef: "old" }, { password: "x" }, { provider: "manual" },
        { feePence: 0 }, { feePence: 0.1 }, { feePence: -1 }, { feePence: 1e20 }, { businessId: "other" },
        { userId: "old" }, { setupUrl: "any" }, { noInvite: true }]) {
      expect(businessChange.safeParse({ ...form, ...extra }).success).toBe(false);
    }
  }
});

it("shows every band in pounds including a zero price and the final overflow rule", () => {
  const bands = [{ uptoPence: 10000000, pence: 0 }, { uptoPence: 22000000, pence: 23975 }];
  expect(rateReview({ type: "tiered", bands })).toEqual(
    "Up to £100,000.00 · £0.00\nUp to £220,000.00 · £239.75 (also above this price)");
  expect(validatedFeeTerms({ type: "tiered", bands: [...bands].reverse() })).toBeNull();
  expect(rateReview({ type: "flat", pence: Number.MAX_SAFE_INTEGER })).toBe("£90,071,992,547,409.91 per sale");
  expect(rateReview({ type: "percent", bps: 25 })).toBe("0.25% of sale price");
  expect(rateReview({ type: "tenure", freeholdPence: 12000, leaseholdPence: 12012 })).toBe("£120.00 freehold, £120.12 leasehold");
});

it("declines fractional pennies and unrecognised terms without guessing", () => {
  for (const rate of [{ type: "percent", bps: 10001 }, { type: "flat", pence: 1.5 },
    { type: "tiered", bands: [{ pence: 234 }] }, { type: "flat", pence: 0, recipient: "someone" }]) {
    expect(businessChange.safeParse({ operation: "clientRate", clientRef: "agency", rate }).success).toBe(false);
  }
});

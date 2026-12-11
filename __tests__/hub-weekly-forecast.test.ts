/** @jest-environment node */

jest.mock("@/lib/prisma", () => ({
  prisma: {
    propertyTransaction: { findMany: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}));
import { prisma } from "@/lib/prisma";
import { getHubWeeklyForecast } from "@/lib/services/hub";
import type { AgentVisibility } from "@/lib/services/agent";

const findSales = jest.mocked(prisma.propertyTransaction.findMany);
const viewer: AgentVisibility = { agencyId: "fixture-agency", userId: "fixture-user", seeAll: false, firmName: null };

beforeEach(() => {
  jest.useFakeTimers();
  findSales.mockReset().mockResolvedValue([]);
  jest.mocked(prisma.user.findUnique).mockResolvedValue(null);
});

afterEach(() => jest.useRealTimers());

it.each([
  ["2026-01-05T23:59:59Z", "2026-01-05T00:00:00Z", "2026-02-09T00:00:00Z"],
  ["2026-07-05T23:00:00Z", "2026-07-05T23:00:00Z", "2026-08-09T23:00:00Z"],
  ["2026-03-23T16:00:00Z", "2026-03-23T00:00:00Z", "2026-04-26T23:00:00Z"],
  ["2026-10-19T16:00:00Z", "2026-10-18T23:00:00Z", "2026-11-23T00:00:00Z"],
])("queries only eligible effective dates at %s and retains scope and confirmation checks", async (now, start, end) => {
  jest.setSystemTime(new Date(now));
  await getHubWeeklyForecast(viewer);

  const effectiveDateRange = { gte: new Date(start), lt: new Date(end) };
  expect(findSales.mock.calls[1][0]?.where).toMatchObject({
    status: "active",
    AND: [
      {
        agencyId: viewer.agencyId,
        OR: [{ agentUserId: viewer.userId }, { assignedUserId: viewer.userId }],
      },
      {
        OR: [
          { overridePredictedDate: effectiveDateRange },
          { overridePredictedDate: null, expectedExchangeDate: effectiveDateRange },
        ],
      },
    ],
    NOT: { milestoneCompletions: { some: {
      state: "complete",
      milestoneDefinition: { code: { in: ["VM19", "PM26"] } },
      OR: [{ buyerRoundId: null }],
    } } },
  });
});

it.each([
  ["2026-03-23T16:00:00Z", "2026-03-29T22:59:59.999Z", "2026-03-29T23:00:00Z"],
  ["2026-10-19T16:00:00Z", "2026-10-25T23:59:59.999Z", "2026-10-26T00:00:00Z"],
])("allocates by London Monday and uses an override ahead of the prediction at %s", async (now, before, monday) => {
  jest.setSystemTime(new Date(now));
  const feeInputs = { serviceType: "self_managed", agentFeeAmount: 25000 };
  findSales.mockResolvedValueOnce([]).mockResolvedValueOnce([
    { ...feeInputs, propertyAddress: "Automatic", expectedExchangeDate: new Date(before), overridePredictedDate: null },
    { ...feeInputs, propertyAddress: "Overridden", expectedExchangeDate: new Date(before), overridePredictedDate: new Date(monday) },
  ] as Awaited<ReturnType<typeof prisma.propertyTransaction.findMany>>);

  const weeks = await getHubWeeklyForecast(viewer);
  expect(weeks.map(({ label }) => label)).toEqual(["This wk", "+1w", "+2w", "+3w", "+4w"]);
  expect(weeks.map(({ count }) => count)).toEqual([1, 1, 0, 0, 0]);
  expect(weeks.map(({ feesPence }) => feesPence)).toEqual([25000, 25000, 0, 0, 0]);
  expect(weeks[0].files).toEqual([{ address: "Automatic", feePence: 25000 }]);
  expect(weeks[1].files).toEqual([{ address: "Overridden", feePence: 25000 }]);
});

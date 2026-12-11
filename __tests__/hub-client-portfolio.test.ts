/** @jest-environment node */

jest.mock("@/lib/prisma", () => ({ prisma: {
  propertyTransaction: { findMany: jest.fn() },
  progressionBusinessClient: { findMany: jest.fn(), count: jest.fn() },
} }));
jest.mock("@/lib/services/progression-clients", () => ({ resolveBusinessMember: jest.fn() }));
jest.mock("@/lib/progression/flags", () => ({ progressionBusinessesEnabled: jest.fn() }));
jest.mock("@/lib/supabase-storage", () => ({ getAgencyLogoUrl: (path: string | null) => path && `https://fixture.invalid/${path}` }));

import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { activeClientPortfolioWhere } from "@/lib/progression/client-portfolio";
import { getFutureGlassClientPortfolio } from "@/lib/services/hub-client-portfolio";
import { resolveBusinessMember } from "@/lib/services/progression-clients";
import type { AgentVisibility } from "@/lib/services/agent";

const viewer: AgentVisibility = { userId: "member", agencyId: "", businessId: "business", firmName: null, seeAll: true };
const session = (canViewAllFiles: boolean) => ({
  user: { id: "member", role: "sales_progressor", canViewAllFiles },
}) as Session;
const sales = jest.mocked(prisma.propertyTransaction.findMany);
const rates = jest.mocked(prisma.progressionBusinessClient.findMany);
const member = jest.mocked(resolveBusinessMember);
const enabled = jest.mocked(progressionBusinessesEnabled);
const sampleSale = { tenure: null, agency: { name: "Test Agency", logoPath: "agency.png", logoTileColor: null, emailTheme: { buttonColor: "#345678" } } };

beforeEach(() => {
  jest.resetAllMocks();
  enabled.mockReturnValue(true);
  member.mockResolvedValue({ businessId: "business", userId: "member", isOwner: false });
  jest.mocked(prisma.progressionBusinessClient.count).mockResolvedValue(5);
  sales.mockResolvedValue([
    { ...sampleSale, agencyId: "partial", purchasePrice: 25_000_000 },
    { ...sampleSale, agencyId: "partial", purchasePrice: null },
    { ...sampleSale, agencyId: "zero", purchasePrice: 18_000_000 },
    { ...sampleSale, agencyId: "missing", purchasePrice: null },
    { ...sampleSale, agencyId: "unlinked", purchasePrice: 19_000_000 },
  ] as unknown as Awaited<ReturnType<typeof prisma.propertyTransaction.findMany>>);
  rates.mockResolvedValue([
    { agencyId: "partial", feeModel: { type: "percent", bps: 10 }, removedAt: null },
    { agencyId: "zero", feeModel: { type: "flat", pence: 0 }, removedAt: null },
    { agencyId: "missing", feeModel: null, removedAt: null },
  ] as Awaited<ReturnType<typeof prisma.progressionBusinessClient.findMany>>);
});

it("returns precise owner fee states, recorded prices and authorised destinations", async () => {
  member.mockResolvedValue({ businessId: "business", userId: "member", isOwner: true });
  const result = await getFutureGlassClientPortfolio(session(false), viewer);
  expect(result?.agenciesHref).toBe("/agent/clients");
  expect(result?.connectedAgencyCount).toBe(5);
  expect(result?.rows).toMatchObject([
    { agencyId: "partial", activeSales: 2, pipelinePence: 25_000_000, pricedSales: 1,
      logoUrl: "https://fixture.invalid/agency.png", brandColor: "#345678", filesHref: "/agent/transactions?clientAgency=partial",
      fee: { kind: "estimated", pence: 25_000, calculatedSales: 1 } },
    { agencyId: "zero", fee: { kind: "estimated", pence: 0, calculatedSales: 1 } },
    { agencyId: "missing", pricedSales: 0, fee: { kind: "missing", href: "/agent/clients/missing#client-progression-fees" } },
    { agencyId: "unlinked", fee: { kind: "missing" } },
  ]);
  expect(result?.rows[3].fee).not.toHaveProperty("href");
  expect(sales.mock.calls[0][0]?.where).toEqual({ progressionBusinessId: "business", status: "active", isDemo: false });
  expect(activeClientPortfolioWhere("business", "partial")).toEqual({ ...sales.mock.calls[0][0]?.where, agencyId: "partial" });
});

it("omits fee information and skips rate lookup for a see-all member", async () => {
  const result = await getFutureGlassClientPortfolio(session(true), viewer);
  expect(result?.rows).toHaveLength(4);
  expect(result).not.toHaveProperty("agenciesHref");
  expect(result?.rows.every((row) => !("fee" in row))).toBe(true);
  expect(rates).not.toHaveBeenCalled();
});

it("gates assigned-only, foreign, non-external and feature-disabled viewers before portfolio reads", async () => {
  expect(await getFutureGlassClientPortfolio(session(false), viewer)).toBeNull();
  expect(await getFutureGlassClientPortfolio(session(true), { ...viewer, businessId: "another" })).toBeNull();
  member.mockResolvedValue(null);
  expect(await getFutureGlassClientPortfolio(session(true), viewer)).toBeNull();
  enabled.mockReturnValue(false);
  expect(await getFutureGlassClientPortfolio(session(true), viewer)).toBeNull();
  expect(sales).not.toHaveBeenCalled();
  expect(rates).not.toHaveBeenCalled();
});

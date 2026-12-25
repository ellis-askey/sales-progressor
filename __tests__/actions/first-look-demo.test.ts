import { getOrCreateDemoSaleAction } from "@/app/actions/demo";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { createDemoSale } from "@/lib/services/demo-sale";

jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { propertyTransaction: { count: jest.fn(), findFirst: jest.fn() } },
}));
jest.mock("@/lib/services/demo-sale", () => ({
  DEMO_PRESET: { address: "14 Beaumont Rise" }, createDemoSale: jest.fn(),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));

const files = prisma.propertyTransaction;
beforeEach(() => {
  jest.resetAllMocks();
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: "owner", agencyId: "agency" } });
  (files.count as jest.Mock).mockResolvedValue(0);
});

test("a new demo is created for the signed-in agency only", async () => {
  (createDemoSale as jest.Mock).mockResolvedValue("demo");
  await expect(getOrCreateDemoSaleAction()).resolves.toEqual({ transactionId: "demo" });
  expect(createDemoSale).toHaveBeenCalledWith({ agencyId: "agency", agentUserId: "owner" });
});

test("reopening the demo prefers its main file over another link", async () => {
  (files.findFirst as jest.Mock).mockResolvedValueOnce({ id: "main" }).mockResolvedValueOnce({ id: "other" });
  await expect(getOrCreateDemoSaleAction()).resolves.toEqual({ transactionId: "main" });
  expect(files.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { agencyId: "agency", isDemo: true, demoKind: { not: "portal_preview" }, propertyAddress: "14 Beaumont Rise" },
  }));
  expect(createDemoSale).not.toHaveBeenCalled();
});

test("a real sale prevents demo creation", async () => {
  (files.count as jest.Mock).mockResolvedValue(1);
  await expect(getOrCreateDemoSaleAction()).rejects.toThrow("already have a sale");
  expect(createDemoSale).not.toHaveBeenCalled();
});

test("a non-agency account cannot access a demo", async () => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: "other" } });
  await expect(getOrCreateDemoSaleAction()).rejects.toThrow("agency accounts");
  expect(files.findFirst).not.toHaveBeenCalled();
  expect(createDemoSale).not.toHaveBeenCalled();
});

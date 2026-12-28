/** @jest-environment node */
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { welcomeContext } from "../context";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";

jest.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: jest.fn() } } }));
jest.mock("@/lib/supabase-storage", () => ({ getAgencyLogoUrl: jest.fn((path: string) => "/assets/" + path) }));
jest.mock("@/lib/progression/flags", () => ({
  progressionBusinessesEnabled: () => true,
  outsourcedIntakeEnabled: () => false,
}));
jest.mock("@/lib/services/progression-clients", () => ({ getInvitingProgressor: async () => null }));

const firm = { id: "firm", name: "Rose & Vale", logoPath: "local.svg", logoTileColor: "#fefefe" };
const director = { user: { id: "user", role: "director", agencyId: firm.id } } as Session;
beforeEach(() => jest.clearAllMocks());

test("an agency with the same name as a sample still uses its own artwork", async () => {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: "director", agency: firm });
  await expect(welcomeContext(director)).resolves.toMatchObject({
    company: firm.name, logoUrl: "/assets/local.svg", logoTile: firm.logoTileColor,
  });
});

test.each([
  { logoPath: null },
  { emailTheme: { logoMode: "wordmark" } },
  { emailTheme: { logoMode: "monogram" } },
])("a sender can use their name without an uploaded image %j", async (settings) => {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: "director", agency: { ...firm, ...settings } });
  await expect(welcomeContext(director)).resolves.toMatchObject({ company: firm.name, logoUrl: null, logoTile: null });
  expect(getAgencyLogoUrl).not.toHaveBeenCalled();
});

test("an unrelated agency cannot supply the sender mark", async () => {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: "director", agency: { ...firm, id: "other" } });
  await expect(welcomeContext(director)).resolves.toBeNull();
  expect(getAgencyLogoUrl).not.toHaveBeenCalled();
});

test("progression businesses keep their own name when a client agency has a logo", async () => {
  (prisma.user.findUnique as jest.Mock).mockResolvedValue({
    role: "sales_progressor", progressionBusinessRole: "owner", agency: firm,
    progressionBusiness: { id: "business", name: "Orchard Progression" },
  });
  const account = { user: { id: "user", role: "sales_progressor" } } as Session;
  await expect(welcomeContext(account)).resolves.toMatchObject({ company: "Orchard Progression", logoUrl: null });
  expect(getAgencyLogoUrl).not.toHaveBeenCalled();
});

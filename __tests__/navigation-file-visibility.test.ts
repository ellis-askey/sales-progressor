/** @jest-environment node */

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn(async () => ({ user: { id: "viewer" } })) }));
jest.mock("@/lib/services/push", () => ({ pushToUser: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: jest.fn(), update: jest.fn() } } }));

import { revalidatePath } from "next/cache";
import { updateFileViewMode } from "@/app/actions/agent-preferences";
import { prisma } from "@/lib/prisma";
import { readFileViewMode, resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";

it("retains the all-sales default and persists Mine through the existing action and layout refresh", async () => {
  const user = { role: "director", canViewAllFiles: false, firmName: null, agentPreferences: { other: true } };
  jest.mocked(prisma.user.findUnique).mockResolvedValue(user as unknown as Awaited<ReturnType<typeof prisma.user.findUnique>>);
  expect(readFileViewMode(user.agentPreferences)).toBe("all");
  expect((await resolveAgentVisibility("viewer", "agency")).seeAll).toBe(true);

  await expect(updateFileViewMode("mine")).resolves.toEqual({ ok: true, mode: "mine" });
  expect(prisma.user.update).toHaveBeenCalledWith({
    where: { id: "viewer" },
    data: { agentPreferences: { other: true, fileViewMode: "mine" } },
  });
  expect(revalidatePath).toHaveBeenCalledWith("/agent", "layout");
  const persisted = { ...user, agentPreferences: { ...user.agentPreferences, fileViewMode: "mine" } };
  jest.mocked(prisma.user.findUnique).mockResolvedValue(persisted as unknown as Awaited<ReturnType<typeof prisma.user.findUnique>>);
  expect((await resolveAgentVisibility("viewer", "agency")).seeAll).toBe(false);
});

it.each([true, false])("never widens a negotiator beyond the existing grant (%s)", async (granted) => {
  jest.mocked(prisma.user.findUnique).mockResolvedValue({
    role: "negotiator", canViewAllFiles: granted, firmName: null, agentPreferences: { fileViewMode: "all" },
  } as unknown as Awaited<ReturnType<typeof prisma.user.findUnique>>);
  expect((await resolveAgentVisibility("viewer", "agency")).seeAll).toBe(granted);
});

it("keeps a sales progressor on the existing internal scope resolver", () => {
  const assigned = resolveInternalVisibility("progressor", "sales_progressor");
  expect(assigned.internalMode).toBe("assigned");
  expect(assigned.viewMode).toBeUndefined();
});

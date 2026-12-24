/** @jest-environment node */
import { getServerSession } from "next-auth";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { createFutureGlassManualTaskAction, listFutureGlassTaskAssignees } from "@/app/actions/manual-tasks";
import { createManualTask } from "@/lib/services/manual-tasks";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/agent/experimental-appearance", () => ({ getExperimentalAppearanceState: jest.fn().mockResolvedValue({ enabled: true }) }));
jest.mock("@/lib/services/manual-tasks", () => ({ createManualTask: jest.fn() }));
jest.mock("@/lib/prisma", () => ({
  prisma: { $transaction: jest.fn(), $queryRaw: jest.fn(), notification: { create: jest.fn() }, propertyTransaction: { findFirst: jest.fn() }, user: { findMany: jest.fn() } },
}));

const findFile = prisma.propertyTransaction.findFirst as jest.Mock;
const findPeople = prisma.user.findMany as jest.Mock;
const assignedMember = { id: "colleague", name: "Colleague", role: "sales_progressor", image: null };

beforeEach(() => {
  jest.resetAllMocks();
  (getServerSession as jest.Mock).mockResolvedValue({
    user: { id: "me", role: "sales_progressor", progressionBusinessId: "business-a", progressionBusinessRole: "owner", email: "owner@example.test" },
  });
  (requireSession as jest.Mock).mockImplementation(() => getServerSession());
  (prisma.$transaction as jest.Mock).mockImplementation(run => run(prisma));
  (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);
  const appearance = jest.requireMock("@/lib/agent/experimental-appearance");
  appearance.getExperimentalAppearanceState.mockResolvedValue({ enabled: true });
});

test("viewing another account cannot grant task assignment access", async () => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: "other" } });
  await expect(listFutureGlassTaskAssignees("file")).rejects.toThrow("Unauthorised");
  expect(findFile).not.toHaveBeenCalled();
  expect(findPeople).not.toHaveBeenCalled();
});

test("a linked external-business task offers only eligible members of the same book", async () => {
  findFile.mockResolvedValue({ assignedUserId: "colleague", progressionBusinessId: "business-a", progressionBusiness: { isTsp: false } });
  findPeople.mockResolvedValue([assignedMember]);
  expect(await listFutureGlassTaskAssignees("file")).toEqual([assignedMember]);
  expect(findFile.mock.calls[0][0].where).toMatchObject({ AND: [{ progressionBusinessId: "business-a", isDemo: false }, { id: "file", isDemo: false }] });
  expect(findPeople.mock.calls[0][0].where).toMatchObject({
    isDemo: false, deactivatedAt: null,
    OR: [{ id: "me" }, { role: "sales_progressor", progressionBusinessId: "business-a", OR: [{ id: "colleague" }, { progressionBusinessRole: "owner" }, { canViewAllFiles: true }] }],
  });
});

test("an inaccessible or demo-linked file does not reach the task writer", async () => {
  findFile.mockResolvedValue(null);
  await expect(createFutureGlassManualTaskAction({ title: "Task", transactionId: "hidden", assignedToId: "colleague" })).rejects.toThrow("File unavailable");
  expect(findPeople).not.toHaveBeenCalled();
  expect(createManualTask).not.toHaveBeenCalled();
});

test("unlinked tasks offer just self and reject colleague assignment", async () => {
  findPeople.mockResolvedValue([{ id: "me", name: "Me" }]);
  await expect(createFutureGlassManualTaskAction({ title: "Private", assignedToId: "colleague" })).rejects.toThrow("Recipient changed. Review the assignment.");
  expect(findPeople.mock.calls[0][0].where.OR).toEqual([{ id: "me" }]);
  expect(createManualTask).not.toHaveBeenCalled();
});

test("an eligible colleague assignment uses the existing ManualTask writer", async () => {
  findFile.mockResolvedValue({ agencyId: "agency", assignedUserId: "colleague", progressionBusinessId: "business-a", progressionBusiness: { isTsp: false } });
  findPeople.mockResolvedValue([assignedMember]);
  (createManualTask as jest.Mock).mockResolvedValue({ id: "created", createdBy: { ...assignedMember, id: "me" }, assignedTo: assignedMember });

  await expect(createFutureGlassManualTaskAction({ title: "Property task", transactionId: "file", assignedToId: "colleague" }))
    .resolves.toMatchObject({ id: "created", createdBy: { ...assignedMember, id: "me" }, assignedTo: assignedMember });
  expect(createManualTask).toHaveBeenCalledTimes(1);
  expect(createManualTask).toHaveBeenCalledWith(expect.objectContaining({
    transactionId: "file", createdById: "me", assignedToId: "colleague", isInternalSelfAssigned: true,
  }), prisma);
  expect(prisma.notification.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ userId: "colleague", type: "task_assigned", payload: { taskId: "created", actorId: "me" } }),
  });
});

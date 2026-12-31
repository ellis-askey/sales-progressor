/** @jest-environment node */

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/server", () => ({ after: jest.fn() }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn(async () => ({ user: { id: "agent", role: "director" } })) }));
jest.mock("@/lib/security/access-scope", () => ({
  getAccessScope: jest.fn(() => ({ agencyId: "agency" })),
  scopeChaseTaskWhere: jest.fn((_scope, id) => ({ id })),
  scopeReminderLogWhere: jest.fn((_scope, id) => ({ id, transaction: { agencyId: "agency", isDemo: false } })),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    chaseTask: { findFirst: jest.fn() },
    reminderLog: { updateMany: jest.fn() },
    $transaction: jest.fn((run: (tx: object) => unknown) => run({})),
  },
}));
jest.mock("@/lib/services/reminders", () => ({
  advanceChaseTask: jest.fn(),
  snoozeReminderLog: jest.fn(),
  extendReminderSnooze: jest.requireActual("@/lib/services/reminders").extendReminderSnooze,
}));
jest.mock("@/lib/services/milestones", () => ({}));
jest.mock("@/lib/services/milestone-confirm-notify", () => ({}));
jest.mock("@/lib/services/comms", () => ({ createCommunicationRecord: jest.fn(async () => ({})) }));
jest.mock("@/lib/services/chase-echo", () => ({}));
jest.mock("@/lib/services/activity", () => ({}));
jest.mock("@/lib/agent/push-events", () => ({}));

import { advanceChaseTaskAction, advanceManyChaseTasksAction, extendReminderSnoozeAction, snoozeManyAction } from "@/app/actions/tasks";
import { advanceChaseTask, snoozeReminderLog } from "@/lib/services/reminders";
import { createCommunicationRecord } from "@/lib/services/comms";
import { prisma } from "@/lib/prisma";

const path = "/agent/work-queue";
const wakeDate = new Date("2026-12-15T06:00:00Z");

beforeEach(() => jest.clearAllMocks());

test("bulk snooze returns only committed tasks and records one note for the successful reminders", async () => {
  jest.mocked(snoozeReminderLog)
    .mockResolvedValueOnce({ transactionId: "property", milestoneName: "Survey", wakeDate })
    .mockRejectedValueOnce(new Error("Unavailable task"))
    .mockResolvedValueOnce({ transactionId: "property", milestoneName: "Searches", wakeDate });
  await expect(snoozeManyAction(["survey", "stale", "searches", "survey"], { hours: 24 }, path))
    .resolves.toEqual({ succeededTaskIds: ["survey", "searches"] });
  expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  expect(createCommunicationRecord).toHaveBeenCalledTimes(1);
  expect(createCommunicationRecord).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.stringContaining("Survey, Searches"),
  }));
});

test("bulk snooze creates no activity note when no reminder was updated", async () => {
  jest.mocked(snoozeReminderLog).mockRejectedValueOnce(new Error("Unavailable task"));
  await expect(snoozeManyAction(["stale"], { hours: 48 }, path)).resolves.toEqual({ succeededTaskIds: [] });
  expect(createCommunicationRecord).not.toHaveBeenCalled();
});

test("bulk chase distinguishes skipped and failed tasks while continuing the batch", async () => {
  jest.mocked(advanceChaseTask).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    .mockRejectedValueOnce(new Error("Unavailable task")).mockResolvedValueOnce(true);
  await expect(advanceManyChaseTasksAction(["survey", "gone", "blocked", "searches"], path))
    .resolves.toEqual({ succeededTaskIds: ["survey", "searches"] });
  expect(advanceChaseTask).toHaveBeenCalledTimes(4);
});

test("single mark as chased reports stale tasks as unavailable", async () => {
  jest.mocked(prisma.chaseTask.findFirst).mockResolvedValueOnce(null);
  jest.mocked(advanceChaseTask).mockResolvedValueOnce(false);
  await expect(advanceChaseTaskAction("stale", path)).resolves.toEqual({ ok: false });
});

test("extension updates only a still-snoozed active reminder within scope", async () => {
  jest.mocked(prisma.reminderLog.updateMany).mockResolvedValueOnce({ count: 0 });
  await expect(extendReminderSnoozeAction("expired", { hours: 48 }, path)).resolves.toEqual({ ok: false });
  expect(prisma.reminderLog.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { AND: [
      { id: "expired", transaction: { agencyId: "agency", isDemo: false } },
      { status: "active", snoozedUntil: { gt: expect.any(Date) } },
    ] },
  }));
});

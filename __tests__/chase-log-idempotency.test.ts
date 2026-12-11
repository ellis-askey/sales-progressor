/** @jest-environment node */

const properties = [
  { id: "sale", agencyId: "agency", propertyAddress: "5 Fixture Way", activeBuyerRoundId: null },
  { id: "other", agencyId: "agency", propertyAddress: "7 Fixture Way", activeBuyerRoundId: null },
  { id: "foreign", agencyId: "elsewhere", propertyAddress: "9 Fixture Way", activeBuyerRoundId: null },
];
const task = {
  id: "task", transactionId: "sale", chaseCount: 0, manualChaseCount: 0,
  reminderLog: { id: "log", transactionId: "sale", nextDueDate: new Date("2026-12-18T06:00:00Z"), reminderRule: { repeatEveryDays: 2, targetMilestoneCode: "PM14" } },
};
const foreignTask = { ...task, id: "foreign-task", transactionId: "foreign", reminderLog: { ...task.reminderLog, transactionId: "foreign" } };
const rows = new Map<string, Record<string, unknown>>();
let queue = Promise.resolve();

function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === "AND") return (value as Record<string, unknown>[]).every((clause) => matches(row, clause));
    if (value && typeof value === "object") return !!row[key] && matches(row[key] as Record<string, unknown>, value as Record<string, unknown>);
    return row[key] === value;
  });
}

const mockDb = {
  propertyTransaction: { findFirst: jest.fn(async ({ where }) => properties.find((property) => matches({ ...property, isDemo: false }, where)) ?? null) },
  chaseTask: {
    findFirst: jest.fn(async ({ where }) => [task, foreignTask].find((entry) => matches({
      ...entry, transaction: { ...properties.find((p) => p.id === entry.transactionId), isDemo: false },
    }, where)) ?? null),
    findUnique: jest.fn(async () => task),
    update: jest.fn(async ({ data }) => { task.chaseCount = data.chaseCount; task.manualChaseCount = data.manualChaseCount; }),
  },
  reminderLog: { update: jest.fn(async ({ data }) => { task.reminderLog.nextDueDate = data.nextDueDate; }) },
  outboundMessage: {
    findUnique: jest.fn(async ({ where }) => rows.get(where.id) ?? null),
    create: jest.fn(async ({ data }) => { rows.set(data.id ?? "delivery-mirror", data); return data; }),
  },
};
const mockPrisma = {
  ...mockDb,
  $transaction: jest.fn((run: (db: typeof mockDb) => Promise<unknown>, _options?: unknown) => {
    const next = queue.then(async () => {
      const backup = new Map(rows);
      const snapshot = [task.chaseCount, task.manualChaseCount, task.reminderLog.nextDueDate] as const;
      try { return await run(mockDb); } catch (error) {
        rows.clear();
        backup.forEach((row, id) => rows.set(id, row));
        [task.chaseCount, task.manualChaseCount, task.reminderLog.nextDueDate] = snapshot;
        throw error;
      }
    });
    queue = next.then(() => undefined, () => undefined);
    return next;
  }),
};
jest.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/email", () => ({
  sendEmail: jest.fn(async () => undefined),
  parseEmailMessage: jest.fn(() => ({ subject: "Update", body: "Fixture" })),
  resolveSenderForTransaction: jest.fn(async () => ({})),
  buildOutboundMessageId: jest.fn(() => "fixture-message"),
}));
jest.mock("@/lib/email/signature", () => ({ resolveEmailSignature: jest.fn(async () => ({ html: "", text: "" })) }));
jest.mock("@/lib/ratelimit", () => ({ checkEmailLimit: jest.fn(async () => ({ success: true })) }));
jest.mock("@/lib/command/events/write", () => ({ recordEvent: jest.fn(async () => undefined) }));
jest.mock("@/lib/services/activity", () => ({ touchLastActivity: jest.fn(async () => undefined) }));
jest.mock("@/lib/services/chase-echo", () => ({ postChaseEcho: jest.fn(async () => undefined) }));

import { createCommunicationRecord, type CreateCommInput } from "@/lib/services/comms";
import { POST as postComms } from "@/app/api/comms/route";
import { POST as postEmail } from "@/app/api/chase/send-email/route";
import { getServerSession } from "next-auth";
import { sendEmail } from "@/lib/email";
import { NextRequest } from "next/server";

const operation = "7d20601e-8a88-45ce-82e5-25a30b224295";
const second = "365a97c5-e5f0-48b7-aaa3-0ad0999d5f45";
const input: CreateCommInput = {
  transactionId: "sale", chaseTaskId: "task", chaseOperationId: operation,
  scope: { kind: "agency", agencyIds: ["agency"] }, createdById: "agent",
  type: "outbound", method: "email", contactIds: [], content: "A fixture chase",
};
const session = { user: { id: "agent", role: "director", agencyId: "agency" } };
function request(body: object) {
  return new NextRequest("http://fixture.invalid", { method: "POST", body: JSON.stringify(body) });
}

beforeEach(() => {
  jest.clearAllMocks();
  rows.clear();
  task.chaseCount = 0;
  task.manualChaseCount = 0;
  task.reminderLog.nextDueDate = new Date("2026-12-18T06:00:00Z");
  jest.mocked(getServerSession).mockResolvedValue(session);
});

test.each([
  { transactionId: "other" },
  { chaseTaskId: "foreign-task" },
  { scope: { kind: "agency", agencyIds: ["elsewhere"] } as const },
])("rejects unauthorised or mismatched linked tasks before writing: %j", async (change) => {
  await expect(createCommunicationRecord({ ...input, ...change, scope: "scope" in change ? { kind: "agency", agencyIds: ["elsewhere"] } : input.scope })).rejects.toThrow("not found");
  expect(mockDb.outboundMessage.create).not.toHaveBeenCalled();
  expect(mockDb.chaseTask.update).not.toHaveBeenCalled();
});

test("a response lost after commit, repeated calls, and concurrent calls advance exactly once", async () => {
  await createCommunicationRecord(input); // The caller does not receive the first response.
  const [a, b] = await Promise.all([createCommunicationRecord(input), createCommunicationRecord(input)]);
  expect(a).toEqual(b);
  expect(rows.size).toBe(1);
  expect(task.chaseCount).toBe(1);
  expect(task.manualChaseCount).toBe(1);
  expect(mockDb.reminderLog.update).toHaveBeenCalledTimes(1);
  expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
});

test("two initial concurrent requests and a later genuine chase", async () => {
  const [a, b] = await Promise.all([createCommunicationRecord(input), createCommunicationRecord(input)]);
  expect(a.id).toBe(b.id);
  const later = await createCommunicationRecord({ ...input, chaseOperationId: second });
  expect(later.id).not.toBe(a.id);
  expect(rows.size).toBe(2);
  expect(task.chaseCount).toBe(2);
});

test("rollback leaves no log or partial advance and allows a retry", async () => {
  mockDb.reminderLog.update.mockRejectedValueOnce(new Error("write failed"));
  await expect(createCommunicationRecord(input)).rejects.toThrow("write failed");
  expect(rows.size).toBe(0);
  expect(task.chaseCount).toBe(0);
  await createCommunicationRecord(input);
  expect(rows.size).toBe(1);
  expect(task.chaseCount).toBe(1);
});

test("serialization conflict is retried without a partial change", async () => {
  mockPrisma.$transaction.mockRejectedValueOnce({ code: "P2034" });
  await createCommunicationRecord(input);
  expect(rows.size).toBe(1);
  expect(task.chaseCount).toBe(1);
});

test("reusing an operation with different content is rejected", async () => {
  await createCommunicationRecord(input);
  await expect(createCommunicationRecord({ ...input, content: "Different email" })).rejects.toThrow("does not match");
  expect(task.chaseCount).toBe(1);
});

test("native endpoints reject missing sessions and the logging endpoint requires a retry identity", async () => {
  jest.mocked(getServerSession).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
  expect((await postComms(request(input))).status).toBe(401);
  expect((await postEmail(request(input))).status).toBe(401);
  expect((await postComms(request({ ...input, chaseOperationId: undefined }))).status).toBe(400);
  expect(mockDb.outboundMessage.create).not.toHaveBeenCalled();
});

test("email transport refuses a multi-chase with a mismatched task before sending or writing", async () => {
  const result = await postEmail(request({
    ...input, chaseTaskIds: ["task", "foreign-task"], toEmail: "recipient@example.invalid", messageText: "Fixture",
  }));
  expect(result.status).toBe(404);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(mockDb.outboundMessage.create).not.toHaveBeenCalled();
});

test("a rejected email writes nothing, then a successful retry sends and can be logged exactly once", async () => {
  const payload = { ...input, toEmail: "recipient@example.invalid", messageText: "Fixture" };
  jest.mocked(sendEmail).mockRejectedValueOnce(new Error("Fixture rejection"));
  expect((await postEmail(request(payload))).status).toBe(500);
  expect(rows.size).toBe(0);
  expect(task.chaseCount).toBe(0);
  expect((await postEmail(request(payload))).status).toBe(200);
  expect(task.chaseCount).toBe(0);
  expect((await postComms(request(input))).status).toBe(201);
  expect((await postComms(request(input))).status).toBe(201);
  expect(sendEmail).toHaveBeenCalledTimes(2);
  expect(rows.size).toBe(2); // Delivered copy and one linked chase log.
  expect(task.chaseCount).toBe(1);
});
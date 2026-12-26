/** @jest-environment node */

const properties: { id: string; agencyId: string; propertyAddress: string; activeBuyerRoundId: string | null }[] = [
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
  // The send route checks recipients against previous-round buyers.
  contact: { findMany: jest.fn(async (): Promise<{ email: string; buyerRoundId: string | null }[]> => []) },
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
    update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => { const r = rows.get(where.id); if (r) Object.assign(r, data); return r ?? null; }),
    delete: jest.fn(async ({ where }: { where: { id: string } }) => { const r = rows.get(where.id); rows.delete(where.id); return r ?? null; }),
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
  // Mirror the real classifier: no numeric code / 429 / >=500 → transient (uncertain).
  isTransientSendError: (err: unknown) => {
    const code = (err as { code?: unknown } | null)?.code;
    if (typeof code !== "number") return true;
    return code === 429 || code >= 500;
  },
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

test("a CONFIRMED rejection (4xx) rolls back the send claim, then the same operation retries, sends, and logs exactly once", async () => {
  // A confirmed provider rejection carries a numeric 4xx code (isTransientSendError
  // → false): the message did NOT leave, so the claim is rolled back and the same
  // operation can retry cleanly. (A no-code / 5xx / 429 error is UNCERTAIN — covered
  // by the next test — and must NOT roll back or auto-resend.)
  const payload = { ...input, toEmail: "recipient@example.invalid", messageText: "Fixture" };
  jest.mocked(sendEmail).mockRejectedValueOnce(Object.assign(new Error("Fixture rejection"), { code: 400 }));
  expect((await postEmail(request(payload))).status).toBe(500);
  expect(rows.size).toBe(0); // claim rolled back — confirmed failure left nothing
  expect(task.chaseCount).toBe(0);
  expect((await postEmail(request(payload))).status).toBe(200);
  expect(task.chaseCount).toBe(0);
  expect((await postComms(request(input))).status).toBe(201);
  expect((await postComms(request(input))).status).toBe(201);
  expect(sendEmail).toHaveBeenCalledTimes(2);
  expect(rows.size).toBe(2); // Sent mirror (claim flipped to sent) and one linked chase log.
  expect(task.chaseCount).toBe(1);
});

test("an UNCERTAIN send (no numeric code) keeps the claim queued and never auto-resends", async () => {
  // A network/timeout error (no numeric code → isTransientSendError true) means the
  // message MAY have been accepted. The claim is kept "queued", a 502 unconfirmed is
  // returned, and a repeat of the SAME operation replays the queued claim WITHOUT
  // sending again — the approved "do not auto-retry where acceptance is uncertain".
  const payload = { ...input, toEmail: "recipient@example.invalid", messageText: "Fixture" };
  jest.mocked(sendEmail).mockRejectedValueOnce(new Error("ETIMEDOUT"));
  const first = await postEmail(request(payload));
  expect(first.status).toBe(502);
  expect(await first.json()).toMatchObject({ unconfirmed: true, status: "queued" });
  expect(rows.size).toBe(1); // claim remains, queued
  // A retry of the same operation replays the queued claim and does NOT send again.
  const retry = await postEmail(request(payload));
  expect(retry.status).toBe(200);
  expect(await retry.json()).toMatchObject({ unconfirmed: true, status: "queued" });
  expect(sendEmail).toHaveBeenCalledTimes(1); // no auto-resend
  expect(rows.size).toBe(1);
  expect(task.chaseCount).toBe(0);
});

test("a lost response / concurrent duplicate send is claimed once and never dispatches twice", async () => {
  const payload = { ...input, toEmail: "recipient@example.invalid", messageText: "Fixture" };
  await postEmail(request(payload)); // first send succeeds; caller loses the response
  const [a, b] = await Promise.all([postEmail(request(payload)), postEmail(request(payload))]);
  expect(a.status).toBe(200);
  expect(b.status).toBe(200);
  expect(await a.json()).toMatchObject({ replay: true, status: "sent" });
  expect(sendEmail).toHaveBeenCalledTimes(1); // claimed once — no duplicate email
  expect(rows.size).toBe(1); // single sent mirror
});

test("a genuine later chase (new operation) sends again", async () => {
  const payload = { ...input, toEmail: "recipient@example.invalid", messageText: "Fixture" };
  await postEmail(request(payload));
  await postEmail(request({ ...payload, chaseOperationId: second }));
  expect(sendEmail).toHaveBeenCalledTimes(2); // distinct operation → fresh claim → real send
  expect(rows.size).toBe(2);
});

test.each([
  { name: "blocks a previous-round buyer", rounds: ["old"], status: 409 },
  { name: "allows a returning buyer who is also on the live round", rounds: ["old", "live"], status: 200 },
])("chase email $name", async ({ rounds, status }) => {
  properties[0].activeBuyerRoundId = "live";
  mockDb.contact.findMany.mockResolvedValueOnce(rounds.map((buyerRoundId) => ({ email: "Buyer@fixture.invalid", buyerRoundId })));
  try {
    const res = await postEmail(request({ transactionId: "sale", toEmail: "buyer@fixture.invalid", messageText: "Update" }));
    expect(res.status).toBe(status);
    expect(sendEmail).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  } finally { properties[0].activeBuyerRoundId = null; }
});

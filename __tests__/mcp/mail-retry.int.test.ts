/** @jest-environment node */
// Real queue, signed decision, restricted identity and worker reads. No transport.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { liveWriter } from "@/lib/services/mcp-reviewed-sale";
import { requestRetry, retryReference, reviewedRetryAllowed } from "@/lib/services/mcp-mail-retry";
import { drainOutboundQueue } from "@/lib/email/outboundQueue";
import { drainMilestoneDigestsForFile, drainMilestoneDigests } from "@/lib/email/milestone-digest-drain";
import { isNonDeliverableRecipient, sendChainEmail, sendEmail } from "@/lib/email";
import { sendPendingEmailNow } from "@/app/actions/automated-emails";
import { requireSession } from "@/lib/session";

let mockDb: McpPrisma;
jest.mock("@/lib/mcp/db/restricted", () => ({ getMcpDb: () => mockDb }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/email", () => ({ ...jest.requireActual("@/lib/email"), sendEmail: jest.fn(), sendChainEmail: jest.fn(),
  // Simulate a reachable mailbox only while both transports above are mocked.
  isNonDeliverableRecipient: jest.fn(() => false),
}));
jest.setTimeout(60_000);
let actorId: string;
let enabled: boolean;
let grantId: string;
beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Use npm run mcp:confirm-jest.");
  mockDb = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  enabled = (await prisma.agency.findUniqueOrThrow({ where: { id: FIC.agencyA } })).mcpEnabled;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: true } });
  const user = await prisma.user.create({ data: { name: "Retry director", role: "director", email: "retry@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "retry-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "retry test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
    codeChallenge: "synthetic-approval-test", scopes: ["sales:read", "sales:write"], consumedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  } });
  grantId = grant.id;
});
beforeEach(() => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: actorId, agencyId: FIC.agencyA, role: "director" } });
  jest.mocked(sendEmail).mockClear();
  jest.mocked(sendChainEmail).mockClear();
});
afterEach(() => { jest.restoreAllMocks(); });
afterAll(async () => {
  if (!mockDb) return;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: enabled } });
  await mockDb.end();
});

async function example(label: string, emailType = "CLIENT_CHASE") {
  const saleRef = "fic-retry-" + label;
  const file = await prisma.propertyTransaction.create({ data: { id: saleRef, propertyAddress: "Synthetic retry road",
    status: "active", serviceType: "self_managed", agencyId: FIC.agencyA, agentUserId: actorId } });
  const contact = await prisma.contact.create({ data: { propertyTransactionId: saleRef, name: "Example Seller",
    roleType: "vendor", email: label + "@fic.example" } });
  const message = await prisma.outboundEmailQueue.create({ data: { recipientContactId: contact.id, recipientEmail: contact.email!,
    emailType, sourceId: saleRef + ":" + (emailType === "CLIENT_CHASE" ? contact.id + ":2026-12-30" : "VM1"),
    scheduledFor: new Date("2026-12-30"), errorAt: new Date(), errorMessage: "retry_age_exceeded",
    payload: { subject: "Original subject", text: "Original message", html: "<p>Original message</p>" } } });
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const args = { saleRef, operation: "retry", emailRef: message.id, reviewRef: retryReference(message) };
  const run = async (ref?: string) => {
    const r = await requestRetry(ctx, args, ref);
    return { note: r.content[0].text, ...JSON.parse(r.content[1].text) };
  };
  const review = async () => {
    const p = await run();
    if (!p.approvalRef) throw new Error(p.note);
    expect(await activatePersistentApproval((q, params) => prisma.$queryRawUnsafe(q, ...params), p.approvalRef, actorId)).toBe(true);
    return p.approvalRef as string;
  };
  const where = { id: message.id };
  const read = () => prisma.outboundEmailQueue.findUniqueOrThrow({ where });
  const queue = async () => {
    const ref = await review();
    const saved = await run(ref);
    expect(saved).toMatchObject({ executed: true, queued: true, delivered: false });
    const row = await read();
    expect(row).toMatchObject({ id: message.id, errorAt: null, errorMessage: null, sentAt: null });
    expect(row.scheduledFor.toISOString()).toEqual(saved.scheduledFor);
    expect(await reviewedRetryAllowed(row)).toBe(true);
    return row;
  };
  return { file, contact, where, message, read, run, review, queue };
}

it("only one simultaneous acceptance can return the original client email to the working window", async () => {
  const v = await example("atomic");
  const ref = await v.review();
  const results = await Promise.all([v.run(ref), v.run(ref)]);
  expect(results.filter(r => r.executed)).toHaveLength(1);
  const row = await v.read();
  expect(row.sentAt).toBeNull();
  expect(row.errorAt).toBeNull();
  expect(await reviewedRetryAllowed(row)).toBe(true);
  expect(await prisma.outboundEmailQueue.count({ where: { sourceId: row.sourceId } })).toBe(1);
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("a successful mock handoff sends and mirrors the original chase once, even on a repeated worker read", async () => {
  const v = await example("accepted");
  const row = await v.queue();
  const worker = async () => {
    jest.spyOn(prisma.outboundEmailQueue, "findMany").mockResolvedValueOnce([row]);
    return drainOutboundQueue();
  };
  expect((await worker()).sent).toBe(1);
  expect((await worker()).sent).toBe(0);
  expect(sendChainEmail).toHaveBeenCalledTimes(1);
  expect(sendChainEmail).toHaveBeenCalledWith(expect.objectContaining({
    queueId: row.id, to: v.contact.email, subject: "Original subject", text: "Original message",
  }));
  const history = await prisma.outboundMessage.findMany({ where: { transactionId: v.file.id, method: "email" } });
  expect(history).toHaveLength(1);
  expect((await v.read()).outboundMessageId).toBe(history[0].id);
  expect((await v.read()).deliveredAt).toBeNull();
});

it("a failed retry cannot replace the approved content or follow a changed user", async () => {
  const v = await example("changed");
  const row = await v.queue();
  expect(await reviewedRetryAllowed({ ...row, recipientEmail: "other@fic.example" })).toBe(false);
  await prisma.user.update({ where: { id: actorId }, data: { mcpEnabled: false } });
  try { expect(await reviewedRetryAllowed(row)).toBe(false); }
  finally { await prisma.user.update({ where: { id: actorId }, data: { mcpEnabled: true } }); }
  await prisma.outboundEmailQueue.update({ where: v.where, data: { payload: { ...(row.payload as object), text: "Changed" } } });
  expect(await reviewedRetryAllowed(await v.read())).toBe(false);
});

it.each(["CLIENT_CHASE", "MILESTONE_CONFIRMATION"])("the %s worker and immediate flush block a late address change", async kind => {
  const v = await example("late-" + kind, kind);
  const row = await v.queue();
  await prisma.contact.update({ where: { id: v.contact.id }, data: { email: "replacement@fic.example" } });
  expect(await reviewedRetryAllowed(row)).toBe(false);
  const only = () => jest.spyOn(prisma.outboundEmailQueue, "findMany").mockResolvedValueOnce([row]);
  if (kind === "CLIENT_CHASE") {
    only();
    expect((await drainOutboundQueue()).sent).toBe(0);
  } else {
    expect(await drainMilestoneDigestsForFile(v.file.id)).toBe(0);
    only();
    expect((await drainMilestoneDigests()).singleSends).toBe(0);
  }
  expect(await v.read()).toMatchObject({ sentAt: null, errorMessage: "suppressed:retry_changed" });
  expect(sendChainEmail).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});

it("a reserved test address cannot produce a false handoff", async () => {
  const v = await example("reserved");
  jest.mocked(isNonDeliverableRecipient).mockReturnValueOnce(true);
  expect((await v.run()).approvalRef).toBeUndefined();
  expect((await v.read()).sentAt).toBeNull();
});

it("manual Send now cannot release a retry after a contact opts out", async () => {
  const v = await example("manual");
  const row = await v.queue();
  await prisma.contact.update({ where: { id: v.contact.id }, data: { unsubscribedAt: new Date() } });
  expect((await sendPendingEmailNow(row.id)).ok).toBe(false);
  expect(await v.read()).toMatchObject({ sentAt: null, errorMessage: "suppressed:retry_changed" });
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it.each(["bouncedAt", "blockedAt", "openedAt", "deferredAt", "deliveredAt", "sentAt"])("no retry when the provider has a %s stamp", async field => {
  const v = await example("stamp-" + field);
  await prisma.outboundEmailQueue.update({ where: v.where, data: { [field]: new Date() } });
  expect((await v.run()).approvalRef).toBeUndefined();
});

it("a new pause or opt-out after approval cannot clear the original error", async () => {
  const v = await example("pause");
  const ref = await v.review();
  await prisma.contact.update({ where: { id: v.contact.id }, data: { unsubscribedAt: new Date() } });
  expect((await v.run(ref)).executed).toBe(false);
  expect((await v.read()).errorAt).toEqual(v.message.errorAt);
});

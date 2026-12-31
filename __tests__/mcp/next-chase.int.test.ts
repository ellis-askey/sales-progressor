/** @jest-environment node */
// Run real app decisions, the digest builder and the MCP against the same synthetic sale.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { liveWriter } from "@/lib/services/mcp-reviewed-sale";
import { readTimelineEmail, requestNextChase } from "@/lib/services/mcp-next-chase";
import { readChaseTimeline } from "@/lib/services/mcp-chase-timeline";
import { previewChaseEmailAction, editChaseThreadAction, clearChaseThreadAction, skipChaseThreadAction } from "@/app/actions/chase-timeline";
import { enqueueClientChaseDigest } from "@/lib/email/client-chase-digest";
import { sendChainEmail, sendEmail } from "@/lib/email";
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
  const user = await prisma.user.create({ data: { name: "Forecast director", role: "director", email: "next-chase@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "next-chase-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "next-chase test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
    codeChallenge: "synthetic-approval-test", scopes: ["sales:read", "sales:write"], consumedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  } });
  grantId = grant.id;
});
beforeEach(() => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: actorId, agencyId: FIC.agencyA, role: "director" } });
  jest.mocked(sendEmail).mockClear();
  jest.mocked(sendChainEmail).mockReset().mockResolvedValue(undefined);
});
afterEach(() => { jest.restoreAllMocks(); });
afterAll(async () => {
  if (!mockDb) return;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: enabled } });
  await mockDb.end();
});

async function forecast(label: string) {
  const transactionId = "fic-next-" + label;
  const file = await prisma.propertyTransaction.create({ data: {
    id: transactionId, propertyAddress: "Synthetic Timeline Street", agencyId: FIC.agencyA, agentUserId: actorId,
    serviceType: "self_managed", status: "active", tenure: "freehold", purchaseType: "mortgage",
  } });
  const currentRound = await prisma.buyerRound.create({ data: { transactionId, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { activeBuyerRoundId: currentRound.id } });
  const person = await prisma.contact.create({ data: {
    propertyTransactionId: transactionId, name: "Example seller", email: label + "@fic.example",
    portalToken: "never-share-" + label, roleType: "vendor", isPrincipal: true,
  } });
  const def = await prisma.milestoneDefinition.findFirstOrThrow({ where: { code: "VM3" } });
  await prisma.milestoneCompletion.create({ data: { transactionId, milestoneDefinitionId: def.id, state: "available" } });
  const rule = await prisma.reminderRule.create({ data: { name: "Chase: " + label, targetMilestoneCode: def.code } });
  const log = await prisma.reminderLog.create({ data: { transactionId, reminderRuleId: rule.id, status: "active",
    nextDueDate: new Date(Date.now() + 4 * 86400000) } });
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const load = async (threadId = log.id) => {
    const list = await readChaseTimeline(mockDb, ctx.scope, actorId, file.id, 0, 5);
    const emailRef = list?.threads.find(r => r.id === threadId)?.planned.find(p => threadId !== log.id || p.lane === "client")?.emailRef;
    if (!emailRef) throw new Error("Missing forecast");
    const copy = await readTimelineEmail(ctx, file.id, emailRef);
    if (!("reviewRef" in copy) || !copy.reviewRef) throw new Error("Expected editable forecast");
    return { ...copy, reviewRef: copy.reviewRef, emailRef };
  };
  const prepare = async (operation: string, wording: Record<string, unknown> = {}, threadId = log.id) => {
    const { emailRef, reviewRef } = await load(threadId);
    const request = { operation, saleRef: file.id, emailRef, reviewRef, ...wording };
    const run = async (ref?: string) => {
      const r = await requestNextChase(ctx, request, ref);
      return { note: r.content[0].text, ...JSON.parse(r.content[1].text) };
    };
    const result = await run();
    if (!result.approvalRef) throw new Error(result.note);
    expect(await activatePersistentApproval((q, params) => prisma.$queryRawUnsafe(q, ...params), result.approvalRef, actorId)).toBe(true);
    return () => run(result.approvalRef);
  };
  const digest = () => enqueueClientChaseDigest({ transactionId, contactId: person.id, milestoneCodes: [def.code] });
  const key = { transactionId, target: { kind: "client" as const, contactId: person.id }, milestoneCode: def.code };
  const row = () => prisma.chaseEmailOverride.findFirst({ where: { transactionId } });
  return { load, prepare, key, person, file, digest, log, row };
}

const wording = { subject: "Update please", text: "Hello, can you confirm the next step?" };
it("uses the signed-in app forecast and records an edit without sending", async () => {
  const v = await forecast("edit");
  const app = await previewChaseEmailAction(v.key);
  if (!app.ok) throw new Error(app.error);
  const before = await v.load();
  expect(before.subject).toBe(app.subject);
  expect(before.recipient).toBe(app.recipientName);
  expect(JSON.stringify(before)).not.toMatch(/never-share|https?:|<html|portalToken/);
  const apply = await v.prepare("edit_chase", wording);
  expect(await v.row()).toBeNull();
  const results = await Promise.all([apply(), apply()]);
  expect(results.filter(r => r.saved && !r.sent)).toHaveLength(1);
  expect(await v.row()).toMatchObject({ subjectOverride: wording.subject, bodyOverride: wording.text, editedById: actorId, skipNext: false });
  expect(await previewChaseEmailAction(v.key)).toMatchObject({ ok: true, ...wording });
  expect(await v.load()).toMatchObject({ ...wording, edited: true });
  expect(sendEmail).not.toHaveBeenCalled();
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("skips one real build without counting, then keeps the saved copy in the following email", async () => {
  const v = await forecast("skip");
  await editChaseThreadAction({ ...v.key, subject: wording.subject, body: wording.text });
  expect(await (await v.prepare("skip_chase"))()).toMatchObject({ saved: true, sent: false });
  expect(await v.load()).toMatchObject({ skipped: true, edited: true });
  expect(await v.digest()).toEqual({ enqueued: false, rowId: null });
  expect(await v.row()).toMatchObject({ skipNext: false, subjectOverride: wording.subject, bodyOverride: wording.text });
  expect(await prisma.clientChaseState.findFirst({ where: { contactId: v.person.id } }))
    .toMatchObject({ chaseCount: 0, lastChasedAt: expect.any(Date) });
  const next = await v.digest();
  expect(next.enqueued).toBe(true);
  const row = await prisma.outboundEmailQueue.findUniqueOrThrow({ where: { id: next.rowId! } });
  expect(row.payload).toMatchObject({ ...wording, html: expect.stringContaining(wording.text) });
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("undoing one skip preserves the edit and resetting clears both", async () => {
  const v = await forecast("restore");
  await skipChaseThreadAction({ ...v.key, skip: true });
  expect((await (await v.prepare("edit_chase", wording))()).saved).toBe(true);
  expect(await v.load()).toMatchObject({ skipped: true, edited: true });
  expect((await (await v.prepare("unskip_chase"))()).saved).toBe(true);
  expect(await v.load()).toMatchObject({ skipped: false, edited: true });
  await skipChaseThreadAction({ ...v.key, skip: true });
  expect((await (await v.prepare("reset_chase"))()).saved).toBe(true);
  expect(await v.row()).toBeNull();
  expect(await v.load()).toMatchObject({ skipped: false, edited: false });
});

it.each(["changed", "finished", "agency", "contact", "buyer", "handed"])("refuses %s after approval", async reason => {
  const v = await forecast(reason);
  const apply = await v.prepare("skip_chase");
  const transactionId = v.file.id;
  if (reason === "changed") await editChaseThreadAction({ ...v.key, subject: wording.subject, body: wording.text });
  if (reason === "finished") await prisma.reminderLog.update({ where: { id: v.log.id }, data: { status: "completed" } });
  if (reason === "agency") await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { serviceType: "outsourced" } });
  if (reason === "contact") await prisma.contact.update({ where: { id: v.person.id }, data: { email: "changed@fic.example" } });
  if (reason === "buyer") {
    const round = await prisma.buyerRound.create({ data: { transactionId, roundNumber: 2 } });
    await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { activeBuyerRoundId: round.id } });
  }
  if (reason === "handed") await prisma.clientChaseState.create({ data: {
    transactionId, contactId: v.person.id, milestoneCode: v.key.milestoneCode, status: "active", chaseCount: 99,
  } });
  expect((await apply()).saved).toBeFalsy();
  expect((await v.row())?.skipNext).toBeFalsy();
  if (reason === "changed") await clearChaseThreadAction(v.key);
});

it.each([
  ["sol-vendor-VM5", "sol:vendor", "VM5"],
  ["enquiry-raise", "enq:raise", "ENQUIRIES"],
  ["enquiry-tracker", "enq:reply", "ENQUIRIES"],
])("keeps the %s forecast and its edit separate from client wording", async (id, targetKey, milestoneCode) => {
  const v = await forecast(id);
  const transactionId = v.file.id;
  if (id.startsWith("sol-")) {
    const def = await prisma.milestoneDefinition.findFirstOrThrow({ where: { code: milestoneCode } });
    await prisma.milestoneCompletion.create({ data: { transactionId, milestoneDefinitionId: def.id, state: "available" } });
    await prisma.solicitorChaseState.create({ data: { transactionId, milestoneCode, side: "vendor", chaseCount: 1,
      firstChasedAt: new Date(), lastChasedAt: new Date() } });
  } else if (id === "enquiry-raise") {
    await prisma.enquiryRaiseChase.create({ data: { transactionId } });
  } else {
    await prisma.enquiryTracker.create({ data: { transactionId } });
  }
  const before = await v.load(id);
  expect(JSON.stringify(before)).not.toMatch(/never-share|https?:|<html|portalToken/);
  const apply = await v.prepare("edit_chase", wording, id);
  expect((await apply()).saved).toBe(true);
  expect(await v.row()).toMatchObject({ targetKey, milestoneCode, subjectOverride: wording.subject, bodyOverride: wording.text });
  expect(await v.load(id)).toMatchObject({ ...wording, edited: true });
  expect((await v.load()).edited).toBe(false);
  expect(sendChainEmail).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});

it("counts a generated digest once and links the timeline entry to the provider receipt", async () => {
  const v = await forecast("immediate");
  const task = await prisma.chaseTask.create({ data: { transactionId: v.file.id, reminderLogId: v.log.id, dueDate: v.log.nextDueDate } });
  const queued = await v.digest();
  expect(queued.enqueued).toBe(true);
  const { sendPendingEmailNow } = await import("@/app/actions/automated-emails");
  expect((await sendPendingEmailNow(queued.rowId!)).ok).toBe(true);
  expect(sendChainEmail).toHaveBeenCalledTimes(1);
  const state = await prisma.clientChaseState.findFirst({ where: { contactId: v.person.id } });
  const reminder = await prisma.chaseTask.findUniqueOrThrow({ where: { id: task.id } });
  const log = await prisma.reminderLog.findUniqueOrThrow({ where: { id: v.log.id } });
  const row = await prisma.outboundEmailQueue.findUniqueOrThrow({ where: { id: queued.rowId! } });
  expect({ counted: state?.chaseCount ?? 0, task: reminder.chaseCount, updated: +log.nextDueDate !== +v.log.nextDueDate, linked: !!row.outboundMessageId })
    .toEqual({ counted: 1, task: 1, updated: true, linked: true });
});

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
  return { ctx, currentRound, load, prepare, key, person, file, digest, log, row };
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

async function outbox(label: string) {
  const v = await forecast("outbox-" + label);
  const { readOutboxForecast } = await import("@/lib/services/mcp-auto-email-forecast");
  const open = jest.fn(async () => true);
  const transactionId = v.file.id;
  const list = (emailRef?: string) => readOutboxForecast({ ...v.ctx, canOpen: open }, { saleRef: transactionId, emailRef });
  const forecasts = async () => {
    const value = await list();
    if (!("items" in value) || !value.items) throw new Error("Missing Outbox");
    return value;
  };
  const time = new Date();
  const client = await prisma.clientChaseState.create({ data: { transactionId, contactId: v.person.id, status: "active",
    milestoneCode: v.key.milestoneCode, chaseCount: 1, firstChasedAt: time, lastChasedAt: time } });
  return { ...v, client, transactionId, list, forecasts, open };
}

it("uses the same forecast and single-step wording as the Outbox without exposing links", async () => {
  const v = await outbox("predictions");
  const { getUpcomingForecast } = await import("@/lib/services/automated-emails-upcoming");
  const web = await getUpcomingForecast({ fileId: v.transactionId, userId: actorId, agencyId: FIC.agencyA, role: "director" });
  const connected = await v.forecasts();
  expect(connected.predicted).toBe(1);
  expect(connected.predicted).toBe(web.predictedTotal);
  expect(connected.dueToday).toBe(web.dueTodayCount);
  const row = connected.items[0];
  if (row.kind !== "estimate") throw new Error("Missing estimate");
  const message = await v.list(row.emailRef);
  const app = await previewChaseEmailAction(v.key);
  if (!app.ok) throw new Error(app.error);
  expect(message).toMatchObject({ subject: app.subject, recipient: app.recipientName });
  expect(JSON.stringify(message)).not.toMatch(/never-share|portalToken|https?:|<html|reviewRef/);
  expect(await prisma.outboundEmailQueue.count({ where: { recipientContactId: v.person.id } })).toBe(0);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it.each(["hold", "contact", "capped", "access", "stale", "archived"])("rechecks a projected chase after %s", async change => {
  const v = await outbox(change);
  const row = (await v.forecasts()).items[0];
  if (row.kind !== "estimate") throw new Error("Missing estimate");
  if (change === "hold") await prisma.propertyTransaction.update({ where: { id: v.transactionId }, data: { status: "on_hold" } });
  if (change === "contact") await prisma.contact.update({ where: { id: v.person.id }, data: { name: "New name" } });
  if (change === "capped") await prisma.clientChaseState.update({ where: { id: v.client.id }, data: { chaseCount: 99 } });
  if (change === "access") v.open.mockResolvedValue(false);
  if (change === "stale") await prisma.milestoneCompletion.updateMany({ where: { transactionId: v.transactionId }, data: { state: "complete" } });
  if (change === "archived") {
    await prisma.contact.update({ where: { id: v.person.id }, data: { roleType: "purchaser", buyerRoundId: v.currentRound.id } });
    const buyer = await prisma.buyerRound.create({ data: { transactionId: v.transactionId, roundNumber: 2 } });
    await prisma.propertyTransaction.update({ where: { id: v.transactionId }, data: { activeBuyerRoundId: buyer.id } });
    expect((await v.forecasts()).items).toEqual([]);
    await prisma.clientChaseState.update({ where: { id: v.client.id }, data: { chaseCount: 99 } });
    expect((await v.forecasts()).items).toEqual([]);
  }
  await expect(v.list(row.emailRef)).rejects.toThrow();
  if (change === "capped") {
    const list = await v.forecasts();
    expect(list).toMatchObject({ predicted: 0, needsTeam: 1 });
    expect(list.items[0]).not.toHaveProperty("emailRef");
  }
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("includes a current solicitor chase, then excludes it after buyer replacement", async () => {
  const v = await outbox("solicitor");
  const def = await prisma.milestoneDefinition.findFirstOrThrow({ where: { code: "VM5" } });
  await prisma.milestoneCompletion.create({ data: { transactionId: v.transactionId, milestoneDefinitionId: def.id, state: "available" } });
  const time = new Date(Date.now() - 86400000);
  await prisma.solicitorChaseState.create({ data: { transactionId: v.transactionId, milestoneCode: "VM5",
    side: "vendor", chaseCount: 1, firstChasedAt: time, lastChasedAt: time } });
  const item = (await v.forecasts()).items.find(r => r.role === "solicitor");
  if (item?.kind !== "estimate") throw new Error("Missing estimate");
  const copy = await v.list(item.emailRef);
  expect(copy).toMatchObject({ role: "Seller's solicitor" });
  expect(JSON.stringify(copy)).not.toMatch(/https?:|\/s\/|never-share/);
  const next = await prisma.buyerRound.create({ data: { transactionId: v.transactionId, roundNumber: 2 } });
  await prisma.propertyTransaction.update({ where: { id: v.transactionId }, data: { activeBuyerRoundId: next.id } });
  await expect(v.list(item.emailRef)).rejects.toThrow();
  expect((await v.forecasts()).items.some(r => r.role === "solicitor")).toBe(false);
});

it("compares the combined reminder with TSP and does not create a due chase just by viewing", async () => {
  const v = await forecast("combined");
  const transactionId = v.file.id;
  const { getAutoChasePreview } = await import("@/app/actions/auto-chase-preview");
  const { readReminderForecast } = await import("@/lib/services/mcp-reminder-preview");
  const enabled = process.env.CLIENT_CHASE_ENABLED;
  const company = await prisma.agency.findUniqueOrThrow({ where: { id: FIC.agencyA } });
  const yesterday = new Date(Date.now() - 86400000);
  const tasks = () => prisma.chaseTask.count({ where: { transactionId } });
  await prisma.reminderLog.update({ where: { id: v.log.id }, data: { nextDueDate: yesterday } });
  const sibling = await prisma.reminderRule.create({ data: { name: "Second step", targetMilestoneCode: "VM5" } });
  const next = await prisma.reminderLog.create({ data: { transactionId, reminderRuleId: sibling.id,
    status: "active", nextDueDate: yesterday } });
  const read = async () => {
    const r = await readReminderForecast(v.ctx, transactionId);
    if (!("items" in r) || !r.items) throw new Error("Missing automatic reminders");
    return r.items;
  };
  try {
    process.env.CLIENT_CHASE_ENABLED = "true";
    await prisma.agency.update({ where: { id: company.id }, data: { chaseEmailsEnabled: true } });
    const list = await read();
    const row = list.find(p => p.logId === v.log.id);
    expect(row?.steps).toHaveLength(2);
    if (!row) throw new Error("No client estimate");
    const app = await getAutoChasePreview(row.logId, "client");
    if (!app.ok) throw new Error(app.error);
    const preview = await readReminderForecast(v.ctx, transactionId, row.emailRef);
    expect(preview).toMatchObject({ recipient: app.recipientName, subject: app.subject });
    expect(JSON.stringify(preview)).not.toMatch(/never-share|portalToken|https?:|<html|approvalRef/);
    expect(await tasks()).toBe(0);
    await prisma.reminderLog.update({ where: { id: next.id }, data: { snoozedUntil: new Date(Date.now() + 8 * 86400000) } });
    await expect(readReminderForecast(v.ctx, transactionId, row.emailRef)).rejects.toThrow();
    expect((await read())[0]?.steps).toHaveLength(1);
    await prisma.contact.update({ where: { id: v.person.id }, data: { unsubscribedAt: new Date() } });
    expect((await read()).filter(p => p.pipeline === "client")).toHaveLength(0);
    expect(await tasks()).toBe(0);
    expect(sendChainEmail).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  } finally {
    if (enabled === undefined) delete process.env.CLIENT_CHASE_ENABLED;
    else process.env.CLIENT_CHASE_ENABLED = enabled;
    await prisma.agency.update({ where: { id: company.id }, data: { chaseEmailsEnabled: company.chaseEmailsEnabled } });
  }
});

it("never shows a previous buyer’s preview or uses their old tasks as siblings", async () => {
  const v = await forecast("previous");
  const transactionId = v.file.id;
  const { readReminderForecast } = await import("@/lib/services/mcp-reminder-preview");
  const enabled = process.env.CLIENT_CHASE_ENABLED;
  const company = await prisma.agency.findUniqueOrThrow({ where: { id: FIC.agencyA } });
  try {
    process.env.CLIENT_CHASE_ENABLED = "true";
    await prisma.agency.update({ where: { id: company.id }, data: { chaseEmailsEnabled: true } });
    const next = await prisma.buyerRound.create({ data: { transactionId, roundNumber: 2 } });
    await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { activeBuyerRoundId: next.id } });
    for (const [buyerRoundId, code, name] of [[v.currentRound.id, "PM9", "Earlier Buyer"], [next.id, "PM6", "Current Buyer"]]) {
      await prisma.contact.create({ data: { propertyTransactionId: transactionId, buyerRoundId, roleType: "purchaser", name,
        email: code.toLowerCase() + "@fic.example", portalToken: "never-share-preview-" + code } });
      const rule = await prisma.reminderRule.create({ data: { name, targetMilestoneCode: code } });
      await prisma.reminderLog.create({ data: { transactionId, buyerRoundId, status: "active",
        reminderRuleId: rule.id, nextDueDate: v.log.nextDueDate } });
    }
    const result = await readReminderForecast(v.ctx, transactionId);
    if (!("items" in result) || !result.items) throw new Error("No reminders");
    const row = result.items.find(p => p.recipient === "Current Buyer");
    if (!row) throw new Error("No current buyer preview");
    expect(row.steps).toEqual(["Current Buyer"]);
    const display = await readReminderForecast(v.ctx, transactionId, row.emailRef);
    expect(display).toMatchObject({ recipient: "Current Buyer" });
    expect(JSON.stringify({ result, display })).not.toMatch(/Earlier Buyer|never-share|portalToken|https?:|<html/);
    await expect(readReminderForecast(v.ctx, FIC.saleB1, row.emailRef)).rejects.toThrow();
    expect(sendChainEmail).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  } finally {
    if (enabled === undefined) delete process.env.CLIENT_CHASE_ENABLED;
    else process.env.CLIENT_CHASE_ENABLED = enabled;
    await prisma.agency.update({ where: { id: company.id }, data: { chaseEmailsEnabled: company.chaseEmailsEnabled } });
  }
});

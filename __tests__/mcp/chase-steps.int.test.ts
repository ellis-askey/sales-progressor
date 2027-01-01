/** @jest-environment node */
// Exercise both sides of the reviewed operation in a disposable database.
// Keep mail and device notifications entirely inside this process.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { liveWriter } from "@/lib/services/mcp-reviewed-sale";
import { sendChainEmail, sendEmail } from "@/lib/email";
import { requireSession } from "@/lib/session";
import { reviewChase } from "@/lib/services/mcp-chase-steps";
import { advanceManyChaseTasksAction, markStepsChasedAction, chaseNowFromLogAction } from "@/app/actions/tasks";
import { pushToContact } from "@/lib/services/push";
import { nextChaseDueDate } from "@/lib/services/reminders";

const mockAfter: (() => Promise<void>)[] = [];
jest.mock("next/server", () => ({ ...jest.requireActual("next/server"), after: (fn: () => Promise<void>) => mockAfter.push(fn) }));
jest.mock("@/lib/services/push", () => ({ ...jest.requireActual("@/lib/services/push"), pushToContact: jest.fn(async () => {}) }));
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
  const user = await prisma.user.create({ data: { name: "Chase reviewer", role: "director", email: "review-chase@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "review-chase-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "review-chase test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
    codeChallenge: "synthetic-approval-test", scopes: ["sales:read", "sales:write"], consumedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  } });
  grantId = grant.id;
});
beforeEach(() => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: actorId, agencyId: FIC.agencyA, role: "director" } });
  jest.mocked(sendEmail).mockClear();
  jest.mocked(pushToContact).mockClear();
  mockAfter.length = 0;
  jest.mocked(sendChainEmail).mockReset().mockResolvedValue(undefined);
});
afterEach(() => { jest.restoreAllMocks(); });
afterAll(async () => {
  if (!mockDb) return;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: enabled } });
  await mockDb.end();
});

async function setup(label: string, code: string, createTask = true) {
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const sale = await prisma.propertyTransaction.create({ data: { propertyAddress: "Fictional Chase Street",
    agencyId: FIC.agencyA, status: "active", serviceType: "self_managed", assignedUserId: actorId } });
  const saleRef = sale.id;
  const before = await prisma.buyerRound.create({ data: { transactionId: saleRef, roundNumber: 1 } });
  const current = await prisma.buyerRound.create({ data: { transactionId: saleRef, roundNumber: 2 } });
  await prisma.propertyTransaction.update({ where: { id: saleRef }, data: { activeBuyerRoundId: current.id } });
  const create = (roleType: "purchaser" | "vendor", buyerRoundId: string | null, name: string) =>
    prisma.contact.create({ data: { propertyTransactionId: saleRef, roleType, buyerRoundId, name, portalToken: label + "-test-only-" + name } });
  const previous = await create("purchaser", before.id, "Old");
  const buyer = await create("purchaser", current.id, "Buyer");
  const seller = await create("vendor", null, "Seller");
  const due = new Date("2030-12-20T06:00:00Z");
  const buyerRoundId = code.startsWith("PM") ? current.id : null;
  const rule = await prisma.reminderRule.create({ data: { targetMilestoneCode: code, name: "Step " + code, repeatEveryDays: 2 } });
  const log = await prisma.reminderLog.create({ data: { transactionId: saleRef, reminderRuleId: rule.id, nextDueDate: due,
    buyerRoundId, ...(createTask ? {} : { snoozedUntil: due, statusReason: "Asked to wait" }) } });
  const task = createTask ? await prisma.chaseTask.create({ data: { transactionId: saleRef, reminderLogId: log.id,
    dueDate: due, buyerRoundId, priority: "escalated", escalatedAt: new Date(), escalationReason: "Private reason" } }) : null;
  const fetchLog = () => prisma.reminderLog.findUniqueOrThrow({ where: { id: log.id } });
  const tasks = () => prisma.chaseTask.findMany({ where: { transactionId: saleRef } });
  const updates = () => prisma.outboundMessage.findMany({ where: { transactionId: saleRef, visibleToClient: true }, orderBy: { buyerRoundId: "desc" } });
  const run = async (args: object, approvalRef?: string) => {
    const result = await reviewChase(ctx, { saleRef, ...args }, approvalRef);
    return { note: result.content[0].text, ...JSON.parse(result.content[1].text) };
  };
  const approve = async (args: object) => {
    const review = await run(args);
    if (!review.approvalRef) throw new Error(review.note);
    expect(await activatePersistentApproval((sql, params) => prisma.$queryRawUnsafe(sql, ...params), review.approvalRef, actorId)).toBe(true);
    return (other = {}) => run({ ...args, ...other }, review.approvalRef);
  };
  const mark = { action: "mark_chased", taskIds: [task?.id] };
  const begin = { action: "start_from_log", logId: log.id };
  const steps = { action: "mark_steps", milestoneCodes: [code, code, "missing"] };
  return { run, approve, fetchLog, tasks, updates, saleRef, log, current, previous, buyer, seller, task, mark, begin, steps };
}

async function afterActions() {
  for (const next of mockAfter.splice(0)) await next();
}

afterEach(() => {
  expect(sendEmail).not.toHaveBeenCalled();
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it.each(["partial_replies", "replies_sent", "raised"] as const)(
  "binds %s to the current clients, matches the signed TSP portal copy and never forwards the internal note", async kind => {
    const { reviewEnquiryProgress } = await import("@/lib/services/mcp-enquiry-progress");
    const { postEnquiryEcho } = await import("@/lib/services/chase-echo");
    const ui = await setup("visible-native-" + kind, "PM20", false);
    const v = await setup("visible-review-" + kind, "PM20", false);
    await postEnquiryEcho({ transactionId: ui.saleRef, actorUserId: actorId, kind });
    const expected = await ui.updates();
    expect(expected).toHaveLength(2);
    jest.mocked(pushToContact).mockClear();
    const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
    const tracker = await prisma.enquiryTracker.create({ data: { transactionId: v.saleRef,
      currentlyWith: kind === "raised" ? "buyer_solicitor" : "seller_solicitor", openedAt: new Date(), lastMovementAt: new Date() } });
    const run = async (approvalRef?: string) => {
      const result = await reviewEnquiryProgress(ctx, { transactionId: v.saleRef, action: "log_movement",
        kind, note: "Private discussion with the firm", approvalRef });
      return { note: result.content[0].text, ...JSON.parse(result.content[1].text) };
    };
    const approve = async () => {
      const preview = await run();
      if (!preview.approvalRef) throw new Error(preview.note);
      expect(await activatePersistentApproval((sql, params) => prisma.$queryRawUnsafe(sql, ...params),
        preview.approvalRef, actorId)).toBe(true);
      return preview.approvalRef as string;
    };
    const movements = () => prisma.enquiryMovement.count({ where: { trackerId: tracker.id } });
    const stale = await approve();
    await prisma.contact.update({ where: { id: v.buyer.id }, data: { portalToken: "changed-test-only-" + kind } });
    expect((await run(stale)).saved).toBeFalsy();
    expect(await movements()).toBe(0);
    expect(await v.updates()).toHaveLength(0);
    expect(pushToContact).not.toHaveBeenCalled();

    const fresh = await approve();
    const pair = await Promise.all([run(fresh), run(fresh)]);
    expect(pair.filter(r => r.saved)).toHaveLength(1);
    expect(pair.find(r => r.saved)).toMatchObject({ portalUpdates: 2, delivery: "portal" });
    expect((await run(fresh)).saved).toBeFalsy();
    expect(await movements()).toBe(1);
    const updates = await v.updates();
    expect(updates.map(r => r.content)).toEqual(expected.map(r => r.content));
    expect(updates.find(r => r.buyerRoundId === v.current.id)).toMatchObject({ contactIds: [v.buyer.id], createdById: actorId });
    expect(updates.find(r => !r.buyerRoundId)).toMatchObject({ contactIds: [v.seller.id], createdById: actorId });
    const alerts = jest.mocked(pushToContact).mock.calls;
    expect(alerts.map(([id]) => id).sort()).toEqual([v.seller.id, v.buyer.id].sort());
    expect(JSON.stringify([updates, alerts])).not.toContain(v.previous.id);
    expect(JSON.stringify([updates, alerts])).not.toContain("Private discussion");
  },
);

it("starts a snoozed buyer task once with the same round, assignee and due time as TSP", async () => {
  const ui = await setup("early-ui", "PM3", false);
  const v = await setup("early", "PM3", false);
  await chaseNowFromLogAction(ui.log.id, "/agent/work-queue");
  await afterActions();
  const save = await v.approve(v.begin);
  const results = await Promise.all([save(), save()]);
  expect(results.filter(r => r.created)).toHaveLength(1);
  const tasks = await v.tasks();
  expect(tasks).toHaveLength(1);
  expect(tasks[0]).toMatchObject({ buyerRoundId: v.current.id, assignedToId: actorId, status: "pending", chaseCount: 0 });
  expect(await v.fetchLog()).toMatchObject({ snoozedUntil: null, statusReason: null, nextDueDate: (await ui.fetchLog()).nextDueDate });
  expect(await (await v.approve(v.begin))()).toMatchObject({ taskId: tasks[0].id, created: false });
  expect(await v.tasks()).toHaveLength(1);
  expect(await v.updates()).toHaveLength(0);
  expect(pushToContact).not.toHaveBeenCalled();
});

it.each([["VM6", 1], ["VM7", 2], ["VM5", 0]] as const)(
  "matches TSP’s first %s chase, including current portal recipients, then advances silently", async (code, recipients) => {
    const ui = await setup("web-" + code, code);
    const v = await setup("mcp-" + code, code);
    await advanceManyChaseTasksAction([ui.task!.id, ui.task!.id], "/agent/work-queue");
    await afterActions();
    const expected = await ui.updates();
    expect(expected).toHaveLength(recipients);
    jest.mocked(pushToContact).mockClear();
    const save = await v.approve({ ...v.mark, taskIds: [ui.task!.id, v.task!.id, v.task!.id, "missing"] });
    expect((await save({ taskIds: [ui.task!.id] })).saved).toBeFalsy();
    expect(await save()).toMatchObject({ saved: true, marked: 1, skipped: [ui.task!.id, "missing"], portalUpdates: recipients });
    expect((await save()).saved).toBeFalsy();
    expect((await v.tasks())[0]).toMatchObject({ chaseCount: 1, manualChaseCount: 1, priority: "normal",
      escalatedAt: null, escalationReason: null, lastChasedAt: expect.any(Date) });
    expect((await v.fetchLog()).nextDueDate).toEqual((await ui.fetchLog()).nextDueDate);
    const received = await v.updates();
    expect(received.map(r => r.content)).toEqual(expected.map(r => r.content));
    expect(received.flatMap(r => r.contactIds).sort()).toEqual(
      (recipients === 1 ? [v.buyer.id] : recipients === 2 ? [v.seller.id, v.buyer.id] : []).sort());
    expect(jest.mocked(pushToContact).mock.calls.map(([id]) => id).sort()).toEqual(received.flatMap(r => r.contactIds).sort());
    expect(JSON.stringify(received)).not.toContain(v.previous.id);
    expect(await (await v.approve(v.mark))()).toMatchObject({ marked: 1, portalUpdates: 0 });
    expect(await v.updates()).toHaveLength(recipients);
    expect(pushToContact).toHaveBeenCalledTimes(recipients);
  },
);

it("uses the current task for each manually chased step once and never sends to the portal", async () => {
  const ui = await setup("steps-ui", "VM6");
  const v = await setup("steps", "VM6");
  expect(await markStepsChasedAction(ui.saleRef, ["VM6", "VM6", "missing"], "/agent/work-queue")).toMatchObject({ marked: 1 });
  await afterActions();
  const result = await (await v.approve(v.steps))();
  expect(result).toMatchObject({ saved: true, marked: 1, skipped: ["missing"], portalUpdates: 0 });
  expect((await v.fetchLog()).nextDueDate).toEqual((await ui.fetchLog()).nextDueDate);
  expect((await v.tasks())[0]).toMatchObject({ chaseCount: 1, manualChaseCount: 1 });
  expect(await v.updates()).toHaveLength(0);
  expect(pushToContact).not.toHaveBeenCalled();
});

it.each(["buyer", "token", "recipient", "inactive", "rescheduled", "other agency", "elsewhere", "complete", "archived"])(
  "rejects a stale chase after %s", async change => {
    const v = await setup("changed-" + change, "VM6");
    const apply = await v.approve(v.mark);
    if (change === "buyer") await prisma.propertyTransaction.update({ where: { id: v.saleRef }, data: { activeBuyerRoundId: v.log.buyerRoundId } });
    if (change === "token") await prisma.contact.update({ where: { id: v.buyer.id }, data: { portalToken: "new-test-only" } });
    if (change === "recipient") await prisma.contact.update({ where: { id: v.buyer.id }, data: { name: "New name" } });
    if (change === "inactive") await prisma.reminderLog.update({ where: { id: v.log.id }, data: { status: "completed" } });
    if (change === "rescheduled") await prisma.reminderLog.update({ where: { id: v.log.id }, data: { nextDueDate: new Date() } });
    if (change === "other agency") await prisma.propertyTransaction.update({ where: { id: v.saleRef }, data: { agencyId: FIC.agencyB, assignedUserId: null } });
    if (change === "complete") {
      const def = await prisma.milestoneDefinition.findFirstOrThrow({ where: { code: "VM6" } });
      await prisma.milestoneCompletion.create({ data: { transactionId: v.saleRef, milestoneDefinitionId: def.id, state: "complete" } });
    }
    if (change === "archived") await prisma.chaseTask.update({ where: { id: v.task!.id }, data: { buyerRoundId: v.previous.buyerRoundId } });
    const result = await apply(change === "elsewhere" ? { saleRef: FIC.saleB1 } : {});
    expect(result.saved).toBeFalsy();
    expect((await v.tasks())[0].chaseCount).toBe(0);
    expect(await v.updates()).toHaveLength(0);
    expect(pushToContact).not.toHaveBeenCalled();
  },
);

it("keeps 6 am London for summer, winter and overdue chases", () => {
  expect(nextChaseDueDate(new Date("2026-12-01"), 2, +new Date("2026-12-11T13:00:00Z")).toISOString()).toBe("2026-12-15T06:00:00.000Z");
  expect(nextChaseDueDate(new Date("2026-06-12"), 2, +new Date("2026-06-01")).toISOString()).toBe("2026-06-16T05:00:00.000Z");
});

it("counts competing reviews of the same first chase once and signs only one update", async () => {
  const v = await setup("parallel", "VM6");
  const apply = await v.approve(v.mark);
  const second = await v.approve(v.mark);
  const results = await Promise.all([apply(), second()]);
  expect(results.filter(r => r.saved)).toHaveLength(1);
  expect((await v.tasks())[0]).toMatchObject({ chaseCount: 1, manualChaseCount: 1 });
  expect(await v.updates()).toHaveLength(1);
  expect(pushToContact).toHaveBeenCalledTimes(1);
  expect(pushToContact).toHaveBeenCalledWith(v.buyer.id, expect.objectContaining({ url: "/portal/" + v.buyer.portalToken + "/updates" }));
});

it("refuses the whole approval if any reviewed task changes, even with another task still open", async () => {
  const v = await setup("multiple", "VM6");
  const rule = await prisma.reminderRule.create({ data: { name: "Second", targetMilestoneCode: "VM7" } });
  const log = await prisma.reminderLog.create({ data: { transactionId: v.saleRef,
    reminderRuleId: rule.id, nextDueDate: new Date() } });
  const task = await prisma.chaseTask.create({ data: { transactionId: v.saleRef,
    reminderLogId: log.id, dueDate: new Date() } });
  const request = { action: "mark_chased", taskIds: [task.id, v.task!.id] };
  const apply = await v.approve(request);
  await prisma.chaseTask.update({ where: { id: task.id }, data: { status: "cancelled" } });
  expect((await apply()).saved).toBeFalsy();
  expect((await v.tasks()).every(t => t.chaseCount === 0)).toBe(true);
  expect(await v.updates()).toHaveLength(0);
  expect(pushToContact).not.toHaveBeenCalled();
});

it("matches TSP history across earlier tasks without disclosing internal notes or mistaking a draft or log for a send", async () => {
  const s = await setup("history", "PM3");
  const ctx = await liveWriter(mockDb, actorId, grantId);
  const { readLinkedHistory } = await import("@/lib/services/reminder-history");
  const { reminderHistory } = await import("@/app/actions/reminder-history");
  const { recordManualChase } = await import("@/lib/services/reminders");
  const earlier = await prisma.chaseTask.create({data:{transactionId:s.saleRef, reminderLogId:s.log.id,
    status:"cancelled", dueDate:new Date(), buyerRoundId:s.current.id}});
  await recordManualChase(earlier.id,ctx.scope,actorId);
  const message = {transactionId:s.saleRef,chaseTaskId:earlier.id,type:"outbound" as const,
    content:"Private full message",method:"email" as const, contactIds:[s.buyer.id]};
  await prisma.outboundMessage.create({data:{...message,recipientName:"Draft only",status:"draft"}});
  await prisma.outboundMessage.create({data:{...message,recipientName:"Private office",businessOnly:true}});
  await prisma.outboundMessage.create({data:{...message,recipientName:"Pending",status:"queued"}});
  await prisma.outboundMessage.create({data:{...message,recipientName:"Failed",status:"failed",failedAt:new Date()}});
  await prisma.outboundMessage.create({data:{...message,recipientName:"Submitted",sentAt:new Date()}});
  const yes = await prisma.outboundMessage.create({data:{...message,recipientName:"Confirmed",sentAt:new Date(),deliveredAt:new Date()}});
  const actual = await reminderHistory(s.task!.id);
  const result = await readLinkedHistory(ctx,s.saleRef,s.task!.id);
  expect(result?.entries).toHaveLength(6);
  expect(result?.openedAt).toBe(actual.openedAt.toISOString());
  expect(result!.entries.map(e=>e.detail).sort()).toEqual(actual.entries.map(e=>e.detail).sort());
  expect(result!.entries).toEqual(expect.arrayContaining([
    expect.objectContaining({label:"Chase recorded",emailState:null,messageRef:null}),
    expect.objectContaining({detail:"Draft only",emailState:"draft",messageRef:null}),
    expect.objectContaining({detail:"Pending",emailState:"queued",messageRef:null}),
    expect.objectContaining({detail:"Failed",emailState:"failed",messageRef:null}),
    expect.objectContaining({detail:"Submitted",emailState:"accepted"}),
    expect.objectContaining({detail:"Confirmed",emailState:"delivered",messageRef:yes.id}),
  ]));
  expect(JSON.stringify(result)).not.toMatch(/Private full|Private office/);
  expect(await readLinkedHistory(ctx,FIC.saleX1,s.task!.id)).toBeNull();
  await prisma.propertyTransaction.update({where:{id:s.saleRef},data:{activeBuyerRoundId:null}});
  expect(await readLinkedHistory(ctx,s.saleRef,s.task!.id)).toBeNull();
});

it("hides earlier buyers and distinguishes opening an email app, bounces and cancellation from acceptance", async () => {
  const v = await setup("drawer", "VM5");
  const ctx = await liveWriter(mockDb, actorId, grantId);
  const { readLinkedHistory } = await import("@/lib/services/reminder-history");
  const message = { transactionId: v.saleRef, chaseTaskId: v.task!.id, type: "outbound" as const,
    method: "email" as const, contactIds: [v.buyer.id], sentAt: new Date(), content: "Unshared body" };
  await prisma.outboundMessage.createMany({ data: [
    { ...message, recipientName: "Handoff", externalHandoff: true },
    { ...message, recipientName: "Bounced", status: "bounced" },
    { ...message, recipientName: "Cancelled", status: "cancelled" },
    { ...message, recipientName: "Old contact", contactIds: [v.previous.id, v.seller.id] },
    { ...message, recipientName: "Past round", buyerRoundId: v.previous.buyerRoundId },
  ] });
  const result = await readLinkedHistory(ctx, v.saleRef, v.task!.id);
  expect(result?.entries).toHaveLength(3);
  expect(result!.entries).toEqual(expect.arrayContaining([
    expect.objectContaining({ detail: "Handoff", emailState: "external_handoff", messageRef: null }),
    expect.objectContaining({ detail: "Bounced", emailState: "bounced", messageRef: null }),
    expect.objectContaining({ detail: "Cancelled", emailState: "cancelled", messageRef: null }),
  ]));
  expect(JSON.stringify(result)).not.toMatch(/Unshared body|Old contact|Past round/);
});

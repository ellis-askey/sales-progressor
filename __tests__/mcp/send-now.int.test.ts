/** @jest-environment node */
// Reproduce the actual Auto emails Send now action and a slow provider
// against a disposable database. The mocked handoff never makes a network call.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { cancelPendingEmail, movePendingEmail, sendPendingEmailNow } from "@/app/actions/automated-emails";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { liveWriter } from "@/lib/services/mcp-reviewed-sale";
import { pendingReference, requestSendNow } from "@/lib/services/mcp-send-now";
import { claimDigest, PARKED } from "@/lib/email/pending-claim";
import { cancelPendingConfirmEmails, updateDigestForRecipient, sendPendingConfirmEmailsNow } from "@/app/actions/confirm-review-queue";
import { sendChainEmail, sendEmail } from "@/lib/email";
import { updateEmailPayload } from "@/app/actions/automation";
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
  const user = await prisma.user.create({ data: { name: "Delivery director", role: "director", email: "send-now@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "send-now-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "send-now test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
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
async function pending(label: string) {
  const id = "fic-immediate-" + label;
  const sale = await prisma.propertyTransaction.create({ data: {
    id, propertyAddress: "Fictional test place", agencyId: FIC.agencyA, status: "active", serviceType: "self_managed",
  } });
  const person = await prisma.contact.create({ data: { propertyTransactionId: id, name: "Example seller", email: label + "@fic.example",
    roleType: "vendor", isPrincipal: true } });
  const email = await prisma.outboundEmailQueue.create({ data: {
    emailType: "CLIENT_CHASE", sourceId: id + ":" + person.id + ":2030-12-12", recipientContactId: person.id,
    recipientEmail: person.email!, scheduledFor: new Date(Date.now() + 3_600_000),
    payload: { subject: "Example chase", text: "Test reminder", html: "<p>Test reminder</p>" },
  } });
  const send = () => sendPendingEmailNow(email.id);
  const read = () => prisma.outboundEmailQueue.findUniqueOrThrow({ where: { id: email.id } });
  const mirrors = () => prisma.outboundMessage.count({ where: { transactionId: sale.id, method: "email" } });
  return { sale, person, email, read, send, mirrors };
}

it.each(["repeat", "move", "cancel"])("a second %s action stops while the provider handoff is pending", async operation => {
  const v = await pending(operation);
  let resume!: () => void;
  let started!: () => void;
  const waiting = new Promise<void>(resolve => { resume = resolve; });
  const startedSending = new Promise<void>(resolve => { started = resolve; });
  jest.mocked(sendChainEmail).mockImplementationOnce(async () => { started(); await waiting; });
  const first = v.send();
  await Promise.race([startedSending, first.then(() => { throw new Error("Handoff never started"); })]);
  let next;
  try {
    next = operation === "repeat" ? await v.send() : operation === "move" ?
      await movePendingEmail(v.email.id, "2030-09-18") : await cancelPendingEmail(v.email.id);
  } finally { resume(); }
  expect((await first).ok).toBe(true);
  expect({ calls: jest.mocked(sendChainEmail).mock.calls.length, timeline: await v.mirrors(), second: next.ok })
    .toEqual({ calls: 1, timeline: 1, second: false });
});

it.each(["paused", "address", "optout"])("Send now rechecks the recipient after %s", async change => {
  const v = await pending(change);
  await prisma.contact.update({ where: { id: v.person.id }, data: change === "address" ? { email: "new@fic.example" }
    : change === "paused" ? { emailsPausedAt: new Date() } : { unsubscribedAt: new Date() } });
  const result = await v.send();
  expect({ calls: jest.mocked(sendChainEmail).mock.calls.length, timeline: await v.mirrors(), success: result.ok })
    .toEqual({ calls: 0, timeline: 0, success: false });
});

async function proposal(label: string) {
  return approvedSend(await pending(label));
}

async function approvedSend(v: Awaited<ReturnType<typeof pending>>) {
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const args = { saleRef: v.sale.id, emailRef: v.email.id, operation: "send_now",
    reviewRef: pendingReference(v.email, v.person, v.sale) };
  const run = async (ref?: string) => {
    const r = await requestSendNow(ctx, args, ref);
    return { note: r.content[0].text, ...JSON.parse(r.content[1].text) };
  };
  const request = await run();
  if (!request.approvalRef) throw new Error(request.note);
  const approved = await activatePersistentApproval((q, params) => prisma.$queryRawUnsafe(q, ...params), request.approvalRef, actorId);
  expect(approved).toBe(true);
  return { ...v, apply: () => run(request.approvalRef) };
}

it.each(["together", "tsp", "assistant"])("one handoff and one timeline entry across competing clicks, %s first", async who => {
  const v = await proposal(who);
  if (who === "together") {
    await Promise.all([v.apply(), v.apply(), v.send()]);
  } else {
    let go!: () => void;
    let started!: () => void;
    const release = new Promise<void>(resolve => { go = resolve; });
    const handoff = new Promise<void>(resolve => { started = resolve; });
    jest.mocked(sendChainEmail).mockImplementationOnce(async () => { started(); await release; });
    const first = who === "tsp" ? v.send() : v.apply();
    try {
      await Promise.race([handoff, first.then(r => { throw new Error("No handoff. " + JSON.stringify(r)); })]);
      expect((await v.send()).ok).toBe(false);
      expect((await v.apply()).sent).toBeFalsy();
      expect((await updateEmailPayload(v.email.id, { subject: "Too late", text: "New" })).ok).toBe(false);
      expect((await cancelPendingEmail(v.email.id)).ok).toBe(false);
      expect((await v.read()).sentAt).toBeNull();
    } finally { go(); }
    if (who === "assistant") expect(await first).toMatchObject({ executed: true, sent: true, delivered: false });
    else expect(await first).toMatchObject({ ok: true });
  }
  expect(await v.mirrors()).toBe(1);
  expect((await v.apply()).sent).toBeFalsy();
  expect(sendChainEmail).toHaveBeenCalledTimes(1);
  expect(sendChainEmail).toHaveBeenCalledWith(expect.objectContaining({ to: v.person.email, subject: "Example chase", queueId: v.email.id }));
  expect(await v.read()).toMatchObject({ sentAt: expect.any(Date), scheduledFor: v.email.scheduledFor, errorAt: null });
});

it("reports a failed provider handoff without a sent stamp, raw error, automatic replay or history entry", async () => {
  const v = await proposal("failure");
  jest.mocked(sendChainEmail).mockRejectedValueOnce(new Error("internal diagnostic"));
  const result = await v.apply();
  expect(result.executed).toBe(false);
  expect(result.note).not.toContain("internal diagnostic");
  expect(await v.read()).toMatchObject({ sentAt: null, errorAt: expect.any(Date) });
  expect((await v.apply()).sent).toBeFalsy();
  expect((await v.send()).ok).toBe(false);
  expect(sendChainEmail).toHaveBeenCalledTimes(1);
  expect(await v.mirrors()).toBe(0);
});

it.each(["file", "chase", "bounce", "prior", "step", "edited"])("a fresh %s change invalidates approval", async change => {
  const v = await proposal(change);
  if (change === "file") await prisma.propertyTransaction.update({ where: { id: v.sale.id }, data: { clientEmailsPaused: true } });
  if (change === "chase") await prisma.contact.update({ where: { id: v.person.id }, data: { chasesPausedUntil: new Date(Date.now() + 86400000) } });
  if (change === "bounce") await prisma.contact.update({ where: { id: v.person.id }, data: { emailBouncedAt: new Date() } });
  if (change === "prior") {
    await prisma.contact.update({ where: { id: v.person.id }, data: { roleType: "purchaser" } });
    const round = await prisma.buyerRound.create({ data: { transactionId: v.sale.id, roundNumber: 2 } });
    await prisma.propertyTransaction.update({ where: { id: v.sale.id }, data: { activeBuyerRoundId: round.id } });
  }
  if (change === "step") {
    await prisma.outboundEmailQueue.update({ where: { id: v.email.id }, data: { emailType: "MILESTONE_CONFIRMATION" } });
    await prisma.contact.update({ where: { id: v.person.id }, data: { stepConfirmPausedAt: new Date() } });
  }
  if (change === "edited") await prisma.outboundEmailQueue.update({ where: { id: v.email.id },
    data: { payload: { subject: "Changed", text: "No longer the approved message" } } });
  expect((await v.apply()).sent).toBeFalsy();
  expect(await v.read()).toMatchObject({ sentAt: null, errorAt: null });
  if (change !== "edited") expect((await v.send()).ok).toBe(false);
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("rejects a partial digest claim and tray edit or cancellation when another sender owns one row", async () => {
  const v = await pending("group");
  const first = await prisma.outboundEmailQueue.update({ where: { id: v.email.id },
    data: { emailType: "MILESTONE_CONFIRMATION", sourceId: v.sale.id + ":VM1" } });
  const second = await prisma.outboundEmailQueue.create({ data: { emailType: first.emailType, sourceId: v.sale.id + ":VM2",
    recipientContactId: v.person.id, recipientEmail: first.recipientEmail, scheduledFor: first.scheduledFor,
    payload: { subject: "Second", text: "Body" } } });
  await prisma.outboundEmailQueue.update({ where: { id: first.id }, data: { scheduledFor: PARKED } });
  expect(await claimDigest(prisma, [first, second], new Date())).toBe(false);
  const { cancelQueuedEmailsForReversedMilestones } = await import("@/lib/email/outboundQueue");
  await cancelQueuedEmailsForReversedMilestones(v.sale.id, ["VM1"]);
  expect((await v.read()).scheduledFor).toEqual(PARKED);
  const transactionId = v.sale.id;
  expect((await cancelPendingConfirmEmails({ transactionId, emailIds: [first.id, second.id] })).ok).toBe(false);
  expect((await updateDigestForRecipient({ transactionId, recipientContactId: v.person.id, subject: "Too late", bodyText: "No" })).ok).toBe(false);
  expect(await prisma.outboundEmailQueue.findUnique({ where: { id: second.id } })).toEqual(second);
  expect(await prisma.outboundMessage.count({ where: { transactionId } })).toBe(0);
  await prisma.contact.update({ where: { id: v.person.id }, data: { email: "changed@fic.example" } });
  expect(await sendPendingConfirmEmailsNow({ transactionId })).toEqual({ ok: true, sent: 0 });
  expect(sendEmail).not.toHaveBeenCalled();
  expect(await v.read()).toMatchObject({ scheduledFor: PARKED, sentAt: null, errorAt: null });
  expect(await prisma.outboundEmailQueue.findUnique({ where: { id: second.id } }))
    .toMatchObject({ sentAt: null, errorMessage: "suppressed:recipient_changed" });
});

async function linkedReminder(label: string, overdue = false) {
  const v = await pending(label);
  const transactionId = v.sale.id;
  const rule = await prisma.reminderRule.create({ data: { name: "Example step", targetMilestoneCode: "VM3", repeatEveryDays: 2 } });
  const due = overdue ? new Date(Date.now() - 10 * 86400_000) : new Date("2030-07-05T05:00:00Z");
  const log = await prisma.reminderLog.create({ data: { transactionId, reminderRuleId: rule.id, status: "active", nextDueDate: due } });
  const task = await prisma.chaseTask.create({ data: { transactionId, reminderLogId: log.id, dueDate: due, status: "pending" } });
  const payload = { subject: "Example step", text: "Please send an update", milestoneCodes: ["VM3", "VM3"] };
  const email = await prisma.outboundEmailQueue.update({ where: { id: v.email.id }, data: { payload } });
  const readTask = () => prisma.chaseTask.findUniqueOrThrow({ where: { id: task.id } });
  const readLog = () => prisma.reminderLog.findUniqueOrThrow({ where: { id: log.id } });
  const count = () => prisma.clientChaseState.findMany({ where: { transactionId }, select: { chaseCount: true } });
  return { ...v, email, due, payload, readTask, readLog, count };
}

it.each(["early", "overdue", "failed", "held", "prior", "shared"])("Send now handles a %s reminder without a second chase", async kind => {
  const v = await linkedReminder("due-" + kind, kind === "overdue");
  const { apply } = await approvedSend(v);
  let staleTask: string | undefined;
  if (kind === "failed") jest.mocked(sendChainEmail).mockRejectedValueOnce(new Error("provider failure"));
  if (kind === "held") await prisma.contact.update({ where: { id: v.person.id }, data: { emailsPausedAt: new Date() } });
  if (kind === "prior") {
    const transactionId = v.sale.id;
    const prior = await prisma.buyerRound.create({ data: { transactionId, roundNumber: 1 } });
    const rule = await prisma.reminderRule.create({ data: { name: "Previous buyer", targetMilestoneCode: "VM3" } });
    const log = await prisma.reminderLog.create({ data: { transactionId, reminderRuleId: rule.id, status: "active",
      nextDueDate: v.due, buyerRoundId: prior.id } });
    staleTask = (await prisma.chaseTask.create({ data: { transactionId, reminderLogId: log.id, dueDate: v.due } })).id;
  }
  const today = new Date();
  const sendSecond = async () => {
    const second = await prisma.contact.create({ data: { propertyTransactionId: v.sale.id, roleType: "vendor",
      name: "Joint seller", email: "joint@fic.example" } });
    const msg = await prisma.outboundEmailQueue.create({ data: { emailType: "CLIENT_CHASE", sourceId: v.sale.id + ":" + second.id + ":2030-01-01",
      recipientContactId: second.id, recipientEmail: second.email!, scheduledFor: v.email.scheduledFor, payload: v.payload } });
    return sendPendingEmailNow(msg.id);
  };
  const [result, second] = await Promise.all([apply(), kind === "shared" ? sendSecond() : Promise.resolve(null)]);
  if (kind === "held" || kind === "failed") {
    expect(result.sent).toBeFalsy();
    expect(sendChainEmail).toHaveBeenCalledTimes(kind === "held" ? 0 : 1);
    expect((await v.readLog()).nextDueDate).toEqual(v.due);
    expect((await v.readTask()).chaseCount).toBe(0);
    expect(await v.count()).toHaveLength(0);
    return;
  }
  expect(result.sent).toBe(true);
  if (second) expect(second.ok).toBe(true);
  expect((await apply()).sent).toBeFalsy();
  const copies = kind === "shared" ? 2 : 1;
  expect(sendChainEmail).toHaveBeenCalledTimes(copies);
  expect(await v.count()).toEqual(Array.from({ length: copies }, () => ({ chaseCount: 1 })));
  expect(await v.readTask()).toMatchObject({ chaseCount: 1, manualChaseCount: 0, lastChasedAt: expect.any(Date) });
  const { setUkChaseTime } = await import("@/lib/reminders/snooze-time");
  const { addWorkingDays } = await import("@/lib/emails/working-hours");
  const expected = kind === "overdue" ? setUkChaseTime(addWorkingDays(today, 2)) : new Date("2030-07-09T05:00:00Z");
  expect((await v.readLog()).nextDueDate).toEqual(expected);
  expect(await v.mirrors()).toBe(copies);
  if (staleTask) expect((await prisma.chaseTask.findUniqueOrThrow({ where: { id: staleTask } })).chaseCount).toBe(0);
});

it("keeps the provider receipt and blocks resending if the buyer changes during handoff", async () => {
  const v = await linkedReminder("late-buyer");
  const { apply } = await approvedSend(v);
  const event = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.mocked(sendChainEmail).mockImplementationOnce(async () => {
    const buyer = await prisma.buyerRound.create({ data: { transactionId: v.sale.id, roundNumber: 2 } });
    await prisma.propertyTransaction.update({ where: { id: v.sale.id }, data: { activeBuyerRoundId: buyer.id } });
  });
  const result = await apply();
  expect(result).toMatchObject({ sent: true, delivered: false });
  expect(result.note).toContain("Check the timeline and next reminder");
  expect(event).toHaveBeenCalledWith("[Send now] Check the follow-up for queue entry", v.email.id);
  expect(await v.read()).toMatchObject({ sentAt: expect.any(Date), errorAt: null, outboundMessageId: null });
  expect((await v.readLog()).nextDueDate).toEqual(v.due);
  expect((await v.readTask()).chaseCount).toBe(0);
  expect(await v.count()).toHaveLength(0);
  expect((await apply()).sent).toBeFalsy();
  expect((await v.send()).ok).toBe(false);
  expect(sendChainEmail).toHaveBeenCalledTimes(1);
});

async function updates(label: string, codes = ["VM3", "VM4"]) {
  const { readUpdateTray, requestUpdates } = await import("@/lib/services/mcp-confirm-review");
  const { getPendingConfirmQueueForFile } = await import("@/app/actions/confirm-review-queue");
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const v = await pending("updates-" + label);
  const saleRef = v.sale.id;
  const token = "fictional-review-" + label;
  const set = await prisma.contact.update({ where: { id: v.person.id }, data: { portalToken: token } });
  let sequence = 0;
  const add = async (milestoneCode: string, recipient = set) => {
    const portalUrl = "https://example.invalid/portal/" + recipient.portalToken + "/progress";
    return prisma.outboundEmailQueue.create({ data: {
      sourceId: saleRef + ":" + milestoneCode, emailType: "MILESTONE_CONFIRMATION",
      recipientEmail: recipient.email!, recipientContactId: recipient.id, scheduledFor: new Date(+v.email.scheduledFor + ++sequence),
      payload: { subject: "One update " + milestoneCode, text: "Here is your update.\n\nOpen " + portalUrl, html: "<p>Test</p>",
        milestoneCode, address: v.sale.propertyAddress, portalUrl, firstName: "Example", recipientSide: recipient.roleType },
    } });
  };
  for (const code of codes) await add(code);
  const load = () => readUpdateTray(ctx, saleRef);
  const web = async () => {
    const result = await getPendingConfirmQueueForFile(saleRef);
    if (!result.ok) throw new Error(result.error);
    return result;
  };
  const call = async (args: Record<string, unknown>, ref?: string) => {
    const result = await requestUpdates(ctx, args, ref);
    return { note: result.content[0].text, ...JSON.parse(result.content[1].text) };
  };
  const approve = async (operation: string, extra: Record<string, unknown> = {}) => {
    const tray = await load();
    const args = { saleRef, reviewRef: tray.reviewRef, emailRef: tray.batchRef, operation, ...extra };
    const plan = await call(args);
    if (!plan.approvalRef) throw new Error(plan.note);
    const ok = await activatePersistentApproval((q, params) => prisma.$queryRawUnsafe(q, ...params), plan.approvalRef, actorId);
    expect(ok).toBe(true);
    return (changes: Record<string, unknown> = {}) => call({ ...args, ...changes }, plan.approvalRef);
  };
  return { ...v, ctx, add, approve, load, call, web, saleRef, token };
}

it("matches the TSP grouped review, edits the true merged email then sends exactly that email once", async () => {
  const v = await updates("digest");
  const first = await v.load();
  const original = (await v.web()).digests[0];
  expect(first.recipients[0].text).toContain("→");
  expect(first.recipients[0]).toMatchObject({ subject: original.subject, combined: true, canEdit: true });
  expect(first.recipients[0].removable.map(r => r.line)).toEqual(original.sections.flatMap(s => s.bullets.map(b => b.line)));
  expect(JSON.stringify(first)).not.toMatch(/fictional-review|https?:|<p>|portalUrl/);
  const changes = { subject: "Good progress", text: "Both steps are complete." };
  const edit = await v.approve("edit_update", { emailRef: first.recipients[0].emailRef, ...changes });
  expect((await edit({ text: "No approval for this" })).saved).toBeFalsy();
  expect((await edit()).saved).toBe(true);
  expect((await v.web()).digests[0]).toMatchObject({ overridden: true, subject: changes.subject, bodyText: changes.text });
  expect(sendEmail).not.toHaveBeenCalled();
  const apply = await v.approve("send_updates");
  const outcome = await apply();
  expect(outcome).toMatchObject({ executed: true, acceptedUpdates: 2, delivered: false });
  expect((await apply()).executed).toBeFalsy();
  expect((await v.load()).totalUpdates).toBe(0);
  expect((await sendPendingConfirmEmailsNow({ transactionId: v.saleRef }))).toMatchObject({ sent: 0 });
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ ...changes, html: expect.stringContaining(v.token), to: v.person.email }));
  expect((await v.read()).sentAt).toBeNull();
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("removing a paired line drops both rows and the obsolete digest edit, with an internal note", async () => {
  const v = await updates("pair", ["VM12", "PM15", "VM4"]);
  const edit = await updateDigestForRecipient({ transactionId: v.saleRef, recipientContactId: v.person.id,
    subject: "Combined edit", bodyText: "Old wording" });
  expect(edit.ok).toBe(true);
  const pair = (await v.web()).digests[0].sections.flatMap(s => s.bullets).find(b => b.emailIds.length === 2);
  if (!pair) throw new Error("Pair missing");
  const group = (await v.load()).recipients[0];
  expect(group.text).toBe("Old wording");
  const part = group.removable.find(r => r.line === pair.line);
  if (!part) throw new Error("No paired line");
  const remove = await v.approve("remove_update", { emailRef: part.emailRef });
  expect(await remove()).toMatchObject({ cancelled: 2 });
  const after = await v.load();
  expect(after.recipients[0]).toMatchObject({ combined: false, steps: ["VM4"], subject: "One update VM4" });
  expect(JSON.stringify(after)).not.toContain("Old wording");
  expect(await prisma.outboundMessage.count({ where: { transactionId: v.saleRef, type: "internal_note" } })).toBe(1);
  expect(sendEmail).not.toHaveBeenCalled();
});

it("edits one step email through the original branded renderer and preserves the secure button and date", async () => {
  const v = await updates("single", ["VM3"]);
  const batch = await v.load();
  const first = (await v.web()).items[0];
  const input = { emailRef: batch.recipients[0].emailRef, subject: "Today’s news", text: "We have heard from your solicitor." };
  expect((await v.call({ saleRef: v.saleRef, operation: "edit_update", ...input, text: "See https://example.invalid/", reviewRef: batch.reviewRef })).applicable).toBe(false);
  expect((await (await v.approve("edit_update", input))()).saved).toBe(true);
  const saved = (await v.web()).items[0];
  expect(saved).toMatchObject({ id: first.id, portalUrl: first.portalUrl, scheduledFor: first.scheduledFor,
    html: expect.stringContaining(input.text), bodyText: input.text, subject: input.subject });
  expect(saved.html).toContain(v.token);
  expect(sendEmail).not.toHaveBeenCalled();
});

it("cancels one recipient, leaves the other alone, then cancels the rest without touching the chase", async () => {
  const v = await updates("two");
  const another = await prisma.contact.create({ data: { propertyTransactionId: v.saleRef,
    roleType: "vendor", email: "second@fic.example", name: "Joint seller", portalToken: "fictional-review-second" } });
  await v.add("VM3", another);
  const { recipients } = await v.load();
  expect(recipients).toHaveLength(2);
  const stop = await v.approve("cancel_updates", { emailRef: recipients[0].emailRef });
  expect(await stop()).toMatchObject({ cancelled: 2 });
  expect((await v.load()).recipients.map(r => r.recipient)).toEqual([another.name]);
  expect(await (await v.approve("cancel_updates"))()).toMatchObject({ cancelled: 1 });
  expect((await v.load()).recipients).toHaveLength(0);
  expect(await v.read()).toMatchObject({ sentAt: null, errorAt: null });
  expect(sendEmail).not.toHaveBeenCalled();
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it.each(["new", "edited", "paused", "address", "buyer", "moved", "unsubscribed", "token", "retry", "claimed"])(
  "blocks a batch if its approval becomes stale after %s", async reason => {
    const v = await updates("stale-" + reason);
    const flush = await v.approve("send_updates");
    const person = { id: v.person.id };
    const entry = (await v.web()).items[0];
    if (reason === "new") await v.add("VM5");
    if (reason === "edited") await updateDigestForRecipient({ transactionId: v.saleRef, recipientContactId: person.id,
      subject: "Different words", bodyText: "The approval must lapse." });
    if (reason === "paused") await prisma.contact.update({ where: person, data: { stepConfirmPausedAt: new Date() } });
    if (reason === "address") await prisma.contact.update({ where: person, data: { email: "changed@fic.example" } });
    if (reason === "token") await prisma.contact.update({ where: person, data: { portalToken: "different-fake-token" } });
    if (reason === "unsubscribed") await prisma.contact.update({ where: person, data: { unsubscribedAt: new Date() } });
    if (reason === "buyer") {
      const next = await prisma.buyerRound.create({ data: { transactionId: v.saleRef, roundNumber: 2 } });
      await prisma.propertyTransaction.update({ where: { id: v.saleRef }, data: { activeBuyerRoundId: next.id } });
    }
    if (reason === "moved") await prisma.propertyTransaction.update({ where: { id: v.saleRef }, data: { agencyId: FIC.agencyB } });
    if (reason === "claimed") await prisma.outboundEmailQueue.update({ where: { id: entry.id }, data: { scheduledFor: PARKED } });
    if (reason === "retry") {
      const row = await prisma.outboundEmailQueue.findUniqueOrThrow({ where: { id: entry.id } });
      await prisma.outboundEmailQueue.update({ where: { id: entry.id }, data: { payload: { ...row.payload as object, mcpRetry: {} } } });
      await expect(v.load()).rejects.toThrow();
      const read = await prisma.outboundEmailQueue.findUniqueOrThrow({ where: { id: entry.id } });
      expect(read.errorAt).toBeNull();
    }
    expect((await flush()).executed).toBeFalsy();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(sendChainEmail).not.toHaveBeenCalled();
  },
);

it("does not repeat a digest in competing TSP and approved sends", async () => {
  const v = await updates("concurrent");
  const flush = await v.approve("send_updates");
  await Promise.all([flush(), flush(), sendPendingConfirmEmailsNow({ transactionId: v.saleRef })]);
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect((await v.web()).items).toHaveLength(0);
});

it("rechecks the next recipient between handoffs, excludes new rows and reports a partial batch truthfully", async () => {
  const v = await updates("partial");
  const another = await prisma.contact.create({ data: { propertyTransactionId: v.saleRef,
    roleType: "vendor", email: "also@fic.example", name: "Another seller", portalToken: "fictional-review-partial-next" } });
  await v.add("VM3", another);
  const flush = await v.approve("send_updates");
  jest.mocked(sendEmail).mockImplementationOnce(async () => {
    await v.add("VM4", another);
    return undefined;
  });
  expect(await flush()).toMatchObject({ acceptedUpdates: 2, reviewedUpdates: 3, delivered: false, delivery: "check_in_tsp" });
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect((await v.web()).items).toHaveLength(2);
});

it("reports a rejected handoff without a false timeline entry, a second attempt or raw errors", async () => {
  const v = await updates("failure");
  const flush = await v.approve("send_updates");
  jest.mocked(sendEmail).mockRejectedValueOnce(new Error("fictional-private-error"));
  const result = await flush();
  expect(result).toMatchObject({ acceptedUpdates: 0, delivered: false, delivery: "check_in_tsp" });
  expect(JSON.stringify(result)).not.toContain("fictional-private-error");
  expect(await prisma.outboundMessage.count({ where: { transactionId: v.saleRef } })).toBe(0);
  expect((await flush()).executed).toBeFalsy();
  expect(sendEmail).toHaveBeenCalledTimes(1);
});

it("can stop an otherwise current paused update but never release it or edit it", async () => {
  const v = await updates("stopped");
  await prisma.contact.update({ where: { id: v.person.id }, data: { stepConfirmPausedAt: new Date() } });
  const tray = await v.load();
  expect(tray.canSendBatch).toBe(false);
  expect(tray.recipients[0].canEdit).toBe(false);
  expect((await v.call({ saleRef: v.saleRef, operation: "send_updates", emailRef: tray.batchRef, reviewRef: tray.reviewRef })).approvalRef)
    .toBeUndefined();
  expect(await (await v.approve("cancel_updates"))()).toMatchObject({ cancelled: 2 });
  expect(sendEmail).not.toHaveBeenCalled();
});

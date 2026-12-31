/**
 * @jest-environment node
 *
 * Completion-package slice 3 — post-commit SYSTEM-effects runner + client-notification
 * matrix. Verifies, against the real services + dev DB:
 *   • per-effect idempotency: CC events (no DB unique) are co-transacted with their
 *     done-marker => exactly-once, even across repeated / concurrent recovery;
 *   • concurrency: two runners never double-process (FOR UPDATE SKIP LOCKED);
 *   • partial execution + recovery completes the rest without duplicating;
 *   • stale-claim recovery; bounded retry; terminal 'failed'; authoritative validation
 *     (an effect for an uncompleted milestone is refused, not fired);
 *   • duplicate confirmation requests => a single effect set (UNIQUE);
 *   • the client-notification matrix per recipient, buyer/seller INDEPENDENT, across
 *     confirmed / accepted / failed / opted-out / no-bespoke;
 *   • held fallback: webhook-confirm => SHORT; window-expiry => FULL; opt-out while
 *     held => suppressed on revalidation;
 *   • existing non-MCP notification path unchanged (no skip set => both sides full).
 *
 * Booted via `npm run mcp:confirm-jest`. Dedicated fixture sale — never touches X1/X2.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma"; // dev DB — privileged runner + setup/asserts
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { initializeMilestoneCompletions, completeMilestone } from "@/lib/services/milestones";
import { createConfirmationEffects, processConfirmationEffects } from "@/lib/services/mcp-confirm/system-effects-runner";
import { resolveClientNotificationPlan, applyClientNotificationPlan, resolveHeldMilestoneNotifications } from "@/lib/services/mcp-confirm/client-notification";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const SALE = "fic-sale-sfx";
const ROUND = "fic-round-sfx";
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
let mcp: McpPrisma;
let vendorC: string;
let buyerC: string;

async function defId(code: string, side: "vendor" | "purchaser"): Promise<string> {
  return (await prisma.milestoneDefinition.findFirstOrThrow({ where: { code, side }, select: { id: true } })).id;
}
const mcEvents = () => prisma.event.count({ where: { entityId: SALE, type: "milestone_confirmed" } });
async function insertEffect(key: string, kind: string, opts?: { code?: string; staleClaim?: boolean }) {
  const claimedAt = opts?.staleClaim ? new Date(Date.now() - 3_600_000) : null;
  await prisma.$executeRaw`INSERT INTO "McpConfirmationEffect" (id, confirmation_key, transaction_id, milestone_code, side, actor_user_id, agency_id, effect_kind, status, claimed_at)
    VALUES (${randomUUID()}, ${key}, ${SALE}, ${opts?.code ?? "VM1"}, 'vendor', ${FIC.userADirector}, ${FIC.agencyA}, ${kind}, 'pending', ${claimedAt})`;
}
const effectRows = (key: string) => prisma.$queryRaw<Array<{ effect_kind: string; status: string; attempts: number }>>`SELECT effect_kind, status, attempts FROM "McpConfirmationEffect" WHERE confirmation_key=${key}`;
const notifyRows = (code: string, contactId: string, emailType: string) =>
  prisma.outboundEmailQueue.count({ where: { emailType, sourceId: `${SALE}:${code}`, recipientContactId: contactId } });
// The shipped full-template enqueue is fire-and-forget (.catch, un-awaited) exactly as
// the UI fires it, so poll briefly for it to land rather than asserting synchronously.
async function waitForCount(fn: () => Promise<number>, expected: number, ms = 6000): Promise<number> {
  const start = Date.now();
  let last = await fn();
  while (last < expected && Date.now() - start < ms) { await new Promise((r) => setTimeout(r, 100)); last = await fn(); }
  return last;
}
async function setBespoke(contactId: string, code: string, delivery: "accepted" | "confirmed" | "failed") {
  await prisma.outboundEmailQueue.deleteMany({ where: { emailType: "MCP_MILESTONE_COMM", sourceId: `${SALE}:${code}`, recipientContactId: contactId } });
  await prisma.outboundEmailQueue.create({
    data: {
      emailType: "MCP_MILESTONE_COMM", sourceId: `${SALE}:${code}`, recipientEmail: "x@fic.example", recipientContactId: contactId,
      payload: {}, scheduledFor: new Date(),
      deliveredAt: delivery === "confirmed" ? new Date() : null,
      bouncedAt: delivery === "failed" ? new Date() : null,
    },
  });
}

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  await prisma.propertyTransaction.upsert({
    where: { id: SALE }, update: {},
    create: { id: SALE, propertyAddress: "3 Effects Lane, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" },
  });
  await prisma.buyerRound.upsert({ where: { id: ROUND }, update: {}, create: { id: ROUND, transactionId: SALE, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: SALE }, data: { activeBuyerRoundId: ROUND } });
  vendorC = (await prisma.contact.upsert({ where: { portalToken: "tok-sfx-v" }, update: {}, create: { propertyTransactionId: SALE, name: "Mr SFX-Vendor", roleType: "vendor", email: "sfxv@fic.example", portalToken: "tok-sfx-v", portalEligible: true } })).id;
  buyerC = (await prisma.contact.upsert({ where: { portalToken: "tok-sfx-b" }, update: {}, create: { propertyTransactionId: SALE, name: "Ms SFX-Buyer", roleType: "purchaser", email: "sfxb@fic.example", portalToken: "tok-sfx-b", portalEligible: true, buyerRoundId: ROUND } })).id;
  await initializeMilestoneCompletions(SALE, "freehold", "mortgage", FIC.userADirector, ROUND);
  // A real completed milestone for validation + notification tests.
  await completeMilestone({ transactionId: SALE, milestoneDefinitionId: await defId("VM1", "vendor"), confirmer: { kind: "user", id: FIC.userADirector, name: "Dana" }, skipSystemSideEffects: true });
}, 120000);

afterAll(async () => { await mcp?.end(); await prisma.$disconnect(); });

it("CC events are exactly-once across repeated recovery (co-transacted with the done-marker)", async () => {
  const key = "sfx-once";
  await insertEffect(key, "cc_events");
  const before = await mcEvents();
  await processConfirmationEffects({ confirmationKey: key });
  expect((await effectRows(key))[0].status).toBe("done");
  expect(await mcEvents()).toBe(before + 1); // one milestone_confirmed for VM1
  // Repeated recovery: already done => not re-claimed, no second event.
  await processConfirmationEffects({ confirmationKey: key });
  expect(await mcEvents()).toBe(before + 1);
}, 60000);

it("concurrent runners never double-process the same effect", async () => {
  const key = "sfx-concurrent";
  await insertEffect(key, "cc_events");
  const before = await mcEvents();
  await Promise.all([processConfirmationEffects({ confirmationKey: key }), processConfirmationEffects({ confirmationKey: key })]);
  expect(await mcEvents()).toBe(before + 1); // claimed by exactly one runner
  expect((await effectRows(key))[0].status).toBe("done");
}, 60000);

it("partial execution then recovery completes the rest without duplicating", async () => {
  const key = "sfx-partial";
  await insertEffect(key, "cc_events");
  await insertEffect(key, "status_flip");
  const before = await mcEvents();
  const first = await processConfirmationEffects({ confirmationKey: key, limit: 1 });
  expect(first.claimed).toBe(1); // only one effect this pass
  const second = await processConfirmationEffects({ confirmationKey: key });
  expect(second.claimed).toBe(1); // the remaining one
  const rows = await effectRows(key);
  expect(rows.every((r) => r.status === "done")).toBe(true);
  expect(await mcEvents()).toBe(before + 1); // cc_events ran exactly once across the two passes
}, 60000);

it("stale claims are recovered (a crashed runner's claim is reclaimed)", async () => {
  const key = "sfx-stale";
  await insertEffect(key, "cc_events", { staleClaim: true }); // pending + an old claim
  const before = await mcEvents();
  const res = await processConfirmationEffects({ confirmationKey: key });
  expect(res.done).toBe(1);
  expect(await mcEvents()).toBe(before + 1);
}, 60000);

it("an effect for an uncompleted milestone is refused (authoritative validation), not fired", async () => {
  const key = "sfx-invalid";
  await insertEffect(key, "cc_events", { code: "VM21" }); // VM21 is NOT complete on this sale
  const before = await mcEvents();
  await processConfirmationEffects({ confirmationKey: key });
  expect((await effectRows(key))[0].status).toBe("failed"); // terminal, discoverable
  const vm21Events = await prisma.event.count({ where: { entityId: SALE, type: "milestone_confirmed", metadata: { path: ["code"], equals: "VM21" } } });
  expect(vm21Events).toBe(0); // nothing fired
}, 60000);

it("a duplicate confirmation creates a single effect set (UNIQUE), never a second", async () => {
  const key = "sfx-dup";
  const mk = () => mcp.withScopeAndActor(scopeA, FIC.userADirector, (tx) =>
    createConfirmationEffects(tx, { confirmationKey: key, transactionId: SALE, milestoneCode: "VM1", counterpartCode: null, side: "vendor", actorUserId: FIC.userADirector, agencyId: FIC.agencyA }));
  await mk();
  await mk(); // retried confirmation
  const rows = await effectRows(key);
  expect(rows.length).toBe(2); // cc_events + client_notification, not 4
}, 60000);

it("client-notification decisions are per-recipient and buyer/seller INDEPENDENT across every coverage state", async () => {
  // vendor none -> FULL; purchaser confirmed -> SHORT.
  await prisma.outboundEmailQueue.deleteMany({ where: { sourceId: `${SALE}:VM1`, emailType: "MCP_MILESTONE_COMM" } });
  await setBespoke(buyerC, "VM1", "confirmed");
  let plan = await resolveClientNotificationPlan(prisma, SALE, "VM1");
  expect(plan.recipients.find((r) => r.side === "vendor")!.decision).toBe("full");
  expect(plan.recipients.find((r) => r.side === "purchaser")!.decision).toBe("short");

  // purchaser accepted -> deferred (held); failed -> full; independent of vendor.
  await setBespoke(buyerC, "VM1", "accepted");
  plan = await resolveClientNotificationPlan(prisma, SALE, "VM1");
  expect(plan.recipients.find((r) => r.side === "purchaser")!.decision).toBe("deferred");
  await setBespoke(buyerC, "VM1", "failed");
  plan = await resolveClientNotificationPlan(prisma, SALE, "VM1");
  expect(plan.recipients.find((r) => r.side === "purchaser")!.decision).toBe("full"); // failed never shortens

  // opted-out purchaser -> suppressed, vendor still full.
  await prisma.outboundEmailQueue.deleteMany({ where: { sourceId: `${SALE}:VM1`, emailType: "MCP_MILESTONE_COMM" } });
  await prisma.contact.update({ where: { id: buyerC }, data: { unsubscribedAt: new Date() } });
  plan = await resolveClientNotificationPlan(prisma, SALE, "VM1");
  expect(plan.recipients.find((r) => r.side === "purchaser")!.decision).toBe("suppressed");
  expect(plan.recipients.find((r) => r.side === "vendor")!.decision).toBe("full");
  await prisma.contact.update({ where: { id: buyerC }, data: { unsubscribedAt: null } }); // reset
}, 60000);

it("applying a mixed plan: purchaser SHORT (brief queued), vendor FULL (shipped template), purchaser NOT full-emailed", async () => {
  await prisma.outboundEmailQueue.deleteMany({ where: { sourceId: `${SALE}:VM1` } });
  await setBespoke(buyerC, "VM1", "confirmed"); // purchaser short
  const plan = await resolveClientNotificationPlan(prisma, SALE, "VM1");
  await applyClientNotificationPlan(prisma, { transaction_id: SALE, milestone_code: "VM1", side: "vendor", actor_user_id: FIC.userADirector }, plan);
  expect(await notifyRows("VM1", buyerC, "MCP_MILESTONE_NOTIFY")).toBe(1); // purchaser brief notice (awaited)
  expect(await waitForCount(() => notifyRows("VM1", vendorC, "MILESTONE_CONFIRMATION"), 1)).toBe(1); // vendor full template (fire-and-forget)
  expect(await notifyRows("VM1", buyerC, "MILESTONE_CONFIRMATION")).toBe(0); // purchaser skipped from full
}, 60000);

it("held notification: webhook-confirm shortens; window-expiry delegates full; opt-out-while-held suppresses on revalidation", async () => {
  const mkHeld = async (code: string, contactId: string, heldUntil: number) => {
    await prisma.outboundEmailQueue.deleteMany({ where: { emailType: "MCP_MILESTONE_NOTIFY", sourceId: `${SALE}:${code}`, recipientContactId: contactId } });
    await prisma.outboundEmailQueue.create({ data: { emailType: "MCP_MILESTONE_NOTIFY", sourceId: `${SALE}:${code}`, recipientEmail: "sfxb@fic.example", recipientContactId: contactId, payload: { mcp: true, notify: true, held: true, heldUntil, side: "purchaser", milestoneCode: code, saleId: SALE, contactId }, scheduledFor: new Date(heldUntil) } });
  };
  // (a) webhook confirms the bespoke -> shorten.
  await mkHeld("VM1", buyerC, Date.now() + 9_000_000);
  await setBespoke(buyerC, "VM1", "confirmed");
  await resolveHeldMilestoneNotifications(prisma, 50);
  const shortened = await prisma.outboundEmailQueue.findFirst({ where: { emailType: "MCP_MILESTONE_NOTIFY", sourceId: `${SALE}:VM1`, recipientContactId: buyerC }, select: { payload: true } });
  expect((shortened!.payload as Record<string, unknown>).held).toBe(false);

  // (b) window expired, bespoke still accepted -> full delegated for that recipient.
  await mkHeld("PM1", buyerC, Date.now() - 1000);
  await setBespoke(buyerC, "PM1", "accepted");
  // PM1 must be complete for the shipped send's own gating to matter; use VM1 copy path via PM1 complete:
  await completeMilestone({ transactionId: SALE, milestoneDefinitionId: await defId("PM1", "purchaser"), confirmer: { kind: "user", id: FIC.userADirector, name: "Dana" }, skipSystemSideEffects: true }).catch(() => {});
  const r1 = await resolveHeldMilestoneNotifications(prisma, 50);
  expect(r1.fullDelegated).toBeGreaterThanOrEqual(1);
  const held1 = await prisma.outboundEmailQueue.findFirst({ where: { emailType: "MCP_MILESTONE_NOTIFY", sourceId: `${SALE}:PM1`, recipientContactId: buyerC }, select: { errorAt: true } });
  expect(held1!.errorAt).not.toBeNull();

  // (c) opt-out arrives while held + window expired -> suppressed on revalidation (no send).
  await prisma.contact.update({ where: { id: buyerC }, data: { unsubscribedAt: new Date() } });
  await mkHeld("VM2", buyerC, Date.now() - 1000);
  await setBespoke(buyerC, "VM2", "accepted");
  await resolveHeldMilestoneNotifications(prisma, 50);
  const held2 = await prisma.outboundEmailQueue.findFirst({ where: { emailType: "MCP_MILESTONE_NOTIFY", sourceId: `${SALE}:VM2`, recipientContactId: buyerC }, select: { errorMessage: true } });
  expect(held2!.errorMessage).toMatch(/suppressed-on-revalidation/);
  await prisma.contact.update({ where: { id: buyerC }, data: { unsubscribedAt: null } });
}, 90000);

it("client_notification is crash-safe: a run interrupted BEFORE its done-marker re-runs on recovery with NO lost and NO duplicate email", async () => {
  // Clean every VM1 queue row (incl. any bespoke) so both sides decide FULL.
  await prisma.outboundEmailQueue.deleteMany({ where: { sourceId: `${SALE}:VM1` } });
  // A client_notification effect left 'pending' with a STALE claim = a runner that
  // crashed after firing the notification but before recording done (the exact window
  // the slice-3 concern raised). VM1 is already complete (beforeAll).
  await insertEffect("sfx-crashsafe", "client_notification", { staleClaim: true });
  // First recovery pass runs it (enqueues the full template to both sides, no bespoke).
  await processConfirmationEffects({ confirmationKey: "sfx-crashsafe" });
  expect(await waitForCount(() => notifyRows("VM1", vendorC, "MILESTONE_CONFIRMATION"), 1)).toBe(1);
  expect(await waitForCount(() => notifyRows("VM1", buyerC, "MILESTONE_CONFIRMATION"), 1)).toBe(1);
  // Simulate the done-marker never having been recorded: force the effect back to a
  // stale 'pending' and recover AGAIN. The queue's contact unique + P2002 swallow make
  // the re-enqueue a safe no-op => still exactly one row per side (no duplicate), and
  // the notice was never lost.
  await prisma.$executeRaw`UPDATE "McpConfirmationEffect" SET status='pending', claimed_at=${new Date(Date.now() - 3_600_000)} WHERE confirmation_key='sfx-crashsafe'`;
  await processConfirmationEffects({ confirmationKey: "sfx-crashsafe" });
  await new Promise((r) => setTimeout(r, 1500)); // let any fire-and-forget settle
  expect(await notifyRows("VM1", vendorC, "MILESTONE_CONFIRMATION")).toBe(1); // not duplicated
  expect(await notifyRows("VM1", buyerC, "MILESTONE_CONFIRMATION")).toBe(1);
  expect((await effectRows("sfx-crashsafe"))[0].status).toBe("done");
}, 90000);

it("non-MCP parity: with NO skip set the shipped notification full-emails BOTH sides (unchanged behaviour)", async () => {
  await prisma.outboundEmailQueue.deleteMany({ where: { sourceId: `${SALE}:VM1`, emailType: "MILESTONE_CONFIRMATION" } });
  const { sendMilestoneConfirmationNotifications } = await import("@/lib/services/milestone-confirm-notify");
  await sendMilestoneConfirmationNotifications({ transactionId: SALE, milestoneCode: "VM1", eventDate: null, confirmerUserId: FIC.userADirector, confirmerName: "Dana", confirmerRole: "director", includeCounterpartEmail: false });
  // Both vendor + purchaser get the full template row when no skip set is passed
  // (fire-and-forget enqueue, as the UI fires it — poll for them to land).
  expect(await waitForCount(() => notifyRows("VM1", vendorC, "MILESTONE_CONFIRMATION"), 1)).toBe(1);
  expect(await waitForCount(() => notifyRows("VM1", buyerC, "MILESTONE_CONFIRMATION"), 1)).toBe(1);
}, 60000);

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
import { recoverSetup, readSaleSetup } from "@/lib/services/mcp-sale-setup";
import { recoverSaleSetupAction } from "@/app/actions/transactions";
import { pushToContact } from "@/lib/services/push";
import { getFileSetup } from "@/lib/services/file-setup";

const mockAfter: (() => Promise<void>)[] = [];
const mockReminderRuns: Promise<unknown>[] = [];
jest.mock("@/lib/services/reminders", () => {
  const actual = jest.requireActual("@/lib/services/reminders");
  return { ...actual, evaluateTransactionReminders: (...args: unknown[]) => {
    const run = actual.evaluateTransactionReminders(...args);
    mockReminderRuns.push(run);
    return run;
  } };
});
jest.mock("@/lib/supabase-storage", () => ({ getSignedUrl: jest.fn(async () => { throw new Error("No photo in setup metadata"); }) }));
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
  const user = await prisma.user.create({ data: { name: "Setup reviewer", role: "director", email: "review-setup@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "review-setup-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "review-setup test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
    codeChallenge: "synthetic-approval-test", scopes: ["sales:read", "sales:write"], consumedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  } });
  grantId = grant.id;
});
beforeEach(() => {
  (requireSession as jest.Mock).mockResolvedValue({ user: { id: actorId, agencyId: FIC.agencyA, role: "director" } });
  jest.mocked(sendEmail).mockClear();
  jest.mocked(pushToContact).mockClear();
  mockAfter.length = 0;
  mockReminderRuns.length = 0;
  jest.mocked(sendChainEmail).mockReset().mockResolvedValue(undefined);
});
afterEach(() => { jest.restoreAllMocks(); });
afterAll(async () => {
  if (!mockDb) return;
  await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: enabled } });
  await mockDb.end();
});

async function setup() {
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const file = await prisma.propertyTransaction.create({ data: { propertyAddress: "Example Setup Street",
    agencyId: FIC.agencyA, status: "active", serviceType: "self_managed", agentUserId: actorId,
    tenure: null, purchaseType: null } });
  const saleRef = file.id;
  const current = await prisma.buyerRound.create({ data: { transactionId: saleRef, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: saleRef }, data: { activeBuyerRoundId: current.id } });
  const state = async () => {
    const { tenure, purchaseType, isShareOfFreehold } = await prisma.propertyTransaction.findUniqueOrThrow({ where: { id: saleRef } });
    const steps = await prisma.milestoneCompletion.findMany({ where: { transactionId: saleRef },
      select: { buyerRoundId: true, state: true, milestoneDefinition: { select: { side: true, code: true } } },
      orderBy: { milestoneDefinitionId: "asc" } });
    const notes = await prisma.outboundMessage.findMany({ where: { transactionId: saleRef },
      select: { type: true, createdById: true, content: true, isAuditNote: true } });
    return { tenure, purchaseType, isShareOfFreehold, notes, steps: steps.map(s => ({ ...s, buyerRoundId:
      s.buyerRoundId === current.id ? "current" : s.buyerRoundId })) };
  };
  const run = async (args: object, approvalRef?: string) => {
    const response = await recoverSetup(ctx, { saleRef, recoverSetup: true, ...args, ...(approvalRef ? { approvalRef } : {}) }, approvalRef);
    return { note: response.content[0].text, ...JSON.parse(response.content[1].text) };
  };
  const approve = async (args: object) => {
    const plan = await run(args);
    if (!plan.approvalRef) throw new Error(plan.note);
    expect(await activatePersistentApproval((sql, params) => prisma.$queryRawUnsafe(sql, ...params), plan.approvalRef, actorId)).toBe(true);
    return () => run(args, plan.approvalRef);
  };
  return { saleRef, current, ctx, run, state, approve };
}

it.each(["mortgage", "cash_buyer", "cash_from_proceeds"] as const)("matches the File setup picker when adding %s before tenure", async method => {
  const native = await setup(), linked = await setup();
  await recoverSaleSetupAction(native.saleRef, { purchaseType: method });
  const apply = await linked.approve({ purchaseMethod: method });
  expect(await apply()).toMatchObject({ changed: true, detailsComplete: false });
  expect(await linked.state()).toEqual(await native.state());
  expect(mockReminderRuns).toHaveLength(0);
  await recoverSaleSetupAction(native.saleRef, { tenure: "leasehold", isShareOfFreehold: false });
  const finish = await linked.approve({ tenure: "leasehold" });
  expect(await finish()).toMatchObject({ changed: true, detailsComplete: true });
  expect(mockReminderRuns).toHaveLength(2);
  await Promise.all(mockReminderRuns);
  const actual = await linked.state();
  expect(actual).toEqual(await native.state());
  expect(actual.notes).toHaveLength(2);
  expect(actual.steps.length).toBeGreaterThan(0);
  for (const step of actual.steps) expect(step.buyerRoundId).toBe(step.milestoneDefinition.side === "purchaser" ? "current" : null);
  const expected = await getFileSetup(native.saleRef);
  const shown = await readSaleSetup(linked.ctx, linked.saleRef);
  expect(shown?.items.map(i => [i.key, i.done])).toEqual(expected.items.map(i => [i.key, i.done]));
  expect(shown?.setupPercent).toBe(expected.pct);
  expect(shown?.remaining).toBe(expected.remaining);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(sendChainEmail).not.toHaveBeenCalled();
  expect(pushToContact).not.toHaveBeenCalled();
});

it("two concurrent choices cannot overwrite each other or initialise twice", async () => {
  const s = await setup();
  const tenure = await s.approve({ tenure: "freehold" });
  await tenure();
  const first = await s.approve({ purchaseMethod: "mortgage" });
  const second = await s.approve({ purchaseMethod: "cash_buyer" });
  const result = await Promise.all([first(), second()]);
  expect(result.filter(r => r.changed)).toHaveLength(1);
  const state = await s.state();
  expect(state.purchaseType).toBe(result[0].changed ? "mortgage" : "cash_buyer");
  expect(state.notes).toHaveLength(2);
  expect(state.steps.length).toBeGreaterThan(0);
  expect(mockReminderRuns).toHaveLength(1);
});

it("prevents a changed buyer, disabled actor and exchanged file using a review", async () => {
  const s = await setup();
  const value = { tenure: "leasehold" };
  const changed = await s.approve(value);
  const next = await prisma.buyerRound.create({ data: { transactionId: s.saleRef, roundNumber: 2 } });
  await prisma.propertyTransaction.update({ where: { id: s.saleRef }, data: { activeBuyerRoundId: next.id } });
  expect((await changed()).changed).toBeFalsy();
  const access = await s.approve(value);
  await prisma.user.update({ where: { id: actorId }, data: { deactivatedAt: new Date() } });
  try {
    expect(await readSaleSetup(s.ctx, s.saleRef)).toBeNull();
    expect((await access()).changed).toBeFalsy();
  } finally {
    await prisma.user.update({ where: { id: actorId }, data: { deactivatedAt: null } });
  }
  const exchange = await s.approve(value);
  await prisma.propertyTransaction.update({ where: { id: s.saleRef }, data: { exchangedAt: new Date() } });
  expect((await exchange()).changed).toBeFalsy();
  expect((await s.run(value)).approvalRef).toBeFalsy();
  expect(await s.state()).toMatchObject({ tenure: null, purchaseType: null, notes: [], steps: [] });
});

it("shares no stored picture or previous purchaser and never signs a photo URL", async () => {
  const s = await setup();
  await prisma.contact.create({ data: { propertyTransactionId: s.saleRef, buyerRoundId: s.current.id, name: "Earlier person",
    roleType: "purchaser", email: "previous@fic.example", portalEligible: true, portalToken: "setup-example-only" } });
  const next = await prisma.buyerRound.create({ data: { transactionId: s.saleRef, roundNumber: 2 } });
  await prisma.propertyTransaction.update({ where: { id: s.saleRef },
    data: { activeBuyerRoundId: next.id, photoStoragePath: "earlier-private-file.jpg" } });
  const shown = await readSaleSetup(s.ctx, s.saleRef);
  expect(shown?.items.find(i => i.key === "photo")?.done).toBe(true);
  expect(shown?.items.find(i => i.key === "buyer")?.done).toBe(false);
  expect(shown?.items.find(i => i.key === "portal")?.done).toBe(false);
  expect(JSON.stringify(shown)).not.toMatch(/earlier|previous@|setup-example-only|photoUrl|portalToken/i);
  expect((await import("@/lib/supabase-storage")).getSignedUrl).not.toHaveBeenCalled();
});

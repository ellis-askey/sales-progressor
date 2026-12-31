/** @jest-environment node */
// Compare the TSP renderer and a real reviewed queue edit against an isolated database.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { liveWriter } from "@/lib/services/mcp-reviewed-sale";
import { readMailPreview, requestMailEdit } from "@/lib/services/mcp-mail-preview";
import { sendChainEmail, sendEmail } from "@/lib/email";
import { renderEmailPreview, updateEmailPayload, getEmailForPreview } from "@/app/actions/automation";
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
  const user = await prisma.user.create({ data: { name: "Preview director", role: "director", email: "mail-preview@fic.example",
    agencyId: FIC.agencyA, mcpEnabled: true } });
  actorId = user.id;
  const url = "https://example.invalid/callback";
  const grant = await prisma.mcpOAuthGrant.create({ data: { status: "consumed", userId: actorId, sessionVersion: user.sessionVersion,
    client: { create: { id: "mail-preview-client", redirectUris: [url], grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"], clientName: "mail-preview test" } }, redirectUri: url, resource: "https://example.invalid/mcp",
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

async function example(label: string) {
  const saleRef = "fic-edit-" + label;
  const file = await prisma.propertyTransaction.create({ data: { id: saleRef, propertyAddress: "Synthetic preview road",
    status: "active", serviceType: "self_managed", agencyId: FIC.agencyA, agentUserId: actorId } });
  const contact = await prisma.contact.create({ data: { propertyTransactionId: saleRef, name: "Example seller",
    roleType: "vendor", email: label + "@fic.example" } });
  const links = { respondUrl: "https://example.invalid/respond/kept-response", pauseUrl: "https://example.invalid/pause/kept-pause",
    unsubscribeUrl: "https://example.invalid/unsubscribe/kept-unsubscribe" };
  const control = "Click here " + links.respondUrl;
  const payload = { ...links, agencyName: "Test agent", subject: "Original subject", text: "Original copy\n\n" + control,
    html: "<p>Original copy</p>", milestoneCodes: ["VM1"] };
  const message = await prisma.outboundEmailQueue.create({ data: { recipientContactId: contact.id,
    recipientEmail: contact.email!, emailType: "CLIENT_CHASE", sourceId: saleRef + ":" + contact.id + ":2026-12-30",
    scheduledFor: new Date(Date.now() + 604800000), payload } });
  const ctx = { ...await liveWriter(mockDb, actorId, grantId), baseUrl: "https://example.invalid/" };
  const preview = () => mockDb.withScope(ctx.scope, tx => readMailPreview(tx, file, ctx.identity, "queue", message.id));
  const seen = await preview();
  if (!("reviewRef" in seen) || !seen.canEdit || !seen.reviewRef) throw new Error("Expected the pending client chase");
  const change = { subject: "When can we call?", text: "Hello,\n\nLet us know when suits you." };
  const args = { saleRef, operation: "edit", emailRef: message.id, reviewRef: seen.reviewRef, ...change };
  const run = async (ref?: string) => {
    const r = await requestMailEdit(ctx, args, ref);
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
  return { file, contact, control, payload, links, change, where, message, read, run, review, preview };
}

it("shows the native branded preview, saves the same HTML once and preserves the schedule and private controls", async () => {
  const v = await example("once");
  const original = await getEmailForPreview(v.message.id);
  expect(original.ok).toBe(true);
  const patch = { subject: v.change.subject, text: v.change.text + "\n\n" + v.control };
  const rendered = await renderEmailPreview(v.message.id, patch);
  if (!rendered.ok) throw new Error(rendered.error);
  const ref = await v.review();
  expect(await v.read()).toEqual(v.message);
  const result = await Promise.all([v.run(ref), v.run(ref)]);
  expect(result.filter(r => r.executed && r.saved && !r.sent)).toHaveLength(1);
  const after = await v.read();
  expect(after).toMatchObject({ sentAt: null, errorAt: null, editedById: actorId, scheduledFor: v.message.scheduledFor,
    payload: { ...v.payload, ...patch, html: rendered.html } });
  expect(rendered.html).toContain("Let us know when suits you.");
  expect(rendered.html).not.toContain("Original copy");
  for (const url of Object.values(v.links)) expect(rendered.html).toContain(url);
  const current = await v.preview();
  expect(current).toMatchObject({ subject: v.change.subject, editableText: v.change.text, canEdit: true });
  expect(JSON.stringify(current)).not.toMatch(/kept-response|kept-pause|kept-unsubscribe/);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(sendChainEmail).not.toHaveBeenCalled();
});

it("a native edit invalidates approval and its wording survives a stale assistant request", async () => {
  const v = await example("native");
  const ref = await v.review();
  const patch = { subject: "Changed on the file", text: "Spoke this morning" };
  expect(await updateEmailPayload(v.message.id, patch)).toEqual({ ok: true });
  expect((await v.run(ref)).executed).toBeFalsy();
  const after = await v.read();
  expect(after.payload).toMatchObject(patch);
  expect((after.payload as { html: string }).html).toContain(patch.text);
});

it.each(["claimed", "due", "sent", "cancelled", "failure", "retry", "outdated", "unsubscribed", "paused", "removed", "different recipient", "buyer changed"])(
  "refuses an approved edit after %s", async label => {
    const v = await example(label.replace(/ /g, "-"));
    const ref = await v.review();
    const update = (data: import("@prisma/client").Prisma.OutboundEmailQueueUpdateInput) =>
      prisma.outboundEmailQueue.update({ where: v.where, data });
    switch (label) {
      case "claimed": await update({ scheduledFor: new Date("2999-12-31") }); break;
      case "due": await update({ scheduledFor: new Date(Date.now() - 60000) }); break;
      case "sent": await update({ sentAt: new Date() }); break;
      case "cancelled": await update({ errorAt: new Date(), errorMessage: "Cancelled by staff" }); break;
      case "failure": await update({ errorAt: new Date(), errorMessage: "retry_age_exceeded" }); break;
      case "retry": await update({ payload: { ...v.payload, mcpRetry: {} } }); break;
      case "outdated": await update({ payload: { subject: "Old message", text: "No shell metadata" } }); break;
      case "unsubscribed":
        await prisma.contact.update({ where: { id: v.contact.id }, data: { unsubscribedAt: new Date() } }); break;
      case "paused": await prisma.propertyTransaction.update({ where: { id: v.file.id }, data: { clientEmailsPaused: true } }); break;
      case "removed": await prisma.propertyTransaction.update({ where: { id: v.file.id }, data: { serviceType: "outsourced" } }); break;
      case "different recipient":
        await prisma.contact.update({ where: { id: v.contact.id }, data: { email: "different@fic.example" } }); break;
      case "buyer changed": {
        const round = await prisma.buyerRound.create({ data: { transactionId: v.file.id, roundNumber: 2 } });
        await prisma.propertyTransaction.update({ where: { id: v.file.id }, data: { activeBuyerRoundId: round.id } }); break;
      }
    }
    const before = await v.read();
    expect((await v.run(ref)).executed).toBeFalsy();
    expect(await v.read()).toEqual(before);
    expect(sendEmail).not.toHaveBeenCalled();
  });

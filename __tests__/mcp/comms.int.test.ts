/**
 * @jest-environment node
 *
 * I-6 — canonical communications. Proves the MCP send path uses the REAL
 * OutboundEmailQueue + sender resolution through the RESTRICTED role: a durable queue
 * row is enqueued transactionally; contact-recipient idempotency (which the queue's
 * unique index does NOT provide) is enforced via the persistent key; an out-of-scope
 * recipient is DB-refused; acceptance is never delivery; and coverage derived from the
 * queue's delivery state treats only webhook `deliveredAt` as confirmed (accepted /
 * failed are not). Booted via `npm run mcp:confirm-jest` (dev DB).
 */

import { Client } from "pg";
import { prisma } from "@/lib/prisma"; // dev DB
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { canonicalSendEmail, commSourceId, commEmailType } from "@/lib/mcp/comms/canonical-send";
import { canonicalCoverageState } from "@/lib/mcp/comms/canonical-coverage";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const X1 = FIC.saleX1;
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
const actorA = { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" };

let mcp: McpPrisma;
let app: Client;
let buyerX: string; // X1 purchaser contact (agency A)
let contactB: string; // a B1 contact (agency B) — out of scope for agency A

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  app = new Client({ connectionString: process.env.MCP_DEV_APP_URL });
  await app.connect();
  buyerX = (await app.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType"='purchaser' LIMIT 1`, [X1])).rows[0].id;
  contactB = (await app.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 LIMIT 1`, [FIC.saleB1])).rows[0].id;
}, 120000);

afterAll(async () => { await app?.end(); await mcp?.end(); await prisma.$disconnect(); });

const queueCount = async (recipientContactId: string, milestoneCode?: string) =>
  (await app.query(`SELECT count(*)::int AS n FROM "OutboundEmailQueue" WHERE "emailType"=$1 AND "sourceId"=$2 AND "recipientContactId"=$3`, [commEmailType(milestoneCode), commSourceId(X1, milestoneCode), recipientContactId])).rows[0].n;

it("enqueues a real OutboundEmailQueue row via the restricted role, with a resolved sender, and does NOT report delivery", async () => {
  const r = await canonicalSendEmail(mcp, scopeA, actorA, { saleId: X1, recipientContactId: buyerX, recipientEmail: "buyer-x1@fic.example", subject: "Your purchase update", body: "Hello.", milestoneCode: "VM19" });
  expect(r.ok).toBe(true);
  expect(r.queued).toBe(true);
  expect(r.delivered).toBe(false); // acceptance != delivery
  expect(await queueCount(buyerX, "VM19")).toBe(1);
}, 60000);

it("a duplicate send to the same contact + source does NOT create a second queue row (contact idempotency)", async () => {
  const r = await canonicalSendEmail(mcp, scopeA, actorA, { saleId: X1, recipientContactId: buyerX, recipientEmail: "buyer-x1@fic.example", subject: "Your purchase update", body: "Hello.", milestoneCode: "VM19" });
  expect(r.duplicate).toBe(true);
  expect(await queueCount(buyerX, "VM19")).toBe(1);
}, 60000);

it("refuses a send to an out-of-scope recipient at the database (no row written)", async () => {
  const r = await canonicalSendEmail(mcp, scopeA, actorA, { saleId: X1, recipientContactId: contactB, recipientEmail: "x@fic.example", subject: "nope", body: "nope", milestoneCode: "VM19" });
  expect(r.ok).toBe(false);
  expect((await app.query(`SELECT count(*)::int AS n FROM "OutboundEmailQueue" WHERE "recipientContactId"=$1`, [contactB])).rows[0].n).toBe(0);
}, 60000);

it("coverage reflects the real delivery state: accepted (queued/sent) is NOT confirmed; only webhook deliveredAt is; a bounce is failed", async () => {
  // After enqueue (not yet delivered) -> accepted, never 'confirmed'.
  expect(await canonicalCoverageState(mcp, scopeA, X1, buyerX, "VM19")).toBe("accepted");
  // Simulate the SendGrid webhook stamping delivery (the existing reconciliation path).
  await app.query(`UPDATE "OutboundEmailQueue" SET "deliveredAt"=now() WHERE "recipientContactId"=$1 AND "sourceId"=$2`, [buyerX, commSourceId(X1, "VM19")]);
  expect(await canonicalCoverageState(mcp, scopeA, X1, buyerX, "VM19")).toBe("confirmed");
  // A bounce (different milestone) is 'failed', never 'confirmed'.
  await canonicalSendEmail(mcp, scopeA, actorA, { saleId: X1, recipientContactId: buyerX, recipientEmail: "buyer-x1@fic.example", subject: "s", body: "b", milestoneCode: "PM26" });
  await app.query(`UPDATE "OutboundEmailQueue" SET "bouncedAt"=now() WHERE "recipientContactId"=$1 AND "sourceId"=$2`, [buyerX, commSourceId(X1, "PM26")]);
  expect(await canonicalCoverageState(mcp, scopeA, X1, buyerX, "PM26")).toBe("failed");
}, 60000);

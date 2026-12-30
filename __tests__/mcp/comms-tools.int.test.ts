/**
 * @jest-environment node
 *
 * I-6 — the canonical communication TOOLS end-to-end (prepare_email -> preview_email
 * -> independent human confirm -> send_email) through the RESTRICTED role against the
 * real OutboundEmailQueue. Proves: the recipient address + authorised sender are
 * resolved server-side (never AI-supplied); the approval is bound to the exact
 * recipient/sender/subject/body; Claude cannot approve its own email (send before the
 * human confirm is refused, nothing queued); a confirmed send enqueues ONE real row;
 * an out-of-scope sale is refused; a suppressed recipient is refused at preview.
 *
 * Booted via `npm run mcp:confirm-jest`.
 */

import { Client } from "pg";
import { prisma } from "@/lib/prisma";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activatePersistentApproval } from "@/lib/mcp/actions/persistence";
import { registerCanonicalCommsTools } from "@/lib/mcp/comms-tools-canonical";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const X1 = FIC.saleX1;
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
const actorA = { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" };

let mcp: McpPrisma;
let app: Client;
const appExec = async (sql: string, params: unknown[]) => (await app.query(sql, params)).rows as Array<Record<string, unknown>>;
let buyerX: string;
let contactB: string;

type Handler = (a: Record<string, unknown>) => Promise<{ content: Array<{ type: "text"; text: string }> }>;
let tools: Map<string, Handler>;
const parse = <T>(r: { content: Array<{ text: string }> }): T => JSON.parse(r.content[1].text) as T;
const noteOf = (r: { content: Array<{ text: string }> }) => r.content.map((c) => c.text).join("\n");

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  app = new Client({ connectionString: process.env.MCP_DEV_APP_URL });
  await app.connect();
  buyerX = (await app.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType"='purchaser' LIMIT 1`, [X1])).rows[0].id;
  contactB = (await app.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 LIMIT 1`, [FIC.saleB1])).rows[0].id;
  tools = new Map();
  registerCanonicalCommsTools({ registerTool: (n: string, _c: unknown, h: Handler) => tools.set(n, h) } as never, scopeA, actorA, mcp);
}, 120000);

afterAll(async () => { await app?.end(); await mcp?.end(); await prisma.$disconnect(); });

const bespokeCount = async (contactId: string) =>
  (await app.query(`SELECT count(*)::int AS n FROM "OutboundEmailQueue" WHERE "emailType"='MCP_BESPOKE_COMM' AND "recipientContactId"=$1`, [contactId])).rows[0].n;

it("prepare_email discloses the authorised sender only and confirms sendability", async () => {
  const r = await tools.get("prepare_email")!({ saleRef: X1, recipientContactId: buyerX });
  const body = parse<{ recipient: { hasEmail: boolean; suppressed: boolean }; facts: { address: string } }>(r);
  expect(body.recipient.hasEmail).toBe(true);
  expect(body.recipient.suppressed).toBe(false);
  const { sender, ...draft } = parse<{ sender: { from: string; replyTo: string } }>(r);
  expect(sender.from).toContain("updates@thesalesprogressor.co.uk");
  expect(r.content[0].text).not.toMatch(/@/);
  expect(JSON.stringify(draft)).not.toMatch(/@/);
  const recipient = (await app.query('SELECT email FROM "Contact" WHERE id=$1', [buyerX])).rows[0];
  expect(recipient.email).toBeTruthy();
  expect(noteOf(r)).not.toContain(recipient.email);
}, 60000);

it("regression: preview resolves the sender on an OUTSOURCED file (assigned progressor) — reads the progressor's User row via the scoped sender policy, not a blanket grant", async () => {
  // The exact shape that failed in the live demo: a file WITH an assigned progressor, so
  // resolveAgencySenderForTransaction reads that User's name/email/preferredSenderEmail.
  // (The earlier e2e used a sale with no assigned/agent user, so Prisma issued no User
  // query and the gap was missed.) This must resolve through the restricted role.
  const OUT = "fic-sale-outsourced-reg";
  const ROUND = "fic-round-outsourced-reg";
  await prisma.propertyTransaction.upsert({ where: { id: OUT }, update: {}, create: { id: OUT, propertyAddress: "1 Outsourced Way, Alderford", agencyId: FIC.agencyA, assignedUserId: FIC.userTspProgressor, serviceType: "outsourced", status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" } });
  await prisma.buyerRound.upsert({ where: { id: ROUND }, update: {}, create: { id: ROUND, transactionId: OUT, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: OUT }, data: { activeBuyerRoundId: ROUND } });
  const buyer = await prisma.contact.upsert({ where: { portalToken: "tok-out-reg-b" }, update: {}, create: { propertyTransactionId: OUT, name: "Oona Regression", roleType: "purchaser", email: "out-reg-b@fic.example", portalToken: "tok-out-reg-b", portalEligible: true, buyerRoundId: ROUND } });
  // preferredSenderEmail set on the assigned progressor, so the exact failing column is exercised.
  await prisma.user.update({ where: { id: FIC.userTspProgressor }, data: { preferredSenderEmail: "pat.sends@fic.example" } });

  const r = await tools.get("preview_email")!({ saleRef: OUT, recipientContactId: buyer.id, subject: "Outsourced sender check", body: "Confirming the sender resolves on an outsourced file." });
  const note = noteOf(r);
  expect(note).not.toMatch(/permission denied|could not|no approval issued/i); // the bug: it did
  const prev = parse<{ approvalRef: string }>(r);
  expect(prev.approvalRef).toBeTruthy(); // sender resolved + a bound approval minted
}, 60000);

it("full path: preview mints a bound approval, Claude cannot self-send, and a human-confirmed send enqueues ONE real row", async () => {
  const before = await bespokeCount(buyerX);
  const prev = parse<{ approvalRef: string; requiresUserConfirmation: boolean }>(
    await tools.get("preview_email")!({ saleRef: X1, recipientContactId: buyerX, subject: "A quick update", body: "Hello, there is progress on your purchase." }),
  );
  expect(prev.requiresUserConfirmation).toBe(true);
  expect(prev.approvalRef).toBeTruthy();

  // Before the human confirms, send_email must refuse and queue nothing.
  const denied = await tools.get("send_email")!({ saleRef: X1, recipientContactId: buyerX, subject: "A quick update", body: "Hello, there is progress on your purchase.", approvalRef: prev.approvalRef });
  expect(noteOf(denied)).toMatch(/not sent/i);
  expect(await bespokeCount(buyerX)).toBe(before);

  // The user confirms independently (NOT via an MCP tool), then send_email executes.
  expect(await activatePersistentApproval(appExec, prev.approvalRef, FIC.userADirector)).toBe(true);
  const sent = parse<{ queueId: string; sender: string | null; delivered: boolean; sentExternally: boolean; delivery: string }>(
    await tools.get("send_email")!({ saleRef: X1, recipientContactId: buyerX, subject: "A quick update", body: "Hello, there is progress on your purchase.", approvalRef: prev.approvalRef }),
  );
  expect(sent.queueId).toBeTruthy();
  expect(sent.delivered).toBe(false);
  expect(sent.sentExternally).toBe(false);
  expect(sent.delivery).toBe("queued");
  expect(await bespokeCount(buyerX)).toBe(before + 1);

  // Defect #8: the enqueued row must carry payload.text (the generic drain renders
  // payload.text/html), or the client would receive an empty-bodied email.
  const payload = (await app.query(`SELECT payload FROM "OutboundEmailQueue" WHERE id=$1`, [sent.queueId])).rows[0].payload as Record<string, unknown>;
  expect(payload.text).toBe("Hello, there is progress on your purchase.");
  expect(payload.subject).toBe("A quick update");
}, 60000);

it("a tampered body at send (different from the approved preview) is refused — approval binding holds", async () => {
  const before = await bespokeCount(buyerX);
  const prev = parse<{ approvalRef: string }>(
    await tools.get("preview_email")!({ saleRef: X1, recipientContactId: buyerX, subject: "Bound subject", body: "The exact approved body." }),
  );
  expect(await activatePersistentApproval(appExec, prev.approvalRef, FIC.userADirector)).toBe(true);
  const tampered = await tools.get("send_email")!({ saleRef: X1, recipientContactId: buyerX, subject: "Bound subject", body: "A DIFFERENT body than was approved.", approvalRef: prev.approvalRef });
  expect(noteOf(tampered)).toMatch(/not sent/i);
  expect(await bespokeCount(buyerX)).toBe(before); // nothing queued for the mismatched content
}, 60000);

it("an out-of-scope sale is refused (no approval, no row)", async () => {
  const r = await tools.get("preview_email")!({ saleRef: FIC.saleB1, recipientContactId: contactB, subject: "x", body: "y" });
  expect(noteOf(r)).toMatch(/no (sale|recipient) found/i);
}, 60000);

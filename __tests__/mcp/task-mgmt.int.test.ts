/**
 * @jest-environment node
 *
 * Phase 1 (1B + 1C) — canonical manual-task management + delivery-status visibility
 * through the RESTRICTED role against the real tables. Proves:
 *  - create -> complete -> amend -> reschedule -> snooze all run via the canonical
 *    service (updateInternalManualTask) under RLS, mutating ONLY the whitelisted fields;
 *  - ownership / transaction / agency are NOT reassignable (unchanged after amend);
 *  - idempotency (a replayed op does not re-apply);
 *  - a different agency cannot complete/amend another agency's task (scope + RLS refuse);
 *  - get_sale_activity surfaces a truthful per-item delivery.state (delivered=verified,
 *    sent=accepted-not-verified).
 *
 * Booted via `npm run mcp:confirm-jest`.
 */

import { Client } from "pg";
import { prisma } from "@/lib/prisma";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { registerCanonicalWriteTools } from "@/lib/mcp/write-tools-canonical";
import { canonicalActivity } from "@/lib/mcp/repo/canonical-detail";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const X1 = FIC.saleX1;
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA] };
const scopeB: AccessScope = { kind: "agency", agencyIds: [FIC.agencyB] };
const actorA = { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" };
const actorB = { userId: FIC.userBDirector, agency: FIC.agencyB, scopeKind: "agency" };

let mcp: McpPrisma;
let app: Client;
type Handler = (a: Record<string, unknown>) => Promise<{ content: Array<{ type: "text"; text: string }> }>;
let A: Map<string, Handler>;
let B: Map<string, Handler>;
const parse = <T>(r: { content: Array<{ text: string }> }): T => JSON.parse(r.content[1].text) as T;
const noteOf = (r: { content: Array<{ text: string }> }) => r.content.map((c) => c.text).join("\n");
const taskRow = async (id: string) =>
  (await app.query(`SELECT id, title, notes, status, "completedAt", "dueDate", "transactionId", "agencyId" FROM "ManualTask" WHERE id=$1`, [id])).rows[0];

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  app = new Client({ connectionString: process.env.MCP_DEV_APP_URL });
  await app.connect();
  A = new Map(); B = new Map();
  registerCanonicalWriteTools({ registerTool: (n: string, _c: unknown, h: Handler) => A.set(n, h) } as never, scopeA, actorA, mcp);
  registerCanonicalWriteTools({ registerTool: (n: string, _c: unknown, h: Handler) => B.set(n, h) } as never, scopeB, actorB, mcp);
}, 120000);

afterAll(async () => { await app?.end(); await mcp?.end(); await prisma.$disconnect(); });

async function makeTask(title: string): Promise<string> {
  const r = parse<{ taskId: string }>(await A.get("create_task")!({ saleRef: X1, title }));
  expect(r.taskId).toBeTruthy();
  return r.taskId;
}

it("complete_task marks the task done (status + completedAt), via the restricted role", async () => {
  const id = await makeTask("MCP task to complete");
  const r = parse<{ status: string }>(await A.get("complete_task")!({ taskId: id }));
  expect(r.status).toBe("done");
  const row = await taskRow(id);
  expect(row.status).toBe("done");
  expect(row.completedAt).not.toBeNull();
}, 60000);

it("amend_task edits ONLY title/notes — transaction & agency are NOT reassignable (field whitelist)", async () => {
  const id = await makeTask("Original title");
  const before = await taskRow(id);
  await A.get("amend_task")!({ taskId: id, title: "Amended title", notes: "Added some notes" });
  const after = await taskRow(id);
  expect(after.title).toBe("Amended title");
  expect(after.notes).toBe("Added some notes");
  // the protected fields are unchanged — no ownership/transaction/agency move
  expect(after.transactionId).toBe(before.transactionId);
  expect(after.agencyId).toBe(before.agencyId);
}, 60000);

it("reschedule_task sets the due date; snooze_task pushes it out", async () => {
  const id = await makeTask("Task to reschedule");
  await A.get("reschedule_task")!({ taskId: id, dueDate: "2027-03-01" });
  expect((await taskRow(id)).dueDate?.toISOString().slice(0, 10)).toBe("2027-03-01");
  await A.get("snooze_task")!({ taskId: id, days: 10 });
  const due = (await taskRow(id)).dueDate as Date;
  expect(due.getTime()).toBeGreaterThan(Date.now()); // pushed into the future
}, 60000);

it("idempotency: a replayed complete with the same key does not re-apply", async () => {
  const id = await makeTask("Idempotent complete");
  const key = `complete:${id}:once`;
  const first = parse<{ duplicate: boolean }>(await A.get("complete_task")!({ taskId: id, idempotencyKey: key }));
  const second = parse<{ duplicate: boolean }>(await A.get("complete_task")!({ taskId: id, idempotencyKey: key }));
  expect(first.duplicate).toBe(false);
  expect(second.duplicate).toBe(true);
}, 60000);

it("cross-agency: agency B cannot complete or amend agency A's task (scope + RLS refuse)", async () => {
  const id = await makeTask("Agency A private task");
  const completeB = await B.get("complete_task")!({ taskId: id });
  expect(noteOf(completeB)).toMatch(/could not|not found/i);
  const amendB = await B.get("amend_task")!({ taskId: id, title: "hijacked" });
  expect(noteOf(amendB)).toMatch(/could not|not found/i);
  // the task is untouched
  const row = await taskRow(id);
  expect(row.status).toBe("open");
  expect(row.title).toBe("Agency A private task");
}, 60000);

it("get_sale_activity surfaces a truthful per-item delivery.state (delivered=verified, sent=accepted)", async () => {
  // Seed two outbound messages on X1: one webhook-confirmed delivered, one only accepted.
  await prisma.outboundMessage.create({ data: { transactionId: X1, type: "outbound", method: "email", subject: "Delivered one", content: "body", recipientName: "Buyer", sentAt: new Date(), deliveredAt: new Date() } });
  await prisma.outboundMessage.create({ data: { transactionId: X1, type: "outbound", method: "email", subject: "Accepted only", content: "body", recipientName: "Buyer", sentAt: new Date() } });
  const act = (await canonicalActivity(mcp, scopeA, X1, 50)) as { items: Array<{ type: string; subject?: string; delivery?: { state: string; verified: boolean } }> } | null;
  const delivered = act?.items.find((i) => i.subject === "Delivered one");
  const accepted = act?.items.find((i) => i.subject === "Accepted only");
  expect(delivered?.delivery).toEqual(expect.objectContaining({ state: "delivered", verified: true }));
  expect(accepted?.delivery).toEqual(expect.objectContaining({ state: "sent", verified: false }));
}, 60000);

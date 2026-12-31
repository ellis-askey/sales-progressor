/**
 * @jest-environment node
 *
 * I-5b increment 4 — canonical MCP milestone EXECUTION. The MCP path runs the SAME
 * extracted `confirmMilestoneCore` as the agent route, but through the RESTRICTED
 * tsp_mcp connection inside `consumeAndExecute` (persistent, human-confirmed, bound,
 * one-time approval), with the post-commit SYSTEM side effects skipped (no privileged
 * fallback). Proves: a real canonical milestone write lands via the restricted role;
 * Claude cannot self-approve; an out-of-scope confirmation is refused by the DATABASE.
 *
 * Booted via `npm run mcp:confirm-jest` (dev DB; MCP_DEV_MCP_URL / MCP_DEV_APP_URL set).
 * Uses X2 (untouched by the agent-baseline file, which drives X1).
 */

import { Client } from "pg";
import { prisma } from "@/lib/prisma"; // dev DB (privileged) — SETUP only (initialise X2)
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { initializeMilestoneCompletions, confirmMilestoneCore, completeMilestone } from "@/lib/services/milestones";
import { createPersistentApproval, activatePersistentApproval, consumeAndExecute, hashPayload } from "@/lib/mcp/actions/persistence";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const X2 = FIC.saleX2;
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
const scopeB: AccessScope = { kind: "agency", agencyIds: [FIC.agencyB], mcpFile: { id: FIC.userBDirector, owners: null } };
const confirmerA = { kind: "user" as const, id: FIC.userADirector, name: "Dana Alderney" };

let mcp: McpPrisma;
let app: Client;
const appExec = async (sql: string, params: unknown[]) => (await app.query(sql, params)).rows as Array<Record<string, unknown>>;

async function defId(code: string): Promise<string> {
  return (await prisma.milestoneDefinition.findUniqueOrThrow({ where: { code }, select: { id: true } })).id;
}
async function stateOf(code: string): Promise<string | undefined> {
  const row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: X2, milestoneDefinition: { code } }, select: { state: true } });
  return row?.state;
}
async function mcpConfirm(scope: AccessScope, actorUserId: string, code: string, ref: string, binding: { action: string; agencyId: string; saleId: string; payloadHash: string; stateVersion: string }) {
  const id = await defId(code);
  return consumeAndExecute(mcp, scope, actorUserId, { ref, expected: binding, idempotencyKey: `mcp-${code}-${ref}` }, async (tx) => {
    const core = await confirmMilestoneCore({ transactionId: X2, milestoneDefinitionId: id, confirmer: confirmerA, skipSystemSideEffects: true }, tx);
    return { result: core, summary: `confirmed ${core.code}` };
  });
}

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  await initializeMilestoneCompletions(X2, "freehold", "mortgage", FIC.userADirector); // setup (privileged)
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  app = new Client({ connectionString: process.env.MCP_DEV_APP_URL });
  await app.connect();
}, 120000);

afterAll(async () => {
  await app?.end();
  await mcp?.end();
  await prisma.$disconnect();
});

it("executes a canonical milestone confirmation through the restricted role after human approval", async () => {
  expect(await stateOf("VM1")).not.toBe("complete");
  const binding = { action: "confirm_milestone", agencyId: FIC.agencyA, saleId: X2, payloadHash: hashPayload({ code: "VM1" }), stateVersion: "available" };
  const { ref } = await createPersistentApproval(mcp, FIC.userADirector, binding);
  expect(await activatePersistentApproval(appExec, ref, FIC.userADirector)).toBe(true); // the human step (not an MCP tool)
  const core = (await mcpConfirm(scopeA, FIC.userADirector, "VM1", ref, binding)) as { code: string };
  expect(core.code).toBe("VM1");
  expect(await stateOf("VM1")).toBe("complete"); // real canonical write, via tsp_mcp
}, 60000);

it("refuses to execute before independent human approval (Claude cannot self-approve)", async () => {
  const binding = { action: "confirm_milestone", agencyId: FIC.agencyA, saleId: X2, payloadHash: hashPayload({ code: "VM3" }), stateVersion: "available" };
  const { ref } = await createPersistentApproval(mcp, FIC.userADirector, binding); // NOT activated
  await expect(mcpConfirm(scopeA, FIC.userADirector, "VM3", ref, binding)).rejects.toThrow(/awaiting independent user confirmation/i);
  expect(await stateOf("VM3")).not.toBe("complete");
}, 60000);

it("refuses an out-of-scope confirmation at the database (agency isolation)", async () => {
  const binding = { action: "confirm_milestone", agencyId: FIC.agencyA, saleId: X2, payloadHash: hashPayload({ code: "VM3" }), stateVersion: "available" };
  const { ref } = await createPersistentApproval(mcp, FIC.userADirector, binding);
  expect(await activatePersistentApproval(appExec, ref, FIC.userADirector)).toBe(true);
  // Agency B user tries to consume agency A's approval on agency A's file -> RLS hides the approval.
  await expect(mcpConfirm(scopeB, FIC.userBDirector, "VM3", ref, binding)).rejects.toThrow(/unknown approval/i);
  expect(await stateOf("VM3")).not.toBe("complete"); // nothing written for the out-of-scope attempt
}, 60000);

it("through the real MCP tools: preview -> independent human confirm -> confirm_milestone executes", async () => {
  const { registerCanonicalWriteTools } = await import("@/lib/mcp/write-tools-canonical");
  type Handler = (a: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }>;
  const tools = new Map<string, Handler>();
  registerCanonicalWriteTools(
    { registerTool: (n: string, _c: unknown, h: Handler) => tools.set(n, h) } as never,
    scopeA,
    { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" },
    mcp,
  );
  // A reminder completion must finish this exact task, even when other tasks
  // point at the same milestone. The rest are cancelled by the normal engine.
  const rule = await prisma.reminderRule.create({ data: { name: "Check seller documents", targetMilestoneCode: "VM5" } });
  const log = await prisma.reminderLog.create({ data: { transactionId: X2, reminderRuleId: rule.id, nextDueDate: new Date() } });
  const task = await prisma.chaseTask.create({ data: { transactionId: X2, reminderLogId: log.id, dueDate: new Date() } });
  const other = await prisma.chaseTask.create({ data: { transactionId: X2, reminderLogId: log.id, dueDate: new Date() } });
  const selected = { saleRef: X2, milestoneCode: "VM5", chaseTaskId: task.id, confirmationDate: "2026-06-19" };
  const invoke = async (name: string, input: Record<string, unknown>) => {
    const reply = await tools.get(name)!(input);
    return JSON.parse(reply.content[1].text);
  };
  const preview = (input = {}) => invoke("preview_milestone_confirmation", { ...selected, ...input });
  const execute = (approvalRef: string, input = {}) => invoke("confirm_milestone", { ...selected, approvalRef, ...input });
  const taskState = async (id: string) => (await prisma.chaseTask.findUniqueOrThrow({ where: { id } })).status;
  const blocked = await preview();
  expect(blocked).toMatchObject({ confirmable: false, requiresUserConfirmation: false });
  expect(blocked.blockedReason).toMatch(/prerequisites/i);
  expect(await taskState(task.id)).toBe("pending");

  // Bring VM4 to 'available' via the REAL service (VM1 already complete from test 1;
  // completing VM3 runs unlockDirectDependents, which flips VM4 available). Setup via
  // the privileged module prisma — the point under test is the TOOL path for VM4.
  await completeMilestone({ transactionId: X2, milestoneDefinitionId: await defId("VM3"), confirmer: { kind: "user", id: FIC.userADirector, name: "Dana" }, skipSystemSideEffects: true });

  const prev = JSON.parse((await tools.get("preview_milestone_confirmation")!({ saleRef: X2, milestoneCode: "VM4" })).content[1].text) as { confirmable: boolean; approvalRef: string | null };
  expect(prev.confirmable).toBe(true);
  expect(prev.approvalRef).toBeTruthy();

  // Before the human confirms, the tool must refuse.
  const denied = await tools.get("confirm_milestone")!({ saleRef: X2, milestoneCode: "VM4", approvalRef: prev.approvalRef });
  expect(denied.content.map((c) => c.text).join("\n")).toMatch(/not confirmed/i);
  expect(await stateOf("VM4")).not.toBe("complete");

  // The user confirms independently (not an MCP tool), then the tool executes.
  expect(await activatePersistentApproval(appExec, prev.approvalRef!, FIC.userADirector)).toBe(true);
  const ok = JSON.parse((await tools.get("confirm_milestone")!({ saleRef: X2, milestoneCode: "VM4", approvalRef: prev.approvalRef })).content[1].text) as { executed: boolean };
  expect(ok.executed).toBe(true);
  expect(await stateOf("VM4")).toBe("complete");

  for (const input of [
    { chaseTaskId: "missing" }, { confirmationDate: "2026-02-30" }, { confirmationDate: "2999-12-01" },
    { eventDate: "2026-06-18" }, { chaseTaskId: undefined }, { milestoneCode: "VM3" },
  ]) {
    const failed = await preview(input);
    expect(failed.confirmable).toBe(false);
    expect(failed.approvalRef).toBeFalsy();
  }
  const stale = await preview();
  expect(stale.confirmable).toBe(true);
  expect(await activatePersistentApproval(appExec, stale.approvalRef, FIC.userADirector)).toBe(true);
  await prisma.chaseTask.update({ where: { id: task.id }, data: { chaseCount: { increment: 1 } } });
  expect((await execute(stale.approvalRef)).executed).toBe(false);
  expect(await taskState(task.id)).toBe("pending");

  const pending = await preview();
  expect(pending.note).toContain("Check seller documents");
  expect(pending.note).toContain("2026-06-19");
  expect((await execute(pending.approvalRef)).executed).toBe(false);
  expect(await activatePersistentApproval(appExec, pending.approvalRef, FIC.userADirector)).toBe(true);
  for (const change of [{ chaseTaskId: other.id }, { confirmationDate: "2026-06-18" }, { chaseTaskId: undefined, confirmationDate: undefined }]) {
    expect((await execute(pending.approvalRef, change)).executed).toBe(false);
  }
  expect(await taskState(task.id)).toBe("pending");
  expect(await taskState(other.id)).toBe("pending");
  expect(await stateOf("VM5")).not.toBe("complete");
  const result = await execute(pending.approvalRef);
  expect(result).toMatchObject({ executed: true, reminderCompleted: true, chaseDone: task.id, chaseCancelled: null, confirmationDate: "2026-06-19" });
  expect(await taskState(task.id)).toBe("done");
  expect(await taskState(other.id)).toBe("cancelled");
  expect((await prisma.reminderLog.findUniqueOrThrow({ where: { id: log.id } })).status).toBe("completed");
  const row = await prisma.milestoneCompletion.findFirstOrThrow({ where: { transactionId: X2, milestoneDefinition: { code: "VM5" } } });
  expect(row.completedAt?.toISOString().slice(0, 10)).toBe("2026-06-19");
  expect((await execute(pending.approvalRef)).executed).toBe(false);
}, 60000);

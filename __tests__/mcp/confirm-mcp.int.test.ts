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
}, 60000);

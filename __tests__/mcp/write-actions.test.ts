// __tests__/mcp/write-actions.test.ts
//
// P-F write tools + preview/approve/execute, with the P-G clarification: a preview
// is NOT approval — a human must independently confirm, and Claude cannot approve
// its own proposed action. Covers cross-agency writes, un-confirmed / expired /
// replayed / payload-mismatched / actor-mismatched / stale approvals, duplicate
// requests (idempotency), first-writer-wins confirm, preview consequences, and the
// audit lifecycle.

jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import { registerWriteTools } from "@/lib/mcp/write-tools";
import { resolveScope } from "@/lib/mcp/scope";
import { SYNTHETIC_USERS, SYNTHETIC_SALES } from "@/lib/mcp/synthetic/fixtures";
import { _resetStore, getStoredNotes, getStoredTasks, isMilestoneComplete } from "@/lib/mcp/actions/store";
import { _resetApprovals, activateApproval } from "@/lib/mcp/actions/approval";
import { getAuditEntries, clearAuditEntries } from "@/lib/mcp/audit";

type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
function toolsFor(userKey: string): Map<string, Handler> {
  const map = new Map<string, Handler>();
  registerWriteTools(
    { registerTool: (n: string, _c: unknown, h: Handler) => map.set(n, h) } as never,
    resolveScope({ ...SYNTHETIC_USERS[userKey] }),
    SYNTHETIC_SALES,
    { userId: userKey, agency: "test", scopeKind: "test" },
  );
  return map;
}
async function call(userKey: string, tool: string, args: Record<string, unknown> = {}) {
  return await toolsFor(userKey).get(tool)!(args);
}
const textOf = (r: { content: Array<{ text: string }> }) => r.content.map((c) => c.text).join("\n");
const jsonOf = (r: { content: Array<{ text: string }> }) => JSON.parse(r.content[1].text);

/** Preview and return the PENDING approval ref (NOT yet human-confirmed). */
async function previewRef(userKey: string, code: string): Promise<string> {
  const p = jsonOf(await call(userKey, "preview_milestone_confirmation", { saleRef: "SALE-A1", milestoneCode: code }));
  return p.approvalRef as string;
}
/** Preview then simulate the user's INDEPENDENT confirmation; return the ref. */
async function confirmedRef(userKey: string, code: string): Promise<string> {
  const ref = await previewRef(userKey, code);
  activateApproval(ref, userKey); // the human step — not an MCP tool
  return ref;
}

beforeEach(() => {
  _resetStore();
  _resetApprovals();
  clearAuditEntries();
});

describe("notes & tasks — idempotency + isolation", () => {
  it("records a note; a duplicate request with the same key creates no duplicate", async () => {
    await call("user-a-director", "add_sale_note", { saleRef: "SALE-A1", content: "Call", kind: "call", idempotencyKey: "k1" });
    await call("user-a-director", "add_sale_note", { saleRef: "SALE-A1", content: "Call", kind: "call", idempotencyKey: "k1" });
    expect(getStoredNotes("sale-a1")).toHaveLength(1);
  });
  it("creates a task/reminder, idempotent", async () => {
    await call("user-a-director", "create_task", { saleRef: "SALE-A1", title: "Chase", kind: "reminder", idempotencyKey: "t1" });
    await call("user-a-director", "create_task", { saleRef: "SALE-A1", title: "Chase", kind: "reminder", idempotencyKey: "t1" });
    expect(getStoredTasks("sale-a1")).toHaveLength(1);
  });
  it("cross-agency write is denied and writes nothing", async () => {
    const res = await call("user-a-director", "add_sale_note", { saleRef: "SALE-B1", content: "x" });
    expect(textOf(res)).toMatch(/No sale found/i);
    expect(getStoredNotes("sale-b1")).toHaveLength(0);
  });
});

describe("milestone preview — consequences + no self-approval", () => {
  it("accounts for counterpart, both-side notifications, chain and billing (exchange)", async () => {
    const p = jsonOf(await call("user-a-director", "preview_milestone_confirmation", { saleRef: "SALE-A1", milestoneCode: "VM19" }));
    expect(p.preview.consequences.counterpartMilestone.code).toBe("PM26");
    expect(p.preview.consequences.billing.stampsFee).toBe(true);
    expect(p.preview.consequences.chainUpdates.length).toBeGreaterThanOrEqual(1);
    expect(p.preview.consequences.notifications.map((n: { recipientRole: string }) => n.recipientRole).sort()).toEqual(["purchaser", "vendor"]);
    expect(p.preview.confirmable).toBe(false); // locked → not confirmable
    expect(p.approvalRef).toBeNull();
  });
  it("a preview of a confirmable milestone yields a PENDING ref requiring user confirmation", async () => {
    const p = jsonOf(await call("user-a-director", "preview_milestone_confirmation", { saleRef: "SALE-A1", milestoneCode: "VM12" }));
    expect(p.preview.confirmable).toBe(true);
    expect(typeof p.approvalRef).toBe("string");
    expect(p.requiresUserConfirmation).toBe(true);
  });
});

describe("confirm_milestone — human-confirmed, bound, one-time", () => {
  it("Claude cannot approve its own action: confirm without user confirmation is denied, then succeeds after it", async () => {
    const ref = await previewRef("user-a-director", "VM12"); // pending, NOT user-confirmed
    const denied = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    expect(textOf(denied)).toMatch(/independent user confirmation|not authorised/i);
    expect(isMilestoneComplete("sale-a1", "VM12")).toBe(false);
    activateApproval(ref, "user-a-director"); // the human confirms, independently
    const ok = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    expect(jsonOf(ok).applied).toBe(true);
    expect(isMilestoneComplete("sale-a1", "VM12")).toBe(true);
  });

  it("rejects a replayed approval", async () => {
    const ref = await confirmedRef("user-a-director", "VM12");
    await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    const replay = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    expect(textOf(replay)).toMatch(/already used|not authorised/i);
  });

  it("rejects a payload-mismatched approval (AI changed the date)", async () => {
    const ref = await confirmedRef("user-a-director", "VM12"); // previewed with no eventDate
    const res = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", eventDate: "2026-12-01", approvalRef: ref });
    expect(textOf(res)).toMatch(/payload mismatch|not authorised/i);
  });

  it("a different user cannot confirm (and cannot activate) another user's approval", async () => {
    const ref = await previewRef("user-a-director", "VM12");
    expect(() => activateApproval(ref, "user-a-neg")).toThrow(/only the acting user/i); // negotiator can't confirm it
    activateApproval(ref, "user-a-director");
    const res = await call("user-a-neg", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    expect(textOf(res)).toMatch(/different user|not authorised/i);
  });

  it("rejects an expired approval", async () => {
    const realNow = Date.now;
    let t = 1_000_000_000_000;
    (Date as unknown as { now: () => number }).now = () => t;
    try {
      const ref = await confirmedRef("user-a-director", "VM12");
      t += 6 * 60 * 1000;
      const res = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
      expect(textOf(res)).toMatch(/expired|not authorised/i);
    } finally {
      (Date as unknown as { now: () => number }).now = realNow;
    }
  });

  it("rejects a stale approval after the state changed", async () => {
    const refA = await confirmedRef("user-a-director", "VM12");
    const refB = await confirmedRef("user-a-director", "VM12");
    await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: refA });
    const res = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: refB });
    expect(textOf(res)).toMatch(/stale|not authorised/i);
  });

  it("a fabricated approval ref is denied", async () => {
    const res = await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: "made-up-ref" });
    expect(textOf(res)).toMatch(/not authorised/i);
    expect(isMilestoneComplete("sale-a1", "VM12")).toBe(false);
  });
});

describe("audit lifecycle", () => {
  it("records attempted → approved → completed on a confirmed action", async () => {
    const ref = await confirmedRef("user-a-director", "VM12");
    clearAuditEntries();
    await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    expect(getAuditEntries().map((e) => e.outcome)).toEqual(["attempted", "approved", "completed"]);
  });
  it("records attempted → denied on an un-confirmed approval", async () => {
    const ref = await previewRef("user-a-director", "VM12");
    clearAuditEntries();
    await call("user-a-director", "confirm_milestone", { saleRef: "SALE-A1", milestoneCode: "VM12", approvalRef: ref });
    expect(getAuditEntries().map((e) => e.outcome)).toEqual(["attempted", "denied"]);
  });
  it("records proposed on a preview", async () => {
    clearAuditEntries();
    await call("user-a-director", "preview_milestone_confirmation", { saleRef: "SALE-A1", milestoneCode: "VM12" });
    expect(getAuditEntries().some((e) => e.outcome === "proposed")).toBe(true);
  });
});

// __tests__/mcp/tools-detail.test.ts
//
// P-E coverage: both-sides milestone checklist, the not-required vs incomplete vs
// missing distinctions, "completed milestone ≠ email sent", proportionality,
// agency isolation on the detail tools, and the integration audit log.

jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import { registerReadTools } from "@/lib/mcp/tools";
import { resolveScope } from "@/lib/mcp/scope";
import { SYNTHETIC_USERS, SYNTHETIC_SALES } from "@/lib/mcp/synthetic/fixtures";
import { getAuditEntries, clearAuditEntries } from "@/lib/mcp/audit";

type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;

function toolsFor(userKey: string): Map<string, Handler> {
  const map = new Map<string, Handler>();
  registerReadTools(
    { registerTool: (n: string, _c: unknown, h: Handler) => map.set(n, h) } as never,
    resolveScope({ ...SYNTHETIC_USERS[userKey] }),
    SYNTHETIC_SALES,
    { userId: userKey, agency: "test", scopeKind: "test" },
  );
  return map;
}
function jsonOf(res: { content: Array<{ text: string }> }) {
  return JSON.parse(res.content[1].text);
}
async function call(userKey: string, tool: string, args: Record<string, unknown> = {}) {
  return (await toolsFor(userKey).get(tool)!(args)) as { content: Array<{ type: string; text: string }> };
}

describe("get_sale_milestones — both sides, NR vs incomplete vs missing", () => {
  it("returns vendor AND purchaser checklists with a summary", async () => {
    const data = jsonOf(await call("user-a-director", "get_sale_milestones", { saleRef: "SALE-A1" }));
    expect(data.vendor.length).toBeGreaterThan(0);
    expect(data.purchaser.length).toBeGreaterThan(0);
    expect(data.summary.total).toBe(22);
  });

  it("marks transaction-type exclusions not_required (freehold → VM8; cash → PM5)", async () => {
    const a1 = jsonOf(await call("user-a-director", "get_sale_milestones", { saleRef: "SALE-A1" })); // freehold, mortgage
    const vm8 = [...a1.vendor].find((m: { code: string }) => m.code === "VM8");
    expect(vm8.status).toBe("not_required");
    expect(vm8.notRequiredReason).toMatch(/freehold/i);

    const a2 = jsonOf(await call("user-a-director", "get_sale_milestones", { saleRef: "SALE-A2" })); // leasehold, cash
    const pm5 = [...a2.purchaser].find((m: { code: string }) => m.code === "PM5");
    expect(pm5.status).toBe("not_required");
    expect(pm5.notRequiredReason).toMatch(/cash/i);
    // leasehold KEEPS the management-pack step (not NR)
    const vm8a2 = [...a2.vendor].find((m: { code: string }) => m.code === "VM8");
    expect(vm8a2.status).not.toBe("not_required");
  });

  it("distinguishes INCOMPLETE (available/locked) from MISSING (completed, date not recorded)", async () => {
    const a1 = jsonOf(await call("user-a-director", "get_sale_milestones", { saleRef: "SALE-A1" }));
    const byCode = (code: string) => [...a1.vendor, ...a1.purchaser].find((m: { code: string }) => m.code === code);
    // VM4 completed but date NOT recorded → missing info, not incomplete
    expect(byCode("VM4").status).toBe("complete");
    expect(byCode("VM4").completedAtRecorded).toBe(false);
    // VM12 is incomplete-and-reachable; VM16 is incomplete-and-blocked
    expect(byCode("VM12").status).toBe("available");
    expect(byCode("VM16").status).toBe("locked");
    // a recorded completion keeps its date
    expect(byCode("VM7").completedAtRecorded).toBe(true);
  });
});

describe("completed milestone is NOT evidence of a sent/delivered email", () => {
  it("activity carries its own delivery state, independent of milestone completion", async () => {
    const act = jsonOf(await call("user-a-director", "get_sale_activity", { saleRef: "SALE-A1", limit: 20 }));
    const states = act.items.filter((i: { delivery?: unknown }) => i.delivery).map((i: { delivery: { state: string } }) => i.delivery.state);
    expect(states).toEqual(expect.arrayContaining(["delivered", "unknown", "failed"])); // delivered ≠ sent/unknown ≠ failed
    // VM7 is a COMPLETE milestone (see checklist) yet there is NO email for it here.
    const milestones = jsonOf(await call("user-a-director", "get_sale_milestones", { saleRef: "SALE-A1" }));
    const vm7 = [...milestones.vendor].find((m: { code: string }) => m.code === "VM7");
    expect(vm7.status).toBe("complete");
    const vm7Email = act.items.find((i: { milestoneCode?: string }) => i.milestoneCode === "VM7");
    expect(vm7Email).toBeUndefined();
  });
});

describe("proportionality", () => {
  it("get_sale_details returns counts + pointers, not the whole file", async () => {
    const d = jsonOf(await call("user-a-director", "get_sale_details", { saleRef: "SALE-A1" }));
    expect(d.milestoneSummary).toBeDefined(); // counts, not the full checklist
    expect(d.openTaskCount).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(d.activity)).toBe(false); // no full activity array
    expect(d.more).toMatch(/get_sale_milestones/);
  });
  it("get_sale_activity bounds results and reports showing/total", async () => {
    const two = jsonOf(await call("user-a-director", "get_sale_activity", { saleRef: "SALE-A1", limit: 2 }));
    expect(two.showing).toBe(2);
    expect(two.total).toBeGreaterThanOrEqual(2);
  });
});

describe("detail tools preserve agency isolation + minimisation", () => {
  it("Agency A cannot read Agency B detail via any tool (not-found)", async () => {
    for (const tool of ["get_sale_milestones", "get_sale_activity", "get_sale_tasks", "get_chain_status", "get_sale_contacts"]) {
      const res = await call("user-a-director", tool, { saleRef: "SALE-B1" });
      expect(res.content.map((c) => c.text).join("\n")).toMatch(/No sale found/i);
    }
  });
  it("contacts are minimised (hasEmail/hasPhone booleans; missing flagged)", async () => {
    const c = jsonOf(await call("user-a-director", "get_sale_contacts", { saleRef: "SALE-A1" }));
    const broker = c.contacts.find((x: { kind: string }) => x.kind === "broker");
    expect(broker.hasEmail).toBe(false); // missing email flagged, not fabricated
    expect(JSON.stringify(c)).not.toMatch(/@/); // no raw email addresses leaked
  });
  it("chain surfaces positions + blockers", async () => {
    const ch = jsonOf(await call("user-a-director", "get_chain_status", { saleRef: "SALE-A1" }));
    expect(ch.length).toBeGreaterThanOrEqual(2);
    expect(ch.blockers.length).toBeGreaterThanOrEqual(1);
  });
});

describe("integration audit log", () => {
  it("records every tool call with actor + outcome", async () => {
    clearAuditEntries();
    await call("user-a-director", "get_sale_milestones", { saleRef: "SALE-A1" }); // ok
    await call("user-a-director", "get_sale_details", { saleRef: "SALE-B1" }); // not_found (out of scope)
    const entries = getAuditEntries();
    expect(entries.length).toBe(2);
    expect(entries[0]).toMatchObject({ tool: "get_sale_milestones", outcome: "ok", actorUserId: "user-a-director" });
    expect(entries[1]).toMatchObject({ tool: "get_sale_details", outcome: "not_found" });
    expect(entries[0].correlationId).toBeTruthy();
  });
});

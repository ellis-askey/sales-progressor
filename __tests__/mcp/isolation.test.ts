// __tests__/mcp/isolation.test.ts
//
// Verifies the MCP synthetic foundation: agency isolation (via the REAL
// access-scope functions), the privilege floor, fail-closed authentication, and
// the read tools' correctness + not-found-equals-forbidden behaviour.
// Scoped to the new MCP layer — does not exercise unrelated app functionality.

// access-scope.ts's ONLY runtime import is agent-session (two tiny predicates:
// hasAdminPowers / hasSuperAdminPowers, which read session.user.role). Stub them
// with faithful logic so this suite exercises the REAL getAccessScope +
// canReadTransaction without jest trying to parse the next-auth/jose ESM chain
// that agent-session transitively pulls (via lib/session). The RUNTIME server
// uses the real agent-session — proven by the build-spike + the scripted client.
jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import {
  mintSyntheticToken,
  verifySyntheticToken,
  McpAuthError,
  type SyntheticPrincipal,
} from "@/lib/mcp/auth";
import { resolveScope, visibleSales, readableSaleByRef, McpScopeError } from "@/lib/mcp/scope";
import { registerReadTools } from "@/lib/mcp/tools";
import { SYNTHETIC_USERS, SYNTHETIC_SALES } from "@/lib/mcp/synthetic/fixtures";

const principal = (key: string): SyntheticPrincipal => ({ ...SYNTHETIC_USERS[key] });

describe("MCP synthetic auth", () => {
  it("round-trips a token: mint → verify → same principal", () => {
    const p = principal("user-a-director");
    const token = mintSyntheticToken(p);
    expect(verifySyntheticToken(token)).toEqual(p);
  });

  it("fails closed on absent / malformed / tampered credentials", () => {
    expect(() => verifySyntheticToken(undefined)).toThrow(McpAuthError);
    expect(() => verifySyntheticToken("")).toThrow(McpAuthError);
    expect(() => verifySyntheticToken("not-a-token")).toThrow(McpAuthError);
    const good = mintSyntheticToken(principal("user-a-director"));
    const [payload, sig] = good.split(".");
    // tamper the payload → signature no longer matches → deny
    const forged = `${Buffer.from('{"userId":"x","role":"director","agencyId":"agency-b","email":"x@example.test","name":"x","progressionBusinessId":null,"progressionBusinessRole":null,"canViewAllFiles":true}').toString("base64url")}.${sig}`;
    expect(() => verifySyntheticToken(forged)).toThrow(/signature/i);
    expect(verifySyntheticToken(`${payload}.${sig}`)).toBeTruthy(); // control: untampered verifies
  });

  it("privilege floor: refuses to mint or verify a privileged role", () => {
    expect(() => mintSyntheticToken({ ...principal("user-a-director"), role: "admin" as never })).toThrow(
      /not reachable via MCP/,
    );
    expect(() => mintSyntheticToken({ ...principal("user-a-director"), role: "superadmin" as never })).toThrow();
    // ADR-019: privilege is role/allowlist-driven, not domain-driven. A non-privileged
    // director on the TSP domain is now ALLOWED (the blanket domain ban was over-broad)...
    expect(() =>
      mintSyntheticToken({ ...principal("user-a-director"), email: "someone@thesalesprogressor.co.uk" }),
    ).not.toThrow();
    // ...but the hybrid admin/superadmin email stays barred even with an allowed role.
    expect(() =>
      mintSyntheticToken({ ...principal("user-a-director"), email: "ellis@thesalesprogressor.co.uk" }),
    ).toThrow(/not reachable via MCP/);
  });
});

describe("MCP scope resolution + privilege floor (defence in depth)", () => {
  it("resolves non-privileged identities to the expected scope", () => {
    expect(resolveScope(principal("user-a-director")).kind).toBe("agency");
    expect(resolveScope(principal("user-tsp-prog")).kind).toBe("assigned");
  });

  it("refuses a privileged scope even if a session somehow carries an admin role", () => {
    // Bypass the auth-layer check to prove the scope layer ALSO refuses.
    const adminLike = { ...principal("user-a-director"), role: "admin" as never };
    expect(() => resolveScope(adminLike)).toThrow(McpScopeError);
    const superLike = { ...principal("user-a-director"), role: "superadmin" as never };
    expect(() => resolveScope(superLike)).toThrow(McpScopeError);
  });
});

describe("MCP agency isolation (real canReadTransaction)", () => {
  it("Agency A sees only Agency A files", () => {
    const scope = resolveScope(principal("user-a-director"));
    expect(visibleSales(scope, SYNTHETIC_SALES).map((s) => s.saleRef).sort()).toEqual(["SALE-A1", "SALE-A2"]);
  });

  it("Agency B sees only Agency B files", () => {
    const scope = resolveScope(principal("user-b-director"));
    expect(visibleSales(scope, SYNTHETIC_SALES).map((s) => s.saleRef)).toEqual(["SALE-B1"]);
  });

  it("TSP progressor sees only its assigned file", () => {
    const scope = resolveScope(principal("user-tsp-prog"));
    expect(visibleSales(scope, SYNTHETIC_SALES).map((s) => s.saleRef)).toEqual(["SALE-A1"]);
  });

  it("cross-agency lookup returns null (not-found == forbidden)", () => {
    const aScope = resolveScope(principal("user-a-director"));
    expect(readableSaleByRef(aScope, SYNTHETIC_SALES, "SALE-A1")?.saleRef).toBe("SALE-A1");
    expect(readableSaleByRef(aScope, SYNTHETIC_SALES, "SALE-B1")).toBeNull(); // Agency A cannot see B's file
    const bScope = resolveScope(principal("user-b-director"));
    expect(readableSaleByRef(bScope, SYNTHETIC_SALES, "SALE-A1")).toBeNull(); // Agency B cannot see A's file
    const progScope = resolveScope(principal("user-tsp-prog"));
    expect(readableSaleByRef(progScope, SYNTHETIC_SALES, "SALE-A2")).toBeNull(); // not assigned → unreadable
  });
});

describe("MCP read tools", () => {
  type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
  function capture(scopeKey: string) {
    const tools = new Map<string, Handler>();
    const fakeServer = {
      registerTool: (name: string, _cfg: unknown, handler: Handler) => tools.set(name, handler),
    };
    registerReadTools(fakeServer as never, resolveScope(principal(scopeKey)), SYNTHETIC_SALES, {
      userId: scopeKey,
      agency: "test",
      scopeKind: "test",
    });
    return tools;
  }

  it("list_sales returns only in-scope sales", async () => {
    const res = await capture("user-a-director").get("list_sales")!({});
    const text = res.content.map((c) => c.text).join("\n");
    expect(text).toContain("SALE-A1");
    expect(text).toContain("SALE-A2");
    expect(text).not.toContain("SALE-B1");
  });

  it("get_sale_details returns details in scope, not-found out of scope", async () => {
    const tools = capture("user-a-director");
    const ok = await tools.get("get_sale_details")!({ saleRef: "SALE-A1" });
    expect(ok.content.map((c) => c.text).join("\n")).toContain("12 Oak Avenue");
    const denied = await tools.get("get_sale_details")!({ saleRef: "SALE-B1" });
    expect(denied.content.map((c) => c.text).join("\n")).toMatch(/No sale found/i);
  });

  it("minimised projection does not leak internal ids", async () => {
    const ok = await capture("user-a-director").get("get_sale_details")!({ saleRef: "SALE-A1" });
    const text = ok.content.map((c) => c.text).join("\n");
    expect(text).not.toContain("agency-a"); // internal agencyId never returned
    expect(text).not.toContain("user-tsp-prog"); // internal assignee id never returned
  });
});

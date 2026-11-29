// __tests__/mcp/privilege-floor.test.ts
//
// ADR-019 negative/positive coverage for the MCP privilege floor after replacing the
// blanket @thesalesprogressor.co.uk domain ban with a role/allowlist-based exclusion.
// Two independent layers are asserted:
//   (1) assertNonPrivileged (lib/mcp/auth.ts) — the token-issue/verify floor, using the
//       REAL hybrid-email allowlist (no mock).
//   (2) scopeFromIdentity (lib/mcp/oauth/identity.ts) — the per-request backstop, with a
//       FAITHFUL hybrid-aware mock of agent-session (role OR hybrid email, lowercased),
//       mirroring the real getAccessScope escalation signals.
// Guarantee under test: a genuinely non-privileged account on the TSP domain (the
// Boardwalk pilot) can connect, while every privileged path (admin, superadmin, hybrid
// admin/superadmin, all/platform scope, cross-agency, and post-issue permission changes)
// stays barred.

import { assertNonPrivileged, McpAuthError, type SyntheticPrincipal } from "@/lib/mcp/auth";

function principal(over: Partial<SyntheticPrincipal> = {}): SyntheticPrincipal {
  return {
    userId: "u1", name: "U", email: "pilot@fic.example", role: "director", agencyId: "ag-a",
    progressionBusinessId: null, progressionBusinessRole: null, canViewAllFiles: false,
    sessionVersion: 0, ...over,
  };
}

describe("assertNonPrivileged — ADR-019 role/allowlist floor (real hybrid-emails)", () => {
  it("ALLOWS a non-privileged director on a non-TSP email", () => {
    expect(() => assertNonPrivileged(principal({ role: "director" }))).not.toThrow();
  });
  it("ALLOWS the Boardwalk pilot (director on the TSP domain, plus-addressed) — the domain ban is gone", () => {
    expect(() => assertNonPrivileged(principal({ role: "director", email: "ellis+boardwalk@thesalesprogressor.co.uk" }))).not.toThrow();
  });
  it("ALLOWS negotiator / viewer / sales_progressor on the TSP domain when not hybrid", () => {
    for (const role of ["negotiator", "viewer", "sales_progressor"] as const) {
      expect(() => assertNonPrivileged(principal({ role, email: `${role}@thesalesprogressor.co.uk` }))).not.toThrow();
    }
  });
  it("REFUSES admin and superadmin roles (role floor)", () => {
    expect(() => assertNonPrivileged(principal({ role: "admin" }))).toThrow(McpAuthError);
    expect(() => assertNonPrivileged(principal({ role: "superadmin" }))).toThrow(McpAuthError);
  });
  it("REFUSES an unknown/unexpected role", () => {
    expect(() => assertNonPrivileged(principal({ role: "wizard" as never }))).toThrow(McpAuthError);
  });
  it("REFUSES the hybrid admin/superadmin email even with a non-privileged role", () => {
    expect(() => assertNonPrivileged(principal({ role: "director", email: "ellis@thesalesprogressor.co.uk" }))).toThrow(McpAuthError);
  });
  it("REFUSES the hybrid email case-insensitively (normalisation)", () => {
    expect(() => assertNonPrivileged(principal({ role: "director", email: "ELLIS@thesalesprogressor.co.uk" }))).toThrow(McpAuthError);
    expect(() => assertNonPrivileged(principal({ role: "director", email: "Ellis@TheSalesProgressor.co.uk" }))).toThrow(McpAuthError);
  });
  it("does NOT gate on isFounderEmail — the pilot is in FOUNDER_EMAILS yet still allowed", () => {
    // ellis+boardwalk@ is a FOUNDER_EMAIL (surface gate) but NOT a hybrid admin/superadmin,
    // so it must pass the privilege floor (would re-block the pilot if we gated on it).
    expect(() => assertNonPrivileged(principal({ role: "director", email: "ellis+boardwalk@thesalesprogressor.co.uk" }))).not.toThrow();
  });
});

// Faithful hybrid-aware mock of the escalation signals (role OR hybrid email, lowercased),
// so scopeFromIdentity exercises the real getAccessScope precedence without pulling heavy deps.
jest.mock("@/lib/agent-session", () => {
  const { isHybridAdminEmail, isHybridSuperadminEmail } = require("@/lib/security/hybrid-emails");
  const norm = (s: { user: { email?: string } }) => (s.user.email ?? "").toLowerCase();
  return {
    hasAdminPowers: (s: { user: { role: string; email?: string } }) =>
      s.user.role === "admin" || s.user.role === "superadmin" || isHybridAdminEmail(norm(s)),
    hasSuperAdminPowers: (s: { user: { role: string; email?: string } }) =>
      s.user.role === "superadmin" || isHybridSuperadminEmail(norm(s)),
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
import { scopeFromIdentity, McpIdentityError, type McpIdentityRow } from "@/lib/mcp/oauth/identity";

function idRow(over: Partial<McpIdentityRow> = {}): McpIdentityRow {
  return {
    id: "u1", name: "U", email: "pilot@fic.example", role: "director", agencyId: "ag-a",
    progressionBusinessId: null, progressionBusinessRole: null, canViewAllFiles: false,
    deactivatedAt: null, sessionVersion: 0, ...over,
  };
}

describe("scopeFromIdentity — per-request backstop (defence in depth)", () => {
  it("the Boardwalk pilot resolves to AGENCY scope (only its own agency — no cross-agency)", () => {
    const scope = scopeFromIdentity(idRow({ role: "director", email: "ellis+boardwalk@thesalesprogressor.co.uk", agencyId: "ag-a" }));
    expect(scope).toEqual({ kind: "agency", agencyIds: ["ag-a"] });
    if (scope.kind === "agency") expect(scope.agencyIds).not.toContain("ag-b");
  });
  it("REFUSES a hybrid-email director at the scope layer too (would be all/platform)", () => {
    expect(() => scopeFromIdentity(idRow({ role: "director", email: "ellis@thesalesprogressor.co.uk" }))).toThrow(McpIdentityError);
  });
  it("REFUSES admin (all) and superadmin (platform) scopes", () => {
    expect(() => scopeFromIdentity(idRow({ role: "admin", agencyId: null }))).toThrow(McpIdentityError);
    expect(() => scopeFromIdentity(idRow({ role: "superadmin", agencyId: null }))).toThrow(McpIdentityError);
  });
});

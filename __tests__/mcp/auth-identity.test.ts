// __tests__/mcp/auth-identity.test.ts
//
// I-2 unit coverage for the authentication + identity logic that doesn't need a DB:
// the privilege floor in scopeFromIdentity, the per-request enforcement in
// resolveMcpIdentity (suspension / revocation / fail-closed), and the credential
// verification (password + 2FA) in verifyTspCredentials.

jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import { hash } from "bcryptjs";
import { scopeFromIdentity, resolveMcpIdentity, McpIdentityError, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { verifyTspCredentials } from "@/lib/mcp/oauth/credential-auth";

function row(over: Partial<McpIdentityRow> = {}): McpIdentityRow {
  return {
    id: "u1", name: "U", email: "u@fic.example", role: "director", agencyId: "ag-a",
    progressionBusinessId: null, progressionBusinessRole: null, canViewAllFiles: false,
    deactivatedAt: null, sessionVersion: 3, ...over,
  };
}
const fakeMcp = (impl: () => Promise<McpIdentityRow | null>) => ({ readIdentity: impl }) as never;

describe("scopeFromIdentity — privilege floor", () => {
  it("director -> agency scope", () => {
    expect(scopeFromIdentity(row({ role: "director" }))).toEqual({ kind: "agency", agencyIds: ["ag-a"] });
  });
  it("a viewer cannot join the professional pilot even with an agency", () => {
    expect(() => scopeFromIdentity(row({ role: "viewer" }))).toThrow(/cannot connect/);
  });
  it("sales_progressor (no business) -> assigned scope", () => {
    expect(scopeFromIdentity(row({ role: "sales_progressor", agencyId: null }))).toEqual({ kind: "assigned", userId: "u1" });
  });
  it("admin is refused (would be 'all')", () => {
    expect(() => scopeFromIdentity(row({ role: "admin", agencyId: null }))).toThrow(McpIdentityError);
  });
  it("superadmin is refused (would be 'platform')", () => {
    expect(() => scopeFromIdentity(row({ role: "superadmin", agencyId: null }))).toThrow(McpIdentityError);
  });
});

describe("resolveMcpIdentity — per-request enforcement", () => {
  it("resolves a live, matching identity", async () => {
    const { scope } = await resolveMcpIdentity(fakeMcp(async () => row()), "u1", 3);
    expect(scope).toEqual({ kind: "agency", agencyIds: ["ag-a"], mcpFile: { id: "u1", owners: null } });
  });
  it("refuses a suspended account", async () => {
    await expect(resolveMcpIdentity(fakeMcp(async () => row({ deactivatedAt: new Date() })), "u1", 3)).rejects.toThrow(/suspended/i);
  });
  it("refuses a revoked credential (sessionVersion changed)", async () => {
    await expect(resolveMcpIdentity(fakeMcp(async () => row({ sessionVersion: 4 })), "u1", 3)).rejects.toThrow(/revoked/i);
  });
  it("refuses a missing sessionVersion snapshot (fail-closed)", async () => {
    await expect(resolveMcpIdentity(fakeMcp(async () => row()), "u1", undefined)).rejects.toThrow(/revoked/i);
  });
  it("fails closed when the identity read is unavailable", async () => {
    await expect(resolveMcpIdentity(fakeMcp(async () => { throw new Error("db down"); }), "u1", 3)).rejects.toThrow(/unavailable/i);
  });
  it("refuses an unknown user", async () => {
    await expect(resolveMcpIdentity(fakeMcp(async () => null), "u1", 3)).rejects.toThrow(/no such user/i);
  });
  it("a role escalation to admin between requests is refused", async () => {
    await expect(resolveMcpIdentity(fakeMcp(async () => row({ role: "admin", agencyId: null })), "u1", 3)).rejects.toThrow(McpIdentityError);
  });
});

describe("verifyTspCredentials — reuses password + 2FA checks", () => {
  const makeDb = (user: Record<string, unknown> | null) => ({ user: { findUnique: async () => user, update: async () => undefined } }) as never;

  it("accepts a correct password", async () => {
    const db = makeDb({ id: "u1", name: "U", email: "u@fic.example", password: await hash("pw", 10), role: "director", agencyId: "ag-a", deactivatedAt: null, totpActivatedAt: null, totpSecret: null, totpBackupCodes: [], progressionBusinessId: null, progressionBusinessRole: null, canViewAllFiles: false, sessionVersion: 0 });
    const p = await verifyTspCredentials(db, { email: "u@fic.example", password: "pw" });
    expect(p?.userId).toBe("u1");
    expect(p?.role).toBe("director");
  });
  it("rejects a wrong password", async () => {
    const db = makeDb({ id: "u1", email: "u@fic.example", password: await hash("pw", 10), deactivatedAt: null, totpActivatedAt: null, totpBackupCodes: [] });
    expect(await verifyTspCredentials(db, { email: "u@fic.example", password: "nope" })).toBeNull();
  });
  it("rejects a deactivated account", async () => {
    const db = makeDb({ id: "u1", email: "u@fic.example", password: await hash("pw", 10), deactivatedAt: new Date(), totpActivatedAt: null, totpBackupCodes: [] });
    expect(await verifyTspCredentials(db, { email: "u@fic.example", password: "pw" })).toBeNull();
  });
  it("rejects a 2FA account with no code (2FA not bypassable)", async () => {
    const db = makeDb({ id: "u1", email: "u@fic.example", password: await hash("pw", 10), deactivatedAt: null, totpActivatedAt: new Date(0), totpSecret: "JBSWY3DPEHPK3PXP", totpBackupCodes: [] });
    expect(await verifyTspCredentials(db, { email: "u@fic.example", password: "pw" })).toBeNull();
  });
  it("rejects an unknown email", async () => {
    expect(await verifyTspCredentials(makeDb(null), { email: "ghost@fic.example", password: "pw" })).toBeNull();
  });
});

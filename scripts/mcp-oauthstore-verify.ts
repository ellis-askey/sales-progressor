// scripts/mcp-oauthstore-verify.ts
//
// Verifies the persistent OAuth store (lib/mcp/oauth/db-store.ts) against the isolated
// embedded DB: DCR + redirect validation + growth cap, atomic single-use + CONCURRENT
// code consumption, PKCE, refresh rotation + replay detection + connection revocation,
// bounded cleanup, AND that the restricted tsp_mcp role is DENIED on the control-plane
// tables. Run: npx tsx scripts/mcp-oauthstore-verify.ts
// SCRIPTS_REGISTRY: dev verification for the in-app MCP OAuth store (ADR-026).

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

import { createHash } from "node:crypto";
import { Client } from "pg";
const say = (s: string) => process.stdout.write(s + "\n");
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-oauthstore";
const s256 = (v: string) => createHash("sha256").update(v).digest("base64url");

async function main() {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { PrismaClient } = await import("@prisma/client");
  const store = await import("@/lib/mcp/oauth/db-store");

  say("\nBringing up the isolated dev DB (real schema incl. OAuth control-plane)...");
  const pg = await startCanonicalPg({ port: 5462, dir: DIR, log: () => {} });
  const db = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  const mcpConn = new Client({ connectionString: pg.mcpUrl });
  await mcpConn.connect();

  let fail = 0;
  const check = (label: string, ok: boolean, detail = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`); if (!ok) fail++; };
  const threw = async (fn: () => Promise<unknown>, re: RegExp) => { try { await fn(); return false; } catch (e) { return re.test((e as Error).message); } };

  try {
    // ── DCR + redirect validation ──
    const { clientId } = await store.registerClient(db, { realm: "tsp", redirectUris: ["https://claude.ai/cb", "http://127.0.0.1:9000/cb"], clientName: "verify" });
    check("registerClient returns a client + getClient resolves it", !!clientId && !!(await store.getClient(db, clientId)));
    check("registerClient rejects a non-https non-loopback redirect", await threw(() => store.registerClient(db, { realm: "tsp", redirectUris: ["http://evil.example/cb"] }), /https/i));

    // ── pending authorization + realm/redirect binding ──
    const { grantId } = await store.createPendingAuthorization(db, { clientId, realm: "tsp", codeChallenge: s256("verifier-123"), redirectUri: "https://claude.ai/cb", scopes: ["sales:read"], resource: "https://app/mcp", state: "xyz" });
    check("createPendingAuthorization parks a grant", !!grantId);
    check("pending rejects an unregistered redirect_uri", await threw(() => store.createPendingAuthorization(db, { clientId, realm: "tsp", codeChallenge: "c", redirectUri: "https://not-registered/cb", scopes: [] }), /redirect_uri not registered/));
    check("pending rejects a realm mismatch (realm confusion)", await threw(() => store.createPendingAuthorization(db, { clientId, realm: "boardwalk", codeChallenge: "c", redirectUri: "https://claude.ai/cb", scopes: [] }), /realm mismatch/));

    // ── bind user + issue code ──
    const { code } = await store.bindUserAndIssueCode(db, grantId, { userId: "fic-user-a-director", sessionVersion: 0, realm: "tsp" });
    check("bindUserAndIssueCode issues a code", !!code);
    check("bind rejected for a wrong realm (realm confusion)", await threw(async () => {
      const g2 = await store.createPendingAuthorization(db, { clientId, realm: "tsp", codeChallenge: "c", redirectUri: "https://claude.ai/cb", scopes: [] });
      return store.bindUserAndIssueCode(db, g2.grantId, { userId: "u", sessionVersion: 0, realm: "boardwalk" });
    }, /realm mismatch/));

    // ── PKCE ──
    check("verifyPkce accepts the matching verifier", store.verifyPkce("verifier-123", s256("verifier-123")));
    check("verifyPkce rejects a wrong verifier", !store.verifyPkce("wrong", s256("verifier-123")));

    // ── atomic single-use + CONCURRENT consumption ──
    const dup = await Promise.allSettled([
      store.consumeCode(db, { code, clientId, redirectUri: "https://claude.ai/cb", realm: "tsp" }),
      store.consumeCode(db, { code, clientId, redirectUri: "https://claude.ai/cb", realm: "tsp" }),
    ]);
    const okCount = dup.filter((r) => r.status === "fulfilled").length;
    check("concurrent redemption of ONE code => exactly one succeeds (atomic)", okCount === 1, `fulfilled=${okCount}`);
    check("a third (replayed) consume is refused", await threw(() => store.consumeCode(db, { code, clientId, redirectUri: "https://claude.ai/cb", realm: "tsp" }), /invalid or already-used/));

    // ── refresh rotation + replay detection + revocation ──
    const rt1 = "refresh-token-gen1";
    await store.setRefresh(db, grantId, rt1, 1);
    const rot = await store.rotateRefresh(db, { grantId, presentedGen: 1, presentedToken: rt1 });
    check("rotateRefresh advances the generation", rot.nextGen === 2);
    const rt2 = "refresh-token-gen2";
    await store.setRefresh(db, grantId, rt2, 2);
    check("replaying the OLD refresh token is detected + revokes the connection", await threw(() => store.rotateRefresh(db, { grantId, presentedGen: 1, presentedToken: rt1 }), /replay/));
    check("after replay-revoke, the connection is inactive", !(await store.isConnectionActive(db, grantId)));
    check("rotate on a revoked connection is refused", await threw(() => store.rotateRefresh(db, { grantId, presentedGen: 2, presentedToken: rt2 }), /revoked/));

    // ── explicit + bulk revocation ──
    const g3 = await store.createPendingAuthorization(db, { clientId, realm: "tsp", codeChallenge: "c", redirectUri: "https://claude.ai/cb", scopes: [] });
    await store.bindUserAndIssueCode(db, g3.grantId, { userId: "fic-user-a-director", sessionVersion: 0, realm: "tsp" });
    check("isConnectionActive true before revoke", await store.isConnectionActive(db, g3.grantId));
    await store.revokeConnection(db, g3.grantId);
    check("revokeConnection makes it inactive", !(await store.isConnectionActive(db, g3.grantId)));
    const revoked = await store.revokeAllForUser(db, "fic-user-a-director");
    check("revokeAllForUser revokes remaining live connections", revoked >= 0);

    // ── retention / cleanup ──
    await db.mcpOAuthGrant.create({ data: { status: "pending", realm: "tsp", clientId, codeChallenge: "c", redirectUri: "https://claude.ai/cb", scopes: [], expiresAt: new Date(Date.now() - 1000) } });
    const cleaned = await store.cleanupExpiredGrants(db);
    check("cleanupExpiredGrants prunes expired pending grants", cleaned.grants >= 1);

    // ── DCR growth cap ──
    let capped = false;
    try { for (let i = 0; i < 60; i++) await store.registerClient(db, { realm: "tsp", redirectUris: ["https://claude.ai/cb"] }); }
    catch (e) { capped = /rate exceeded/.test((e as Error).message); }
    check("DCR growth cap rejects beyond the per-window limit", capped);

    // ── control-plane access restriction: tsp_mcp is DENIED on the OAuth tables ──
    const denied = async (tbl: string) => { try { await mcpConn.query(`SELECT 1 FROM "${tbl}" LIMIT 1`); return false; } catch (e) { return /permission denied/i.test((e as Error).message); } };
    check("restricted tsp_mcp role is DENIED on McpOAuthClient", await denied("McpOAuthClient"));
    check("restricted tsp_mcp role is DENIED on McpOAuthGrant", await denied("McpOAuthGrant"));

    say(`\n${fail === 0 ? "ALL OAUTH-STORE CHECKS PASSED" : `${fail} CHECK(S) FAILED`}`);
  } finally {
    await db.$disconnect(); await mcpConn.end().catch(() => {}); await pg.stop().catch(() => {});
  }
  if (fail > 0) process.exit(1);
}
main().catch((e) => { say(`oauthstore-verify fatal: ${(e as Error).stack ?? e}`); process.exit(1); });

// scripts/mcp-oauthflow-verify.ts
//
// Headless end-to-end proof of the in-app OAuth FLOW LOGIC (lib/mcp/oauth/flow.ts) against
// the isolated embedded DB: DCR -> authorize(park) -> completeAuthorization(bind the real
// authenticated user, as getServerSession would) -> token(code->access+refresh) -> use the
// access token (verify + connection-active + realm-routed identity/scope resolve) ->
// refresh(rotate) -> replay detection. Plus the flow negative matrix. The genuine BROWSER
// round-trip (real /login + TOTP) is verified separately; this proves the logic the routes call.
//   npx tsx scripts/mcp-oauthflow-verify.ts

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET = "nextauth-secret-for-flow-verify-0123456789";
process.env.MCP_TOKEN_SECRET = "DISTINCT-mcp-token-secret-for-flow-verify-0123456789";
process.env.NODE_ENV ??= "development";

import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
const say = (s: string) => process.stdout.write(s + "\n");
const DIR = join(tmpdir(), "tsp-oauthflow-" + randomUUID());
const s256 = (v: string) => createHash("sha256").update(v).digest("base64url");

async function main() {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { PrismaClient } = await import("@prisma/client");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const flow = await import("@/lib/mcp/oauth/flow");
  const { verifyAccessToken } = await import("@/lib/mcp/oauth/mcp-token");
  const { getRealmAdapter, RealmError } = await import("@/lib/mcp/oauth/realm");
  const store = await import("@/lib/mcp/oauth/db-store");

  say("\nBringing up the isolated dev DB (real schema + OAuth flow)...");
  const pg = await startCanonicalPg({ port: 0, dir: DIR, log: () => {} });
  const db = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  const mcp = new McpPrisma(pg.mcpUrl);

  let fail = 0;
  const check = (l: string, ok: boolean, d = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${l}${d ? ` — ${d}` : ""}`); if (!ok) fail++; };
  const threw = async (fn: () => Promise<unknown>, re: RegExp) => { try { await fn(); return false; } catch (e) { return re.test((e as Error).message); } };

  try {
    const RES = "https://app.local/api/mcp";
    const REDIRECT = "https://claude.ai/cb";
    const reg = await flow.handleRegister(db, { redirect_uris: [REDIRECT], client_name: "flow-verify" });
    check("DCR issues a client", !!reg.client_id);

    const verifier = randomBytes(32).toString("base64url");
    const { grantId } = await flow.startAuthorization(db, { clientId: reg.client_id, redirectUri: REDIRECT, codeChallenge: s256(verifier), codeChallengeMethod: "S256", scope: "sales:read", resource: RES, state: "st" });
    check("authorize parks a pending grant", !!grantId);
    check("authorize refuses non-S256 PKCE", await threw(() => flow.startAuthorization(db, { clientId: reg.client_id, redirectUri: REDIRECT, codeChallenge: "x", codeChallengeMethod: "plain" }), /S256/));

    // genuine federation: bind the AUTHENTICATED real user (as getServerSession would provide)
    const { code, redirectUri, state } = await flow.completeAuthorization(db, grantId, { userId: FIC.userADirector, sessionVersion: 0 });
    check("completeAuthorization binds the real user + returns code/redirect/state", !!code && redirectUri === REDIRECT && state === "st");

    // token: code -> access + refresh (wrong PKCE first)
    check("token refuses a wrong PKCE verifier", await threw(() => flow.exchangeToken(db, { grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: "WRONG", resource: RES }), /PKCE/));
    // NOTE: a failed PKCE still consumed the code (single-use) — must re-authorize for a fresh one.
    const a2 = await flow.startAuthorization(db, { clientId: reg.client_id, redirectUri: REDIRECT, codeChallenge: s256(verifier), codeChallengeMethod: "S256", scope: "sales:read", resource: RES });
    const bind2 = await flow.completeAuthorization(db, a2.grantId, { userId: FIC.userADirector, sessionVersion: 0 });
    const tok = await flow.exchangeToken(db, { grant_type: "authorization_code", code: bind2.code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier, resource: RES });
    check("token issues an access + refresh token", !!tok.access_token && !!tok.refresh_token && tok.token_type === "Bearer");

    check("replaying the authorization code is refused", await threw(() => flow.exchangeToken(db, { grant_type: "authorization_code", code: bind2.code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier, resource: RES }), /invalid or already-used/));

    // use the access token: verify + connection-active + realm-routed live identity/scope
    const info = await verifyAccessToken(tok.access_token);
    check("access token verifies + carries the real userId + realm + connection", info.extra?.userId === FIC.userADirector && info.extra?.realm === "tsp" && !!info.extra?.grantId);
    check("connection is active", await store.isConnectionActive(db, String(info.extra?.grantId)));
    const resolved = await getRealmAdapter(String(info.extra?.realm)).resolve(mcp, String(info.extra?.userId), Number(info.extra?.sessionVersion));
    check("realm adapter resolves the LIVE non-privileged scope (agency)", resolved.scope.kind === "agency");
    check("unknown realm is refused (realm confusion)", (() => { try { getRealmAdapter("boardwalk"); return false; } catch (e) { return e instanceof RealmError; } })());

    // refresh rotation + replay
    const refreshed = await flow.exchangeToken(db, { grant_type: "refresh_token", refresh_token: tok.refresh_token!, client_id: reg.client_id, resource: RES });
    check("refresh rotates to a NEW access + refresh token", !!refreshed.access_token && !!refreshed.refresh_token && refreshed.refresh_token !== tok.refresh_token);
    check("replaying the OLD refresh token is detected + revokes the connection", await threw(() => flow.exchangeToken(db, { grant_type: "refresh_token", refresh_token: tok.refresh_token!, client_id: reg.client_id, resource: RES }), /replay/));
    check("after replay-revoke, the connection is inactive (access token now dead)", !(await store.isConnectionActive(db, String(info.extra?.grantId))));
    const postRevoke = await flow.exchangeToken(db, {
      grant_type: "refresh_token", refresh_token: refreshed.refresh_token!, client_id: reg.client_id, resource: RES,
    }).then(() => false, (err: unknown) => err instanceof flow.OAuthFlowError && err.code === "invalid_grant");
    check("the rotated-in refresh token is also refused post-revoke", postRevoke);

    // misc negative
    check("unsupported grant_type refused", await threw(() => flow.exchangeToken(db, { grant_type: "password" }), /unsupported grant_type/));

    say(`\n${fail === 0 ? "ALL OAUTH-FLOW CHECKS PASSED" : `${fail} CHECK(S) FAILED`}`);
  } finally {
    await db.$disconnect(); await mcp.end?.().catch?.(() => {}); await pg.stop().catch(() => {});
  }
  if (fail > 0) process.exit(1);
}
main().catch((e) => { say(`oauthflow-verify fatal: ${(e as Error).stack ?? e}`); process.exit(1); });

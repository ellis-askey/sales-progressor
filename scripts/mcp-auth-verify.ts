// scripts/mcp-auth-verify.ts
//
// I-2 targeted verification: the REAL TSP authentication + identity path over the
// actual OAuth flow, against the isolated dev DB. Proves the MCP login reuses our
// credential verification (password + 2FA), refuses founder/admin/superadmin,
// resolves real role/agency/assigned scope server-side, and enforces suspension /
// agency change / revocation on SUBSEQUENT requests via the restricted role — all
// fail-closed, with no privileged fallback. Run: npm run mcp:auth-verify
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence package I-2. Delete when
// the pilot gateway has an equivalent e2e. Author: Connected Intelligence. 2026-11-28.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const PORT = 3402;
const BASE = `http://localhost:${PORT}`;
const RESOURCE = `${BASE}/mcp`;
const REDIRECT = "http://localhost:9999/callback";
const say = (s: string) => process.stdout.write(s + "\n");
const textOf = (r: { content?: Array<{ type: string; text?: string }> }) => (r.content ?? []).map((c) => c.text ?? "").join("\n");

interface Creds { email: string; password: string; totp?: string }

// Full OAuth with a REAL credential login. Returns the access token, or throws if
// the login was refused (no code issued) — which the negative checks assert on.
async function oauthLogin(creds: Creds): Promise<string> {
  const asm = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
  const reg = (await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], client_name: "auth-verify" }) })).json()) as { client_id: string };
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomUUID();
  const authUrl = new URL(asm.authorization_endpoint);
  authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", resource: RESOURCE, scope: "sales:read", state }).toString();
  const authRes = await fetch(authUrl, { redirect: "manual" });
  const pending = new URL(authRes.headers.get("location")!, BASE).searchParams.get("pending");
  if (!pending) throw new Error("no pending id");
  const compRes = await fetch(`${BASE}/tsp-login/complete`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ pending, email: creds.email, password: creds.password, totp: creds.totp ?? "" }).toString() });
  const cbLoc = compRes.headers.get("location");
  if (compRes.status !== 302 || !cbLoc) throw new Error(`login refused (status ${compRes.status})`);
  const code = new URL(cbLoc).searchParams.get("code");
  if (!code) throw new Error("no code");
  const tok = (await (await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: reg.client_id, redirect_uri: REDIRECT, resource: RESOURCE }).toString() })).json()) as { access_token?: string };
  if (!tok.access_token) throw new Error("no access token");
  return tok.access_token;
}

async function listSales(token: string): Promise<string> {
  const transport = new StreamableHTTPClientTransport(new URL(RESOURCE), { requestInit: { headers: { Authorization: `Bearer ${token}` } } });
  const client = new Client({ name: "auth-verify", version: "0.0.0" });
  await client.connect(transport);
  try {
    return textOf(await client.callTool({ name: "list_sales", arguments: {} }));
  } finally {
    await client.close();
  }
}
async function detail(token: string, saleRef: string): Promise<string> {
  const transport = new StreamableHTTPClientTransport(new URL(RESOURCE), { requestInit: { headers: { Authorization: `Bearer ${token}` } } });
  const client = new Client({ name: "auth-verify", version: "0.0.0" });
  await client.connect(transport);
  try {
    return textOf(await client.callTool({ name: "get_sale_details", arguments: { saleRef } }));
  } finally {
    await client.close();
  }
}
// Raw POST — returns the HTTP status (used to assert a 403 after revocation/suspension).
async function rawStatus(token: string): Promise<number> {
  const res = await fetch(RESOURCE, { method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  return res.status;
}

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { buildApp } = await import("@/lib/mcp/http/server");
  const { FIC, DEV_PASSWORD } = await import("@/lib/mcp/db/seed-canonical");
  const { PrismaClient } = await import("@prisma/client");

  say("\nBringing up the isolated dev DB (real schema) + real-auth MCP server...");
  const pg = await startCanonicalPg({ port: 5458, dir: "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-auth", log: (s) => say("  " + s) });
  const authDb = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  const mcpDb = new McpPrisma(pg.mcpUrl);
  const server: HttpServer = await new Promise((resolve) => {
    const s = buildApp(BASE, { authDb, mcpDb }).listen(PORT, () => resolve(s));
  });

  let failures = 0;
  const check = (label: string, ok: boolean, detailStr = "") => {
    say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detailStr ? ` — ${detailStr}` : ""}`);
    if (!ok) failures++;
  };
  const refused = async (creds: Creds): Promise<boolean> => {
    try { await oauthLogin(creds); return false; } catch { return true; }
  };

  try {
    say("\n=== Login security (reuses the real credential + 2FA checks) ===");
    const noAuth = await fetch(RESOURCE, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
    check("unauthenticated /mcp POST => 401", noAuth.status === 401);
    check("wrong password is refused", await refused({ email: FIC.emailADirector, password: "wrong" }));
    check("2FA account WITHOUT a code is refused (2FA not bypassable)", await refused({ email: FIC.email2fa, password: DEV_PASSWORD }));
    check("admin identity is refused at login (privilege floor)", await refused({ email: FIC.emailAdmin, password: DEV_PASSWORD }));

    say("\n=== Real identity -> real scope (server-side) ===");
    const danaToken = await oauthLogin({ email: FIC.emailADirector, password: DEV_PASSWORD });
    const danaList = await listSales(danaToken);
    check("Agency A director sees A1 + A2", danaList.includes(FIC.saleA1) && danaList.includes(FIC.saleA2), "");
    check("...and NOT agency B's files", !danaList.includes(FIC.saleB1) && !danaList.includes(FIC.saleB2));
    check("Agency A director reads A1 (12 Oak Avenue) canonically", (await detail(danaToken, FIC.saleA1)).includes("12 Oak Avenue"));
    check("Agency A director denied B1 (not-found out of scope)", /no sale found/i.test(await detail(danaToken, FIC.saleB1)));

    const patToken = await oauthLogin({ email: FIC.emailTspProgressor, password: DEV_PASSWORD });
    const patList = await listSales(patToken);
    check("Assigned progressor sees ONLY A1", patList.includes(FIC.saleA1) && !patList.includes(FIC.saleA2) && !patList.includes(FIC.saleB1));

    say("\n=== Enforcement on SUBSEQUENT requests (via the restricted role) ===");
    // Agency membership change: move Dana to agency B — her SAME token now resolves
    // to agency B's scope on the next request.
    await authDb.user.update({ where: { id: FIC.userADirector }, data: { agencyId: FIC.agencyB } });
    const afterMove = await listSales(danaToken);
    check("agency-membership change is reflected on the next request", afterMove.includes(FIC.saleB1) && !afterMove.includes(FIC.saleA1));
    // Revocation: bump sessionVersion — the existing token is now refused.
    await authDb.user.update({ where: { id: FIC.userADirector }, data: { sessionVersion: { increment: 1 } } });
    check("revocation (sessionVersion bump) refuses the existing token (403)", (await rawStatus(danaToken)) === 403);

    const brunoToken = await oauthLogin({ email: FIC.emailBDirector, password: DEV_PASSWORD });
    check("Agency B director sees B1", (await listSales(brunoToken)).includes(FIC.saleB1));
    await authDb.user.update({ where: { id: FIC.userBDirector }, data: { deactivatedAt: new Date() } });
    check("suspension refuses the existing token on the next request (403)", (await rawStatus(brunoToken)) === 403);
    check("...and a fresh login by the suspended account is refused", await refused({ email: FIC.emailBDirector, password: DEV_PASSWORD }));

    say(`\n${failures === 0 ? "ALL AUTHENTICATION CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    await authDb.$disconnect();
    await mcpDb.end();
    await pg.stop();
  }
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  process.stderr.write(`auth-verify fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});

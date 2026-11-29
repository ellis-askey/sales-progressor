// scripts/mcp-oauth-smoke.ts
//
// End-to-end verification of the synthetic REMOTE MCP server: runs the full OAuth
// 2.1 flow (metadata discovery → dynamic client registration → authorize →
// synthetic TSP login → PKCE token exchange) with plain fetch, then makes
// authenticated, agency-scoped MCP calls over the real Streamable-HTTP transport.
// No Claude, no public URL, no manual tokens. Run: npm run mcp:oauth-smoke
//
// SCRIPTS_REGISTRY: ongoing dev tooling for the MCP synthetic foundation
// (remote/OAuth spike). Delete when superseded by the production gateway's e2e.
// Author: Connected Intelligence. Date: 2026-11-28.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const PORT = 3401;
const BASE = `http://localhost:${PORT}`;
const RESOURCE = `${BASE}/mcp`;
const REDIRECT = "http://localhost:9999/callback";

function textOf(result: { content?: Array<{ type: string; text?: string }> }): string {
  return (result.content ?? []).map((c) => c.text ?? "").join("\n");
}

async function runOAuth(principalKey: string): Promise<string> {
  const asm = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as {
    authorization_endpoint: string;
    token_endpoint: string;
    registration_endpoint: string;
  };
  // Dynamic Client Registration — no hand-edited client config.
  const reg = (await (
    await fetch(asm.registration_endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        redirect_uris: [REDIRECT],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        client_name: "oauth-smoke",
      }),
    })
  ).json()) as { client_id: string };

  // PKCE
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomUUID();

  // /authorize → 302 to the synthetic TSP login
  const authUrl = new URL(asm.authorization_endpoint);
  authUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: reg.client_id,
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: RESOURCE,
    scope: "sales:read",
    state,
  }).toString();
  const authRes = await fetch(authUrl, { redirect: "manual" });
  const loginLoc = authRes.headers.get("location");
  if (!loginLoc) throw new Error(`authorize did not redirect (status ${authRes.status})`);
  const pending = new URL(loginLoc, BASE).searchParams.get("pending");
  if (!pending) throw new Error("no pending id from authorize redirect");

  // Synthetic login completes → 302 back to redirect_uri with the code
  const compRes = await fetch(`${BASE}/tsp-login/complete`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    redirect: "manual",
    body: new URLSearchParams({ pending, principal: principalKey }).toString(),
  });
  const cbLoc = compRes.headers.get("location");
  if (!cbLoc) throw new Error(`login did not redirect (status ${compRes.status})`);
  const cb = new URL(cbLoc);
  if (cb.searchParams.get("state") !== state) throw new Error("state mismatch");
  const code = cb.searchParams.get("code");
  if (!code) throw new Error("no authorization code");

  // Token exchange (PKCE)
  const tokRes = await fetch(asm.token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      client_id: reg.client_id,
      redirect_uri: REDIRECT,
      resource: RESOURCE,
    }).toString(),
  });
  const tok = (await tokRes.json()) as { access_token?: string; error?: string };
  if (!tok.access_token) throw new Error(`token exchange failed: ${JSON.stringify(tok)}`);
  return tok.access_token;
}

async function mcpCalls(token: string) {
  const transport = new StreamableHTTPClientTransport(new URL(RESOURCE), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "oauth-smoke", version: "0.0.0" });
  await client.connect(transport);
  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  const list = textOf(await client.callTool({ name: "list_sales", arguments: {} }));
  const a1 = textOf(await client.callTool({ name: "get_sale_details", arguments: { saleRef: "SALE-A1" } }));
  const b1 = textOf(await client.callTool({ name: "get_sale_details", arguments: { saleRef: "SALE-B1" } }));
  const milestones = textOf(await client.callTool({ name: "get_sale_milestones", arguments: { saleRef: "SALE-A1" } }));
  await client.close();
  return { tools, list, a1, b1, milestones };
}

async function main(): Promise<void> {
  const { buildApp } = await import("@/lib/mcp/http/server");
  const server: HttpServer = await new Promise((resolve) => {
    const s = buildApp(BASE).listen(PORT, () => resolve(s));
  });

  let failures = 0;
  const check = (label: string, ok: boolean) => {
    process.stdout.write(`  ${ok ? "PASS" : "FAIL"}  ${label}\n`);
    if (!ok) failures++;
  };

  try {
    // Negative: no token → 401
    const noAuth = await fetch(RESOURCE, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    check("unauthenticated /mcp POST is rejected (401)", noAuth.status === 401);

    process.stdout.write("\n=== OAuth as Agency A (Dana, director) ===\n");
    const tokenA = await runOAuth("user-a-director");
    check("completed OAuth flow → access token", tokenA.length > 0);
    const EXPECTED_TOOLS = ["list_sales", "get_sale_details", "get_sale_milestones", "get_sale_activity", "get_sale_tasks", "get_chain_status", "get_sale_contacts"];
    const a = await mcpCalls(tokenA);
    check(`advertises all ${EXPECTED_TOOLS.length} read tools`, EXPECTED_TOOLS.every((n) => a.tools.includes(n)));
    check("Agency A sees SALE-A1 + SALE-A2", a.list.includes("SALE-A1") && a.list.includes("SALE-A2"));
    check("Agency A does NOT see SALE-B1 (isolation)", !a.list.includes("SALE-B1"));
    check("Agency A retrieves SALE-A1 (12 Oak Avenue)", a.a1.includes("12 Oak Avenue"));
    check("Agency A denied SALE-B1 (not-found == forbidden)", /no sale found/i.test(a.b1));
    check("get_sale_milestones returns both sides + NR exclusion", a.milestones.includes('"vendor"') && a.milestones.includes('"purchaser"') && a.milestones.includes("not_required"));

    process.stdout.write("\n=== OAuth as Agency B (Bruno, director) ===\n");
    const tokenB = await runOAuth("user-b-director");
    const b = await mcpCalls(tokenB);
    check("Agency B sees SALE-B1", b.list.includes("SALE-B1"));
    check("Agency B does NOT see SALE-A1/A2 (isolation)", !b.list.includes("SALE-A1") && !b.list.includes("SALE-A2"));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }

  process.stdout.write(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  process.stderr.write(`oauth-smoke fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});

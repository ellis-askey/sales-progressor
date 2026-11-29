// scripts/mcp-token-verify.ts
//
// Verifies the genuine MCP token layer (lib/mcp/oauth/mcp-token.ts) against the REAL
// next-auth/jwt (jose) crypto — round-trip, type-confusion refusal, and the hard
// MCP-vs-NextAuth separation. Run via tsx (jose is ESM; jest can't parse it).
//   npx tsx scripts/mcp-token-verify.ts
// SCRIPTS_REGISTRY: dev verification for the in-app MCP auth. Delete when the auth suite
// is wired into CI against a Next test runner.

process.env.MCP_TOKEN_SECRET = "mcp-token-secret-for-tests-only-0123456789";
process.env.NEXTAUTH_SECRET = "a-different-nextauth-secret-for-tests-0123456789";

import { encode as naEncode, decode as naDecode } from "next-auth/jwt";
import { issueAccessToken, issueRefreshToken, verifyAccessToken, verifyRefreshToken, McpTokenError } from "@/lib/mcp/oauth/mcp-token";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean) => { if (c) { pass++; console.log(`  PASS  ${n}`); } else { fail++; console.log(`  FAIL  ${n}`); } };
async function threw(fn: () => Promise<unknown>, re: RegExp): Promise<boolean> {
  try { await fn(); return false; } catch (e) { return e instanceof McpTokenError && re.test((e as Error).message); }
}
const claims = { userId: "u1", sessionVersion: 3, realm: "tsp", scopes: ["sales:read"], audience: "https://x/mcp", clientId: "c1", grantId: "g1" };

async function main() {
  console.log("MCP token layer verification (real next-auth/jwt):");

  const { accessToken, expiresInS } = await issueAccessToken(claims);
  ok("access token issues with 10-min TTL", expiresInS === 600);
  const info = await verifyAccessToken(accessToken);
  ok("access token verifies + carries userId/sv/realm/grantId", info.extra?.userId === "u1" && info.extra?.sessionVersion === 3 && info.extra?.realm === "tsp" && info.extra?.grantId === "g1");
  ok("access token carries scopes + audience", info.scopes.join() === "sales:read" && info.resource?.href === "https://x/mcp");

  const rt = await issueRefreshToken({ ...claims, gen: 2 });
  const r = await verifyRefreshToken(rt);
  ok("refresh token verifies + carries rotation gen", r.gen === 2 && r.grantId === "g1" && r.userId === "u1");

  ok("type confusion refused (access used as refresh)", await threw(() => verifyRefreshToken(accessToken), /wrong token type/));
  ok("type confusion refused (refresh used as access)", await threw(() => verifyAccessToken(rt), /wrong token type/));

  const nextAuthToken = await naEncode({ secret: process.env.NEXTAUTH_SECRET!, token: { sub: "u1", role: "superadmin" }, maxAge: 3600 });
  ok("NextAuth session token REJECTED as MCP access token (different secret)", await threw(() => verifyAccessToken(nextAuthToken), /undecodable|invalid/));
  ok("NextAuth session token REJECTED as MCP refresh token", await threw(() => verifyRefreshToken(nextAuthToken), /undecodable|invalid/));

  const asSession = await naDecode({ secret: process.env.NEXTAUTH_SECRET!, token: accessToken }).catch(() => null);
  ok("MCP access token CANNOT be decoded as a NextAuth session (can't pose as one)", asSession === null);

  // secret hygiene
  const prev = process.env.MCP_TOKEN_SECRET;
  process.env.MCP_TOKEN_SECRET = process.env.NEXTAUTH_SECRET;
  ok("refuses when MCP_TOKEN_SECRET == NEXTAUTH_SECRET", await threw(() => issueAccessToken(claims), /differ from NEXTAUTH_SECRET/));
  delete process.env.MCP_TOKEN_SECRET;
  ok("refuses with no MCP_TOKEN_SECRET (fail-closed)", await threw(() => issueAccessToken(claims), /not configured/));
  process.env.MCP_TOKEN_SECRET = prev;

  console.log(`\n${fail === 0 ? "ALL MCP-TOKEN CHECKS PASSED" : `${fail} CHECK(S) FAILED`} (${pass} passed)`);
  if (fail > 0) process.exit(1);
}
main().catch((e) => { console.error("mcp-token-verify fatal:", (e as Error).stack ?? e); process.exit(1); });

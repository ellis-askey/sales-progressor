// lib/mcp/oauth/mcp-token.ts
//
// GENUINE MCP OAuth tokens for the in-app authorization server (Phase 2/3). A vetted
// JWT/JWE implementation — NextAuth's own `next-auth/jwt` (jose under the hood) — signed
// with a DEDICATED `MCP_TOKEN_SECRET`, never NEXTAUTH_SECRET. This is the hard separation
// between MCP tokens and NextAuth session tokens:
//   • different secret  → a NextAuth session cookie cannot be decoded as an MCP token and
//     vice-versa (cross-decrypt fails cryptographically);
//   • an explicit `typ` claim ("mcp+at" / "mcp+rt") → even a same-secret confusion is
//     rejected, and an access token can't be replayed as a refresh token;
//   • `iss`/`aud` bound (RFC 8707) + explicit `exp` check (fail-closed).
// The token carries only userId + sessionVersion + realm + connection id; the live role/
// agency/scope is ALWAYS re-resolved per request from the DB (never trusted from the token).

import { encode, decode } from "next-auth/jwt";
import type { JWT } from "next-auth/jwt";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";

// The app augments next-auth/jwt's JWT with session fields (id/role/agencyId/...). MCP
// tokens deliberately carry a DIFFERENT claim set (an MCP token is NOT a session JWT —
// that separation is the point), so we cast our claim object at the encode boundary.
const asJwt = (claims: Record<string, unknown>): JWT => claims as unknown as JWT;

const ACCESS_TTL_S = 10 * 60; // short-lived (OAuth 2.1)
const REFRESH_TTL_S = 8 * 60 * 60;
const ISS = "tsp-mcp"; // issuer marker

export class McpTokenError extends Error {}

// A dedicated secret, REQUIRED (fail-closed). Never falls back to NEXTAUTH_SECRET or a
// dev default — a missing secret must stop token issuance/verification, not weaken it.
function secret(): string {
  const s = process.env.MCP_TOKEN_SECRET;
  if (!s || s.length < 16) throw new McpTokenError("MCP_TOKEN_SECRET is not configured");
  if (s === process.env.NEXTAUTH_SECRET) throw new McpTokenError("MCP_TOKEN_SECRET must differ from NEXTAUTH_SECRET");
  return s;
}

function nowS(): number {
  return Math.floor(Date.now() / 1000);
}

export interface McpAccessClaims {
  userId: string;
  sessionVersion: number;
  realm: string;
  scopes: string[];
  audience: string; // resource (RFC 8707)
  clientId: string;
  grantId: string; // the connection id (McpOAuthGrant.id) — for connection-specific revocation
}
export interface McpRefreshClaims extends Omit<McpAccessClaims, "sessionVersion"> {
  gen: number; // rotation generation; a presented older gen = replay
}

export async function issueAccessToken(c: McpAccessClaims): Promise<{ accessToken: string; expiresInS: number }> {
  const token = await encode({
    secret: secret(),
    maxAge: ACCESS_TTL_S,
    token: asJwt({ typ: "mcp+at", iss: ISS, sub: c.userId, sv: c.sessionVersion, realm: c.realm, scope: c.scopes.join(" "), aud: c.audience, cid: c.clientId, gid: c.grantId }),
  });
  return { accessToken: token, expiresInS: ACCESS_TTL_S };
}

export async function issueRefreshToken(c: McpRefreshClaims): Promise<string> {
  return encode({
    secret: secret(),
    maxAge: REFRESH_TTL_S,
    token: asJwt({ typ: "mcp+rt", iss: ISS, sub: c.userId, realm: c.realm, scope: c.scopes.join(" "), aud: c.audience, cid: c.clientId, gid: c.grantId, gen: c.gen }),
  });
}

type RawToken = Record<string, unknown> & { typ?: string; iss?: string; exp?: number };

async function decodeChecked(token: string, expectTyp: "mcp+at" | "mcp+rt"): Promise<RawToken> {
  let raw: RawToken | null;
  try {
    raw = (await decode({ secret: secret(), token })) as RawToken | null;
  } catch {
    throw new McpTokenError("undecodable token"); // wrong secret (e.g. a NextAuth session token) fails here
  }
  if (!raw) throw new McpTokenError("invalid token");
  if (raw.typ !== expectTyp) throw new McpTokenError(`wrong token type (expected ${expectTyp})`);
  if (raw.iss !== ISS) throw new McpTokenError("wrong issuer");
  if (typeof raw.exp !== "number" || raw.exp < nowS()) throw new McpTokenError("token expired");
  return raw;
}

/** Verify an access token → AuthInfo for the MCP SDK bearer middleware (async). */
export async function verifyAccessToken(token: string): Promise<AuthInfo> {
  const r = await decodeChecked(token, "mcp+at");
  const aud = String(r.aud ?? "");
  return {
    token,
    clientId: String(r.cid ?? ""),
    scopes: String(r.scope ?? "").split(" ").filter(Boolean),
    expiresAt: Number(r.exp),
    resource: aud ? new URL(aud) : undefined,
    extra: { userId: String(r.sub ?? ""), sessionVersion: Number(r.sv), realm: String(r.realm ?? ""), grantId: String(r.gid ?? ""), clientId: String(r.cid ?? "") },
  };
}

/** Verify a refresh token → its claims (for the rotation/replay-checked refresh exchange). */
export async function verifyRefreshToken(token: string): Promise<{ userId: string; realm: string; audience: string; scopes: string[]; clientId: string; grantId: string; gen: number }> {
  const r = await decodeChecked(token, "mcp+rt");
  return {
    userId: String(r.sub ?? ""),
    realm: String(r.realm ?? ""),
    audience: String(r.aud ?? ""),
    scopes: String(r.scope ?? "").split(" ").filter(Boolean),
    clientId: String(r.cid ?? ""),
    grantId: String(r.gid ?? ""),
    gen: Number(r.gen ?? 0),
  };
}

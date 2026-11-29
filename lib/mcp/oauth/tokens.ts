// lib/mcp/oauth/tokens.ts
//
// OAuth access + refresh tokens for the synthetic remote MCP server. Reuses the
// same HMAC-signing discipline as lib/mcp/auth.ts (no new JWT dependency) and
// produces the AuthInfo shape the MCP SDK's bearer middleware expects.
//
// The token is audience-bound (RFC 8707): it carries the resource it was issued
// for, and the bearer middleware refuses a token whose audience is not this MCP
// server. The privilege floor is re-asserted at both issue and verify.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { assertNonPrivileged, type SyntheticPrincipal } from "@/lib/mcp/auth";

const ACCESS_TTL_S = 10 * 60; // short-lived (OAuth 2.1)
const REFRESH_TTL_S = 8 * 60 * 60;

function secret(): string {
  return process.env.MCP_SYNTHETIC_SECRET ?? "synthetic-mcp-dev-secret-do-not-use-in-prod";
}

type TokenKind = "at" | "rt";
interface TokenPayload {
  k: TokenKind;
  principal: SyntheticPrincipal;
  clientId: string;
  aud: string; // resource identifier (RFC 8707)
  scopes: string[];
  exp: number; // seconds since epoch
}

// Deterministic "now" is unavailable (Date.now is fine here — this is server
// runtime, not a workflow). Kept in one place.
function nowS(): number {
  return Math.floor(Date.now() / 1000);
}

function sign(payloadB64: string): string {
  return createHmac("sha256", secret()).update(payloadB64).digest("base64url");
}

function encode(payload: TokenPayload): string {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${b64}.${sign(b64)}`;
}

export class McpTokenError extends Error {}

function decode(token: string, expectedKind: TokenKind): TokenPayload {
  if (!token || !token.includes(".")) throw new McpTokenError("malformed token");
  const [b64, sig] = token.split(".");
  const expected = Buffer.from(sign(b64), "utf8");
  const got = Buffer.from(sig ?? "", "utf8");
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) {
    throw new McpTokenError("bad token signature");
  }
  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8"));
  } catch {
    throw new McpTokenError("unreadable token payload");
  }
  if (payload.k !== expectedKind) throw new McpTokenError("wrong token kind");
  if (typeof payload.exp !== "number" || payload.exp < nowS()) throw new McpTokenError("token expired");
  assertNonPrivileged(payload.principal); // defence in depth
  return payload;
}

export function issueAccessToken(
  principal: SyntheticPrincipal,
  clientId: string,
  audience: string,
  scopes: string[],
): { accessToken: string; expiresInS: number } {
  assertNonPrivileged(principal);
  const accessToken = encode({ k: "at", principal, clientId, aud: audience, scopes, exp: nowS() + ACCESS_TTL_S });
  return { accessToken, expiresInS: ACCESS_TTL_S };
}

export function issueRefreshToken(
  principal: SyntheticPrincipal,
  clientId: string,
  audience: string,
  scopes: string[],
): string {
  assertNonPrivileged(principal);
  return encode({ k: "rt", principal, clientId, aud: audience, scopes, exp: nowS() + REFRESH_TTL_S });
}

/** Verify an access token → AuthInfo for the SDK bearer middleware. */
export function verifyAccessToken(token: string): AuthInfo {
  const p = decode(token, "at");
  return {
    token,
    clientId: p.clientId,
    scopes: p.scopes,
    expiresAt: p.exp,
    resource: new URL(p.aud),
    extra: { principal: p.principal },
  };
}

/** Verify a refresh token → its payload (for refresh exchange). */
export function verifyRefreshToken(token: string): { principal: SyntheticPrincipal; clientId: string; aud: string; scopes: string[] } {
  const p = decode(token, "rt");
  return { principal: p.principal, clientId: p.clientId, aud: p.aud, scopes: p.scopes };
}

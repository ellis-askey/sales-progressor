// lib/mcp/oauth/flow.ts
//
// The in-app MCP OAuth authorization-server operations, framework-agnostic so they are
// unit-testable headlessly and the Next route handlers stay thin. Genuine NextAuth
// federation: `startAuthorization` parks the request; the route redirects to the REAL
// `/login` when there is no session; `completeAuthorization` binds the authenticated
// NextAuth user (from getServerSession) and issues the code. `exchangeToken` does the
// atomic single-use code→token exchange (with PKCE) and refresh rotation/replay. Tokens
// are minted by the dedicated MCP_TOKEN_SECRET layer. Identity/scope are NEVER taken from
// the client — only userId+sessionVersion are bound, and the live scope is re-resolved
// per request via the realm adapter.

import type { PrismaClient, Prisma } from "@prisma/client";
import * as store from "@/lib/mcp/oauth/db-store";
import { issueAccessToken, issueRefreshToken, verifyRefreshToken } from "@/lib/mcp/oauth/mcp-token";
import { isKnownRealm } from "@/lib/mcp/oauth/realm";

type Db = PrismaClient | Prisma.TransactionClient;
const DEFAULT_REALM = "tsp";
import { READ, SUPPORTED_SCOPES, validPermissions, samePermissions } from "./permissions";

export class OAuthFlowError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

// ── Discovery metadata (RFC 8414 + MCP protected-resource) ──
export function authorizationServerMetadata(baseUrl: string) {
  const b = baseUrl.replace(/\/$/, "");
  return {
    issuer: b,
    authorization_endpoint: `${b}/api/mcp/oauth/authorize`,
    token_endpoint: `${b}/api/mcp/oauth/token`,
    registration_endpoint: `${b}/api/mcp/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: SUPPORTED_SCOPES,
  };
}
export function protectedResourceMetadata(baseUrl: string) {
  const b = baseUrl.replace(/\/$/, "");
  return { resource: `${b}/api/mcp`, authorization_servers: [b], scopes_supported: SUPPORTED_SCOPES, bearer_methods_supported: ["header"] };
}

// ── DCR ──
export async function handleRegister(db: Db, body: Record<string, unknown>): Promise<{ client_id: string; token_endpoint_auth_method: string; grant_types: string[]; response_types: string[]; redirect_uris: string[] }> {
  const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : [];
  const { clientId } = await store.registerClient(db, {
    realm: DEFAULT_REALM,
    redirectUris,
    tokenEndpointAuthMethod: typeof body.token_endpoint_auth_method === "string" ? body.token_endpoint_auth_method : "none",
    grantTypes: Array.isArray(body.grant_types) ? body.grant_types.map(String) : undefined,
    responseTypes: Array.isArray(body.response_types) ? body.response_types.map(String) : undefined,
    clientName: typeof body.client_name === "string" ? body.client_name : undefined,
  });
  return { client_id: clientId, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], redirect_uris: redirectUris };
}

// ── Authorize: validate + park (pre-login). The route then checks the NextAuth session. ──
export interface AuthorizeParams { clientId: string; redirectUri: string; codeChallenge: string; codeChallengeMethod: string; scope?: string; resource?: string; state?: string; realm?: string }
export async function startAuthorization(db: Db, p: AuthorizeParams): Promise<{ grantId: string }> {
  if (!p.clientId) throw new OAuthFlowError("invalid_request", "client_id required");
  if (p.codeChallengeMethod !== "S256") throw new OAuthFlowError("invalid_request", "only PKCE S256 is supported");
  if (!p.codeChallenge) throw new OAuthFlowError("invalid_request", "code_challenge required");
  const realm = p.realm ?? DEFAULT_REALM;
  if (!isKnownRealm(realm)) throw new OAuthFlowError("invalid_request", "unknown realm");
  const scopes = [...new Set((p.scope ?? READ).split(" ").filter(Boolean))];
  if (!validPermissions(scopes)) throw new OAuthFlowError("invalid_scope", "Request sales:read with supported optional permissions");
  // createPendingAuthorization validates the client, realm and that redirect_uri is registered.
  return store.createPendingAuthorization(db, { clientId: p.clientId, realm, codeChallenge: p.codeChallenge, redirectUri: p.redirectUri, scopes, resource: p.resource ?? null, state: p.state ?? null });
}

// ── Complete authorize: bind the AUTHENTICATED NextAuth user (never client-supplied). ──
export async function completeAuthorization(db: Db, grantId: string, session: { userId: string; sessionVersion: number; realm?: string; options?: string[]; membership?: string | null }): Promise<{ code: string; redirectUri: string; state: string | null }> {
  return store.bindUserAndIssueCode(db, grantId, { userId: session.userId, sessionVersion: session.sessionVersion, realm: session.realm ?? DEFAULT_REALM, options: session.options, membership: session.membership });
}

// ── Token endpoint ──
export interface TokenResult { access_token: string; token_type: "Bearer"; expires_in: number; scope: string; refresh_token?: string }
export async function exchangeToken(db: Db, body: Record<string, string>): Promise<TokenResult> {
  const grantType = body.grant_type;
  if (grantType === "authorization_code") return exchangeAuthorizationCode(db, body);
  if (grantType === "refresh_token") return exchangeRefreshToken(db, body);
  throw new OAuthFlowError("unsupported_grant_type", `unsupported grant_type: ${grantType}`);
}

async function exchangeAuthorizationCode(db: Db, body: Record<string, string>): Promise<TokenResult> {
  const { code, client_id, redirect_uri, code_verifier, resource } = body;
  if (!code || !client_id || !redirect_uri) throw new OAuthFlowError("invalid_request", "code, client_id, redirect_uri required");
  const realm = DEFAULT_REALM;
  // ATOMIC single-use consume (also binds client + redirect + realm).
  const g = await store.consumeCode(db, { code, clientId: client_id, redirectUri: redirect_uri, realm });
  if (!store.currentGrant(g.grantId)) throw new OAuthFlowError("invalid_grant", "Reconnect to choose access");
  if (!store.verifyPkce(code_verifier ?? "", g.codeChallenge)) throw new OAuthFlowError("invalid_grant", "PKCE verification failed");
  if (resource && g.resource && resource !== g.resource) throw new OAuthFlowError("invalid_target", "resource mismatch");
  const audience = g.resource || resource || "";
  if (!audience) throw new OAuthFlowError("invalid_request", "resource (audience) required");
  const claims = { userId: g.userId, realm, scopes: g.scopes, audience, clientId: client_id, grantId: g.grantId };
  const { accessToken, expiresInS } = await issueAccessToken({ ...claims, sessionVersion: g.sessionVersion });
  const refreshToken = await issueRefreshToken({ ...claims, gen: 1 });
  await store.setRefresh(db, g.grantId, refreshToken, 1);
  await db.mcpOAuthClient.update({ where: { id: client_id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return { access_token: accessToken, token_type: "Bearer", expires_in: expiresInS, scope: g.scopes.join(" "), refresh_token: refreshToken };
}

async function exchangeRefreshToken(db: Db, body: Record<string, string>): Promise<TokenResult> {
  const { refresh_token, client_id, resource } = body;
  if (!refresh_token) throw new OAuthFlowError("invalid_request", "refresh_token required");
  const r = await verifyRefreshToken(refresh_token); // signature/typ/exp/secret-bound
  if (!store.currentGrant(r.grantId)) throw new OAuthFlowError("invalid_grant", "Reconnect to choose access");
  if (body.scope !== undefined && !samePermissions(r.scopes, body.scope.split(" ").filter(Boolean))) {
    throw new OAuthFlowError("invalid_scope", "Reconnect to change access");
  }
  if (client_id && client_id !== r.clientId) throw new OAuthFlowError("invalid_grant", "client mismatch");
  if (resource && resource !== r.audience) throw new OAuthFlowError("invalid_target", "resource mismatch");
  const audience = r.audience;
  // sessionVersion for the fresh access token is re-read from the grant's bound snapshot;
  // the per-request identity re-resolve still enforces live revocation.
  const g = await db.mcpOAuthGrant.findUnique({
    where: { id: r.grantId },
    select: { sessionVersion: true, scopes: true, revokedAt: true, clientId: true, userId: true, realm: true, resource: true },
  });
  if (!g || g.revokedAt || g.sessionVersion === null || g.clientId !== r.clientId || g.userId !== r.userId ||
      g.realm !== r.realm || !samePermissions(g.scopes, r.scopes) || (g.resource && g.resource !== audience)) {
    throw new OAuthFlowError("invalid_grant", "connection unavailable");
  }
  const sv = g.sessionVersion;
  const scopes = g.scopes;
  const claims = { userId: r.userId, realm: r.realm, scopes, audience, clientId: r.clientId, grantId: r.grantId };
  const { accessToken, expiresInS } = await issueAccessToken({ ...claims, sessionVersion: sv });
  const newRefresh = await issueRefreshToken({ ...claims, gen: r.gen + 1 });
  await store.rotateRefresh(db, {
    grantId: r.grantId, presentedGen: r.gen, presentedToken: refresh_token, nextToken: newRefresh,
  });
  return { access_token: accessToken, token_type: "Bearer", expires_in: expiresInS, scope: scopes.join(" "), refresh_token: newRefresh };
}

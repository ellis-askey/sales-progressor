// lib/mcp/oauth/provider.ts
//
// A minimal OAuth 2.1 authorization-server provider for the synthetic remote MCP
// server, implemented against the MCP SDK's maintained OAuthServerProvider
// interface (so the SDK's mcpAuthRouter handles the standards surface: metadata,
// PKCE, DCR, token + revocation endpoints — we don't hand-roll them).
//
// The federation seam: authorize() redirects the user to a synthetic "TSP login"
// (lib/mcp/oauth/login.ts). In production this is where the real NextAuth login
// authenticates the user; here it lets a developer pick a synthetic identity.
// Either way, the AUTHORIZATION-SERVER decides who the user is — never the client,
// never the AI.
//
// In-memory stores only (process-scoped); synthetic, local-only.

import { randomUUID } from "node:crypto";
import type { Response } from "express";
import type {
  OAuthClientInformationFull,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { OAuthRegisteredClientsStore } from "@modelcontextprotocol/sdk/server/auth/clients.js";
import type {
  AuthorizationParams,
  OAuthServerProvider,
} from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { assertNonPrivileged, type SyntheticPrincipal } from "@/lib/mcp/auth";
import { resolveScope } from "@/lib/mcp/scope";
import { SYNTHETIC_USERS } from "@/lib/mcp/synthetic/fixtures";
import {
  issueAccessToken,
  issueRefreshToken,
  verifyAccessToken as verifyMcpAccessToken,
  verifyRefreshToken,
} from "@/lib/mcp/oauth/tokens";

import { READ, WRITE, samePermissions, validPermissions } from "./permissions";
function nowS(): number {
  return Math.floor(Date.now() / 1000);
}

interface PendingAuth {
  clientId: string;
  codeChallenge: string;
  redirectUri: string;
  state?: string;
  scopes: string[];
  resource?: string;
  exp: number; // login request is time-limited (see PENDING_TTL_S)
}

// A login request (the parked /authorize before the user has signed in) is valid for
// this long, then it must be restarted. Single-use regardless (consumed on success).
const PENDING_TTL_S = 10 * 60;
interface IssuedCode {
  clientId: string;
  codeChallenge: string;
  redirectUri: string;
  scopes: string[];
  resource?: string;
  principal: SyntheticPrincipal;
  exp: number;
}

class SyntheticClientsStore implements OAuthRegisteredClientsStore {
  private clients = new Map<string, OAuthClientInformationFull>();

  getClient(clientId: string): OAuthClientInformationFull | undefined {
    return this.clients.get(clientId);
  }

  // Dynamic Client Registration (DCR) — lets Claude register automatically so no
  // client config is hand-edited. Public clients (PKCE, no secret) are expected.
  registerClient(
    client: Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">,
  ): OAuthClientInformationFull {
    const full: OAuthClientInformationFull = {
      ...client,
      client_id: randomUUID(),
      client_id_issued_at: nowS(),
    };
    this.clients.set(full.client_id, full);
    return full;
  }
}

export class SyntheticOAuthProvider implements OAuthServerProvider {
  private _clients = new SyntheticClientsStore();
  private pending = new Map<string, PendingAuth>();
  private codes = new Map<string, IssuedCode>();
  private readonly defaultResource: string;

  constructor(opts: { resource: string }) {
    this.defaultResource = opts.resource;
  }

  get clientsStore(): OAuthRegisteredClientsStore {
    return this._clients;
  }

  // Drop expired login requests so the in-memory map can't accumulate.
  private prunePending(): void {
    const now = nowS();
    for (const [id, p] of this.pending) if (p.exp < now) this.pending.delete(id);
  }

  // Step 1: Claude hits /authorize → we park the request and send the user to the
  // synthetic TSP login. We do NOT issue a code until the user has authenticated.
  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
    const scopes = params.scopes?.length ? params.scopes : [READ];
    // The standalone synthetic transport has no account consent screen.
    if (!validPermissions(scopes) || scopes.some(scope => scope !== READ && scope !== WRITE)) throw new Error("invalid_scope");
    const pendingId = randomUUID();
    this.pending.set(pendingId, {
      clientId: client.client_id,
      codeChallenge: params.codeChallenge,
      redirectUri: params.redirectUri,
      state: params.state,
      scopes,
      resource: params.resource?.href,
      exp: nowS() + PENDING_TTL_S,
    });
    this.prunePending();
    res.redirect(`/tsp-login?pending=${encodeURIComponent(pendingId)}`);
  }

  // Called by the login seam once the user has authenticated as a TSP identity
  // (a verified real credential in deps mode, or a picked synthetic identity).
  // Mints the authorization code bound to that identity and returns the redirect.
  // Re-asserts the privilege floor at issuance (role floor + the real scope
  // resolver, which also catches hybrid/founder identities).
  completeAuthorization(pendingId: string, principal: SyntheticPrincipal): { redirectUri: string; code: string; state?: string } {
    const pend = this.pending.get(pendingId);
    if (!pend) throw new Error("unknown or expired login request");
    if (pend.exp < nowS()) {
      this.pending.delete(pendingId);
      throw new Error("login request expired — please start sign-in again");
    }
    assertNonPrivileged(principal);
    resolveScope(principal); // throws for an admin/superadmin/hybrid identity — refuse at login
    this.pending.delete(pendingId);

    const code = randomUUID();
    this.codes.set(code, {
      clientId: pend.clientId,
      codeChallenge: pend.codeChallenge,
      redirectUri: pend.redirectUri,
      scopes: pend.scopes,
      resource: pend.resource,
      principal,
      exp: nowS() + 600,
    });
    return { redirectUri: pend.redirectUri, code, state: pend.state };
  }

  // Lists the synthetic identities the login page offers (federation stand-in).
  listLoginIdentities(): Array<{ key: string; label: string }> {
    return Object.values(SYNTHETIC_USERS).map((u) => ({
      key: u.userId,
      label: `${u.name} — ${u.role}${u.agencyId ? ` @ ${u.agencyId}` : " (TSP internal)"}`,
    }));
  }

  // The SDK's token handler calls this to perform PKCE validation locally.
  async challengeForAuthorizationCode(_client: OAuthClientInformationFull, authorizationCode: string): Promise<string> {
    const c = this.codes.get(authorizationCode);
    if (!c) throw new Error("invalid_grant");
    return c.codeChallenge;
  }

  async exchangeAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
    _codeVerifier?: string, // PKCE already validated by the SDK token handler
    _redirectUri?: string,
    resource?: URL,
  ): Promise<OAuthTokens> {
    const c = this.codes.get(authorizationCode);
    if (!c || c.exp < nowS() || c.clientId !== client.client_id) throw new Error("invalid_grant");
    this.codes.delete(authorizationCode); // one-time use
    resolveScope(c.principal); // re-assert the privilege floor at issuance
    const aud = resource?.href ?? c.resource ?? this.defaultResource;
    const { accessToken, expiresInS } = issueAccessToken(c.principal, client.client_id, aud, c.scopes);
    const refreshToken = issueRefreshToken(c.principal, client.client_id, aud, c.scopes);
    return {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresInS,
      scope: c.scopes.join(" "),
      refresh_token: refreshToken,
    };
  }

  async exchangeRefreshToken(
    client: OAuthClientInformationFull,
    refreshToken: string,
    scopes?: string[],
    resource?: URL,
  ): Promise<OAuthTokens> {
    const r = verifyRefreshToken(refreshToken);
    if (r.clientId !== client.client_id) throw new Error("invalid_grant");
    const aud = resource?.href ?? r.aud;
    const useScopes = scopes?.length ? scopes : r.scopes;
    if (aud !== r.aud || !samePermissions(r.scopes, useScopes)) throw new Error("invalid_grant");
    const { accessToken, expiresInS } = issueAccessToken(r.principal, client.client_id, aud, useScopes);
    return {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresInS,
      scope: useScopes.join(" "),
    };
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    return verifyMcpAccessToken(token);
  }
}

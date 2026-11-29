// __tests__/mcp/oauth.test.ts
//
// Unit coverage for the synthetic OAuth layer: audience-bound token issue/verify,
// the privilege floor, the authorize → login → code → token provider flow, PKCE
// challenge storage, one-time codes, and refresh. The full HTTP/transport path is
// covered by `npm run mcp:oauth-smoke`.

// Same reason as isolation.test.ts: stub the two access-scope predicates so jest
// doesn't parse the next-auth/jose ESM chain. Real getAccessScope/canReadTransaction
// remain under test.
jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";
import { issueAccessToken, issueRefreshToken, verifyAccessToken, McpTokenError } from "@/lib/mcp/oauth/tokens";
import { SyntheticOAuthProvider } from "@/lib/mcp/oauth/provider";
import { SYNTHETIC_USERS } from "@/lib/mcp/synthetic/fixtures";
import type { SyntheticPrincipal } from "@/lib/mcp/auth";

const RESOURCE = "http://localhost:3399/mcp";
const pA = (): SyntheticPrincipal => ({ ...SYNTHETIC_USERS["user-a-director"] });

describe("OAuth access tokens", () => {
  it("round-trips, is audience-bound, and carries the principal", () => {
    const { accessToken } = issueAccessToken(pA(), "client1", RESOURCE, ["sales:read"]);
    const info = verifyAccessToken(accessToken);
    expect(info.clientId).toBe("client1");
    expect(info.scopes).toEqual(["sales:read"]);
    expect(info.resource?.href).toBe(RESOURCE);
    expect((info.extra?.principal as SyntheticPrincipal).agencyId).toBe("agency-a");
  });

  it("rejects tampered, wrong-kind, and garbage tokens", () => {
    const { accessToken } = issueAccessToken(pA(), "c", RESOURCE, ["sales:read"]);
    const [payload, sig] = accessToken.split(".");
    expect(() => verifyAccessToken(`${payload}x.${sig}`)).toThrow(McpTokenError);
    const refresh = issueRefreshToken(pA(), "c", RESOURCE, ["sales:read"]);
    expect(() => verifyAccessToken(refresh)).toThrow(/wrong token kind/);
    expect(() => verifyAccessToken("nonsense")).toThrow(McpTokenError);
  });

  it("refuses to issue a token for a privileged principal (privilege floor)", () => {
    expect(() => issueAccessToken({ ...pA(), role: "admin" as never }, "c", RESOURCE, ["sales:read"])).toThrow(
      /not reachable via MCP/,
    );
  });
});

describe("SyntheticOAuthProvider flow", () => {
  function registered(provider: SyntheticOAuthProvider): OAuthClientInformationFull {
    return provider.clientsStore.registerClient!({
      redirect_uris: ["http://localhost:9999/cb"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      client_name: "test",
    } as never) as OAuthClientInformationFull;
  }

  it("DCR issues a client id", () => {
    const p = new SyntheticOAuthProvider({ resource: RESOURCE });
    const client = registered(p);
    expect(client.client_id).toBeTruthy();
    expect(p.clientsStore.getClient(client.client_id)).toBeTruthy();
  });

  it("authorize → login → code → token, bound to the chosen identity, one-time", async () => {
    const provider = new SyntheticOAuthProvider({ resource: RESOURCE });
    const client = registered(provider);

    // authorize parks the request and redirects to the synthetic login
    let redirectedTo = "";
    const fakeRes = { redirect: (url: string) => { redirectedTo = url; } };
    await provider.authorize(
      client,
      { codeChallenge: "challenge123", redirectUri: "http://localhost:9999/cb", state: "s1", scopes: ["sales:read"], resource: new URL(RESOURCE) },
      fakeRes as never,
    );
    const pending = new URL(redirectedTo, "http://localhost").searchParams.get("pending");
    expect(pending).toBeTruthy();

    // synthetic login completes as Agency A (the login seam passes a verified principal)
    const { code, state } = provider.completeAuthorization(pending!, pA());
    expect(state).toBe("s1");

    // PKCE challenge is retrievable for the SDK token handler
    await expect(provider.challengeForAuthorizationCode(client, code)).resolves.toBe("challenge123");

    // exchange → tokens bound to Agency A
    const tokens = await provider.exchangeAuthorizationCode(client, code);
    expect(tokens.access_token).toBeTruthy();
    expect(tokens.refresh_token).toBeTruthy();
    const info = verifyAccessToken(tokens.access_token);
    expect((info.extra?.principal as SyntheticPrincipal).agencyId).toBe("agency-a");

    // code is one-time
    await expect(provider.exchangeAuthorizationCode(client, code)).rejects.toThrow(/invalid_grant/);

    // refresh yields a fresh access token for the same identity
    const refreshed = await provider.exchangeRefreshToken(client, tokens.refresh_token!);
    expect((verifyAccessToken(refreshed.access_token).extra?.principal as SyntheticPrincipal).agencyId).toBe("agency-a");
  });

  it("refuses to complete authorization for a privileged identity, and rejects a bad token", async () => {
    const provider = new SyntheticOAuthProvider({ resource: RESOURCE });
    const client = registered(provider);
    let to = "";
    await provider.authorize(client, { codeChallenge: "c", redirectUri: "http://localhost:9999/cb", scopes: ["sales:read"] }, { redirect: (u: string) => { to = u; } } as never);
    const pending = new URL(to, "http://localhost").searchParams.get("pending")!;
    const adminPrincipal: SyntheticPrincipal = { userId: "x", name: "Admin", email: "admin@fic.example", role: "admin", agencyId: "", progressionBusinessId: null, progressionBusinessRole: null, canViewAllFiles: false };
    expect(() => provider.completeAuthorization(pending, adminPrincipal)).toThrow(/not reachable via MCP/i);
    await expect(provider.verifyAccessToken("garbage")).rejects.toThrow();
  });
});

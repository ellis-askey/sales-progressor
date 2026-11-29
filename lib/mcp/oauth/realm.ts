// lib/mcp/oauth/realm.ts
//
// Identity-realm seam (ADR-023). An MCP connection authenticates under exactly one
// REALM. Today there is one — `tsp` (NextAuth `User` → agency/business/assigned scope on
// the TSP tables). The seam exists so Boardwalk's `FormTenantUser` data-plane can be added
// LATER as a second realm (its own identity source + scope model + RLS-context setter)
// WITHOUT reworking the token/approval/audit control-plane. It is deliberately
// PROPORTIONATE: an enum, one adapter interface, the `tsp` implementation, and a
// refusal for any unknown/not-yet-built realm — not a speculative multi-provider framework.
//
// Realm-confusion safety: the realm is bound into the grant (db-store) AND the MCP token;
// resolving a request routes through getRealmAdapter(token.realm), so a token minted for
// one realm can never resolve identity/scope/RLS-context through another realm's adapter.

import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { resolveMcpIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";

export type Realm = "tsp"; // future: | "boardwalk"
export const KNOWN_REALMS: readonly Realm[] = ["tsp"] as const;

export interface RealmResolution {
  scope: AccessScope;
  actor: McpActor;
  identity: McpIdentityRow;
}

export interface RealmAdapter {
  realm: Realm;
  // Resolve the LIVE, non-privileged identity + scope for a userId taken from a genuine
  // session, via the restricted role (privilege floor + suspension + sessionVersion
  // revocation all applied here). Throws (deny) on any failure — never allow-by-default.
  // This is also where a future realm plugs a different identity source + RLS-context
  // setter (e.g. app.tenant_id instead of app.agency_ids).
  resolve(mcp: McpPrisma, userId: string, tokenSessionVersion: number | undefined): Promise<RealmResolution>;
}

export const tspRealm: RealmAdapter = {
  realm: "tsp",
  resolve: (mcp, userId, sv) => resolveMcpIdentity(mcp, userId, sv),
};

export class RealmError extends Error {}

const ADAPTERS: Readonly<Record<string, RealmAdapter>> = { tsp: tspRealm };

/** Select the adapter for a realm string; refuse unknown/unsupported realms (realm confusion). */
export function getRealmAdapter(realm: string | undefined | null): RealmAdapter {
  const a = realm ? ADAPTERS[realm] : undefined;
  if (!a) throw new RealmError(`unknown or unsupported identity realm: ${realm ?? "(none)"}`);
  return a;
}

export function isKnownRealm(realm: string | undefined | null): realm is Realm {
  return !!realm && (KNOWN_REALMS as readonly string[]).includes(realm);
}

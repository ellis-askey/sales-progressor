// lib/mcp/oauth/identity.ts
//
// I-2: per-request identity + scope resolution for an authenticated MCP caller.
// The access token carries only the userId + a sessionVersion snapshot; on EVERY
// request the live User row is re-read through the RESTRICTED role (own-row RLS,
// credentials column-hidden) and re-checked, so account suspension, role changes,
// agency-membership changes and "sign out of all devices" / team-removal
// (sessionVersion bump) are all enforced on subsequent requests. The scope is
// derived by the REAL getAccessScope, and any privileged result (all / platform /
// demo) is refused — the founder / admin / superadmin / platform floor. Everything
// here fails CLOSED: if identity or permission verification is unavailable, the
// request is denied, never allowed by default.

import { pilotRole } from "./permissions";
import type { Session } from "next-auth";
import type { UserRole } from "@prisma/client";
import { getAccessScope, type AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { McpActor } from "@/lib/mcp/audit";

export interface McpIdentityRow {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
  agencyId: string | null;
  progressionBusinessId: string | null;
  progressionBusinessRole: "owner" | "progressor" | null;
  canViewAllFiles: boolean;
  fileOwners?: string[] | null;
  deactivatedAt: Date | null;
  sessionVersion: number;
}

export class McpIdentityError extends Error {}

/** Minimal professional identity, assembled from the live restricted query. */
export function sessionForIdentity(row: McpIdentityRow): Session {
  return {
    user: {
      id: row.id,
      name: row.name ?? "",
      email: row.email,
      role: row.role,
      agencyId: row.agencyId ?? "",
      firmName: null,
      needsSignupCompletion: false,
      progressionBusinessId: row.progressionBusinessId,
      progressionBusinessRole: row.progressionBusinessRole,
      canViewAllFiles: row.canViewAllFiles,
    },
    expires: "2999-01-01T00:00:00.000Z",
  } as Session;
}

/** Derive the NON-PRIVILEGED scope for a live identity, or throw (privilege floor). */
export function scopeFromIdentity(row: McpIdentityRow): AccessScope {
  const session = sessionForIdentity(row);
  const scope = getAccessScope(session); // the REAL resolver (incl. hybrid/founder detection)
  if (scope.kind === "all" || scope.kind === "platform" || scope.kind === "demo") {
    throw new McpIdentityError("founder / admin / superadmin / platform access is not reachable via MCP");
  }
  if (!pilotRole(row.role)) throw new McpIdentityError("This role cannot connect to MCP");
  return scope;
}

/**
 * Re-resolve the caller from the token's userId + sessionVersion snapshot, via the
 * restricted role. Throws (deny) on: read failure (fail-closed), unknown user,
 * suspension, a sessionVersion change (revocation), or a now-privileged role.
 */
export async function resolveMcpIdentity(
  mcp: McpPrisma,
  userId: string,
  tokenSessionVersion: number | undefined,
): Promise<{ scope: AccessScope; actor: McpActor; identity: McpIdentityRow }> {
  let row: McpIdentityRow | null;
  try {
    row = await mcp.readIdentity(userId);
  } catch {
    throw new McpIdentityError("identity verification is unavailable (fail-closed)");
  }
  if (!row) throw new McpIdentityError("no such user");
  if (row.deactivatedAt) throw new McpIdentityError("this account has been suspended");
  // sessionVersion is the revocation signal. A missing snapshot fails closed.
  if (tokenSessionVersion === undefined || row.sessionVersion !== tokenSessionVersion) {
    throw new McpIdentityError("this authorisation has been revoked (please reconnect)");
  }
  const scope = scopeFromIdentity(row); // current role/agency → fresh scope; privilege floor
  if (row.role === "negotiator" && row.fileOwners === undefined) throw new McpIdentityError("File access unavailable");
  scope.mcpFile = { id: row.id, owners: row.role === "negotiator" ? row.fileOwners ?? null : null };
  const actor: McpActor = { userId: row.id, agency: row.agencyId || "(TSP internal)", scopeKind: scope.kind };
  return { scope, actor, identity: row };
}

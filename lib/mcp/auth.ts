// lib/mcp/auth.ts
//
// SYNTHETIC authentication for the MCP foundation (package P-D). A minimal,
// self-contained, HMAC-signed bearer credential that stands in for the real
// OAuth 2.1 access token the pilot gateway will issue (ADR-002). It is
// deliberately NOT coupled to NEXTAUTH_SECRET or any production secret — the
// synthetic server signs with MCP_SYNTHETIC_SECRET (a throwaway dev value).
//
// Properties demonstrated here, which the real token flow must also have:
//   • the server trusts NOTHING until it has cryptographically verified the
//     credential (fail-closed: missing / malformed / bad-signature → deny);
//   • identity (userId, role, agency) comes from the VERIFIED credential, never
//     from a tool argument the AI controls;
//   • the PRIVILEGE FLOOR (ADR-004): a credential can only ever carry a
//     non-privileged role. admin / superadmin / any founder-or-hybrid email is
//     refused here, and the scope layer (lib/mcp/scope.ts) asserts a non-
//     privileged scope again — defence in depth. Platform/all scope is
//     structurally unreachable via MCP.
//
// This is synthetic-only and never deployed; production MCP is disabled.

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Session } from "next-auth";
import type { UserRole } from "@prisma/client";
import { isHybridAdminEmail, isHybridSuperadminEmail } from "@/lib/security/hybrid-emails";

// The non-privileged roles a principal may carry. director / negotiator / viewer
// resolve to AGENCY scope; sales_progressor to ASSIGNED (or BUSINESS) scope. admin
// and superadmin are refused — they would resolve to all/platform, which is
// unreachable via MCP. (viewer added in I-2: a real agency role seen on live users;
// the earlier synthetic set never minted one.)
const ALLOWED_ROLES: ReadonlySet<string> = new Set([
  "director",
  "negotiator",
  "viewer",
  "sales_progressor",
]);

// Synthetic, local-only signing secret. A default is fine because nothing here
// touches real data or production; override via env if you want distinct dev
// keys. NEVER reuse a production secret.
function secret(): string {
  return process.env.MCP_SYNTHETIC_SECRET ?? "synthetic-mcp-dev-secret-do-not-use-in-prod";
}

export interface SyntheticPrincipal {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  agencyId: string; // "" for TSP internal
  progressionBusinessId: string | null;
  progressionBusinessRole: "owner" | "progressor" | null;
  canViewAllFiles: boolean;
  // Snapshot of User.sessionVersion at issue time (I-2). On every subsequent MCP
  // request the live value is re-read via the restricted role and compared; a bump
  // ("sign out of all devices" / team removal) revokes this credential.
  sessionVersion?: number;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function sign(payloadB64: string): string {
  return createHmac("sha256", secret()).update(payloadB64).digest("base64url");
}

/**
 * Mint a synthetic bearer token for a principal. Refuses to issue a token for a
 * privileged role — privilege escalation is impossible even at mint time.
 */
export function mintSyntheticToken(principal: SyntheticPrincipal): string {
  assertNonPrivileged(principal);
  const payloadB64 = b64url(Buffer.from(JSON.stringify(principal), "utf8"));
  return `${payloadB64}.${sign(payloadB64)}`;
}

export class McpAuthError extends Error {}

/**
 * Verify a synthetic token and return its principal. Fail-closed: any problem
 * (absent, malformed, bad signature, privileged role) throws — the caller must
 * treat a throw as "deny", never as "allow by default".
 */
export function verifySyntheticToken(token: string | undefined | null): SyntheticPrincipal {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    throw new McpAuthError("No MCP credential presented");
  }
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) throw new McpAuthError("Malformed MCP credential");

  // Constant-time signature comparison.
  const expected = Buffer.from(sign(payloadB64), "utf8");
  const got = Buffer.from(sig, "utf8");
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) {
    throw new McpAuthError("Invalid MCP credential signature");
  }

  let principal: SyntheticPrincipal;
  try {
    principal = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw new McpAuthError("Unreadable MCP credential payload");
  }
  assertNonPrivileged(principal);
  if (!principal.userId || typeof principal.userId !== "string") {
    throw new McpAuthError("MCP credential missing a subject");
  }
  return principal;
}

// The privilege floor. A synthetic principal may only ever be a non-privileged
// agency / progression-business role. Anything that could resolve to admin /
// superadmin / platform scope is refused outright. Exported so the OAuth token
// layer (lib/mcp/oauth) re-asserts it at issuance and verification.
export function assertNonPrivileged(principal: SyntheticPrincipal): void {
  if (!ALLOWED_ROLES.has(principal.role)) {
    throw new McpAuthError(
      `Privileged or unknown role "${principal.role}" is not reachable via MCP`,
    );
  }
  // ADR-019: privilege is ROLE/ALLOWLIST-driven, never DOMAIN-driven. The old blanket
  // `@thesalesprogressor.co.uk` ban was over-broad — the app itself treats a plain
  // director/negotiator on the TSP domain as a non-privileged agency user — and it
  // wrongly excluded legitimate non-privileged accounts (e.g. the Boardwalk pilot
  // login). We now bar exactly the hybrid admin/superadmin allowlist the real app uses
  // to escalate powers (lib/security/hybrid-emails.ts), on top of the role floor above.
  // The authoritative backstop is UNCHANGED: the per-request scope floor
  // (lib/mcp/oauth/identity.ts scopeFromIdentity + lib/mcp/scope.ts resolveScope) re-reads
  // the LIVE User row and refuses all/platform/demo — so a later promotion to
  // admin/superadmin/hybrid is caught on the next request regardless of this check.
  // Email is lowercased because the hybrid lists are stored lowercase and compared
  // verbatim. Deliberately NOT gated on isFounderEmail — that list includes the pilot
  // account and is only a surface gate, not a privilege signal.
  const email = (principal.email ?? "").toLowerCase();
  if (isHybridAdminEmail(email) || isHybridSuperadminEmail(email)) {
    throw new McpAuthError("TSP platform-operator identities are not reachable via MCP");
  }
}

/**
 * Build a NextAuth-shaped Session from a verified principal, so the REAL
 * getAccessScope (lib/security/access-scope.ts) can derive the tenant scope
 * exactly as it does for a browser session. This is the AccessContext seam from
 * doc 04 — a server-derived identity, never a fabricated browser cookie.
 */
export function sessionFromPrincipal(principal: SyntheticPrincipal): Session {
  return {
    user: {
      id: principal.userId,
      name: principal.name,
      email: principal.email,
      role: principal.role,
      agencyId: principal.agencyId,
      firmName: null,
      needsSignupCompletion: false,
      progressionBusinessId: principal.progressionBusinessId,
      progressionBusinessRole: principal.progressionBusinessRole,
      canViewAllFiles: principal.canViewAllFiles,
    },
    // Far-future expiry; synthetic sessions are process-scoped.
    expires: "2999-01-01T00:00:00.000Z",
  } as Session;
}

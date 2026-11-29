// lib/mcp/scope.ts
//
// The agency-scoping seam. The MCP server resolves a verified synthetic
// principal into an AccessScope using the REAL getAccessScope, and decides
// per-sale visibility using the REAL canReadTransaction — the exact functions
// the production app uses (lib/security/access-scope.ts). This is the point of
// the foundation: isolation is enforced by the same code as the UI, not a
// reimplementation.
//
// Plus the PRIVILEGE FLOOR (ADR-004): if identity resolution ever yields a
// privileged scope (all / platform — admin / superadmin / founder), MCP refuses.
// Combined with the auth-layer role check (lib/mcp/auth.ts), privileged scope is
// unreachable via MCP by construction.

import { getAccessScope, canReadTransaction, type AccessScope } from "@/lib/security/access-scope";
import { sessionFromPrincipal, type SyntheticPrincipal } from "@/lib/mcp/auth";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";

export class McpScopeError extends Error {}

/** Resolve a verified principal to a NON-PRIVILEGED AccessScope, or throw. */
export function resolveScope(principal: SyntheticPrincipal): AccessScope {
  const scope = getAccessScope(sessionFromPrincipal(principal));
  if (scope.kind === "all" || scope.kind === "platform") {
    // Defence in depth with the auth-layer floor. Should be unreachable because
    // a synthetic principal can never carry an admin/superadmin role.
    throw new McpScopeError("Privileged (platform/all) scope is not reachable via MCP");
  }
  return scope;
}

/** Can this scope read this specific sale? Reuses the real in-memory check. */
export function canReadSale(scope: AccessScope, sale: SyntheticSale): boolean {
  // Demo files are never exposed via MCP (belt-and-braces; all fixtures are
  // isDemo:false). canReadTransaction already hard-scopes a "demo" scope.
  if (sale.isDemo) return false;
  return canReadTransaction(scope, sale);
}

/** All sales this scope may read, from a candidate set. */
export function visibleSales(scope: AccessScope, sales: SyntheticSale[]): SyntheticSale[] {
  return sales.filter((s) => canReadSale(scope, s));
}

/**
 * Look up one sale by its reference and enforce scope. Returns null when the
 * sale does not exist OR is out of scope — the two are indistinguishable to the
 * caller, so an AI cannot probe for the existence of another agency's file.
 */
export function readableSaleByRef(
  scope: AccessScope,
  sales: SyntheticSale[],
  saleRef: string,
): SyntheticSale | null {
  const ref = saleRef.trim().toUpperCase();
  const sale = sales.find((s) => s.saleRef.toUpperCase() === ref || s.id.toUpperCase() === ref);
  if (!sale || !canReadSale(scope, sale)) return null;
  return sale;
}

// lib/mcp/audit.ts
//
// Integration audit-log foundation (ADR-011), synthetic/in-memory. Every MCP tool
// invocation appends one immutable record: who (actor + agency + scope), what tool,
// the (minimised) input, the authorisation/outcome, and a correlation id. This is
// the shape the production McpAuditLog persists; here it lives in memory + is echoed
// to stderr for the operator (never stdout — that's the stdio JSON-RPC channel).
//
// Append-only: entries are never updated or deleted (clear() is test-only).

import { randomUUID } from "node:crypto";

export interface McpActor {
  userId: string;
  agency: string; // agencyId, or "(TSP internal)"
  scopeKind: string;
  // The authenticated MCP connection (McpOAuthGrant.id) for this request, when one exists. New approvals
  // are bound to it; execution requires the executing connection to match. null on the synthetic/express
  // path (no OAuth grant), where approvals stay legacy/user-bound.
  grantId?: string | null;
}

// Read outcomes (ok/not_found/error) + write-action lifecycle outcomes. Every
// attempted, approved, denied, completed and failed action is recorded.
export type AuditOutcome =
  | "ok"
  | "not_found"
  | "error"
  | "proposed" // a preview + approval token was issued
  | "attempted" // a write was requested
  | "approved" // approval verified
  | "denied" // out of scope, or approval invalid/expired/replayed/stale
  | "completed" // write applied (or idempotent no-op)
  | "failed"; // write errored

export interface McpAuditEntry {
  at: string;
  correlationId: string;
  actorUserId: string;
  actorAgency: string;
  scopeKind: string;
  tool: string;
  input: Record<string, unknown>;
  outcome: AuditOutcome;
  resultSummary: string;
}

const entries: McpAuditEntry[] = [];

export function recordAudit(args: {
  actor: McpActor;
  tool: string;
  input: Record<string, unknown>;
  outcome: AuditOutcome;
  resultSummary: string;
}): McpAuditEntry {
  const entry: McpAuditEntry = {
    at: new Date().toISOString(),
    correlationId: randomUUID(),
    actorUserId: args.actor.userId,
    actorAgency: args.actor.agency,
    scopeKind: args.actor.scopeKind,
    tool: args.tool,
    input: args.input,
    outcome: args.outcome,
    resultSummary: args.resultSummary,
  };
  entries.push(entry);
  process.stderr.write(
    `[mcp-audit] ${entry.at} ${entry.actorUserId}/${entry.actorAgency} (${entry.scopeKind}) ${entry.tool} → ${entry.outcome} (${entry.resultSummary}) cid=${entry.correlationId}\n`,
  );
  return entry;
}

export function getAuditEntries(): readonly McpAuditEntry[] {
  return entries;
}

/** Test-only. Production audit is never cleared in-process. */
export function clearAuditEntries(): void {
  entries.length = 0;
}

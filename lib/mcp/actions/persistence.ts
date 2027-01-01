// lib/mcp/actions/persistence.ts
//
// I-4: DB-backed approvals / idempotency / integration audit — the persistent
// implementation the canonical write path (I-5) uses. Survives restarts (rows live
// in the DB), is safe under concurrency (SELECT FOR UPDATE + a UNIQUE idempotency
// key), and fails closed. Consuming an approval and applying the action happen in
// ONE transaction, so a failed apply rolls BOTH back — the approval stays usable
// and nothing is silently lost or double-run. Audit is written in its OWN
// transaction so denied/failed actions remain on record even when the action rolls
// back. The in-memory approval.ts remains the synthetic test double; this is the
// real/canonical store.

import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { accountActions, BUSINESS, WRITE } from "@/lib/mcp/oauth/permissions";
import { migrateSaleAgencyIds } from "@/lib/agency-features/migrate-sale";
import { hashPayload } from "@/lib/mcp/actions/approval";

export class PersistApprovalError extends Error {}

export interface ApprovalBinding {
  action: string;
  agencyId: string;
  saleId: string;
  payloadHash: string;
  stateVersion: string;
}

// The PENDING window: how long the human has to open the approval page and decide.
// 15 minutes is a realistic review window for a working environment (was 5m).
export const APPROVAL_PENDING_TTL_S = 15 * 60;
// The EXECUTION window: once APPROVED, how long Claude has to execute before the
// approval goes stale. Short — execution is the very next MCP call — but distinct from
// the pending window so a just-approved action isn't rejected for the pending clock.
export const APPROVAL_EXECUTION_TTL_S = 5 * 60;

/** Propose an approval (status 'proposed'); returns a reference, not a credential.
 *  `display` is the immutable rendering of the bound action, shown on the approval page. */
export async function createPersistentApproval(
  mcp: McpPrisma,
  actorUserId: string,
  binding: ApprovalBinding,
  display?: unknown,
  ttlS: number = APPROVAL_PENDING_TTL_S,
  grantId?: string | null,
): Promise<{ ref: string; expiresInS: number }> {
  const ref = randomUUID();
  const displayJson = display === undefined ? null : JSON.stringify(display);
  await mcp.withActor(actorUserId, async (tx) => {
    // grant_id binds the approval to the originating connection. NULL only on the synthetic/express path
    // (no OAuth grant); the in-app path always supplies one, so production approvals are connection-bound.
    await tx.$executeRaw`
      INSERT INTO "McpApproval" (id, action, actor_user_id, agency_id, sale_id, payload_hash, state_version, status, grant_id, display, expires_at)
      VALUES (${ref}, ${binding.action}, ${actorUserId}, ${binding.agencyId}, ${binding.saleId}, ${binding.payloadHash}, ${binding.stateVersion}, 'proposed', ${grantId ?? null}, ${displayJson}::jsonb, now() + ${`${ttlS} seconds`}::interval)`;
  });
  return { ref, expiresInS: ttlS };
}

/**
 * HUMAN confirmation — proposed → approved. Runs via `exec` (the authenticated
 * confirm path, a NON-tsp_mcp connection); the tsp_mcp role is blocked from this
 * transition by a DB trigger, so Claude cannot approve its own action. Only the
 * bound user, only from 'proposed', only before expiry.
 */
export async function activatePersistentApproval(
  exec: (sql: string, params: unknown[]) => Promise<Array<Record<string, unknown>>>,
  ref: string,
  confirmingUserId: string,
): Promise<boolean> {
  const rows = await exec(
    `UPDATE "McpApproval" SET status='approved', confirmed_at=now(), confirmed_by_user_id=$2
     WHERE id=$1 AND actor_user_id=$2 AND status='proposed' AND expires_at > now() RETURNING id`,
    [ref, confirmingUserId],
  );
  return rows.length > 0;
}

/**
 * HUMAN rejection — proposed → rejected. Same authenticated, non-tsp_mcp path + the same
 * bound-user + proposed-only guard as approval. A rejected approval can never execute.
 */
export async function rejectPersistentApproval(
  exec: (sql: string, params: unknown[]) => Promise<Array<Record<string, unknown>>>,
  ref: string,
  confirmingUserId: string,
): Promise<boolean> {
  const rows = await exec(
    `UPDATE "McpApproval" SET status='rejected', rejected_at=now(), confirmed_by_user_id=$2
     WHERE id=$1 AND actor_user_id=$2 AND status='proposed' RETURNING id`,
    [ref, confirmingUserId],
  );
  return rows.length > 0;
}

interface ApprovalAccess {
  scope: AccessScope;
  permissions?: string[];
  grantId?: string | null;
}

// Application-facing reads must prove both the originating connection and
// continuing access to the file. Apply the filter before the discovery limit.
// New-sale approvals are issued before the property exists.
function approvalAccess(access?: ApprovalAccess) {
  if (!access) return Prisma.empty;
  const { scope, grantId, permissions = [] } = access;
  const permitted = grantId && permissions.includes(WRITE)
    ? Object.keys(accountActions).filter(action => permissions.includes(accountActions[action])) : [];
  const eligibleImports = scope.kind === "agency" && grantId && permissions.includes(WRITE)
    ? scope.agencyIds.filter(id => migrateSaleAgencyIds().has(id)) : [];
  const clientImports = scope.kind === "business" && grantId && permissions.includes(WRITE) && permissions.includes(BUSINESS)
    ? [scope.businessId] : [];
  const creation = scope.kind === "agency"
    ? Prisma.sql`agency_id = ANY(${scope.agencyIds}::text[])`
    : Prisma.sql`${scope.kind === "business"}`;
  return Prisma.sql` AND grant_id IS NOT DISTINCT FROM ${grantId ?? null}::text
    AND ((action = ANY(${permitted}::text[]) AND sale_id = 'account:' || action)
      OR (action = 'create_sale' AND sale_id LIKE 'create:%' AND ${creation})
      OR (action = 'import_existing_sale' AND sale_id LIKE 'import:%' AND agency_id = ANY(${eligibleImports}::text[]))
      OR (action = 'import_existing_sale' AND sale_id LIKE 'client-import:%' AND agency_id = ANY(${clientImports}::text[]))
      OR EXISTS (SELECT 1 FROM "PropertyTransaction" file WHERE file.id = "McpApproval".sale_id))`;
}

function approvalRead<T>(mcp: McpPrisma, uid: string, access: ApprovalAccess | undefined,
  fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  return access ? mcp.withScopeAndActor(access.scope, uid, fn) : mcp.withActor(uid, fn);
}

export type ApprovalLifecycle = "pending" | "approved" | "rejected" | "expired" | "executed" | "unknown";

/**
 * Read-only status, for the MCP check_approval_status tool — reports the lifecycle
 * WITHOUT attempting execution or mutating anything. Derives 'expired' from the pending
 * window (proposed past expires_at) and the execution window (approved but past
 * confirmed_at + execution TTL). Read through the restricted role on the caller's OWN
 * approval (RLS), so Claude can only ever see its own.
 */
export async function readPersistentApprovalStatus(mcp: McpPrisma, actorUserId: string, ref: string, access?: ApprovalAccess): Promise<{ status: ApprovalLifecycle; action?: string; saleId?: string }> {
  return approvalRead(mcp, actorUserId, access, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ status: string; action: string; sale_id: string; expires_at: Date; confirmed_at: Date | null }>>`
      SELECT status, action, sale_id, expires_at, confirmed_at FROM "McpApproval" WHERE id = ${ref} ${approvalAccess(access)}`;
    const a = rows[0];
    if (!a) return { status: "unknown" };
    const now = Date.now();
    let status: ApprovalLifecycle = a.status as ApprovalLifecycle;
    if (a.status === "proposed") status = new Date(a.expires_at).getTime() < now ? "expired" : "pending";
    else if (a.status === "approved" && a.confirmed_at && new Date(a.confirmed_at).getTime() + APPROVAL_EXECUTION_TTL_S * 1000 < now) status = "expired";
    return { status, action: a.action, saleId: a.sale_id };
  });
}

// Scoped approval discovery (Phase 0 R2): list the caller's OWN still-actionable approvals, so a NEW
// conversation can find an approval link the user approved in a PRIOR one (rather than losing the ref).
// Read through the restricted role on the actor's own rows (RLS), newest first. Only live states
// (pending / approved-and-still-executable) are returned; executed / rejected / expired are omitted.
// Discovery carries enough for a FRESH conversation to understand WHAT it is (heading + property +
// a short consequence line, from the immutable display), WHEN it lapses (the pending-approval expiry
// AND, once approved, the distinct post-approval execution deadline), so the model never has to guess
// the milestone/action (obs: Batch 5). The recoverable link is added by the tool layer (it holds baseUrl).
export interface PendingApproval {
  ref: string; action: string; saleId: string; status: "pending" | "approved";
  heading: string | null; propertyAddress: string | null; summary: string | null;
  createdAt: string; approvalExpiresAt: string; executionDeadline: string | null;
}
export async function listPendingApprovals(mcp: McpPrisma, actorUserId: string, limit = 25, access?: ApprovalAccess): Promise<PendingApproval[]> {
  return approvalRead(mcp, actorUserId, access, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string; action: string; sale_id: string; status: string; display: { heading?: string; propertyAddress?: string; body?: string } | null; created_at: Date; expires_at: Date; confirmed_at: Date | null }>>`
      SELECT id, action, sale_id, status, display, created_at, expires_at, confirmed_at
      FROM "McpApproval" WHERE actor_user_id = ${actorUserId} AND status IN ('proposed','approved')
      ${approvalAccess(access)} ORDER BY created_at DESC LIMIT ${limit}`;
    const now = Date.now();
    const out: PendingApproval[] = [];
    for (const r of rows) {
      const d = r.display ?? {};
      // The display body is the full consequence prose; keep a short first line for the list.
      const summary = d.body ? d.body.split("\n").find((l) => l.trim())?.slice(0, 160) ?? null : null;
      const base = { ref: r.id, action: r.action, saleId: r.sale_id, heading: d.heading ?? null, propertyAddress: d.propertyAddress ?? null, summary, createdAt: r.created_at.toISOString(), approvalExpiresAt: r.expires_at.toISOString() };
      if (r.status === "proposed") {
        if (new Date(r.expires_at).getTime() < now) continue;
        out.push({ ...base, status: "pending", executionDeadline: null });
      } else if (r.status === "approved") {
        const execDeadline = r.confirmed_at ? new Date(new Date(r.confirmed_at).getTime() + APPROVAL_EXECUTION_TTL_S * 1000) : null;
        if (execDeadline && execDeadline.getTime() < now) continue;
        out.push({ ...base, status: "approved", executionDeadline: execDeadline ? execDeadline.toISOString() : null });
      }
    }
    return out;
  });
}

export type ApprovalRow = {
  id: string; action: string; agency_id: string; sale_id: string; payload_hash: string;
  state_version: string; status: string; expires_at: Date; confirmed_at: Date | null; grant_id: string | null;
};
// A connection-bound approval (grant_id set) can only be executed from that same connection. Refused from a
// different / revoked connection (a reconnection is a new grant) — the approval must be re-requested.
function checkGrant(a: ApprovalRow, executingGrantId: string | null | undefined): void {
  if (a.grant_id && a.grant_id !== (executingGrantId ?? null)) {
    throw new PersistApprovalError("this approval belongs to a different MCP connection (it was revoked or superseded); reconnect and request a fresh approval");
  }
}

/**
 * Consume a human-approved approval and run `applyFn` in the SAME transaction.
 * Atomic + one-time + concurrency-safe. Throws (deny) on anything unexpected; on a
 * throw the whole transaction rolls back, so the approval returns to 'approved' and
 * the idempotency key is not committed — retryable, never lost, never doubled.
 */
export async function consumeAndExecute<T>(
  mcp: McpPrisma,
  scope: import("@/lib/security/access-scope").AccessScope,
  actorUserId: string,
  args: { ref: string; expected: ApprovalBinding; idempotencyKey: string; executingGrantId?: string | null },
  applyFn: (tx: Prisma.TransactionClient) => Promise<{ result: T; summary: string }>,
): Promise<T> {
  // withScopeAndActor so the approval/idempotency tables (keyed on the user) AND the
  // canonical child tables the apply writes (keyed on the data scope) are all under
  // the restricted role in ONE transaction — approval consume + writes are atomic.
  return mcp.withScopeAndActor(scope, actorUserId, async (tx) => {
    const rows = await tx.$queryRaw<ApprovalRow[]>`SELECT id, action, agency_id, sale_id, payload_hash, state_version, status, expires_at, confirmed_at, grant_id FROM "McpApproval" WHERE id = ${args.ref} FOR UPDATE`;
    const a = rows[0];
    if (!a) throw new PersistApprovalError("unknown approval");
    if (a.status === "executed") throw new PersistApprovalError("approval already used (replay)");
    if (a.status === "rejected") throw new PersistApprovalError("the user rejected this action");
    if (a.status === "proposed") throw new PersistApprovalError("awaiting independent user confirmation — a human has not approved this action");
    if (a.status !== "approved") throw new PersistApprovalError(`approval is ${a.status}`);
    // The APPROVED action must execute within the (short) execution window measured from
    // confirmation — NOT the pending window — so a just-approved action is never rejected
    // for the pending clock, and a stale approved one can't be executed much later.
    if (!a.confirmed_at || new Date(a.confirmed_at).getTime() + APPROVAL_EXECUTION_TTL_S * 1000 < Date.now()) {
      throw new PersistApprovalError("approval expired — the approved action was not executed in time; please re-propose");
    }
    if (a.action !== args.expected.action) throw new PersistApprovalError("approval is for a different action");
    if (a.agency_id !== args.expected.agencyId) throw new PersistApprovalError("approval is for a different agency");
    if (a.sale_id !== args.expected.saleId) throw new PersistApprovalError("approval is for a different property");
    if (a.payload_hash !== args.expected.payloadHash) throw new PersistApprovalError("approval payload mismatch — the action changed since it was previewed");
    if (a.state_version !== args.expected.stateVersion) throw new PersistApprovalError("approval is stale — the sale's authority state changed since it was previewed (another confirmation, reversal or edit landed in between). Run a fresh preview and approve that one.");
    checkGrant(a, args.executingGrantId); // connection-bound: only the originating (non-revoked) connection may execute

    // Idempotency: the UNIQUE key makes a concurrent/duplicate execute conflict here
    // (23505) and roll the whole transaction back — no second apply.
    try {
      await tx.$executeRaw`INSERT INTO "McpIdempotencyKey" (id, key, actor_user_id, agency_id) VALUES (${randomUUID()}, ${args.idempotencyKey}, ${actorUserId}, ${args.expected.agencyId})`;
    } catch (err) {
      if ((err as { code?: string }).code === "P2010" || /duplicate key|unique/i.test((err as Error).message)) {
        throw new PersistApprovalError("duplicate request — this action was already executed");
      }
      throw err;
    }

    await tx.$executeRaw`UPDATE "McpApproval" SET status='executed', executed_at=now() WHERE id = ${args.ref}`;
    const { result } = await applyFn(tx); // same transaction — rolls back with everything on failure
    return result;
  });
}

/**
 * App-client variant of consumeAndExecute for the CHAIN controlled-reapplication path, whose canonical
 * apply (ChainNodeStepMark / ChainLinkEntry / EvidencePositionDecision chain-target) is NOT granted to the
 * restricted role and therefore runs on the privileged app client. Same guarantees — one-time, bound,
 * stale/replay-safe, atomic (the approval consume + the apply co-commit in the SAME app transaction `tx`).
 * The app client is BYPASSRLS, so no GUCs; the authorisation is the app-layer gate the caller already ran
 * (canEditNodeIntel + sideKey) PLUS the exact approval binding re-checked here. On an already-executed
 * approval it returns { replay:true } (a graceful no-op) rather than throwing, so a replay persists nothing.
 */
export async function consumeApprovalOnTx<T>(
  tx: Prisma.TransactionClient,
  args: { ref: string; expected: ApprovalBinding; idempotencyKey: string; actorUserId: string; executingGrantId?: string | null },
  applyFn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<{ ok: true; result: T } | { replay: true }> {
  // Bridges also run on the application role, where own-row RLS is not a fallback.
  const rows = await tx.$queryRaw<ApprovalRow[]>`SELECT id, action, agency_id, sale_id, payload_hash, state_version, status, expires_at, confirmed_at, grant_id FROM "McpApproval" WHERE id = ${args.ref} AND actor_user_id = ${args.actorUserId} FOR UPDATE`;
  const a = rows[0];
  if (!a) throw new PersistApprovalError("unknown approval");
  if (a.status === "executed") return { replay: true }; // graceful no-op: already resolved
  if (a.status === "rejected") throw new PersistApprovalError("the user rejected this action");
  if (a.status === "proposed") throw new PersistApprovalError("awaiting independent user confirmation — a human has not approved this resolution");
  if (a.status !== "approved") throw new PersistApprovalError(`approval is ${a.status}`);
  if (!a.confirmed_at || new Date(a.confirmed_at).getTime() + APPROVAL_EXECUTION_TTL_S * 1000 < Date.now()) {
    throw new PersistApprovalError("approval expired — the approved resolution was not executed in time; please re-propose");
  }
  if (a.action !== args.expected.action) throw new PersistApprovalError("approval is for a different action");
  if (a.agency_id !== args.expected.agencyId) throw new PersistApprovalError("approval is for a different agency");
  if (a.sale_id !== args.expected.saleId) throw new PersistApprovalError("approval is for a different property");
  if (a.payload_hash !== args.expected.payloadHash) throw new PersistApprovalError("approval payload mismatch — the resolution changed since it was previewed");
  if (a.state_version !== args.expected.stateVersion) throw new PersistApprovalError("approval is stale — the position changed since it was previewed (a later decision landed in between). Run a fresh preview and approve that one.");
  checkGrant(a, args.executingGrantId); // connection-bound: only the originating (non-revoked) connection may execute
  try {
    await tx.$executeRaw`INSERT INTO "McpIdempotencyKey" (id, key, actor_user_id, agency_id) VALUES (${randomUUID()}, ${args.idempotencyKey}, ${args.actorUserId}, ${args.expected.agencyId})`;
  } catch (err) {
    if ((err as { code?: string }).code === "P2010" || /duplicate key|unique/i.test((err as Error).message)) return { replay: true };
    throw err;
  }
  await tx.$executeRaw`UPDATE "McpApproval" SET status='executed', executed_at=now() WHERE id = ${args.ref}`;
  const result = await applyFn(tx);
  return { ok: true, result };
}

/**
 * Low-risk write path (notes / calls / tasks / reminders): no human approval, but
 * persistent idempotency + a restricted-role transaction. If an idempotency key is
 * given, it is inserted in the SAME transaction as the write, so a duplicate request
 * conflicts (→ no second record) and a failed write rolls the key back (retryable).
 * Returns { duplicate:true } when the key was already used.
 */
export async function executeIdempotentWrite<T>(
  mcp: McpPrisma,
  scope: import("@/lib/security/access-scope").AccessScope,
  actorUserId: string,
  args: { idempotencyKey?: string; agencyId: string },
  applyFn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<{ duplicate: boolean; result: T | null }> {
  return mcp.withScopeAndActor(scope, actorUserId, async (tx) => {
    if (args.idempotencyKey) {
      try {
        await tx.$executeRaw`INSERT INTO "McpIdempotencyKey" (id, key, actor_user_id, agency_id) VALUES (${randomUUID()}, ${args.idempotencyKey}, ${actorUserId}, ${args.agencyId})`;
      } catch (err) {
        if ((err as { code?: string }).code === "P2010" || /duplicate key|unique/i.test((err as Error).message)) {
          return { duplicate: true, result: null };
        }
        throw err;
      }
    }
    const result = await applyFn(tx);
    return { duplicate: false, result };
  });
}

export interface AuditEntry {
  correlationId: string;
  actorUserId: string;
  agencyId: string;
  tool: string;
  action?: string | null;
  saleId?: string | null;
  outcome: string;
  resultSummary?: string | null;
  before?: unknown;
  after?: unknown;
}

/**
 * Append one integration-audit row in its OWN transaction, so a denied/failed action
 * whose apply transaction rolled back still leaves an audit trail. INSERT-only —
 * the MCP role cannot read, change or delete it. Store minimal values only (no
 * credentials/tokens/full email bodies).
 */
// Diagnostic audit text is coerced to ASCII + bounded: it may hold a library error
// message (e.g. Prisma's formatted output uses non-Latin glyphs), and the audit is a
// structured record, not a verbatim log. (The prod DB is UTF-8; this keeps the
// dev WIN1252 cluster happy and avoids ever storing stray control/glyph bytes.)
function auditSafe(s: string | null | undefined): string | null {
  if (s == null) return null;
  return s.replace(/[^\x20-\x7E]/g, " ").slice(0, 500);
}

export async function recordPersistentAudit(mcp: McpPrisma, entry: AuditEntry): Promise<void> {
  const before = entry.before === undefined ? null : auditSafe(JSON.stringify(entry.before));
  const after = entry.after === undefined ? null : auditSafe(JSON.stringify(entry.after));
  const summary = auditSafe(entry.resultSummary);
  await mcp.withActor(entry.actorUserId, async (tx) => {
    await tx.$executeRaw`
      INSERT INTO "McpIntegrationAudit" (id, correlation_id, actor_user_id, agency_id, tool, action, sale_id, outcome, result_summary, before_value, after_value)
      VALUES (${randomUUID()}, ${entry.correlationId}, ${entry.actorUserId}, ${entry.agencyId}, ${entry.tool}, ${entry.action ?? null}, ${entry.saleId ?? null}, ${entry.outcome}, ${summary}, ${before}::jsonb, ${after}::jsonb)`;
  });
}

export { hashPayload };

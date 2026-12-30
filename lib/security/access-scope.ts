// lib/security/access-scope.ts
// Package D: access scope helper for the outsourced workflow fix.
//
// Replaces the broken pattern where every ownership check used
// `agencyId: session.user.agencyId`, which is "" for internal staff and
// matches no rows in the database.
//
// Usage:
//   const scope = getAccessScope(session);
//   const where = scopeTransactionWhere(scope);         // for listTransactions
//   const where = scopeOwnershipWhere(scope, txId);     // for single-tx guards

import type { Session } from "next-auth";
import type { Prisma } from "@prisma/client";
import { hasAdminPowers, hasSuperAdminPowers } from "@/lib/agent-session";

// ─── Types ───────────────────────────────────────────────────────────────────

// MCP access is recomputed from the authenticated identity for each request.
// A null owner ceiling is unrestricted within the agency. [] is own or assigned.
type FileBoundary = { mcpFile?: { id: string; owners: string[] | null } };
export type AccessScope = FileBoundary & (
  | { kind: "agency";   agencyIds: string[] }  // director, negotiator, viewer
  | { kind: "business"; businessId: string }    // external progression-business member — own business's book
  | { kind: "assigned"; userId: string; businessId?: string } // own assigned files within the applicable book
  | { kind: "all"; userId?: string }            // admin — TSP's book, no external business
  | { kind: "platform"; userId?: string }       // superadmin (founder) — EVERY file (single-file reach)
  | { kind: "demo"; transactionIds: string[] }); // agent-demo sandbox — ONLY its own files, nothing else
// userId on all/platform identifies the internal user, so their everyday LISTS can
// be limited to files they actually work (outsourced-to-TSP, or assigned to them).
// Optional: internal see-all lookups construct { kind:"all" } without it (broad).

// A TSP-only transaction filter. TSP's own files have progressionBusinessId null
// (schema: null = TSP, no backfill) or, defensively, the seeded TSP business row
// (isTsp). An EXTERNAL progression business's files (a non-TSP progressionBusiness)
// must NEVER appear on TSP's own dashboard / lists / file access — two separate
// businesses, no contamination. TSP sees an external business's data only in the
// (separate, commandDb-backed) Command Centre, which does not use these helpers.
// Applied to the admin/superadmin "all" scope below.
// AND-wrapped so it is safe to SPREAD into a where that already has its own
// top-level `OR` (e.g. round-scoping) — a second top-level `OR` would overwrite
// the first, but an `AND` entry composes. Spread as `{ ...where, ...TSP_ONLY_TX_WHERE }`
// or nest as `transaction: TSP_ONLY_TX_WHERE`.
export const TSP_ONLY_TX_WHERE: Prisma.PropertyTransactionWhereInput = {
  AND: [{ OR: [{ progressionBusinessId: null }, { progressionBusiness: { isTsp: true } }] }],
};

// Excludes TSP's OWN outsourced book (serviceType "outsourced" with no progression
// business = a sale our team runs) while KEEPING self-managed agency files and
// external progression-business files. Command Centre signal detectors spread this
// so our outsourced book — which has its own home at /command/tsp-outsourced —
// doesn't bleed into the main CC feeds. Nest as
// `transaction: { ...filter, ...EXCLUDE_TSP_OUTSOURCED_TX_WHERE }` (safe where the
// filter has no own top-level NOT).
export const EXCLUDE_TSP_OUTSOURCED_TX_WHERE: Prisma.PropertyTransactionWhereInput = {
  NOT: { serviceType: "outsourced", progressionBusinessId: null },
};

// ─── Derive scope from session ────────────────────────────────────────────────

export function getAccessScope(session: Session): AccessScope {
  const { role, agencyId, id, progressionBusinessId, progressionBusinessRole, canViewAllFiles, demoSandboxTransactionIds } = session.user;

  // Agent-demo sandbox session (public, no-login visitor exploring the demo).
  // Checked FIRST and returned immediately so a demo guest can NEVER escalate to
  // any other scope, whatever else its session fields hold — it is hard-limited
  // to its own sandbox's transaction ids and can see or touch nothing else.
  // See docs/active/agent-demo/SPEC.md.
  if (demoSandboxTransactionIds && demoSandboxTransactionIds.length > 0) {
    return { kind: "demo", transactionIds: demoSandboxTransactionIds };
  }

  // Founder god scope. A superadmin (or the hybrid-superadmin email) is the
  // platform operator — they see EVERY file, including external progression
  // businesses' books that are walled off from TSP's own "all" scope below.
  // Checked FIRST so it always wins. Read access here; write-side ghosting +
  // the private god-log live in the actions (see lib/security/god-mode.ts).
  if (hasSuperAdminPowers(session)) {
    return { kind: "platform", userId: id };
  }

  // hasAdminPowers covers admin, superadmin, and the hybrid sales_progressor
  // exception (ellis). Hybrid users get full-platform visibility while keeping
  // role = "sales_progressor" so the SP daily UX (hub assigned lane, isProgressor
  // checks) stays intact. This is checked FIRST so the platform operator always
  // wins regardless of any progression-business membership.
  if (hasAdminPowers(session)) {
    return { kind: "all", userId: id };
  }

  // External progression-business member: bounded to the book of transactions
  // tagged to their business (PropertyTransaction.progressionBusinessId). The
  // access boundary is the TRANSACTION, never the business↔agency client link.
  // TSP internal progressors keep progressionBusinessId = null (they resolve to
  // TSP implicitly and fall through to the "assigned" scope below), so a
  // non-null id here means a genuine external business. Never assign the TSP
  // business id to a user — TSP members must stay null (see
  // docs/active/progression-businesses/00-spec.md).
  if (role === "sales_progressor" && progressionBusinessId) {
    // See-all (the whole business book) for the OWNER, or a team member the owner
    // has granted it. Otherwise see-own: only the files assigned to them. Fail-
    // closed — anything other than owner/explicit-true resolves to see-own.
    const seeAll = progressionBusinessRole === "owner" || canViewAllFiles === true;
    return seeAll
      ? { kind: "business", businessId: progressionBusinessId }
      : { kind: "assigned", userId: id, businessId: progressionBusinessId };
  }

  if (role === "sales_progressor") {
    return { kind: "assigned", userId: id };
  }

  // director, negotiator, viewer — scoped to their single agency
  return { kind: "agency", agencyIds: [agencyId] };
}

// Scope for MAILBOX AUTO-FILING (connected-inbox email capture), which is a
// different question from read-visibility. getAccessScope answers "which files
// may this user SEE"; this answers "onto which files may this user's personal
// inbox be filed". They must NOT be the same for a founder/admin: a hybrid
// superadmin can SEE every agency's files, but their own inbox must only ever
// land on files they themselves work — otherwise unrelated personal/dev mail
// (and spam) auto-files onto other agencies' customer files (the 2026-11 Oakhill
// incident: ellis's Vercel/Sentry inbox landed on a Boardwalk sale because the
// sync matched his inbox against the WHOLE platform). So "all"/"platform" is
// downgraded to the owner's OWN assigned files; every other scope (an agency
// director filing their agency's mail, an external business its own book) is
// already correctly bounded and passes through unchanged.
export type MailboxFilingScope = AccessScope | { kind: "mailbox_assigned"; userId: string };

export function mailboxFilingTransactionWhere(scope: MailboxFilingScope): Prisma.PropertyTransactionWhereInput {
  return scope.kind === "mailbox_assigned"
    ? { assignedUserId: scope.userId, isDemo: false }
    : scopeTransactionWhere(scope);
}

export function getMailboxFilingScope(session: Session): MailboxFilingScope {
  const scope = getAccessScope(session);
  if (scope.kind === "all" || scope.kind === "platform") {
    return { kind: "mailbox_assigned", userId: session.user.id };
  }
  return scope;
}

// ─── Query helpers ────────────────────────────────────────────────────────────

/**
 * Prisma where clause for listing transactions (no specific tx id).
 * Used by listTransactions() and count queries on /dashboard.
 *
 * "all"      → no filter (admin sees everything)
 * "assigned" → assignedUserId = own id (sales_progressor sees their files)
 * "agency"   → agencyId in own agency list (agent sees their agency)
 */
export function assignedTransactionWhere(
  scope: { userId: string; businessId?: string },
): Prisma.PropertyTransactionWhereInput {
  return {
    assignedUserId: scope.userId,
    isDemo: false,
    ...(scope.businessId ? { progressionBusinessId: scope.businessId } : TSP_ONLY_TX_WHERE),
  };
}

// Plain app sessions retain their existing controls. Connector bridges that
// execute on the app connection must apply the same live-file limit as RLS.
function liveFileWhere(scope: AccessScope): Prisma.PropertyTransactionWhereInput {
  const actor = scope.mcpFile;
  if (!actor) return {};
  const conditions: Prisma.PropertyTransactionWhereInput[] = [{ status: { not: "draft" }, isDemo: false }];
  if (scope.kind === "agency" && actor.owners !== null) {
    conditions.push({ OR: [
      { agentUserId: actor.id }, { assignedUserId: actor.id },
      ...(actor.owners.length ? [{ agentUserId: { in: actor.owners } }] : []),
    ] });
  }
  return { AND: conditions };
}

export function scopeTransactionWhere(
  scope: AccessScope
): Prisma.PropertyTransactionWhereInput {
  // Internal staff (founder / admin / superadmin = "all", internal progressor =
  // "assigned") must NEVER see demo files. Any agency can spin up a demo sale to
  // explore the product, and that data must not pollute our cross-platform lists,
  // partner directories, or analytics. Agency users keep seeing their OWN demo
  // (they created it to look through), so the "agency" branch stays unfiltered.
  // Internal staff everyday LISTS (admin "all" / founder "platform"): TSP's book
  // only (never an external business's), AND limited to files they actually work
  // — outsourced-to-TSP, or assigned to them. Self-managed AGENCY sales also carry
  // progressionBusinessId null, so without this they'd flood internal search / hub
  // / lists with other agencies' own sales (the 2026-11 "why is Oakhill in my
  // search" report). Full-platform reach stays SINGLE-FILE via scopeOwnershipWhere
  // (opening a specific file from the Command Centre). When the scope carries no
  // userId — internal see-all lookups / tests construct { kind:"all" } directly —
  // the narrowing is skipped; those are deliberate broad reads.
  // Agent-demo sandbox: ONLY this sandbox's demo files. isDemo:true is a second
  // belt alongside the id allow-list so nothing real can ever match.
  if (scope.kind === "demo") return { id: { in: scope.transactionIds }, isDemo: true };
  if (scope.kind === "all" || scope.kind === "platform") {
    if (!scope.userId) return { isDemo: false, ...TSP_ONLY_TX_WHERE };
    return {
      isDemo: false,
      AND: [
        { OR: [{ progressionBusinessId: null }, { progressionBusiness: { isTsp: true } }] },
        { OR: [{ serviceType: "outsourced" }, { assignedUserId: scope.userId }] },
      ],
    };
  }
  if (scope.mcpFile) {
    const { mcpFile: _actor, ...plain } = scope;
    return { AND: [scopeTransactionWhere(plain), liveFileWhere(scope)] };
  }
  if (scope.kind === "assigned") return assignedTransactionWhere(scope);
  // External progression business — its own book only, keyed on the transaction
  // tag. Demo files are excluded like the other non-agency scopes.
  if (scope.kind === "business") return { progressionBusinessId: scope.businessId, isDemo: false };
  return { agencyId: { in: scope.agencyIds } };
}

/**
 * Prisma where clause for a single-transaction ownership guard.
 * Use in findFirst() before any read or mutation on a specific transaction.
 *
 * "all"      → { id } — no agencyId restriction
 * "assigned" → { id, assignedUserId } — must be assigned to self
 * "agency"   → { id, agencyId } — same as current inline pattern
 */
export function scopeOwnershipWhere(
  scope: AccessScope,
  transactionId: string
): Prisma.PropertyTransactionWhereInput {
  // Agent-demo sandbox: the id must be BOTH the requested one AND inside this
  // sandbox's set. A demo visitor passing another sandbox's (or a real) id gets
  // a where that matches no row.
  if (scope.kind === "demo") return { AND: [{ id: transactionId }, { id: { in: scope.transactionIds } }], isDemo: true };
  if (scope.kind === "all")      return { id: transactionId, ...TSP_ONLY_TX_WHERE };
  // Founder: open ANY file, no business wall.
  if (scope.kind === "platform") return { id: transactionId };
  if (scope.mcpFile) return { id: transactionId, ...scopeTransactionWhere(scope) };
  if (scope.kind === "assigned") return { id: transactionId, ...assignedTransactionWhere(scope) };
  if (scope.kind === "business") return { id: transactionId, progressionBusinessId: scope.businessId };
  // agency — agencyIds always has exactly one entry for a non-internal user
  return { id: transactionId, agencyId: scope.agencyIds[0] };
}

/**
 * Prisma where clause for a ChaseTask, verifying the related transaction is in scope.
 * Use in findFirst() before mutating a chase task in a server action.
 */
export function scopeChaseTaskWhere(
  scope: AccessScope,
  taskId: string
): Prisma.ChaseTaskWhereInput {
  if (scope.kind === "demo")     return { id: taskId, transaction: { id: { in: scope.transactionIds }, isDemo: true } };
  if (scope.kind === "all")      return { id: taskId, transaction: TSP_ONLY_TX_WHERE };
  if (scope.kind === "platform") return { id: taskId };
  if (scope.mcpFile) return { id: taskId, transaction: scopeTransactionWhere(scope) };
  if (scope.kind === "assigned") return { id: taskId, transaction: assignedTransactionWhere(scope) };
  if (scope.kind === "business") return { id: taskId, transaction: { progressionBusinessId: scope.businessId } };
  return { id: taskId, transaction: { agencyId: scope.agencyIds[0] } };
}

/**
 * Prisma where clause for a ReminderLog, verifying the related transaction is in scope.
 */
export function scopeReminderLogWhere(
  scope: AccessScope,
  logId: string
): Prisma.ReminderLogWhereInput {
  if (scope.kind === "demo")     return { id: logId, transaction: { id: { in: scope.transactionIds }, isDemo: true } };
  if (scope.kind === "all")      return { id: logId, transaction: TSP_ONLY_TX_WHERE };
  if (scope.kind === "platform") return { id: logId };
  if (scope.mcpFile) return { id: logId, transaction: scopeTransactionWhere(scope) };
  if (scope.kind === "assigned") return { id: logId, transaction: assignedTransactionWhere(scope) };
  if (scope.kind === "business") return { id: logId, transaction: { progressionBusinessId: scope.businessId } };
  return { id: logId, transaction: { agencyId: scope.agencyIds[0] } };
}

/**
 * Boolean check — does this scope allow reading this transaction?
 * Use for in-memory checks where the transaction is already loaded.
 */
export function canReadTransaction(
  scope: AccessScope,
  tx: {
    // Required for the "demo" branch. Callers that may pass a demo scope MUST
    // select id; when absent it reads as undefined and fails closed.
    id?: string;
    agencyId: string;
    assignedUserId: string | null;
    // Required for the "business" branch. Callers that may pass a business scope
    // MUST select this; when absent it reads as undefined and fails closed.
    progressionBusinessId?: string | null;
    progressionBusiness?: { isTsp: boolean } | null;
    isDemo?: boolean;
    status?: string;
    agentUserId?: string | null;
  }
): boolean {
  if (scope.mcpFile) {
    const { id, owners } = scope.mcpFile;
    if (tx.isDemo !== false || !tx.status || tx.status === "draft") return false;
    if (scope.kind === "agency" && owners !== null && tx.agentUserId !== id && tx.assignedUserId !== id &&
        (!tx.agentUserId || !owners.includes(tx.agentUserId))) return false;
  }
  // Agent-demo sandbox: readable ONLY if this exact tx is one of the sandbox's
  // files. Fails closed when id was not selected.
  if (scope.kind === "demo") return tx.id !== undefined && scope.transactionIds.includes(tx.id);
  // "all" (TSP admin) sees TSP's own files only, never an external business's.
  // Strict === null so a NOT-SELECTED field (undefined) fails closed rather than
  // reading as null and matching. Every caller passing an "all" scope MUST select
  // progressionBusinessId; if it's absent this denies rather than leaks.
  if (scope.kind === "all")      return tx.progressionBusinessId === null;
  if (scope.kind === "platform") return true; // founder reads every file
  if (scope.kind === "assigned") {
    if (tx.isDemo !== false || tx.assignedUserId !== scope.userId) return false;
    return scope.businessId
      ? tx.progressionBusinessId === scope.businessId
      : tx.progressionBusinessId === null || tx.progressionBusiness?.isTsp === true;
  }
  if (scope.kind === "business") return tx.progressionBusinessId === scope.businessId;
  return scope.agencyIds.includes(tx.agencyId);
}

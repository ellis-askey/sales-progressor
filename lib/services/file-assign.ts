// lib/services/file-assign.ts
//
// Phase 3 Batch 3D — file OWNERSHIP + PROGRESSOR assignment, extracted VERBATIM from the server
// actions (app/actions/transactions.ts reassignAgentAction / assignUserAction) so both the UI action
// (session → actor) and the MCP assign_file tool (authenticated MCP actor → actor) run ONE
// implementation. No business logic is duplicated and no behaviour changes: each function is the
// action body with session.user.* replaced by an explicit `actor`, the Next-only revalidate + the
// fire-and-forget push left behind in the thin callers (so the MCP path can intercept the push). The
// strong cross-business guard + the director-only owner-reassign are preserved inline.
//
// These are DISTINCT from the Phase-2 ManualTask.assignedToId (a to-do assignee). This is *file*
// delegation: the file owner (agentUserId — the originating client manager) and the in-house / SP
// progressor (assignedUserId). The two are deliberately separate (doc 41 §1a).

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";

type Db = Prisma.TransactionClient | PrismaClient;

// The already-resolved identity of whoever is acting, built from the NextAuth session in the UI
// action or SERVER-SIDE from the authenticated MCP actor. Never from tool args. Mirrors the fields
// the two actions read from session.user.* plus the resolved access scope + business role (the
// actor-side equivalent of resolveBusinessOwner: progressionBusinessRole === "owner").
export interface FileAssignActor {
  userId: string;
  name: string | null;
  role: string | null;
  agencyId: string | null;
  progressionBusinessId: string | null;
  progressionBusinessRole: string | null;
  scope: AccessScope;
}

export type OwnerReassignResult = { changed: boolean; targetName: string | null };

/**
 * Reassign the file OWNER (agentUserId — the originating client manager). Director-only, except a
 * negotiator in an in-house-progression agency. The target must be an agent (director/negotiator) in
 * the SAME agency; a file must always have an owner (empty target refused). Verbatim from
 * reassignAgentAction. Throws on any violation. The caller handles revalidate.
 */
export async function reassignOwnerForScope(transactionId: string, newAgentUserId: string, actor: FileAssignActor, db: Db = prisma): Promise<OwnerReassignResult> {
  if (!actor.agencyId) throw new Error("Forbidden: caller has no agency");
  if (!newAgentUserId?.trim()) throw new Error("Pick an owner to reassign to.");
  if (actor.role !== "director") {
    // In-house progression agencies let a negotiator change the owner (anyone-can-if-logged); else director-only.
    const agency = await db.agency.findUnique({ where: { id: actor.agencyId }, select: { inHouseProgressionEnabled: true } });
    const mayReassign = agency?.inHouseProgressionEnabled && actor.role === "negotiator";
    if (!mayReassign) throw new Error("Forbidden: only a director can reassign a file");
  }

  const tx = await db.propertyTransaction.findFirst({
    where: { id: transactionId, agencyId: actor.agencyId },
    select: { id: true, agentUserId: true, agencyId: true, originalAgentUserId: true },
  });
  if (!tx) throw new Error("File not found in your agency");

  const target = await db.user.findUnique({ where: { id: newAgentUserId }, select: { id: true, name: true, agencyId: true, role: true } });
  if (!target || target.agencyId !== actor.agencyId) throw new Error("Cannot assign to a user outside your agency");
  if (target.role !== "director" && target.role !== "negotiator") throw new Error("Cannot assign to a non-agent user");

  if (tx.agentUserId === newAgentUserId) return { changed: false, targetName: target.name }; // no-op

  await db.propertyTransaction.update({
    where: { id: transactionId },
    data: {
      agentUserId: newAgentUserId,
      originalAgentUserId: tx.originalAgentUserId ?? tx.agentUserId ?? newAgentUserId,
    },
  });
  // The activity note is written by the caller (UI action: logActivity; MCP bridge: a direct audit
  // note under the restricted/privileged tx), matching the Batch-3A professional-assign split.
  return { changed: true, targetName: target.name };
}

export type ProgressorAssignResult = { isNewAssignment: boolean; assignedUserId: string | null; assigneeName: string | null };

/**
 * Set (or clear) the in-house / SP PROGRESSOR (assignedUserId). Who may assign: a TSP admin
 * (scope all/platform); the OWNER of the external progression business that owns this file; or an
 * in-house agency user (director/negotiator) on their own self-managed sale when the agency has
 * in-house progression enabled. The business boundary guard is preserved: an external business's
 * file may only go to a member of THAT business; a TSP file may never go to an external member.
 * Verbatim from assignUserAction. Throws on any violation. The caller handles the push + revalidate.
 */
export async function assignProgressorForScope(transactionId: string, assignedUserId: string | null, actor: FileAssignActor, db: Db = prisma): Promise<ProgressorAssignResult> {
  const tx = await db.propertyTransaction.findFirst({
    where: { id: transactionId },
    select: { id: true, assignedUserId: true, progressionBusinessId: true, agencyId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  let allowed = actor.scope.kind === "all" || actor.scope.kind === "platform";
  if (!allowed && tx.progressionBusinessId && progressionBusinessesEnabled()) {
    // Actor-side resolveBusinessOwner: the external-business OWNER of THIS file.
    const isOwnerOfThisBusiness = actor.progressionBusinessRole === "owner" && !!actor.progressionBusinessId && actor.progressionBusinessId === tx.progressionBusinessId;
    allowed = isOwnerOfThisBusiness;
  }
  let inHouseAgencyAssign = false;
  if (!allowed && !tx.progressionBusinessId && tx.agencyId && actor.agencyId === tx.agencyId && (actor.role === "director" || actor.role === "negotiator")) {
    const agency = await db.agency.findUnique({ where: { id: tx.agencyId }, select: { inHouseProgressionEnabled: true } });
    if (agency?.inHouseProgressionEnabled) { allowed = true; inHouseAgencyAssign = true; }
  }
  if (!allowed) throw new Error("Forbidden: only an admin or the file's progression-business owner can assign it");

  // Business-boundary guard against a mis-assign (even an admin's).
  if (assignedUserId && inHouseAgencyAssign) {
    const prog = await db.user.findUnique({ where: { id: assignedUserId }, select: { agencyId: true, isInHouseProgressor: true } });
    if (!prog || prog.agencyId !== tx.agencyId || !prog.isInHouseProgressor) {
      throw new Error("Cannot assign: that user is not an in-house progressor in your agency");
    }
  } else if (assignedUserId) {
    const assignee = await db.user.findUnique({ where: { id: assignedUserId }, select: { progressionBusinessId: true, progressionBusiness: { select: { isTsp: true } } } });
    if (!assignee) throw new Error("Cannot assign this file: user not found");
    if (tx.progressionBusinessId) {
      if (assignee.progressionBusinessId !== tx.progressionBusinessId) throw new Error("Cannot assign this file to a user outside its progression business");
    } else {
      const assigneeIsExternal = !!assignee.progressionBusinessId && !assignee.progressionBusiness?.isTsp;
      if (assigneeIsExternal) throw new Error("Cannot assign a TSP file to an external progression-business user");
    }
  }

  const previousAssigneeId = tx.assignedUserId;
  const isNewAssignment = !!assignedUserId && assignedUserId !== previousAssigneeId;

  await db.propertyTransaction.update({
    where: { id: transactionId },
    data: { assignedUserId: assignedUserId || null, assignedAt: assignedUserId ? new Date() : null },
  });

  const assignee = assignedUserId ? await db.user.findFirst({ where: { id: assignedUserId }, select: { name: true } }) : null;
  // The activity note + the fire-and-forget push are the caller's job (UI action: logActivity +
  // pushFileAssigned; MCP bridge: a direct audit note + the intercepted push post-commit).
  return { isNewAssignment, assignedUserId: assignedUserId || null, assigneeName: assignee?.name ?? null };
}

// ── MCP bridge (class C) ──
// File assignment is high-consequence (moves a whole file's ownership/responsibility; permission- and
// billing-attribution-adjacent; cross-business guarded). It runs on the privileged app client — the
// guards read User/Agency/ProgressionBusiness rows the restricted role isn't broadly granted (esp. a
// cross-business assignee), exactly as the broker bridge does. Isolation is the app-layer gate: the
// bound approval is re-checked AND the actor-built permission is re-applied INSIDE the same
// transaction (reassignOwnerForScope / assignProgressorForScope re-run their full guard from the
// actor), so a cross-business or wrong-role attempt writes nothing. The fire-and-forget push to the
// new assignee is the caller's job post-commit (intercepted/held on staging). `db` injected in tests.

export interface FileAssignExecParams {
  ref: string;
  expected: ApprovalBinding;
  idempotencyKey: string;
  grantId?: string | null;
  actor: FileAssignActor;
  transactionId: string;
  action: "progressor" | "unassign_progressor" | "owner";
  userRef: string | null; // the new owner/progressor id; null for unassign_progressor
  noteContent: string;
}
export type FileAssignExecResult =
  | { ok: true; isNewAssignment: boolean; assigneeName: string | null; targetName: string | null }
  | { replay: true };

export async function executeFileAssignWithApproval(params: FileAssignExecParams, db: PrismaClient = prisma): Promise<FileAssignExecResult> {
  return db.$transaction(async (tx) => {
    const res = await consumeApprovalOnTx(
      tx,
      { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actor.userId, executingGrantId: params.grantId },
      async (t) => {
        if (params.action === "owner") {
          if (!params.userRef) throw new Error("Pick an owner to reassign to.");
          const r = await reassignOwnerForScope(params.transactionId, params.userRef, params.actor, t);
          await t.outboundMessage.create({ data: { transactionId: params.transactionId, type: "internal_note", contactIds: [], content: params.noteContent, createdById: params.actor.userId, isAuditNote: true } });
          return { ok: true as const, isNewAssignment: r.changed, assigneeName: null, targetName: r.targetName };
        }
        const assignedUserId = params.action === "unassign_progressor" ? null : params.userRef;
        const r = await assignProgressorForScope(params.transactionId, assignedUserId, params.actor, t);
        await t.outboundMessage.create({ data: { transactionId: params.transactionId, type: "internal_note", contactIds: [], content: params.noteContent, createdById: params.actor.userId, isAuditNote: true } });
        return { ok: true as const, isNewAssignment: r.isNewAssignment, assigneeName: r.assigneeName, targetName: null };
      },
    );
    return "replay" in res ? { replay: true } : res.result;
  });
}

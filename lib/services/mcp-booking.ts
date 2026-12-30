// lib/services/mcp-booking.ts
//
// Phase 4 Batch 4C — privileged app-client bridge for MCP survey (PM9) / lender-valuation (PM6)
// BOOKING management. Mirrors the Batch-4A/4B bridges (mcp-milestone-reverse / mcp-exchange): an
// injectable executor that runs the EXACT canonical booking functions inside ONE transaction,
// co-committing the bound, single-use, connection-bound approval. No parallel booking logic
// (Law 7) — the three operations delegate to:
//   • confirm  → releaseProvisionalBooking (outcome "confirm"/"desktop")  [lib/services/portal.ts]
//   • release  → releaseProvisionalBooking (outcome "silent")  OR  markNotRequiredWithCascade ("not_required")
//   • reschedule → changeBookingDateCore  [lib/services/milestones.ts]
// The ordinary app calls those same functions directly (no opts/hook) and is unchanged.
//
// B-1 (discovery): the shared booking services are intentionally unscoped at their boundary (they
// also serve the token-scoped portal, which has no session). This bridge therefore carries its OWN
// authoritative scopeOwnershipWhere re-check at execution (never trusting the preview read), inside
// the same transaction as the approval consume and the mutation.
//
// D-6 note: confirm/release(silent)/reschedule append NO EvidencePositionDecision (they flip a hold
// or move a date — not an authority transition), so the fail-closed decision-log guard is NOT forced
// on them (that guard is correct only for ops that record history). The not_required release DOES
// append a decision and runs through executeMarkNotRequiredWithApproval, which keeps guardAndConsume
// (D-6 fail-closed) exactly as Batch 4A.
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { releaseProvisionalBooking } from "@/lib/services/portal";
import { changeBookingDateCore, markNotRequiredWithCascade } from "@/lib/services/milestones";
import { guardAndConsume } from "@/lib/services/mcp-milestone-reverse";

export type BookingExecBase = {
  ref: string;
  expected: ApprovalBinding;
  idempotencyKey: string;
  actorUserId: string;
  actorName: string;
  grantId?: string | null;
  scope: AccessScope;
  transactionId: string;
  deliveryLive: boolean;
  assertCurrent: (tx: Prisma.TransactionClient, completionId: string) => Promise<void>;
};

async function lockBooking(tx: Prisma.TransactionClient, p: BookingExecBase, id: string) {
  // Serialize against relist and edits between the last read and approval consume.
  // Check ownership before the locks and again through the fresh scoped snapshot.
  await tx.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${p.transactionId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "MilestoneCompletion" WHERE "transactionId" = ${p.transactionId} AND id = ${id} FOR UPDATE`;
  await p.assertCurrent(tx, id);
}

// In-tx pre-mutation guard for the NO-DECISION booking ops: tenant re-check (B-1) + bound-approval
// consume (single-use, ABA status@seq, payload, connection-bound). Returns { replay } for an
// already-executed approval (graceful no-op). No decisionsActive check — these ops write no decision.
async function scopeAndConsume(
  tx: Prisma.TransactionClient,
  p: BookingExecBase,
  completionId: string,
): Promise<{ replay: boolean }> {
  const owned = await tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(p.scope, p.transactionId),
    select: { id: true },
  });
  if (!owned) throw new Error("That sale is not within your permitted scope.");
  await lockBooking(tx, p, completionId);
  const r = await consumeApprovalOnTx(
    tx,
    { ref: p.ref, expected: p.expected, idempotencyKey: p.idempotencyKey, actorUserId: p.actorUserId, executingGrantId: p.grantId ?? null },
    async () => ({}),
  );
  return { replay: "replay" in r };
}

// CONFIRM a buyer-logged provisional booking (outcome confirm/desktop) and RELEASE it quietly
// (outcome silent) both go through the canonical releaseProvisionalBooking. keyCollectionRequired
// is honoured for a real confirm; forced false for a PM6 desktop valuation (the canonical fn does
// that). The release's client/agent comms fire post-mutation inside the canonical fn, exactly as
// the ordinary confirmProvisionalBookingAction path.
export async function executeBookingReleaseWithApproval(
  params: BookingExecBase & {
    milestoneDefinitionId: string;
    outcome: "confirm" | "desktop" | "silent";
    eventDate?: string | null;
    keyCollectionRequired: boolean;
  },
): Promise<{ ok: true } | { replay: true }> {
  let replayed = false;
  const res = await releaseProvisionalBooking(
    {
      transactionId: params.transactionId,
      milestoneDefinitionId: params.milestoneDefinitionId,
      keyCollectionRequired: params.keyCollectionRequired,
      eventDate: params.eventDate ?? null,
      outcome: params.outcome,
      actingUserId: params.actorUserId,
      actingUserName: params.actorName,
    },
    {
      holdNotifications: !params.deliveryLive,
      approvalHook: async (tx, completionId) => {
        const r = await scopeAndConsume(tx, params, completionId);
        if (r.replay) replayed = true;
        return r;
      },
    },
  );
  if (replayed || res.replay) return { replay: true };
  // The canonical fn returns ok:false only when no row is awaiting confirmation — either a genuine
  // replay (a prior call already released it and marked THIS approval executed) or the state really
  // moved since preview. The approval-consume hook never runs in that case (it co-commits with the
  // flip), so distinguish the two by the approval's own status: an already-executed approval is a
  // graceful replay no-op; anything else is a real "nothing awaiting" refusal.
  if (!res.ok) {
    const ap = await prisma.mcpApproval.findUnique({ where: { id: params.ref }, select: { status: true } });
    if (ap?.status === "executed") return { replay: true };
    throw new Error("No booking is awaiting confirmation on this step — it may have already been confirmed or released. Preview again.");
  }
  return { ok: true };
}

// RESCHEDULE a confirmed booking's date through the canonical changeBookingDateCore.
export async function executeBookingRescheduleWithApproval(
  params: BookingExecBase & { completionId: string; newDate: string },
): Promise<
  | { ok: true; changed: boolean; code: "PM6" | "PM9"; oldDate: Date | null; newEventDate: Date; keyCollectionRequired: boolean | null }
  | { replay: true }
> {
  let replayed = false;
  const result = await changeBookingDateCore(
    { transactionId: params.transactionId, completionId: params.completionId, newDate: params.newDate, actorUserId: params.actorUserId },
    {
      approvalHook: async (tx) => {
        const r = await scopeAndConsume(tx, params, params.completionId);
        if (r.replay) replayed = true;
        return r;
      },
    },
  );
  if (replayed || ("replay" in result && result.replay)) return { replay: true };
  if (!result.ok) throw new Error(result.error);
  return { ok: true, changed: result.changed, code: result.code, oldDate: result.oldDate, newEventDate: result.newEventDate, keyCollectionRequired: result.keyCollectionRequired };
}

// RELEASE as NOT REQUIRED: mark the booking step (and its dependents) not required via the canonical
// markNotRequiredWithCascade AND clear the provisional "awaiting confirmation" hold — ATOMICALLY. The
// approval consume (D-6 fail-closed + tenant re-check via guardAndConsume), the not-required mutation +
// append-only decision, and the hold-clear all co-commit in the ONE transaction markNotRequiredWithCascade
// opens: the hold-clear rides inside the approvalHook (same tx, immediately before the NR mutation), so a
// spent approval never leaves a dangling provisional hold and a rolled-back NR never clears it. No parallel
// business logic — the NR itself is the canonical service; only the booking-specific hold-clear is added,
// in-tx. (The ordinary confirmProvisionalBookingAction clears the hold in a separate step; the MCP path
// makes it atomic, which is stricter, and leaves the ordinary path unchanged.)
export async function executeBookingNotRequiredWithApproval(
  params: BookingExecBase & { completionId: string; milestoneDefinitionId: string; reason: string },
): Promise<{ ok: true } | { replay: true }> {
  let replayed = false;
  await markNotRequiredWithCascade({
    transactionId: params.transactionId,
    milestoneDefinitionId: params.milestoneDefinitionId,
    completedById: params.actorUserId,
    completedByName: params.actorName,
    reason: params.reason,
    mcp: {
      db: prisma,
      decisionApprovalRef: params.ref,
      approvalHook: async (tx) => {
        const r = await guardAndConsume(tx, { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, grantId: params.grantId ?? null, scope: params.scope, transactionId: params.transactionId });
        if (r.replay) { replayed = true; return r; }
        // Clear the provisional hold in the SAME transaction as the NR mutation + approval consume.
        await lockBooking(tx, params, params.completionId);
        const changed = await tx.milestoneCompletion.updateMany({ where: { id: params.completionId, transactionId: params.transactionId, milestoneDefinitionId: params.milestoneDefinitionId, awaitingBookingConfirmation: true }, data: { awaitingBookingConfirmation: false } });
        if (changed.count !== 1) throw new Error("The booking changed. Request a new preview.");
        return r;
      },
    },
  });
  return replayed ? { replay: true } : { ok: true };
}

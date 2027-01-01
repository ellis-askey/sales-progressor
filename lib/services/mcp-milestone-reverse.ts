// lib/services/mcp-milestone-reverse.ts
//
// Phase 4 Batch 4A — privileged app-client bridge for MCP milestone REVERSAL. Mirrors the
// existing bridges (lib/services/mcp-invite.ts / mcp-sale.ts): an injectable executor that runs
// the canonical reversal on the app client inside ONE transaction, co-committing the bound,
// single-use, connection-bound approval. The ordinary application calls
// reverseMilestoneWithCascade directly (no `mcp` opt) and is completely unchanged; only this
// bridge passes the `mcp` hook. No parallel business logic (Law 7) — the reversal, cascade,
// billing-reversal (CreditNote), referral un-earn, reminder/chase cancellation, gate re-lock and
// append-only EvidencePositionDecision are all the canonical wrapper's own work.
//
// Safeguards enforced here, all INSIDE the wrapper's transaction, BEFORE any mutation:
//   • fail-closed (D-6): refuse if the evidence-decision log is unavailable (decisionsActive);
//   • tenant isolation: re-apply scopeOwnershipWhere at execution (never trust the preview read);
//   • bound approval: consumeApprovalOnTx revalidates action/agency/sale/payloadHash/status@seq
//     (ABA) + connection grant, is single-use, and returns {replay} on an already-executed ref.
import { checkStepReview } from "./mcp-step-review";
import { prisma } from "@/lib/prisma";
import type { Prisma, PurchaseType } from "@prisma/client";
import { reverseMilestoneWithCascade, executeUndoMilestone, markNotRequiredWithCascade } from "@/lib/services/milestones";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

// Shared in-tx pre-mutation guard for every Batch-4A/4B executor: D-6 fail-closed + tenant re-check +
// bound-approval consume. Returns { replay: true } for an already-executed approval (graceful no-op).
// Exported so the Batch-4B exchange/completion bridge (lib/services/mcp-exchange.ts) reuses the
// IDENTICAL guard — one safeguard implementation across every consequential milestone operation.
export async function guardAndConsume(
  tx: Prisma.TransactionClient,
  p: { ref: string; expected: ApprovalBinding; idempotencyKey: string; actorUserId: string; grantId?: string | null; scope: AccessScope; transactionId: string },
): Promise<{ replay: boolean }> {
  if (!(await decisionsActive(tx))) {
    throw new Error(
      "Evidence-decision history is unavailable in this environment; the operation is refused (fail-closed) so it can never change a position without recording what was previously confirmed, by whom and when.",
    );
  }
  const owned = await tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(p.scope, p.transactionId),
    select: { id: true },
  });
  if (!owned) throw new Error("That sale is not within your permitted scope.");
  const r = await consumeApprovalOnTx(
    tx,
    { ref: p.ref, expected: p.expected, idempotencyKey: p.idempotencyKey, actorUserId: p.actorUserId, executingGrantId: p.grantId ?? null },
    async () => ({}),
  );
  return { replay: "replay" in r };
}

export type ReverseMilestoneExecParams = {
  ref: string;
  expected: ApprovalBinding;
  idempotencyKey: string;
  actorUserId: string;
  actorName: string;
  grantId?: string | null;
  scope: AccessScope;
  transactionId: string;
  milestoneDefinitionId: string;
  reason?: string;
};

export async function executeReverseMilestoneWithApproval(
  params: ReverseMilestoneExecParams,
  db: typeof prisma = prisma,
): Promise<{ ok: true; billingAdjustment: Awaited<ReturnType<typeof reverseMilestoneWithCascade>>["billingAdjustment"] } | { replay: true }> {
  let replayed = false;
  const result = await reverseMilestoneWithCascade({
    transactionId: params.transactionId,
    milestoneDefinitionId: params.milestoneDefinitionId,
    completedById: params.actorUserId,
    completedByName: params.actorName,
    reason: params.reason,
    mcp: {
      db,
      decisionApprovalRef: params.ref,
      // In-tx, pre-mutation: D-6 fail-closed + scope re-check + bound-approval consume (single-use,
      // status@seq ABA, connection-bound). The reversal mutation co-commits right after this hook.
      approvalHook: async (tx: Prisma.TransactionClient) => {
        const r = await guardAndConsume(tx, { ...params, transactionId: params.transactionId });
        if (!r.replay) await checkStepReview(tx, params.scope, params.transactionId, params.expected.stateVersion);
        if (r.replay) replayed = true;
        return r;
      },
    },
  });
  // Surface the billing consequence for a permission-aware MCP execute response (parity with undo).
  return replayed ? { replay: true } : { ok: true, billingAdjustment: result.billingAdjustment };
}

export type UndoMilestoneExecParams = ReverseMilestoneExecParams & { mode: "target_only" | "cascade" };

export type MarkNotRequiredExecParams = ReverseMilestoneExecParams & { reason: string; purchaseType?: PurchaseType };

export async function executeMarkNotRequiredWithApproval(
  params: MarkNotRequiredExecParams,
  db: typeof prisma = prisma,
): Promise<{ ok: true } | { replay: true }> {
  let replayed = false;
  await markNotRequiredWithCascade({
    transactionId: params.transactionId,
    milestoneDefinitionId: params.milestoneDefinitionId,
    completedById: params.actorUserId,
    completedByName: params.actorName,
    reason: params.reason,
    purchaseType: params.purchaseType,
    mcp: {
      db,
      decisionApprovalRef: params.ref,
      approvalHook: async (tx: Prisma.TransactionClient) => {
        const r = await guardAndConsume(tx, { ...params, transactionId: params.transactionId });
        if (!r.replay) await checkStepReview(tx, params.scope, params.transactionId, params.expected.stateVersion);
        if (r.replay) replayed = true;
        return r;
      },
    },
  });
  return replayed ? { replay: true } : { ok: true };
}

export async function executeUndoMilestoneWithApproval(
  params: UndoMilestoneExecParams,
  db: typeof prisma = prisma,
): Promise<{ ok: true; billingAdjustment: Awaited<ReturnType<typeof executeUndoMilestone>>["billingAdjustment"] } | { replay: true }> {
  let replayed = false;
  const result = await executeUndoMilestone({
    transactionId: params.transactionId,
    milestoneDefinitionId: params.milestoneDefinitionId,
    mode: params.mode,
    completedById: params.actorUserId,
    completedByName: params.actorName,
    reason: params.reason,
    mcp: {
      db,
      decisionApprovalRef: params.ref,
      approvalHook: async (tx: Prisma.TransactionClient) => {
        const r = await guardAndConsume(tx, { ...params, transactionId: params.transactionId });
        if (!r.replay) await checkStepReview(tx, params.scope, params.transactionId, params.expected.stateVersion);
        if (r.replay) replayed = true;
        return r;
      },
    },
  });
  // Surface the billing consequence so the MCP execution response can CONFIRM it (not just the undo).
  return replayed ? { replay: true } : { ok: true, billingAdjustment: result.billingAdjustment };
}

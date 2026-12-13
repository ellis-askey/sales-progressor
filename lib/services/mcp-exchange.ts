// lib/services/mcp-exchange.ts
//
// Phase 4 Batch 4B — privileged app-client bridge for MCP EXCHANGE / COMPLETION confirmation +
// reconciliation. Mirrors the Batch-4A reversal bridge exactly: an injectable executor that runs the
// canonical confirmExchangeReconciliationFlow on the app client inside ONE transaction, co-committing
// the bound, single-use, connection-bound approval. The ordinary application calls
// confirmExchangeReconciliationAction (no `mcp` opt) and is completely unchanged; only this bridge
// passes the `mcp` hook. No parallel business logic (Law 7) — the outstanding-milestone sweep, the
// primary + bilateral confirmation, the exchange date, maybeStampExchange billing, the reminder/chase
// stand-down, exchange-gate recalculation, the push + portal/auto-counterpart/completion-pack
// fan-out and the append-only EvidencePositionDecision are all the canonical flow's own work.
//
// Safeguards enforced here, all INSIDE the flow's transaction, BEFORE any mutation (shared with 4A):
//   • fail-closed (D-6): refuse if the evidence-decision log is unavailable (decisionsActive);
//   • tenant isolation: re-apply scopeOwnershipWhere at execution (never trust the preview read);
//   • bound approval: consumeApprovalOnTx revalidates action/agency/sale/payloadHash/compound
//     stateVersion (ABA) + connection grant, is single-use, and returns {replay} on an already-
//     executed ref. The compound stateVersion binds the reconciliation SCOPE + billing position, so
//     an approval minted for one financial/operational position can never execute a different one.
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { confirmExchangeReconciliationFlow } from "@/app/actions/milestones";
import { type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { guardAndConsume } from "@/lib/services/mcp-milestone-reverse";
import { type AccessScope } from "@/lib/security/access-scope";

export type ConfirmExchangeExecParams = {
  ref: string;
  expected: ApprovalBinding;
  idempotencyKey: string;
  actorUserId: string;
  actorName: string;
  actorRole: string | null;
  grantId?: string | null;
  scope: AccessScope;
  transactionId: string;
  milestoneDefinitionId: string;
  eventDate?: string | null;
  outstandingIds: string[];
  outstandingDates: Record<string, string>;
  completionDate?: string;
};

export async function executeConfirmExchangeReconciliationWithApproval(
  params: ConfirmExchangeExecParams,
  db: typeof prisma = prisma,
): Promise<{ ok: true; triggeredCelebration: boolean; propertyAddress?: string } | { replay: true }> {
  const result = await confirmExchangeReconciliationFlow(
    { userId: params.actorUserId, userName: params.actorName, role: params.actorRole },
    {
      transactionId: params.transactionId,
      milestoneDefinitionId: params.milestoneDefinitionId,
      eventDate: params.eventDate ?? null,
      outstandingIds: params.outstandingIds,
      outstandingDates: params.outstandingDates,
      completionDate: params.completionDate,
    },
    {
      // No runDeferred → the flow awaits its own fan-out inline after commit (bridge path).
      mcp: {
        db,
        decisionApprovalRef: params.ref,
        // In-tx, pre-mutation: D-6 fail-closed + scope re-check + bound-approval consume (single-use,
        // compound-stateVersion ABA, connection-bound). The sweep + confirmations co-commit right
        // after this hook; a replay returns having changed nothing.
        approvalHook: async (tx: Prisma.TransactionClient) =>
          guardAndConsume(tx, {
            ref: params.ref,
            expected: params.expected,
            idempotencyKey: params.idempotencyKey,
            actorUserId: params.actorUserId,
            grantId: params.grantId,
            scope: params.scope,
            transactionId: params.transactionId,
          }),
      },
    },
  );
  if (result.replay) return { replay: true };
  return { ok: true, triggeredCelebration: result.triggeredCelebration, propertyAddress: result.propertyAddress };
}

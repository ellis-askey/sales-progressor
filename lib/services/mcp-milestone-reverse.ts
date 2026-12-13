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
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { reverseMilestoneWithCascade } from "@/lib/services/milestones";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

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
): Promise<{ ok: true } | { replay: true }> {
  let replayed = false;
  await reverseMilestoneWithCascade({
    transactionId: params.transactionId,
    milestoneDefinitionId: params.milestoneDefinitionId,
    completedById: params.actorUserId,
    completedByName: params.actorName,
    reason: params.reason,
    mcp: {
      db,
      decisionApprovalRef: params.ref,
      approvalHook: async (tx: Prisma.TransactionClient) => {
        // D-6 fail-closed: refuse before ANY mutation when the evidence-decision infrastructure is
        // absent, so a reversal can never mutate canonical state without recording the authority
        // decision (preserving append-only history + status@seq ABA protection).
        if (!(await decisionsActive(tx))) {
          throw new Error(
            "Evidence-decision history is unavailable in this environment; the reversal is refused (fail-closed) so it can never change a position without recording what was previously confirmed, by whom and when.",
          );
        }
        // Re-apply tenant/ownership scope AT EXECUTION — never trust the preview's earlier read.
        const owned = await tx.propertyTransaction.findFirst({
          where: scopeOwnershipWhere(params.scope, params.transactionId),
          select: { id: true },
        });
        if (!owned) throw new Error("That sale is not within your permitted scope.");
        // Consume the bound, single-use, connection-bound approval. consumeApprovalOnTx revalidates
        // action/agency/sale/payloadHash/status@seq and the connection grant, inserts the idempotency
        // key, and flips the approval to executed — all in THIS tx. applyFn is a no-op: the reversal
        // mutation co-commits in the wrapper immediately after this hook returns.
        const r = await consumeApprovalOnTx(
          tx,
          {
            ref: params.ref,
            expected: params.expected,
            idempotencyKey: params.idempotencyKey,
            actorUserId: params.actorUserId,
            executingGrantId: params.grantId ?? null,
          },
          async () => ({}),
        );
        if ("replay" in r) {
          replayed = true;
          return { replay: true };
        }
        return { replay: false };
      },
    },
  });
  return replayed ? { replay: true } : { ok: true };
}

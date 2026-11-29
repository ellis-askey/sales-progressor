// lib/mcp/actions/execute.ts
//
// The reusable write pipeline shared by every write tool:
//   attempt → resolve + scope-check → idempotency → (approval) → apply → complete
// with an audit entry at each decision (attempted / denied / approved / completed
// / failed). Sensitive actions require a TSP-minted, bound, one-time approval
// token; low-risk actions skip it but are still idempotent + audited.

import type { AccessScope } from "@/lib/security/access-scope";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { readableSaleByRef } from "@/lib/mcp/scope";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
import { consumeApproval, hashPayload, type ApprovalBinding } from "@/lib/mcp/actions/approval";
import { idempotentLookup, idempotentStore } from "@/lib/mcp/actions/store";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };

export interface WriteCtx {
  actor: McpActor;
  scope: AccessScope;
  sales: SyntheticSale[];
}

export interface GuardedWriteSpec {
  tool: string;
  action: string;
  saleRef: string;
  payload: Record<string, unknown>; // the exact action payload — bound into the approval
  idempotencyKey?: string;
  approval?: { ref?: string; stateVersion: (sale: SyntheticSale) => string };
  apply: (sale: SyntheticSale) => { output: ToolOutput; summary: string };
}

function text(t: string): ToolOutput {
  return { content: [{ type: "text", text: t }] };
}

export function runGuardedWrite(ctx: WriteCtx, spec: GuardedWriteSpec): ToolOutput {
  const base = { actor: ctx.actor, tool: spec.tool, input: { ...spec.payload, saleRef: spec.saleRef } };
  recordAudit({ ...base, outcome: "attempted", resultSummary: `attempt ${spec.action} on ${spec.saleRef}` });

  const sale = readableSaleByRef(ctx.scope, ctx.sales, spec.saleRef);
  if (!sale) {
    recordAudit({ ...base, outcome: "denied", resultSummary: "not found / out of scope" });
    return text(`No sale found for "${spec.saleRef}" within your permitted scope.`);
  }

  // Idempotency — a repeat with the same key returns the first result; no duplicate.
  const idem = idempotentLookup(spec.idempotencyKey);
  if (idem.hit) {
    recordAudit({ ...base, outcome: "completed", resultSummary: "idempotent replay — no duplicate created" });
    return idem.value as ToolOutput;
  }

  // Approval (sensitive actions). TSP verifies its OWN token against the live
  // binding — an AI's assertion of approval is never trusted.
  if (spec.approval) {
    const binding: ApprovalBinding = {
      action: spec.action,
      actorUserId: ctx.actor.userId,
      saleId: sale.id,
      payloadHash: hashPayload(spec.payload),
      stateVersion: spec.approval.stateVersion(sale),
    };
    try {
      consumeApproval(spec.approval.ref, binding);
      recordAudit({ ...base, outcome: "approved", resultSummary: "approval verified (human-confirmed, bound, one-time)" });
    } catch (err) {
      recordAudit({ ...base, outcome: "denied", resultSummary: `approval rejected — ${(err as Error).message}` });
      return text(`Action not authorised: ${(err as Error).message}`);
    }
  }

  try {
    const { output, summary } = spec.apply(sale);
    idempotentStore(spec.idempotencyKey, output);
    recordAudit({ ...base, outcome: "completed", resultSummary: summary });
    return output;
  } catch (err) {
    recordAudit({ ...base, outcome: "failed", resultSummary: (err as Error).message });
    return text(`Action failed: ${(err as Error).message}`);
  }
}

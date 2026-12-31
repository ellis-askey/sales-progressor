import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import {
  createPersistentApproval, readPersistentApprovalStatus, recordPersistentAudit, PersistApprovalError,
} from "@/lib/mcp/actions/persistence";

const shape = {
  saleRef: z.string().min(1),
  operation: z.enum(["hold", "withdraw", "resume", "edit_hold"]),
  clear: z.enum(["returnDate", "reason"]).optional().describe("Only for edit_hold, when explicitly asked to clear this value."),
  withdrawalReason: z.enum(["BUYER_WITHDREW", "SELLER_WITHDREW", "CHAIN_COLLAPSE_ABOVE", "OTHER"]).optional()
    .describe("Use for withdrawals only. Required for a linked chain. Ask the user which reason applies."),
  reason: z.string().trim().min(1).max(500).optional().describe("Optional hold or withdrawal note, saved on the sale."),
  returnDate: z.string().min(1).optional().describe("Expected date to review a hold (YYYY-MM-DD). No automatic restart."),
};

function out(message: string, data: Record<string, unknown>) {
  return { content: [{ type: "text" as const, text: message }, { type: "text" as const, text: JSON.stringify(data) }] };
}

export function registerCanonicalStatusTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string) {
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : actor.agency;
  const visible = (saleRef: string) => mcp.withScope(scope, tx => tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, saleRef), select: { id: true },
  }));
  function audit(tool: string, saleId: string, operation: string) {
    const correlationId = randomUUID();
    return (outcome: string) => recordPersistentAudit(mcp, {
      correlationId, actorUserId: actor.userId, agencyId, tool, action: "change_status", saleId, outcome, resultSummary: operation,
    });
  }

  server.registerTool("preview_change_status", {
    description: "For an existing hold, use edit_hold to set exactly one future returnDate or reason, or clear one value. Check get_automation_state first. This will not resume the sale. For a new decision, preview a pre-exchange hold, withdrawal or resumption with the same buyer. Review consequences and open a separate human approval. Never use to replace a buyer or mark a sale completed.",
    inputSchema: shape,
  }, async ({ operation, clear, ...fields }) => {
    if (operation === "edit_hold") {
      const { editHold } = await import("@/lib/services/mcp-hold-edits");
      return editHold({ scope, actor, mcp, baseUrl }, { ...fields, operation, clear });
    }
    if (clear) return out("Only an existing hold can have a date or reason cleared.", { applicable: false });
    const request = { ...fields, operation };
    const log = audit("preview_change_status", request.saleRef, request.operation);
    const { previewStatus, StatusRefusal } = await import("@/lib/services/mcp-status");
    try {
      await log("attempted");
      if (!await visible(request.saleRef)) throw new StatusRefusal("Sale unavailable.");
      const { binding, rows, consequence } = await previewStatus(scope, request);
      const heading = { hold: "Put sale on hold", resume: "Resume sale", withdraw: "Withdraw sale" }[request.operation];
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, {
        kind: "generic", heading, rows, body: consequence, bodyLabel: "Consequence",
      }, undefined, actor.grantId);
      const approvalUrl = baseUrl ? new URL("/confirm-action?ref=" + encodeURIComponent(ref), baseUrl).href : null;
      await log("proposed").catch(() => {});
      return out(consequence + "\nNo changes yet. Show the full preview and ask the user to approve in the app. " +
        (approvalUrl ? "[Open for approval](" + approvalUrl + ")" : ""), {
        approvalRef: ref, approvalUrl, expiresInS, rows, consequence, requiresUserConfirmation: true,
      });
    } catch (err) {
      await log(err instanceof StatusRefusal ? "denied" : "failed").catch(() => {});
      return out(err instanceof StatusRefusal ? err.message : "Couldn't prepare this change. Check the sale in the app.", { applicable: false });
    }
  });

  server.registerTool("change_status", {
    description: "Use the unchanged arguments from preview_change_status after independent in-app approval. Each approval works once for that connection and sale.",
    inputSchema: { ...shape, approvalRef: z.string().min(1) },
  }, async ({ approvalRef, operation, clear, ...fields }) => {
    if (operation === "edit_hold") {
      const { editHold } = await import("@/lib/services/mcp-hold-edits");
      return editHold({ scope, actor, mcp, baseUrl }, { ...fields, operation, clear }, approvalRef);
    }
    if (clear) return out("Review the hold separately before clearing any details.", { executed: false });
    const request = { ...fields, operation };
    const log = audit("change_status", request.saleRef, request.operation);
    const { executeStatus, StatusRefusal } = await import("@/lib/services/mcp-status");
    const read = () => readPersistentApprovalStatus(mcp, actor.userId, approvalRef);
    try {
      await log("attempted");
      if (!await visible(request.saleRef)) throw new StatusRefusal("Sale unavailable.");
      const prior = await read();
      if (prior.action !== "change_status" || prior.saleId !== request.saleRef || prior.status !== "approved") {
        await log("denied");
        return out("An unused in-app approval for this change is required.", { executed: false });
      }
      const result = await executeStatus(scope, actor.userId, actor.grantId ?? null, request, approvalRef);
      await log("completed").catch(() => {});
      return out("Status changed to " + result.status.replace("_", " ") + ". Check the file for any follow-up. No delivery is confirmed here.", { executed: true, ...result });
    } catch (err) {
      const after = await read().catch(() => null);
      if (!after || (after.status === "executed" && after.action === "change_status" && after.saleId === request.saleRef)) {
        await log(after ? "completed" : "failed").catch(() => {});
        return out(after ? "Already applied. Check the file and audit history before any further action." : "Could not verify the outcome. Check the file before trying again.",
          { executed: after ? true : null, needsReview: true });
      }
      await log(err instanceof StatusRefusal || err instanceof PersistApprovalError ? "denied" : "failed").catch(() => {});
      return out(err instanceof StatusRefusal ? err.message : "Status unchanged. Check the sale and request a fresh preview.", { executed: false });
    }
  });
}

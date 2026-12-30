import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { AccessScope } from "@/lib/security/access-scope";
import {
  createPersistentApproval, consumeAndExecute, hashPayload, PersistApprovalError, recordPersistentAudit,
} from "./persistence";

export class FileRefusal extends Error {}

export type FileContext = { mcp: McpPrisma; scope: AccessScope; actor: McpActor; baseUrl: string;
  canOpen: (file: { agentUserId: string | null; assignedUserId: string | null }) => Promise<boolean>;
};
type Tx = Prisma.TransactionClient;
type Change<T> = {
  action: string;
  heading: string;
  request: T;
  load: (tx: Tx) => Promise<{
    state: unknown;
    rows: { label: string; value: string }[];
    consequence: string;
    apply: () => Promise<string>;
  }>;
};

export function fileReply(message: string, data: Record<string, unknown>) {
  return { content: [{ type: "text" as const, text: message }, { type: "text" as const, text: JSON.stringify(data) }] };
}

// For small, transactional changes made entirely with the restricted role.
// The human sees the same state and request that the action uses. Serialise
// against the parent row, then reload eligibility and state inside the lock.
export async function reviewedFileChange<T extends { saleRef: string }>(
  ctx: FileContext, change: Change<T>, approvalRef?: string,
) {
  const { mcp, scope, actor, baseUrl } = ctx;
  const { action, heading, request, load } = change;
  const saleId = request.saleRef;
  const agencyId = scope.kind === "business" ? scope.businessId : actor.agency;
  const correlationId = randomUUID();
  const audit = (outcome: string) => recordPersistentAudit(mcp, {
    correlationId, actorUserId: actor.userId, agencyId, tool: approvalRef ? action : "preview_" + action,
    action, saleId, outcome,
  });
  try {
    await audit("attempted");
    if (!actor.grantId) throw new FileRefusal("Reconnect your assistant to continue.");
    const preview = await mcp.withScope(scope, async tx => {
      const { rows, consequence, state } = await load(tx);
      return { rows, consequence, stateVersion: hashPayload(state) };
    });
    const { stateVersion, rows, consequence } = preview;
    const binding = { action, saleId, agencyId, payloadHash: hashPayload(request), stateVersion };
    if (!approvalRef) {
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, {
        kind: "generic", heading, rows, body: consequence, bodyLabel: "What will change",
      }, undefined, actor.grantId);
      const approvalUrl = new URL("/confirm-action?ref=" + encodeURIComponent(ref), baseUrl).href;
      await audit("proposed");
      return fileReply(consequence + "\nNo change yet. [Open for approval](" + approvalUrl + ")", {
        rows, approvalRef: ref, expiresInS, approvalUrl, requiresUserConfirmation: true,
      });
    }
    const result = await consumeAndExecute(mcp, scope, actor.userId, {
      ref: approvalRef, expected: binding, executingGrantId: actor.grantId, idempotencyKey: action + ":" + approvalRef,
    }, async tx => {
      await tx.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${saleId} FOR UPDATE`;
      const current = await load(tx);
      if (hashPayload(current.state) !== stateVersion) throw new FileRefusal("The sale changed. Request a fresh review.");
      return { result: await current.apply(), summary: action };
    });
    await audit("completed").catch(() => {});
    return fileReply(result, { executed: true });
  } catch (e) {
    const denied = e instanceof PersistApprovalError || e instanceof FileRefusal;
    await audit(denied ? "denied" : "failed").catch(() => {});
    return fileReply(e instanceof FileRefusal ? e.message : denied ? "Check approval for this exact change in TSP. Use the same connection once."
      : "Check the sale and approval in TSP before trying again.", approvalRef ? { executed: denied ? false : null } : { applicable: false });
  }
}

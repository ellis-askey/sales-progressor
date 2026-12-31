import "server-only";
import type { Prisma } from "@prisma/client";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { canSeeChains } from "@/lib/chain/chains-access";
import { hasRelatedMove, noChainGuard } from "@/lib/chain/no-chain";
import { consumeApprovalOnTx, createPersistentApproval, hashPayload, PersistApprovalError, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { saleInScope } from "@/lib/mcp/repo/canonical-chain-intel";
import { prisma } from "@/lib/prisma";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { resolveAgentVisibility } from "./agent";

type Setup = { actor: McpActor; scope: AccessScope; mcp: McpPrisma; baseUrl?: string };
type Operation = "confirm_no_chain" | "reopen_setup";
const unavailable = "Open an eligible sale without a chain in TSP to check its setup.";

// ClientMoveInfo isn't available to tsp_mcp. Intersect the restricted file
// with the Chains page role, service type, self-managed history and view.
async function setupWhere({ mcp, scope, actor }: Setup, saleRef: string) {
  if (!(await saleInScope(mcp, scope, saleRef))) throw new FileRefusal(unavailable);
  const user = await mcp.readIdentity(actor.userId);
  if (!user || !["director", "negotiator", "sales_progressor"].includes(user.role) ||
      !canSeeChains(user.role, user.email, await agencyUserHasSelfManagedFiles(user.role, user.id, user.agencyId))) {
    throw new FileRefusal(unavailable);
  }
  const terms: Prisma.PropertyTransactionWhereInput[] = [scopeTransactionWhere(scope),
    { id: saleRef, chainLinkId: null, isDemo: false, status: { in: ["active", "on_hold"] } }];
  if (scope.kind === "agency") {
    if (!user.agencyId || user.agencyId !== scope.agencyIds[0]) throw new FileRefusal(unavailable);
    if (!(await resolveAgentVisibility(user.id, user.agencyId)).seeAll) {
      terms.push({ OR: [{ agentUserId: user.id }, { assignedUserId: user.id }] });
    }
  } else {
    if (user.role !== "sales_progressor") throw new FileRefusal(unavailable);
    terms.push({ serviceType: "outsourced" });
  }
  return { AND: terms };
}

async function load(db: Prisma.TransactionClient, where: Prisma.PropertyTransactionWhereInput) {
  const row = await db.propertyTransaction.findFirst({ where, select: {
    id: true, agencyId: true, propertyAddress: true, status: true, serviceType: true,
    activeBuyerRoundId: true, purchaseType: true, noChainNeededAt: true, noChainNeededById: true,
    updatedAt: true, chainSetupPending: true,
    clientMoveInfos: { orderBy: { id: "asc" }, select: {
      id: true, side: true, buyingOnward: true, sellingRelated: true, fundsSource: true,
    } },
  } });
  if (!row) throw new FileRefusal(unavailable);
  const related = hasRelatedMove(row);
  const confirmed = !!row.noChainNeededAt;
  const status = related ? "Check the linked sale or onward purchase." :
    confirmed ? "No chain confirmed." : "Needs chain setup.";
  const canConfirm = !confirmed && !related;
  return { row, status, confirmed, canConfirm };
}

export async function readChainSetup(ctx: Setup, saleRef: string) {
  try {
    const { status, confirmed, canConfirm } = await load(prisma, await setupWhere(ctx, saleRef));
    const hint = confirmed ? " You can ask to reopen setup." :
      canConfirm ? " Only confirm No chain if you know neither side depends on another move." : "";
    return fileReply(status + hint, { inChain: false, status, canConfirmNoChain: canConfirm, canReopen: confirmed });
  } catch (err) {
    if (err instanceof FileRefusal) return null;
    throw err;
  }
}

export async function reviewChainSetup(ctx: Setup, args: Record<string, unknown>, operation: Operation, execute: boolean) {
  const { actor, scope, mcp, baseUrl } = ctx;
  const saleId = String(args.saleRef);
  const action = "grow_chain";
  const agencyId = scope.kind === "business" ? scope.businessId : actor.agency;
  const correlationId = crypto.randomUUID();
  const audit = (outcome: string) => recordPersistentAudit(mcp, {
    correlationId, actorUserId: actor.userId, agencyId, saleId, action: operation,
    tool: execute ? action : "preview_grow_chain", outcome,
  });
  try {
    if (!actor.grantId || !baseUrl) throw new FileRefusal("Reconnect your assistant to continue.");
    if (Object.keys(args).some(key => !["saleRef", "action", "approvalRef"].includes(key))) {
      throw new FileRefusal("Review chain setup separately. Leave out neighbours and directions.");
    }
    const where = await setupWhere(ctx, saleId);
    await audit("attempted");
    const confirm = operation === "confirm_no_chain";
    const heading = confirm ? "Confirm no chain" : "Reopen chain setup";
    const change = confirm ? "Move this sale from Needs chain setup to No chain. Only approve if neither side depends on another move."
      : "Remove the No chain confirmation and return this sale to Needs chain setup.";
    const binding = (row: unknown) => ({
      action, agencyId, saleId, payloadHash: hashPayload({ saleId, operation }), stateVersion: hashPayload(row),
    });
    if (!execute) {
      const current = await load(prisma, where);
      if (confirm ? !current.canConfirm : !current.confirmed) throw new FileRefusal(current.status + " No approval issued.");
      const rows = [{ label: "Sale", value: current.row.propertyAddress }, { label: "Current position", value: current.status }];
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding(current.row), {
        kind: "generic", heading, rows, body: change, bodyLabel: "What will change",
      }, undefined, actor.grantId);
      const approvalUrl = new URL("/confirm-action?ref=" + encodeURIComponent(ref), baseUrl).href;
      await audit("proposed");
      return fileReply(change + "\nNo change yet. [Open for approval](" + approvalUrl + ")", {
        rows, approvalRef: ref, expiresInS, approvalUrl, requiresUserConfirmation: true,
      });
    }
    const ref = args.approvalRef;
    if (typeof ref !== "string" || !ref) throw new FileRefusal("Ask for a preview and approve this change in TSP first.");
    const result = await prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${saleId} FOR UPDATE`;
      await db.$queryRaw`SELECT id FROM "ClientMoveInfo" WHERE "transactionId" = ${saleId} ORDER BY id FOR UPDATE`;
      const current = await load(db, where);
      const { row } = current;
      return consumeApprovalOnTx(db, {
        ref, expected: binding(row), actorUserId: actor.userId, executingGrantId: actor.grantId,
        idempotencyKey: "chain-setup:" + ref,
      }, async tx => {
        if (confirm ? !current.canConfirm : !current.confirmed) throw new FileRefusal("Check the current chain position in TSP.");
        const now = new Date();
        const changed = await tx.propertyTransaction.updateMany({
          where: { AND: [where, { activeBuyerRoundId: row.activeBuyerRoundId, updatedAt: row.updatedAt },
            confirm ? noChainGuard(row.purchaseType) : { noChainNeededAt: row.noChainNeededAt }] },
          data: {
            noChainNeededAt: confirm ? now : null, noChainNeededById: confirm ? actor.userId : null,
            ...(confirm ? { chainSetupPending: false } : {}), lastActivityAt: now,
          },
        });
        if (changed.count !== 1) throw new FileRefusal("The sale changed. Request a fresh review.");
        const content = confirm ? "No chain required." : "Sale reopened for chain setup.";
        await tx.outboundMessage.create({ data: {
          transactionId: saleId, type: "internal_note", contactIds: [], content, createdById: actor.userId,
          isAuditNote: true, visibleToClient: false,
        } });
        return content;
      });
    });
    await audit("completed").catch(() => {});
    if ("replay" in result) return fileReply("That approval has already been used. Check the current position.", { duplicate: true });
    return fileReply(result.result, { executed: true, operation });
  } catch (err) {
    const denied = err instanceof FileRefusal || err instanceof PersistApprovalError;
    await audit(denied ? "denied" : "failed").catch(() => {});
    return fileReply(err instanceof FileRefusal ? err.message : denied ?
      "Check this exact change in TSP. Use a fresh approval on the same connection." :
      "Check the sale and its approval in TSP before trying again.", execute ? { executed: denied ? false : null } : { applicable: false });
  }
}

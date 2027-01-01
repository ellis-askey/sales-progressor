import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { consumeApprovalOnTx, createPersistentApproval, hashPayload, PersistApprovalError, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { resolveMcpIdentity } from "@/lib/mcp/oauth/identity";
import { membershipKey, OPTIONAL_SCOPES, validPermissions } from "@/lib/mcp/oauth/permissions";
import { reviewGrant } from "./mcp-controls";

export type SaleClient = { mcp: McpPrisma; actor: McpActor; scope: AccessScope; baseUrl?: string };
export type SaleDb = Prisma.TransactionClient;
export type SaleReview = {
  heading: string;
  rows: { label: string; value: string }[];
  body: string;
  bodyLabel?: string;
  state: unknown;
  personMatch?: import("./mcp-linked-people").PersonMatch;
  taskHandover?: import("./mcp-task-requests").TaskReview;
  setupChoice?: import("./mcp-sale-setup").SetupChoice;
  queueEdit?: import("./mcp-mail-preview").QueueEdit;
  feeReply?: import("./mcp-billing-adjustment").FeeReply;
  emailDecision?: import("@/lib/mcp/actions/email-decision").EmailDecision;
  activityChange?: import("@/lib/mcp/actions/activity-entry").ActivityChange;
  exchangePlan?: import("@/lib/mcp/actions/exchange-plan").ExchangePlanAction;
  partyEdit?: import("@/lib/mcp/actions/sale-parties").PartyRequest;
  enquiryProgress?: import("./mcp-enquiry-progress").EnquiryProgress;
  referralEdit?: import("./mcp-referral-fees").ReferralChange;
  professionalEdit?: import("@/lib/mcp/actions/professional-directory").ProfessionalRequest;
  contactRemoval?: import("@/lib/mcp/actions/sale-parties").RemovalRequest;
  fileAssignment?: import("./mcp-file-assignment").FileAssignment;
  chainCompose?: import("./mcp-composed-mail").ComposedChainEmail;
  chainMail?: import("@/lib/mcp/actions/chain-agent-mail").ChainMail;
  chaseReview?: import("./mcp-chase-steps").ChaseReview;
  save: (approvalRef: string, auditCorrelationId: string) => Promise<{ note: string; result: Record<string, unknown>;
    afterCommit?: () => Promise<Record<string, unknown>> }>;
};

// For app services that need data unavailable to the restricted role. The
// caller has no way to choose an identity, scope or privileged database.
export async function liveWriter(mcp: McpPrisma, userId: string, grantId: string) {
  const grant = await reviewGrant(userId, grantId);
  if (!grant || grant.sessionVersion == null || !validPermissions(grant.scopes)) {
    throw new FileRefusal("Reconnect with permission to make changes.");
  }
  const fresh = await resolveMcpIdentity(mcp, userId, grant.sessionVersion);
  if (grant.scopes.some(s => OPTIONAL_SCOPES.includes(s)) &&
      (!grant.accountBinding || grant.accountBinding !== membershipKey(fresh.identity))) {
    throw new FileRefusal("Reconnect for the current account.");
  }
  return { mcp, scope: fresh.scope, actor: { ...fresh.actor, grantId }, identity: fresh.identity };
}

export async function currentSale(db: SaleDb, ctx: SaleClient, saleId: string) {
  const denied = () => new FileRefusal("Check the sale and your file access in TSP.");
  const allowed = await ctx.mcp.withScope(ctx.scope, tx => tx.propertyTransaction.findFirst({
    where: { id: saleId }, select: { id: true },
  }));
  if (!allowed) throw denied();
  const who = await ctx.mcp.readIdentity(ctx.actor.userId);
  const sale = await db.propertyTransaction.findFirst({
    where: { AND: [scopeTransactionWhere(ctx.scope), { id: saleId, isDemo: false, status: { not: "draft" } }] },
    select: { id: true, propertyAddress: true, agencyId: true, serviceType: true, status: true,
      activeBuyerRoundId: true, activeBuyerRound: { select: { createdAt: true, roundNumber: true, transactionId: true } },
      progressionBusinessId: true, agentUserId: true, assignedUserId: true },
  });
  if (!who || who.deactivatedAt || !sale || !await canAgentAccessFile({ user: who }, sale)) throw denied();
  return { sale, who };
}

export function reviewedState(review: Omit<SaleReview, "save">) {
  const { heading, rows, body, bodyLabel = "What will change", state } = review;
  const display = { kind: "generic", heading, rows, bodyLabel, body,
    ...(review.partyEdit ? { partyEdit: { request: review.partyEdit, snapshot: hashPayload(state) } } : {}),
    ...(review.enquiryProgress ? { enquiryProgress: { request: review.enquiryProgress, snapshot: hashPayload(state) } } : {}),
    ...(review.referralEdit ? { referralEdit: { request: review.referralEdit, snapshot: hashPayload(state) } } : {}),
    ...(review.professionalEdit ? { professionalEdit: { request: review.professionalEdit, snapshot: hashPayload(state) } } : {}),
    ...(review.contactRemoval ? { contactRemoval: { request: review.contactRemoval, snapshot: hashPayload(state) } } : {}),
    ...(review.fileAssignment ? { fileAssignment: { request: review.fileAssignment, snapshot: hashPayload(state) } } : {}),
    ...(review.chainCompose ? { chainCompose: { request: review.chainCompose, snapshot: hashPayload(state) } } : {}),
    ...(review.chainMail ? { chainMail: { request: review.chainMail, snapshot: hashPayload(state) } } : {}),
    ...(review.chaseReview ? { chaseReview: { request: review.chaseReview, snapshot: hashPayload(state) } } : {}),
    ...(review.taskHandover ? { taskHandover: { request: review.taskHandover, snapshot: hashPayload(state) } } : {}),
    ...(review.setupChoice ? { setupChoice: { request: review.setupChoice, snapshot: hashPayload(state) } } : {}),
    ...(review.queueEdit ? { queueEdit: { request: review.queueEdit, snapshot: hashPayload(state) } } : {}),
    ...(review.feeReply ? { feeReply: { request: review.feeReply, snapshot: hashPayload(state) } } : {}),
    ...(review.emailDecision ? { emailDecision: { request: review.emailDecision, snapshot: hashPayload(state) } } : {}),
    ...(review.activityChange ? { activityChange: { request: review.activityChange, snapshot: hashPayload(state) } } : {}),
    ...(review.exchangePlan ? { exchangePlan: { request: review.exchangePlan, snapshot: hashPayload(state) } } : {}),
    ...(review.personMatch ? { personMatch: { request: review.personMatch, snapshot: hashPayload(state) } } : {}) };
  return { display, stateVersion: hashPayload({ state, display }) };
}

// Bind the review to the precise request, displayed consequences and current
// dependencies. A failure rolls back the approval, audit note and writes together.
export async function reviewSaleChange<T extends { saleRef: string }>(
  ctx: SaleClient, action: string, request: T, approvalRef: string | undefined,
  prepare: (db: SaleDb, fresh: SaleClient) => Promise<SaleReview>,
) {
  const { actor, mcp, baseUrl } = ctx;
  const saleId = request.saleRef;
  const agencyId = ctx.scope.kind === "business" ? ctx.scope.businessId : actor.agency;
  const correlationId = randomUUID();
  const audit = (outcome: string) => recordPersistentAudit(mcp, {
    correlationId, actorUserId: actor.userId, agencyId, tool: approvalRef ? action : "preview_" + action, action, saleId, outcome,
  });
  try {
    if (!actor.grantId || !baseUrl) throw new FileRefusal("Reconnect your assistant to continue.");
    const fresh = await liveWriter(mcp, actor.userId, actor.grantId);
    await audit("attempted");
    const plan = async (db: SaleDb) => {
      const review = await prepare(db, fresh);
      const { display, stateVersion } = reviewedState(review);
      const expected = { action, agencyId, saleId, payloadHash: hashPayload(request), stateVersion };
      return { expected, display, save: review.save };
    };
    if (approvalRef === undefined) {
      const { expected, display } = await plan(prisma);
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, expected, display, undefined, actor.grantId);
      const approvalUrl = new URL("/confirm-action?ref=" + encodeURIComponent(ref), baseUrl).href;
      await audit("proposed");
      return fileReply(display.heading + ". Review the details in TSP. No change yet. [Open for approval](" + approvalUrl + ")",
        { approvalRef: ref, expiresInS, approvalUrl, requiresUserConfirmation: true });
    }
    if (!approvalRef) throw new FileRefusal("Approve this exact change in TSP first.");
    const result = await prisma.$transaction(async db => {
      const { expected, save } = await plan(db);
      return consumeApprovalOnTx(db, { ref: approvalRef, expected, executingGrantId: actor.grantId,
        actorUserId: actor.userId, idempotencyKey: action + ":" + approvalRef }, () => save(approvalRef, correlationId));
    }, { isolationLevel: "Serializable", timeout: 15_000 });
    await audit("completed").catch(() => {});
    if ("replay" in result) return fileReply("That approval has already been used. Check the saved result.", { duplicate: true });
    // One best-effort follow-up on a fresh committed write only. A failure
    // cannot uncommit the approved change, and replay never re-dispatches it.
    let followUp: Record<string, unknown> = {};
    if (result.result.afterCommit) {
      try { followUp = await result.result.afterCommit(); } catch { followUp = { followUp: "unconfirmed" }; }
    }
    return fileReply(result.result.note, { ...result.result.result, ...followUp, executed: true });
  } catch (e) {
    const denied = e instanceof PersistApprovalError || e instanceof FileRefusal;
    await audit(denied ? "denied" : "failed").catch(() => {});
    return fileReply(e instanceof FileRefusal ? e.message : denied ? "Review this exact change in TSP on the same connection." :
      "Check the current record and its approval in TSP before retrying.", approvalRef ? { executed: denied ? false : null } : { applicable: false });
  }
}

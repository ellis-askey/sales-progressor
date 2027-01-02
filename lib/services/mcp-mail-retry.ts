import "server-only";
import { clientMailPaused } from "@/lib/email/client-mail-paused";

import type { OutboundEmailQueue, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isReviewedRetry } from "@/lib/email/reviewed-retry";
import { isNonDeliverableRecipient } from "@/lib/email";
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";
import { deliverAtInsideWorkingWindow } from "@/lib/emails/working-hours";
import { buildTxWhere } from "@/lib/services/automated-emails-scope";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { currentSale, liveWriter, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { isMcpDeliveryLive } from "./mcp-controls";

const requestSchema = z.object({
  operation: z.literal("retry"), saleRef: z.string().min(1), emailRef: z.string().min(1), reviewRef: z.string().min(1),
}).strict();
type Request = z.infer<typeof requestSchema>;
const retryMarker = z.object({
  approvalRef: z.string(), actorId: z.string(), grantId: z.string(), request: requestSchema, window: z.string(),
}).strict();
const denied = () => new FileRefusal("Check Problems in Auto emails. Only an unsent failure for the current recipient can be queued again.");
const action = "manage_pending_email";

export function retryReference(row: { id: string; errorAt: Date | null; errorMessage: string | null; emailType: string }) {
  return hashPayload([row.id, row.emailType, row.errorAt?.toISOString(), row.errorMessage]);
}

function content(row: OutboundEmailQueue) {
  if (!row.payload || Array.isArray(row.payload) || typeof row.payload !== "object") throw denied();
  const { mcpRetry, ...payload } = row.payload;
  return { mcpRetry, payload };
}

const safeCopy = (s: string) => s.replace(/(?:https?:\/\/|\/(?:portal|respond|pause|unsubscribe|s)\/)\S+/gi, "[link kept in TSP]");

// The file scope and the Auto emails book both apply. A provider handoff,
// suppression, cancelled row or failed solicitor message is not a queue retry.
async function plan(db: SaleDb, ctx: SaleClient, request: Request, dispatch?: { row: OutboundEmailQueue; window: string }) {
  const { saleRef, emailRef, reviewRef } = request;
  const { sale, who } = await currentSale(db, ctx, saleRef);
  const role = who.role;
  if (!ctx.actor.grantId || !["director", "negotiator", "sales_progressor"].includes(role) || sale.status !== "active") throw denied();
  const scope = buildTxWhere({ role: role as "director" | "negotiator" | "sales_progressor",
    userId: who.id, agencyId: who.agencyId, accessScope: ctx.scope, fileId: saleRef });
  const file = await db.propertyTransaction.findFirst({
    where: { AND: [{ id: sale.id }, scope] },
    select: { clientEmailsPaused: true, vendorEmailsPaused: true, purchaserEmailsPaused: true, suppressPortalConfirmEmails: true, agency: { select: { stepConfirmEmailsEnabled: true } } },
  });
  const row = await db.outboundEmailQueue.findFirst({
    where: { id: emailRef, recipientUserId: null, recipientContact: { propertyTransactionId: sale.id },
      sentAt: null, deliveredAt: null, openedAt: null, bouncedAt: null, blockedAt: null, deferredAt: null,
      deferredCount: 0, outboundMessageId: null, errorAt: dispatch ? null : { not: null } },
    include: { recipientContact: { select: { id: true, name: true, roleType: true, buyerRoundId: true, email: true,
      unsubscribedAt: true, emailBouncedAt: true, emailsPausedAt: true, chasesPausedUntil: true, stepConfirmPausedAt: true } } },
  });
  const contact = row?.recipientContact;
  if (!row || !file || !contact || !["vendor", "purchaser"].includes(contact.roleType) ||
      (contact.roleType === "purchaser" && contact.buyerRoundId !== sale.activeBuyerRoundId) ||
      !z.string().email().safeParse(row.recipientEmail).success || contact.email?.trim().toLowerCase() !== row.recipientEmail.toLowerCase() ||
      contact.unsubscribedAt || contact.emailBouncedAt || contact.emailsPausedAt || clientMailPaused(file, contact.roleType) ||
      (contact.chasesPausedUntil && contact.chasesPausedUntil > new Date()) ||
      /^(?:cancel|suppressed|recipient_round_archived|no_recipient|withheld|notify:)/i.test(row.errorMessage?.trim() ?? "")) throw denied();
  if (!dispatch && (!row.errorAt || !row.errorMessage || retryReference(row) !== reviewRef)) throw denied();
  if (dispatch && (dispatch.row.id !== row.id || dispatch.row.recipientEmail !== row.recipientEmail ||
      dispatch.row.recipientContactId !== row.recipientContactId || dispatch.row.sourceId !== row.sourceId ||
      dispatch.row.emailType !== row.emailType || hashPayload(dispatch.row.payload) !== hashPayload(row.payload))) throw denied();

  const { payload } = content(row);
  const { subject, text } = payload;
  if (typeof subject !== "string" || !subject.trim() || /[\r\n]/.test(subject) || typeof text !== "string" || !text.trim()) throw denied();
  // These client mail types carry the sale as the first source component.
  // Never release an MCP hold, a staff email, or an unrelated mail lane.
  const [sourceSale, target] = row.sourceId.split(":");
  if (sourceSale !== sale.id || !["CLIENT_CHASE", "MILESTONE_CONFIRMATION", "READY_TO_EXCHANGE", "COMPLETION_PACK"].includes(row.emailType) ||
      (row.emailType === "CLIENT_CHASE" && target !== contact.id)) throw denied();
  if (row.emailType === "MILESTONE_CONFIRMATION" && (contact.stepConfirmPausedAt || !stepConfirmFileEmailsAllowed(file))) throw denied();
  // A vendor survives relisting. Do not reuse their old buyer's update.
  if (sale.activeBuyerRound && sale.activeBuyerRound.roundNumber > 1 && row.createdAt < sale.activeBuyerRound.createdAt) throw denied();

  const now = new Date();
  const scheduled = deliverAtInsideWorkingWindow(now);
  const window = dispatch?.window ?? (scheduled.getTime() === now.getTime() ? "Current working window" : scheduled.toISOString());
  const live = await isMcpDeliveryLive();
  if (live && isNonDeliverableRecipient(row.recipientEmail)) throw denied();
  return {
    heading: "Queue the failed email again",
    rows: [
      { label: "Property", value: sale.propertyAddress }, { label: "Recipient", value: contact.name },
      { label: "Address", value: row.recipientEmail }, { label: "Email type", value: row.emailType },
      { label: "Subject", value: safeCopy(subject) }, { label: "Earliest retry", value: window },
      { label: "Delivery", value: live ? "Return this email to the queue. Check delivery separately." :
        "Testing only. The original error stays in place. No email will be sent." },
    ],
    bodyLabel: "Message", body: safeCopy(text),
    state: { sale, contact, request, window, live, file, subject, payload, source: row.sourceId, editedAt: row.editedAt,
      createdAt: row.createdAt, role, actorId: who.id },
    save: async (approvalRef: string) => {
      if (!live) return { note: "Retry held for testing. The original error remains. Nothing was sent.",
        result: { queued: false, delivered: false, delivery: "intercepted_held" } };
      const marker = { approvalRef, actorId: who.id, grantId: ctx.actor.grantId!, request, window };
      const changed = await db.outboundEmailQueue.updateMany({
        where: { id: emailRef, sentAt: null, errorAt: row.errorAt, errorMessage: row.errorMessage,
          recipientEmail: row.recipientEmail, recipientContactId: contact.id, editedAt: row.editedAt, scheduledFor: row.scheduledFor },
        data: { scheduledFor: scheduled, errorAt: null, errorMessage: null,
          payload: { ...payload, mcpRetry: marker } as Prisma.InputJsonValue },
      });
      if (changed.count !== 1) throw denied();
      return { note: "Queued to retry in TSP. Check delivery separately.",
        result: { queued: true, delivered: false, scheduledFor: scheduled.toISOString(), delivery: "queued" } };
    },
  };
}

export function requestRetry(ctx: SaleClient, args: Record<string, unknown>, approvalRef?: string) {
  const parsed = requestSchema.safeParse(args);
  if (!parsed.success) return fileReply("Use the failed message and its review reference from Problems. Leave out the date.", { applicable: false });
  return reviewSaleChange(ctx, action, parsed.data, approvalRef, (db, fresh) => plan(db, fresh, parsed.data));
}

// Rebuild the approved message using the same current contact, role, grant and
// file policy before handing it to either delivery worker. Ordinary rows bypass this.
export async function reviewedRetryAllowed(row: OutboundEmailQueue) {
  if (!isReviewedRetry(row)) return true;
  try {
    if (!await isMcpDeliveryLive()) return false;
    const { approvalRef, actorId, grantId, request, window } = retryMarker.parse(content(row).mcpRetry);
    const approved = await prisma.mcpApproval.findFirst({
      where: { id: approvalRef, actorUserId: actorId, grantId, action, status: "executed",
        saleId: request.saleRef, payloadHash: hashPayload(request) }, select: { stateVersion: true },
    });
    if (!approved) return false;
    const { getMcpDb } = await import("@/lib/mcp/db/restricted");
    const fresh = await liveWriter(getMcpDb(), actorId, grantId);
    const current = await plan(prisma, fresh, request, { row, window });
    return approved.stateVersion === reviewedState(current).stateVersion;
  } catch { return false; }
}

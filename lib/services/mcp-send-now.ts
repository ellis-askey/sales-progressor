import "server-only";
import type { OutboundEmailQueue } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { PARKED } from "@/lib/email/pending-claim";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { isMcpDeliveryLive } from "./mcp-controls";
import { buildTxWhere } from "./automated-emails-scope";
import { currentSale, liveWriter, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { canClaimNow, checkNow, claimNow, dispatchNow } from "./pending-email";
import { plainMailCopy } from "./mcp-mail-preview";

const schema = z.object({
  operation: z.literal("send_now"), saleRef: z.string().min(1), emailRef: z.string().min(1), reviewRef: z.string().min(1),
}).strict();
export type SendNowRequest = z.infer<typeof schema>;
const refused = () => new FileRefusal("Check Auto emails. Choose a current, unsent client email and check the recipient’s preferences.");

type Pending = Pick<OutboundEmailQueue, "id" | "emailType" | "recipientEmail" | "scheduledFor" | "createdAt" | "editedAt" | "payload">;
export function pendingReference(row: Pending, contact: { id: string; name: string | null; roleType: string; buyerRoundId: string | null },
  file: { id: string; propertyAddress: string; agentUserId: string | null; assignedUserId: string | null; activeBuyerRoundId: string | null }) {
  return hashPayload([row.id, row.emailType, row.recipientEmail, row.scheduledFor.toISOString(), row.createdAt.toISOString(),
    row.editedAt?.toISOString(), row.payload, contact.id, contact.name, contact.roleType, contact.buyerRoundId,
    file.id, file.propertyAddress, file.agentUserId, file.assignedUserId, file.activeBuyerRoundId]);
}

async function plan(db: SaleDb, fresh: SaleClient, request: SendNowRequest, claimed?: OutboundEmailQueue) {
  const { sale, who } = await currentSale(db, fresh, request.saleRef);
  const role = who.role;
  if (sale.status !== "active" || !(role === "director" || (role === "negotiator" && sale.agentUserId === who.id) ||
      (role === "sales_progressor" && sale.assignedUserId === who.id))) throw refused();
  const scope = buildTxWhere({ role, userId: who.id, agencyId: who.agencyId, accessScope: fresh.scope, fileId: sale.id });
  const row = await db.outboundEmailQueue.findFirst({
    where: { id: request.emailRef, recipientContact: { propertyTransactionId: sale.id, transaction: scope },
      emailType: { in: ["CLIENT_CHASE", "MILESTONE_CONFIRMATION", "READY_TO_EXCHANGE", "COMPLETION_PACK"] } },
  });
  if (!row || row.deferredCount || (claimed && row.scheduledFor.getTime() !== PARKED.getTime())) throw refused();
  // The only change allowed between approval and handoff is our own claim.
  if (claimed) row.scheduledFor = claimed.scheduledFor;
  if (!canClaimNow(row)) throw refused();
  const live = await isMcpDeliveryLive();
  const verified = await checkNow(db, row, sale.id, !live);
  if (!verified.ok) throw new FileRefusal(verified.error);
  const { contact, payload } = verified;
  if (!["vendor", "purchaser"].includes(contact.roleType) || "mcpRetry" in payload || "digestOverride" in payload ||
      pendingReference(row, contact, sale) !== request.reviewRef) throw refused();
  const subject = plainMailCopy(payload.subject as string);
  const body = plainMailCopy(payload.text as string);
  if (!body.trim() || !subject.trim()) throw refused();
  return {
    row,
    heading: "Send this client email now",
    queueEdit: request,
    rows: [
      { label: "Property", value: sale.propertyAddress }, { label: "Recipient", value: contact.name },
      { label: "Address", value: row.recipientEmail }, { label: "Subject", value: subject },
      { label: "Original schedule", value: row.scheduledFor.toISOString() },
      { label: "Effect", value: live ? "Send this one email immediately. There is no undo. Secure links stay in the email." :
        "Testing only. Nothing will be sent. The existing schedule stays in place." },
    ],
    bodyLabel: "Message", body, state: { request, sale, contact, live, role, actor: who.id, source: row.sourceId },
    save: async () => {
      if (!live) return { note: "Send now held for testing. The existing schedule is unchanged.",
        result: { saved: false, sent: false, delivered: false, delivery: "intercepted_held" } };
      if (!await claimNow(db, row)) throw refused();
      return { note: "Reserved for sending. Delivery unconfirmed.", result: { claimed: true } };
    },
  };
}

export async function currentSendNowReview(ctx: SaleClient, request: SendNowRequest) {
  return reviewedState(await plan(prisma, ctx, schema.parse(request))).display;
}

export async function requestSendNow(ctx: SaleClient, input: Record<string, unknown>, approvalRef?: string) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fileReply("Choose one queued email. Leave out dates and edits.", { applicable: false });
  const request = parsed.data;
  const pending: { reviewed?: Awaited<ReturnType<typeof plan>> } = {};
  const reply = await reviewSaleChange(ctx, "manage_pending_email", request, approvalRef, async (db, fresh) => {
    pending.reviewed = await plan(db, fresh, request);
    return pending.reviewed;
  });
  const original = pending.reviewed;
  if (!approvalRef || !original || JSON.parse(reply.content[1].text).claimed !== true) return reply;
  // No network side effect in the approval transaction. A rollback, replay
  // or losing write must never reach the transport.
  try {
    const result = await dispatchNow(original.row, request.saleRef, async () => {
      try {
        const fresh = await liveWriter(ctx.mcp, ctx.actor.userId, ctx.actor.grantId!);
        const final = await plan(prisma, fresh, request, original.row);
        return reviewedState(original).stateVersion === reviewedState(final).stateVersion;
      } catch { return false; }
    });
    if (!result.ok) return fileReply(result.error, { executed: false, delivered: false, delivery: "check_in_tsp" });
    return fileReply("Sent to the email provider. Delivery is unconfirmed.", {
      executed: true, sent: true, delivered: false, delivery: "unconfirmed",
    });
  } catch {
    return fileReply("Sending status uncertain. Check Auto emails before taking further action.", {
      executed: null, sent: null, delivered: false, delivery: "unknown",
    });
  }
}

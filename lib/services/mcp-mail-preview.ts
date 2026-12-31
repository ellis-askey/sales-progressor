import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { htmlToText } from "@/lib/chase/rich-text";
import { rebuildEmailHtml } from "@/lib/email/queued-edit";
import { queueDelivery } from "@/lib/email/queue-delivery";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { buildTxWhere, emailScopeForFiles } from "./automated-emails-scope";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";

const refused = () => new FileRefusal("Check this message, its recipient and your current access in Auto emails.");
type File = { id: string; activeBuyerRoundId: string | null; agentUserId: string | null;
  assignedUserId: string | null; propertyAddress: string;
  activeBuyerRound?: { roundNumber: number; createdAt: Date } | null };

// The restricted connection cannot read BuyerRound. Use the app only to
// reject older messages for the exact file and round already checked by RLS.
// During a write, currentSale supplied these fields in the approval transaction.
async function checkDate(file: File, createdAt: Date) {
  if (!file.activeBuyerRoundId) return;
  const round = file.activeBuyerRound === undefined
    ? (await prisma.propertyTransaction.findFirst({
        where: { id: file.id, activeBuyerRoundId: file.activeBuyerRoundId, isDemo: false, status: { not: "draft" } },
        select: { activeBuyerRound: { select: { createdAt: true, roundNumber: true } } },
      }))?.activeBuyerRound
    : file.activeBuyerRound;
  if (!round || (round.roundNumber > 1 && createdAt < round.createdAt)) throw refused();
}
const links = /(?:https?:\/\/|www\.|\/(?:portal|respond|unsubscribe|pause|s|verify|invite|claim)\/)\S+/gi;
const clean = (value: string) => value.replace(links, "[link kept in TSP]");
const secure = /(?:\b(?:password|passcode|one.time code|verification code|sort code|account number|card number|security code)\b|(?:\d[ -]?){13,19}\b)/i;
export function plainMailCopy(value: string) {
  const withoutStyle = value.replace(/<(style|script|head)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const text = clean(htmlToText(withoutStyle));
  if (secure.test(text)) throw refused();
  return text;
}
const editSchema = z.object({
  saleRef: z.string().min(1), emailRef: z.string().min(1), reviewRef: z.string().min(1),
  operation: z.literal("edit"), subject: z.string().trim().min(1).max(240).regex(/^[^\r\n]+$/),
  text: z.string().trim().min(1).max(12000),
}).strict();

// The native detail drawer is narrower than the feed for assigned negotiators.
// Use the caller's already scoped file for reads, renew it for each review and write.
async function queued(db: SaleDb, file: File, who: Pick<McpIdentityRow, "id" | "role">, emailRef: string) {
  if (!(who.role === "director" || (who.role === "negotiator" && file.agentUserId === who.id) ||
      (who.role === "sales_progressor" && file.assignedUserId === who.id))) throw refused();
  const row = await db.outboundEmailQueue.findFirst({
    where: { id: emailRef, recipientUserId: null, AND: [emailScopeForFiles([file]).queueScope],
      emailType: { in: ["CLIENT_CHASE", "MILESTONE_CONFIRMATION", "READY_TO_EXCHANGE", "COMPLETION_PACK"] } },
    select: { id: true, emailType: true, sourceId: true, scheduledFor: true, sentAt: true, editedAt: true, createdAt: true,
      deliveredAt: true, bouncedAt: true, blockedAt: true, deferredAt: true, openedAt: true, errorAt: true, errorMessage: true,
      recipientEmail: true, outboundMessageId: true, payload: true,
      recipientContact: { select: { id: true, name: true, roleType: true, buyerRoundId: true, propertyTransactionId: true, email: true,
        unsubscribedAt: true, emailBouncedAt: true, emailsPausedAt: true, chasesPausedUntil: true,
        transaction: { select: { clientEmailsPaused: true, status: true } } } } },
  });
  const contact = row?.recipientContact;
  if (!row || !contact || contact.propertyTransactionId !== file.id ||
      !["vendor", "purchaser"].includes(contact.roleType) ||
      (contact.roleType === "purchaser" && contact.buyerRoundId !== file.activeBuyerRoundId) ||
      !row.payload || Array.isArray(row.payload) || typeof row.payload !== "object") throw refused();
  const [source, recipient] = row.sourceId.split(":");
  if (source !== file.id || (row.emailType === "CLIENT_CHASE" && recipient !== contact.id)) throw refused();
  await checkDate(file, row.createdAt);
  const payload = row.payload;
  if (typeof payload.subject !== "string" || typeof payload.text !== "string") throw refused();
  const status = queueDelivery(row).status;
  if (status === "Not sent" || status === "Cancelled") throw refused();
  const now = new Date();
  const actionLinks = [payload.respondUrl, payload.pauseUrl, payload.unsubscribeUrl];
  const isControl = (line: string) => actionLinks.some(url => typeof url === "string" && url && line.includes(url));
  const lines = payload.text.split(/\r?\n/);
  const controls = lines.filter(isControl);
  const prose = lines.filter(line => !isControl(line)).join("\n").trim();
  const canEdit = row.emailType === "CLIENT_CHASE" && status === "Pending" && !row.outboundMessageId &&
    !row.openedAt && !row.deferredAt && !row.errorMessage && !("mcpRetry" in payload) &&
    row.scheduledFor > now && row.scheduledFor.getUTCFullYear() < 2999 &&
    contact.transaction.status === "active" && !contact.transaction.clientEmailsPaused &&
    contact.email?.trim().toLowerCase() === row.recipientEmail.trim().toLowerCase() &&
    !contact.unsubscribedAt && !contact.emailBouncedAt && !contact.emailsPausedAt &&
    (!contact.chasesPausedUntil || contact.chasesPausedUntil <= now) &&
    typeof payload.agencyName === "string" && !!payload.agencyName.trim() &&
    actionLinks.every(url => typeof url === "string" && /^https?:\/\//i.test(url)) &&
    clean(prose) === prose && clean(payload.subject) === payload.subject;
  const preview = { subject: plainMailCopy(payload.subject), text: plainMailCopy(payload.text),
    type: row.emailType, recipient: contact.name, recipientEmail: row.recipientEmail, scheduledFor: row.scheduledFor,
    editedAt: row.editedAt, sentAt: row.sentAt, status: status === "Sent" ? row.deferredAt ? "Deferred" : "Delivery unconfirmed" : status,
    copy: row.emailType === "MILESTONE_CONFIRMATION" ? "Individual update. Several updates can share a digest." : "Stored text",
    canEdit: !!canEdit, ...(canEdit ? { editableText: plainMailCopy(prose), reviewRef: hashPayload({ row, actor: who.id, file: file.id }) } : {}),
  };
  return { preview, row, contact, payload, controls, prose };
}

export async function readMailPreview(db: SaleDb, file: File, who: McpIdentityRow, source: "queue" | "message", emailRef: string) {
  if (source === "queue") return (await queued(db, file, who, emailRef)).preview;
  const msg = await db.outboundMessage.findFirst({
    where: { id: emailRef, type: "outbound", AND: [emailScopeForFiles([file]).solicitorScope],
      OR: [{ buyerRoundId: null }, { buyerRoundId: file.activeBuyerRoundId }] },
    select: { recipientName: true, recipientEmail: true, subject: true, sentEmailHtml: true, content: true,
      status: true, createdAt: true, deliveredAt: true, sentAt: true, failedAt: true },
  });
  if (!msg || (!msg.sentAt && !msg.failedAt)) throw refused();
  await checkDate(file, msg.createdAt);
  const status = msg.failedAt || msg.status === "failed" ? "Failed" : msg.status === "bounced" ? "Bounced" :
    msg.deliveredAt || ["delivered", "opened", "clicked"].includes(msg.status) ? "Delivered" : "Delivery unconfirmed";
  return { type: "SOLICITOR_CHASE", recipient: msg.recipientName, recipientEmail: msg.recipientEmail,
    subject: plainMailCopy(msg.subject ?? "(no subject)"), text: plainMailCopy(msg.sentEmailHtml || msg.content || ""),
    copy: msg.sentEmailHtml ? "Text from the stored email" : "Stored summary only. Original wording unavailable.",
    canEdit: false, status, sentAt: msg.sentAt };
}

export type QueueEdit = z.infer<typeof editSchema> | import("./mcp-send-now").SendNowRequest | import("./mcp-next-chase").NextChase | import("./mcp-confirm-review").ReviewUpdates;

export function assertPlainEdit(subject: string, text: string) {
  for (const copy of [subject, text]) {
    if (secure.test(copy) || clean(copy) !== copy || /[<>\u0000]|\[link kept in TSP\]/i.test(copy)) {
      throw new FileRefusal("Use plain wording. Keep secure details and links in TSP.");
    }
  }
}

async function planEdit(db: SaleDb, fresh: SaleClient, request: z.infer<typeof editSchema>) {
  const { sale, who } = await currentSale(db, fresh, request.saleRef);
  const role = who.role;
  if (role !== "director" && role !== "negotiator" && role !== "sales_progressor") throw refused();
  const scope = buildTxWhere({ role, userId: who.id, agencyId: who.agencyId, accessScope: fresh.scope, fileId: sale.id });
  if (!await db.propertyTransaction.findFirst({ where: { AND: [{ id: sale.id }, scope] }, select: { id: true } })) throw refused();
  const { row, preview, contact, payload, controls, prose } = await queued(db, sale, who, request.emailRef);
  const { subject, text } = request;
  if (!preview.canEdit || !preview.reviewRef || preview.reviewRef !== request.reviewRef ||
      (subject === payload.subject && text === prose)) throw refused();
  assertPlainEdit(subject, text);
  const nextText = controls.length ? text + "\n\n" + controls.join("\n") : text;
  const html = await rebuildEmailHtml(row, sale.agencyId, subject, nextText);
  if (!html) throw refused();
  const live = await isMcpDeliveryLive();
  return {
    heading: "Edit this queued client chase",
    queueEdit: request,
    rows: [
      { label: "Property", value: sale.propertyAddress }, { label: "Recipient", value: contact.name },
      { label: "Address", value: row.recipientEmail }, { label: "Scheduled", value: row.scheduledFor.toISOString() },
      { label: "Previous subject", value: preview.subject }, { label: "New subject", value: subject },
      { label: "Links", value: "TSP keeps the original response, pause and unsubscribe links." },
      { label: "Effect", value: live ? "Change this pending message only. Keep the existing schedule." :
        "Testing only. The queued message stays unchanged." },
    ],
    bodyLabel: "New message", body: text, state: { request, sale, live, rendered: hashPayload(html) },
    save: async () => {
      if (!live) return { note: "Edit held for testing. The original queue entry is unchanged.",
        result: { saved: false, sent: false, delivery: "intercepted_held" } };
      const updated = await db.outboundEmailQueue.updateMany({
        where: { id: row.id, emailType: "CLIENT_CHASE", recipientContactId: contact.id,
          sentAt: null, errorAt: null, errorMessage: null, editedAt: row.editedAt, recipientEmail: row.recipientEmail,
          scheduledFor: { equals: row.scheduledFor, gt: new Date() }, payload: { equals: payload as Prisma.InputJsonObject } },
        data: { payload: { ...payload, subject, text: nextText, html } as Prisma.InputJsonObject,
          editedById: who.id, editedAt: new Date() },
      });
      if (updated.count !== 1) throw refused();
      return { note: "Saved the edited chase. It remains scheduled. Check delivery separately.",
        result: { saved: true, sent: false, scheduledFor: row.scheduledFor.toISOString() } };
    },
  };
}

export async function currentEditReview(ctx: SaleClient, request: QueueEdit) {
  if (request.operation === "edit_update" || request.operation === "remove_update" || request.operation === "cancel_updates" || request.operation === "send_updates") {
    const { currentUpdatesReview } = await import("./mcp-confirm-review");
    return currentUpdatesReview(ctx, request);
  }
  if (request.operation === "send_now") {
    const { currentSendNowReview } = await import("./mcp-send-now");
    return currentSendNowReview(ctx, request);
  }
  if (request.operation !== "edit") {
    const { currentNextChaseReview } = await import("./mcp-next-chase");
    return currentNextChaseReview(ctx, request);
  }
  const plan = await planEdit(prisma, ctx, editSchema.parse(request));
  return reviewedState(plan).display;
}

export async function requestMailEdit(ctx: SaleClient, input: Record<string, unknown>, approvalRef?: string) {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return fileReply("Use the selected chase, its review reference, subject and plain text only.", { applicable: false });
  const request = parsed.data;
  const result = await reviewSaleChange(ctx, "manage_pending_email", request, approvalRef, (db, fresh) => planEdit(db, fresh, request));
  if (approvalRef && JSON.parse(result.content[1].text).saved === true) {
    try {
      revalidatePath("/agent/automated-emails");
      revalidatePath("/agent/transactions/" + request.saleRef);
    } catch { /* The isolated server has no Next cache. */ }
  }
  return result;
}

import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { deliveryFields, queueDelivery } from "@/lib/email/queue-delivery";
import { toUKDateStr } from "@/lib/utils";
import { rollToWorkingDay, isWorkingDay } from "@/lib/emails/working-hours";
import { buildTxWhere } from "@/lib/services/automated-emails-scope";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { reviewedFileChange, FileRefusal, fileReply, type FileContext } from "@/lib/mcp/actions/reviewed-file";

type MailContext = FileContext & { identity: McpIdentityRow };
type Tx = Prisma.TransactionClient;
const ref = z.string().min(1).max(128);
const changeShape = {
  saleRef: ref, emailRef: ref, reviewRef: ref.describe("Use the reference from get_pending_emails for this message."),
  operation: z.enum(["move", "cancel"]),
  date: z.string().date().optional().describe("Move only. UK date from tomorrow onwards. TSP rolls forward to a working day."),
};
type Change = { saleRef: string; emailRef: string; reviewRef: string; operation: "move" | "cancel"; date?: string };
const unavailable = () => new FileRefusal("This message is no longer available to change. Check Auto emails in TSP.");

// Use the Auto emails book, which can be narrower than ordinary file access.
// For agencies, having a matching non-draft self-managed file also satisfies
// the self-managed history gate. Never count projected future chase events.
async function book(tx: Tx, ctx: MailContext, saleRef?: string) {
  const { id, role, agencyId } = ctx.identity;
  if (role !== "director" && role !== "negotiator" && role !== "sales_progressor") throw unavailable();
  const where = buildTxWhere({ role, userId: id, agencyId, accessScope: ctx.scope, fileId: saleRef });
  const files = await tx.propertyTransaction.findMany({
    where: { AND: [scopeTransactionWhere(ctx.scope), where, { status: { not: "draft" }, isDemo: false }] },
    select: { id: true, activeBuyerRoundId: true, propertyAddress: true, assignedUserId: true, agentUserId: true },
  });
  if (saleRef && !files.length) throw unavailable();
  return files;
}

type Files = Awaited<ReturnType<typeof book>>;
function pendingWhere(files: Files): Prisma.OutboundEmailQueueWhereInput {
  return {
    sentAt: null, errorAt: null, recipientUserId: null,
    // Same contact-to-sale join as the automated feed. A purchaser must
    // belong to a live round. Check the exact parent again before returning.
    recipientContact: {
      propertyTransactionId: { in: files.map(f => f.id) },
      OR: [{ roleType: { not: "purchaser" } }, { buyerRoundId: null },
        { buyerRoundId: { in: files.flatMap(f => f.activeBuyerRoundId ? [f.activeBuyerRoundId] : []) } }],
    },
  };
}

const selection = {
  id: true, emailType: true, recipientEmail: true, scheduledFor: true, editedAt: true, createdAt: true,
  recipientContact: { select: { id: true, name: true, roleType: true, buyerRoundId: true, propertyTransactionId: true } },
} as const;
type Queued = Prisma.OutboundEmailQueueGetPayload<{ select: typeof selection }>;

function describe(row: Queued, file: Files[number] | undefined) {
  const contact = row.recipientContact;
  if (!file || !contact || contact.propertyTransactionId !== file.id ||
    (contact.roleType === "purchaser" && contact.buyerRoundId !== file.activeBuyerRoundId)) return null;
  const claimed = row.scheduledFor.getUTCFullYear() >= 2999;
  const controlled = row.emailType.startsWith("MCP_");
  return {
    emailRef: row.id, saleRef: file.id, address: file.propertyAddress,
    category: row.emailType, recipient: contact.name, email: row.recipientEmail, scheduledFor: row.scheduledFor.toISOString(),
    scheduledDay: toUKDateStr(row.scheduledFor), reviewRef: hashPayload({ row, file }),
    canMove: !claimed && !controlled && row.scheduledFor.getTime() > Date.now(),
    canCancel: !claimed && !controlled,
    restriction: controlled ? "Check the assistant delivery hold in TSP." : claimed ? "Check sending status in TSP." : null,
  };
}

async function prepare(tx: Tx, ctx: MailContext, request: Change) {
  const { saleRef, emailRef, operation, date } = request;
  const files = await book(tx, ctx, saleRef);
  const file = files[0];
  if (!await ctx.canOpen(file)) throw unavailable();
  const record = await tx.outboundEmailQueue.findFirst({
    where: { ...pendingWhere(files), id: emailRef }, select: { ...selection, payload: true },
  });
  if (!record) throw unavailable();
  const { payload, ...row } = record;
  const summary = describe(row, file);
  if (!row || !summary || summary.reviewRef !== request.reviewRef) throw unavailable();
  const moving = operation === "move";
  if (!summary.canCancel || (moving && !summary.canMove)) throw unavailable();
  if (moving !== !!date || (date && date <= toUKDateStr(new Date()))) {
    throw new FileRefusal("For a move choose tomorrow or later. For cancellation leave the date out.");
  }
  const when = date ? rollToWorkingDay(new Date(date + "T00:00:00Z")) : null;
  if (when && (!isWorkingDay(when) || when.getUTCFullYear() >= 2999)) throw new FileRefusal("Choose a working day.");
  if (when?.getTime() === row.scheduledFor.getTime()) throw new FileRefusal("The email already has that scheduled time.");
  const rows = [
    { label: "Property", value: file.propertyAddress }, { label: "Recipient", value: summary.recipient },
    { label: "Address", value: summary.email }, { label: "Email type", value: row.emailType },
    { label: "Message reference", value: row.id },
    { label: "Current schedule", value: summary.scheduledFor }, { label: "Queued", value: row.createdAt.toISOString() },
    ...(when ? [{ label: "Requested date", value: date! }, { label: "New schedule", value: when.toISOString() }] : []),
  ];
  const consequence = when
    ? "Move this pending email to " + toUKDateStr(when) + ". TSP will still check whether it can be sent."
    : "Cancel this pending email. This leaves future reminders and other messages unchanged.";
  return {
    state: { reviewRef: summary.reviewRef, when, content: hashPayload(payload) }, rows, consequence,
    apply: async () => {
      // An already due message may have been fetched by a delivery worker.
      // Never offer to move it or release a parked, intercepted or claimed row.
      const result = await tx.outboundEmailQueue.updateMany({
        where: { ...pendingWhere(files), id: row.id, recipientContactId: row.recipientContact!.id,
          recipientEmail: row.recipientEmail, editedAt: row.editedAt, emailType: row.emailType,
          scheduledFor: { equals: row.scheduledFor, ...(when ? { gt: new Date() } : {}) } },
        data: when ? { scheduledFor: when } : { errorAt: new Date(), errorMessage: "Cancelled by " + (ctx.identity.name || ctx.identity.email || "an agent") },
      });
      if (result.count !== 1) throw unavailable();
      return when ? "Email moved to " + toUKDateStr(when) + ". Delivery is still pending." : "Pending email cancelled.";
    },
  };
}

export function registerPendingMailTools(server: McpServer, ctx: MailContext) {
  server.registerTool("get_email_activity", {
    description: "Check recent client email queue outcomes on one eligible sale, including paused, opted-out or failed attempts. " +
      "Rows can share a single digest. Only Delivered confirms delivery. Excludes solicitor messages. Never retry a withheld email.",
    inputSchema: { saleRef: ref, limit: z.number().int().min(1).max(100).optional(), offset: z.number().int().min(0).optional() },
  }, async ({ saleRef, limit = 25, offset = 0 }) => {
    const correlationId = randomUUID();
    const audit = (outcome: string) => recordPersistentAudit(ctx.mcp, {
      correlationId, actorUserId: ctx.actor.userId, agencyId: ctx.actor.agency, tool: "get_email_activity", saleId: saleRef, outcome,
    });
    try {
      const data = await ctx.mcp.withScope(ctx.scope, async tx => {
        const files = await book(tx, ctx, saleRef);
        const [file] = files;
        if (!await ctx.canOpen(file)) throw unavailable();
        const rows = await tx.outboundEmailQueue.findMany({
          where: {
            recipientUserId: null, recipientContact: pendingWhere(files).recipientContact,
            OR: [{ sentAt: { not: null } }, { errorAt: { not: null } }],
          },
          select: { ...deliveryFields, id: true, emailType: true, createdAt: true, recipientContact: selection.recipientContact },
          orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: limit + 1, skip: offset,
        });
        const items = rows.slice(0, limit).flatMap(row => {
          const contact = row.recipientContact;
          if (!contact || contact.propertyTransactionId !== file.id ||
              (contact.roleType === "purchaser" && contact.buyerRoundId !== file.activeBuyerRoundId)) return [];
          const result = queueDelivery(row);
          return [{
            emailRef: row.id, recipient: contact.name, type: row.emailType, recordedAt: row.errorAt ?? row.sentAt,
            status: result.status === "Sent" ? "Delivery unconfirmed" : result.status, reason: result.reason,
          }];
        });
        return { items, nextOffset: rows.length > limit ? offset + limit : null };
      });
      await audit("ok");
      return fileReply("Queue entries by creation date. Check the reason before following up. Respect pauses and opt-outs.", data);
    } catch {
      await audit("denied").catch(() => {});
      return fileReply("Auto emails unavailable for this request.", { available: false });
    }
  });
  server.registerTool("get_pending_emails", {
    description: "List actual pending Auto emails by scheduled time for one eligible sale or the current Auto emails book. " +
      "Excludes forecast chases. Check canMove and canCancel. Never claim a queued email has been sent.",
    inputSchema: { saleRef: ref.optional(), limit: z.number().int().min(1).max(100).optional(), offset: z.number().int().min(0).optional() },
  }, async ({ saleRef, limit = 25, offset = 0 }) => {
    const correlationId = randomUUID();
    const audit = (outcome: string) => recordPersistentAudit(ctx.mcp, {
      correlationId, actorUserId: ctx.actor.userId, agencyId: ctx.actor.agency, tool: "get_pending_emails", saleId: saleRef, outcome,
    });
    try {
      const data = await ctx.mcp.withScope(ctx.scope, async tx => {
        const files = await book(tx, ctx, saleRef);
        const byId = new Map(files.map(file => [file.id, file]));
        const rows = await tx.outboundEmailQueue.findMany({
          where: pendingWhere(files), select: selection, orderBy: [{ scheduledFor: "asc" }, { id: "asc" }],
          take: limit + 1, skip: offset,
        });
        const items = rows.slice(0, limit).flatMap(row => {
          const item = describe(row, byId.get(row.recipientContact?.propertyTransactionId ?? ""));
          return item ? [item] : [];
        });
        return { items, nextOffset: rows.length > limit ? offset + limit : null };
      });
      await audit("ok");
      return fileReply("Stored schedules only. Refresh before any change. Delivery checks still apply.", data);
    } catch {
      await audit("denied").catch(() => {});
      return fileReply("Auto emails unavailable for this request.", { available: false });
    }
  });
  const run = (request: Change, approvalRef?: string) => reviewedFileChange(ctx, {
    action: "manage_pending_email", heading: request.operation === "move" ? "Move a pending email" : "Cancel a pending email",
    request, load: tx => prepare(tx, ctx, request),
  }, approvalRef);
  server.registerTool("preview_manage_pending_email", {
    description: "Review moving a future queued email to another working day or cancelling a pending one. " +
      "Use get_pending_emails first. No immediate send. Check the recipient and any adjusted date in TSP.",
    inputSchema: changeShape,
  }, async args => run(args));
  server.registerTool("manage_pending_email", {
    description: "Apply the unchanged preview_manage_pending_email request once after human approval in TSP.",
    inputSchema: { ...changeShape, approvalRef: ref },
  }, async ({ approvalRef, ...request }) => run(request, approvalRef));
}

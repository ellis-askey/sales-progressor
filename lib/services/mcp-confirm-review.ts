import "server-only";
import type { OutboundEmailQueue } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { waitingMail, pendingSnapshot } from "@/lib/email/pending-claim";
import { rebuildEmailHtml } from "@/lib/email/queued-edit";
import { assembleMilestoneDigest, collapseBilateralPairs, type MilestoneDigestPayload } from "@/lib/email/milestone-digest";
import { groupByRecipient, decideSendForGroup, drainMilestoneDigestsForFile } from "@/lib/email/milestone-digest-drain";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { cancelUpdates, editDigest, recordSentUpdates, sameDigestWindow } from "./confirm-review-queue";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, liveWriter, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { checkNow } from "./pending-email";
import { assertPlainEdit, plainMailCopy } from "./mcp-mail-preview";

const selection = { saleRef: z.string().min(1), emailRef: z.string().min(1), reviewRef: z.string().min(1) };
const schema = z.discriminatedUnion("operation", [
  z.object({ ...selection, operation: z.literal("edit_update"), subject: z.string().trim().min(1).max(240).regex(/^[^\n\r]+$/),
    text: z.string().trim().min(1).max(12000) }).strict(),
  z.object({ ...selection, operation: z.literal("remove_update") }).strict(),
  z.object({ ...selection, operation: z.literal("cancel_updates") }).strict(),
  z.object({ ...selection, operation: z.literal("send_updates") }).strict(),
]);
export type ReviewUpdates = z.infer<typeof schema>;
type Row = OutboundEmailQueue;
type Viewer = Awaited<ReturnType<typeof currentSale>>;
const refused = () => new FileRefusal("Check the current recipients and queued updates on this sale in TSP.");
const asPayload = (row: Row) => row.payload as unknown as MilestoneDigestPayload;

function signature(value: unknown) {
  // Preserve actual timestamps, including the date just reviewed.
  return hashPayload(JSON.parse(JSON.stringify(value)));
}

async function groupFor(db: SaleDb, viewer: Viewer, contactId: string, rows: Row[], live: boolean) {
  const { sale, who } = viewer;
  const person = await db.contact.findFirst({
    where: { id: contactId, propertyTransactionId: sale.id },
    select: { id: true, name: true, roleType: true, portalToken: true, buyerRoundId: true },
  });
  if (!person?.portalToken || !["purchaser", "vendor"].includes(person.roleType)) throw refused();
  let canSend = true;
  for (const row of rows) {
    const check = await checkNow(db, row, sale.id, !live);
    // Pauses and opt-outs still permit stopping an otherwise current
    // message, without treating that as approval to send or edit it.
    if (!check.ok) {
      if (!["suppressed:unsubscribed", "suppressed:paused", "suppressed:step_confirm_paused"].includes(check.code)) throw refused();
      canSend = false;
    }
    if (row.recipientContactId !== contactId || row.recipientUserId || row.outboundMessageId ||
        row.deliveredAt || row.bouncedAt || row.openedAt || row.blockedAt || row.deferredAt || row.deferredCount ||
        row.errorMessage || !row.payload || typeof row.payload !== "object" || "mcpRetry" in row.payload) throw refused();
    const p = asPayload(row);
    if (typeof p.subject !== "string" || typeof p.text !== "string" || !p.milestoneCode || row.sourceId !== sale.id + ":" + p.milestoneCode || p.address !== sale.propertyAddress ||
        p.recipientSide !== person.roleType || !p.html || typeof p.portalUrl !== "string" ||
        !p.portalUrl.endsWith("/portal/" + person.portalToken + "/progress")) throw refused();
  }
  const payloads = rows.map(asPayload);
  const decision = decideSendForGroup(rows);
  const message = decision.mode === "digest" ? decision.assembled : decision.payload;
  const subject = plainMailCopy(message.subject);
  const text = plainMailCopy(message.text);
  if (!subject || !text || /[\r\n]/.test(message.subject) || [subject, text].some(s => s.includes(person.portalToken!))) throw refused();
  const emailRef = signature(["recipient", sale.id, contactId]);
  const updates = [];
  if (rows.length > 1) {
    // The tray joins two halves of the same event. Removing the resulting
    // line must remove every underlying row, including after a text edit.
    const assembled = assembleMilestoneDigest(payloads);
    const parts = [...assembled.acted.items, ...assembled.counterpart.items];
    const paired = collapseBilateralPairs(payloads.map(p => p.milestoneCode), payloads[0].recipientSide);
    for (const item of parts) {
      const pair = paired.find(p => p.milestoneCode === item.milestoneCode);
      const ids = rows.filter(r => asPayload(r).milestoneCode === item.milestoneCode ||
        pair?.absorbedCodes.includes(asPayload(r).milestoneCode)).map(r => r.id).sort();
      if (ids.length && parts.length > 1) updates.push({ ids, line: item.line, emailRef: signature(["bullet", emailRef, ids]) });
    }
  }
  const canEdit = rows.length > 1 || (who.role === "director" && who.agencyId === sale.agencyId) ||
    (who.role === "negotiator" && who.agencyId === sale.agencyId && sale.agentUserId === who.id) ||
    (who.role === "sales_progressor" && sale.assignedUserId === who.id);
  const view = { emailRef, recipient: person.name, role: person.roleType, address: rows[0].recipientEmail,
    subject, text, canSend, canEdit: canSend && canEdit && sameDigestWindow(rows), combined: rows.length > 1, scheduledFor: rows.map(r => r.scheduledFor.toISOString()),
    edited: rows.some(r => r.editedAt !== null), steps: payloads.map(p => p.milestoneCode),
    removable: updates.map(({ line, emailRef }) => ({ line, emailRef })) };
  return { rows, view, updates, contactId, fingerprint: signature([rows, person, view]) };
}

async function tray(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const viewer = await currentSale(db, ctx, saleRef);
  const { sale, who } = viewer;
  const live = await isMcpDeliveryLive();
  const rows = await db.outboundEmailQueue.findMany({
    where: { emailType: "MILESTONE_CONFIRMATION", ...waitingMail, recipientContact: { propertyTransactionId: sale.id } },
    orderBy: [{ scheduledFor: "asc" }, { id: "asc" }],
  });
  const groups = [];
  for (const [contactId, pending] of groupByRecipient(rows)) groups.push(await groupFor(db, viewer, contactId, pending, live));
  const reviewRef = signature([who.id, who.role, sale, groups.map(g => g.fingerprint), live]);
  const batchRef = signature(["batch", reviewRef]);
  return { sale, who, live, groups, rows, reviewRef, batchRef };
}

export async function readUpdateTray(ctx: SaleClient, saleRef: string) {
  const batch = await tray(prisma, ctx, saleRef);
  const { sale, who } = await currentSale(prisma, ctx, saleRef);
  if (signature([sale, who.role]) !== signature([batch.sale, batch.who.role])) throw refused();
  return { available: true, saleRef, address: sale.propertyAddress, totalUpdates: batch.rows.length,
    canSendBatch: !!batch.rows.length && batch.groups.every(g => g.view.canSend),
    recipients: batch.groups.map(g => g.view), ...(batch.rows.length ? { reviewRef: batch.reviewRef, batchRef: batch.batchRef } : {}) };
}

function invalidate(sale: string) {
  try {
    revalidatePath("/agent/transactions/" + sale, "page");
    revalidatePath("/agent/automated-emails");
  } catch { /* The isolated approval worker has no Next cache. */ }
}

async function prepare(db: SaleDb, fresh: SaleClient, request: ReviewUpdates) {
  const batch = await tray(db, fresh, request.saleRef);
  const { rows, sale, who, live, groups, batchRef, reviewRef } = batch;
  if (!rows.length || request.reviewRef !== reviewRef) throw refused();
  const target = groups.find(g => g.view.emailRef === request.emailRef);
  const parent = groups.find(g => g.updates.some(u => u.emailRef === request.emailRef));
  const removed = parent?.updates.find(u => u.emailRef === request.emailRef);
  const entire = request.emailRef === batchRef;
  let heading: string;
  let effect: string;
  let cancelIds: string[] = [];
  const describe = (view: typeof groups[number]["view"]) =>
    [view.recipient + " (" + view.role + ") <" + view.address + ">", view.scheduledFor.join(", "), view.subject, view.text].join("\n");
  let body = (entire ? groups : groups.filter(g => g === target || g === parent)).map(g => describe(g.view)).join("\n\n");
  const sending = request.operation === "send_updates";
  if (sending) {
    if (!entire || groups.some(g => !g.view.canSend)) throw refused();
    heading = "Send all reviewed client updates now";
    effect = "Send one email per recipient now. Cannot be undone. Delivery is not confirmed.";
  } else if (request.operation === "edit_update") {
    if (!target?.view.canEdit || (request.subject === target.view.subject && request.text === target.view.text)) throw refused();
    assertPlainEdit(request.subject, request.text);
    heading = "Edit the pending " + (target.view.combined ? "combined email" : "step email");
    effect = "Replace this recipient’s words. Keep secure portal access and the schedule. No immediate send.";
    body = "Original\n" + body + "\n\nReplacement\n" + request.subject + "\n" + request.text;
  } else {
    if (request.operation === "remove_update") {
      if (!removed || !parent) throw refused();
      cancelIds = removed.ids;
      heading = "Remove this update from the combined email";
      effect = removed.line + " Remove this line and restore the remaining automatic wording. Keep the steps confirmed.";
      const survivors = parent.rows.filter(row => !cancelIds.includes(row.id)).map(row => {
        const payload = { ...asPayload(row) };
        delete payload.digestOverride;
        return { payload };
      });
      const next = decideSendForGroup(survivors);
      const message = next.mode === "digest" ? next.assembled : next.payload;
      body += "\n\nRemaining email\n" + plainMailCopy(message.subject) + "\n" + plainMailCopy(message.text);
    } else {
      if (!entire && !target) throw refused();
      cancelIds = (target?.rows ?? rows).map(row => row.id);
      heading = entire ? "Cancel all reviewed client updates" : "Cancel updates for one recipient";
      effect = "Stop these pending updates. Keep the milestones confirmed. Record a private note.";
    }
  }
  return {
    batch, heading, queueEdit: request, state: { request, reviewRef, live }, bodyLabel: "Review client messages", body,
    rows: [{ label: "Property", value: sale.propertyAddress },
      { label: "Effect", value: live ? effect : "Test only. No change, cancellation or send. The existing schedule stays in place." }],
    save: async () => {
      if (!live) return { note: "Held for testing. The original queue is unchanged.",
        result: { saved: false, sent: false, delivery: "intercepted_held" } };
      if (sending) return { note: "Approved for the current queue. Delivery unconfirmed.", result: { dispatch: true } };
      if (request.operation === "edit_update" && target) {
        const { subject, text } = request;
        if (target.rows.length > 1) {
          const changed = await editDigest(db, sale, who, target.contactId, subject, text);
          if (changed !== target.rows.length) throw refused();
        } else {
          const row = target.rows[0];
          if (!sale.agencyId) throw refused();
          const html = await rebuildEmailHtml({ ...row, recipientContact: { propertyTransactionId: sale.id } },
            sale.agencyId, subject, text);
          if (!html) throw refused();
          const { count } = await db.outboundEmailQueue.updateMany({
            where: pendingSnapshot(row), data: { editedAt: new Date(), editedById: who.id,
              payload: { ...asPayload(row), subject, text, html } },
          });
          if (count !== 1) throw refused();
        }
        return { note: "Saved the wording. The schedule is unchanged.", result: { saved: true, sent: false } };
      }
      if (!cancelIds.length) throw refused();
      const cancelled = await cancelUpdates(db, sale, who, cancelIds);
      if (cancelled !== cancelIds.length) throw refused();
      return { note: "Cancelled the selected updates. Milestones remain confirmed.", result: { cancelled, sent: false } };
    },
  };
}

export async function currentUpdatesReview(ctx: SaleClient, input: ReviewUpdates) {
  return reviewedState(await prepare(prisma, ctx, schema.parse(input))).display;
}

// Do not hold an approval transaction open during delivery. Pass the exact
// reviewed groups to TSP's sender, which claims each before handoff. Recheck
// access, eligibility and the complete recipient group after the claim too.
async function dispatch(ctx: SaleClient, batch: Awaited<ReturnType<typeof tray>>) {
  const { sale, who, groups, rows } = batch;
  const sent = await drainMilestoneDigestsForFile(sale.id, { rows, check: async (pending, claimedAt) => {
    try {
      const fresh = await liveWriter(ctx.mcp, ctx.actor.userId, ctx.actor.grantId!);
      const viewer = await currentSale(prisma, fresh, sale.id);
      if (viewer.who.role !== who.role || signature(viewer.sale) !== signature(sale) || !await isMcpDeliveryLive()) return false;
      const target = groups.find(g => g.contactId === pending[0].recipientContactId);
      if (!target) return false;
      const current = await prisma.outboundEmailQueue.findMany({
        where: { emailType: "MILESTONE_CONFIRMATION", recipientContactId: target.contactId,
          recipientContact: { propertyTransactionId: sale.id },
          OR: [waitingMail, ...(claimedAt ? [{ id: { in: pending.map(p => p.id) }, sentAt: claimedAt, errorAt: null }] : [])] },
        orderBy: [{ scheduledFor: "asc" }, { id: "asc" }],
      });
      if (current.length !== pending.length || current.some(r => r.sentAt?.getTime() !== claimedAt?.getTime())) return false;
      const group = await groupFor(prisma, viewer, target.contactId, current.map(r => ({ ...r, sentAt: null })), true);
      return group.fingerprint === target.fingerprint;
    } catch { return false; }
  } });
  if (sent > 0) await recordSentUpdates(prisma, sale, who);
  const complete = sent === rows.length;
  return fileReply(complete ? "The provider accepted all reviewed updates. Delivery is unconfirmed." :
    "Some or all updates could not be handed off. Check the queue and history in TSP before doing anything else.",
    { executed: complete, acceptedUpdates: sent, reviewedUpdates: rows.length, delivered: false,
      delivery: complete ? "unconfirmed" : "check_in_tsp" });
}

export async function requestUpdates(ctx: SaleClient, input: Record<string, unknown>, approvalRef?: string) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fileReply("Check the update selection and operation. Only an edit takes wording.", { applicable: false });
  const request = parsed.data;
  const selected: { batch?: Awaited<ReturnType<typeof tray>> } = {};
  const reply = await reviewSaleChange(ctx, "manage_pending_email", request, approvalRef, async (db, fresh) => {
    const review = await prepare(db, fresh, request);
    selected.batch = review.batch;
    return review;
  });
  if (!approvalRef || !selected.batch) return reply;
  try {
    if (request.operation === "send_updates" && JSON.parse(reply.content[1].text).dispatch === true) {
      return await dispatch(ctx, selected.batch);
    }
    return reply;
  } catch {
    return fileReply("Unable to verify the outcome. Check TSP before retrying.", { executed: null, delivered: false, delivery: "unknown" });
  } finally { invalidate(request.saleRef); }
}

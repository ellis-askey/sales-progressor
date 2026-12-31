import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { FileRefusal, fileReply } from "@/lib/mcp/actions/reviewed-file";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { isClientChaseable } from "@/lib/chase/chaseable-milestones";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb } from "./mcp-reviewed-sale";
import { isMcpDeliveryLive } from "./mcp-controls";
import { getChaseTimeline } from "./chase-timeline";
import { buildChasePreview } from "./chase-preview";
import { clearChaseOverride, setChaseOverride, targetKeyFor } from "./chase-overrides";
import { chasePart, chaseReceipt, timelineSale } from "./mcp-chase-timeline";
import { assertPlainEdit, plainMailCopy } from "./mcp-mail-preview";

const common = { saleRef: z.string().min(1), emailRef: z.string().min(1), reviewRef: z.string().min(1) };
const edit = z.object({ ...common, operation: z.literal("edit_chase"),
  subject: z.string().trim().min(1).max(240).regex(/^[^\r\n]+$/), text: z.string().trim().min(1).max(12000) }).strict();
const toggle = z.object({ ...common, operation: z.enum(["skip_chase", "unskip_chase", "reset_chase"]) }).strict();
const schema = z.union([edit, toggle]);
export type NextChase = z.infer<typeof schema>;
const denied = () => new FileRefusal("Reopen the Chase timeline and check the file, recipient and latest activity.");

async function lookup(db: SaleDb, ctx: SaleClient, saleRef: string, emailRef: string) {
  const tab = await timelineSale(ctx.mcp, ctx.scope, ctx.actor.userId, saleRef);
  if (!tab?.agencyId) throw denied();
  const { sale } = await currentSale(db, ctx, saleRef);
  if (sale.agencyId !== tab.agencyId || sale.activeBuyerRoundId !== tab.activeBuyerRoundId ||
      sale.serviceType !== "self_managed") throw denied();
  const timeline = await getChaseTimeline(sale.id, sale.agencyId, db);
  const round = sale.activeBuyerRound;
  const prior = (when: Date) => round && round.roundNumber > 1 && when < round.createdAt;
  for (const thread of timeline.threads) {
    for (const event of thread.events) {
      if (!event.sentEmailId || chaseReceipt(thread, event.sentEmailId) !== emailRef) continue;
      const msg = await db.outboundMessage.findFirst({
        where: { id: event.sentEmailId, transactionId: sale.id, type: "outbound", sentAt: { not: null },
          OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }] },
        select: { subject: true, sentEmailHtml: true, content: true, recipientName: true, recipientEmail: true,
          sentAt: true, createdAt: true, deliveredAt: true, status: true, failedAt: true },
      });
      if (!msg?.sentAt || prior(msg.createdAt) || prior(msg.sentAt)) throw denied();
      return { kind: "history" as const, view: {
        copy: msg.sentEmailHtml ? "Text from the stored email" : "Stored text only. Original layout unavailable.",
        subject: plainMailCopy(msg.subject ?? "(no subject)"), text: plainMailCopy(msg.sentEmailHtml || msg.content || ""),
        recipient: msg.recipientName, recipientEmail: msg.recipientEmail, sentAt: msg.sentAt,
        status: msg.failedAt || msg.status === "failed" ? "Failed" : msg.status === "bounced" ? "Bounced" :
          msg.deliveredAt || ["delivered", "opened", "clicked"].includes(msg.status) ? "Delivered" : "Delivery unconfirmed",
        canEdit: false,
      } };
    }
    for (const upcoming of thread.nextSends) {
      const target = upcoming.overrideTarget;
      if (!target || chasePart(thread, upcoming) !== emailRef) continue;
      const { milestoneCode } = target;
      const transactionId = sale.id;
      const key = { transactionId, targetKey: targetKeyFor(target), milestoneCode };
      const existing = await db.chaseEmailOverride.findUnique({ where: { transactionId_targetKey_milestoneCode: key } });
      if (existing && prior(existing.updatedAt)) throw denied();
      // Bind the decision to the actual people and firms. Key material,
      // contact routing and private links stay out of both list and review.
      const handler = { select: { id: true, email: true, name: true, secondaryEmail: true } } as const;
      const people = await db.propertyTransaction.findFirst({
        where: { id: transactionId, agencyId: tab.agencyId, activeBuyerRoundId: sale.activeBuyerRoundId },
        select: { clientEmailsPaused: true, vendorSolicitorFirmId: true, purchaserSolicitorFirmId: true,
          vendorSolicitorContact: handler, purchaserSolicitorContact: handler,
          vendorSolicitorEmailsPaused: true, purchaserSolicitorEmailsPaused: true,
          contacts: { where: { OR: [{ roleType: "vendor" }, { roleType: "purchaser", buyerRoundId: sale.activeBuyerRoundId }] },
            orderBy: { id: "asc" }, select: { id: true, name: true, roleType: true, email: true, emailsPausedAt: true,
              chasesPausedUntil: true, emailBouncedAt: true, unsubscribedAt: true } } },
      });
      if (!people || (target.kind === "client" && (!isClientChaseable(milestoneCode) ||
          !people.contacts.some(c => c.id === target.contactId && c.roleType === thread.side)))) throw denied();
      const copy = await buildChasePreview({ transactionId, target, milestoneCode }, db);
      if (!copy.ok) throw denied();
      const subject = plainMailCopy(copy.subject);
      const text = plainMailCopy(copy.text);
      const snapshot = { sale, people, existing, upcoming, subject, text, recipient: copy.recipientName,
        recipientRole: copy.recipientRole, step: thread.title, pause: timeline.pause };
      const canChange = sale.status === "active" && !upcoming.handedToTeam;
      return { kind: "next" as const, sale, target, existing, snapshot, view: {
        copy: "Forecast for one step. Other steps can share the same email.", subject, text,
        recipient: copy.recipientName, role: copy.recipientRole, step: thread.title, dueAt: upcoming.dueAt,
        skipped: upcoming.skipped, edited: upcoming.edited, canEdit: canChange,
        ...(canChange ? { reviewRef: hashPayload(snapshot) } : {}),
      } };
    }
  }
  throw denied();
}

export async function readTimelineEmail(ctx: SaleClient, saleRef: string, emailRef: string) {
  const before = await timelineSale(ctx.mcp, ctx.scope, ctx.actor.userId, saleRef);
  if (!before) throw denied();
  const { view } = await lookup(prisma, ctx, saleRef, emailRef);
  const after = await timelineSale(ctx.mcp, ctx.scope, ctx.actor.userId, saleRef);
  if (!after || before.agencyId !== after.agencyId || before.activeBuyerRoundId !== after.activeBuyerRoundId) throw denied();
  return view;
}

async function prepare(db: SaleDb, ctx: SaleClient, request: NextChase) {
  const found = await lookup(db, ctx, request.saleRef, request.emailRef);
  if (found.kind !== "next" || !found.view.canEdit || found.view.reviewRef !== request.reviewRef) throw denied();
  const { target, sale, view, existing } = found;
  const { operation } = request;
  const live = await isMcpDeliveryLive();
  const editing = operation === "edit_chase";
  if (editing) {
    assertPlainEdit(request.subject, request.text);
    if (request.text === view.text && request.subject === view.subject) throw denied();
  }
  if ((operation === "skip_chase" && view.skipped) || (operation === "unskip_chase" && !view.skipped) ||
      (operation === "reset_chase" && !view.skipped && !view.edited)) throw denied();
  const effect = {
    edit_chase: "Use these words for future chases of this step until changed or reset. A skip stays in place.",
    skip_chase: "Skip one occurrence of this step. Keep its wording and later chases.",
    unskip_chase: "Remove the one-time skip. Keep any edited wording.",
    reset_chase: "Remove the edited wording and any skip. Use TSP’s usual wording and schedule.",
  }[operation];
  const context = target.kind === "enquiry"
    ? "The recipient of an enquiry chase can change as the enquiry progresses."
    : "Other steps may be grouped into the same email.";
  return {
    heading: editing ? "Change chase wording" : operation === "reset_chase" ? "Reset this chase" :
      operation === "skip_chase" ? "Skip one chase" : "Remove the next skip",
    queueEdit: request, rows: [
      { label: "Property", value: sale.propertyAddress }, { label: "Step", value: view.step },
      { label: "Next recipient", value: view.role + " · " + view.recipient },
      { label: "Expected", value: view.dueAt ?? "No date yet" },
      { label: "Current subject", value: view.subject },
      ...(editing ? [{ label: "New subject", value: request.subject }] : []),
      { label: "Current skip", value: view.skipped ? "Yes" : "No" },
      { label: "Effect", value: effect + " " + context },
      { label: "Sending", value: live ? "No email sent now. Existing pauses and delivery rules apply." :
        "Testing only. Leave the saved chase alone." },
    ],
    bodyLabel: editing ? "New message" : "Current forecast", body: editing ? request.text : view.text,
    state: { request, live, snapshot: view.reviewRef },
    save: async () => {
      if (!live) return { note: "Held for testing. The chase is unchanged.", result: { saved: false, sent: false, delivery: "intercepted_held" } };
      if (operation === "reset_chase") {
        if (!existing) throw denied();
        await clearChaseOverride(sale.id, target, target.milestoneCode, db);
      } else {
        await setChaseOverride({
          transactionId: sale.id, target, milestoneCode: target.milestoneCode, editedById: ctx.actor.userId,
          ...(editing ? { subjectOverride: request.subject, bodyOverride: request.text } : { skipNext: operation === "skip_chase" }),
        }, db);
      }
      return { note: "Saved. " + effect + " No email was sent.", result: { saved: true, sent: false, operation } };
    },
  };
}

export async function currentNextChaseReview(ctx: SaleClient, request: NextChase) {
  return reviewedState(await prepare(prisma, ctx, schema.parse(request))).display;
}

export async function requestNextChase(ctx: SaleClient, input: Record<string, unknown>, approvalRef?: string) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fileReply("Choose a forecast from the Chase timeline. Only an edit takes wording.", { applicable: false });
  const request = parsed.data;
  const result = await reviewSaleChange(ctx, "manage_pending_email", request, approvalRef, (db, fresh) => prepare(db, fresh, request));
  if (approvalRef && JSON.parse(result.content[1].text).saved) {
    try { revalidatePath("/agent/transactions/" + request.saleRef, "page"); } catch { /* No Next cache in local tests. */ }
  }
  return result;
}

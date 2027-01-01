import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { toUKDateStr } from "@/lib/utils";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { logEnquiryMovement } from "@/lib/enquiries/tracker";
import { enquiryEchoLine } from "@/lib/portal/chase-echo-copy";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { signedUpdateData } from "./chase-echo";
import { isMcpDeliveryLive } from "./mcp-controls";
import { currentSale, reviewSaleChange, reviewedState, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { pushReviewedUpdates } from "./mcp-chase-steps";

const input = z.object({
  saleRef: z.string().min(1), action: z.literal("log_movement"),
  kind: z.enum(["partial_replies", "replies_sent", "raised"]),
  flipsCourtTo: z.enum(["buyer_solicitor", "seller_solicitor"]).optional(),
  note: z.string().trim().max(4000).optional(),
  occurredAt: z.string().date().optional(),
}).strict();
export type EnquiryProgress = z.infer<typeof input>;
const court = (side: string) => side === "buyer_solicitor" ? "Buyer’s solicitor" : "Seller’s solicitor";
const unavailable = () => new FileRefusal("Check the current enquiries, who is due to reply and your file access in TSP.");

async function plan(db: SaleDb, ctx: SaleClient, request: EnquiryProgress): Promise<SaleReview> {
  const { sale, who } = await currentSale(db, ctx, request.saleRef);
  if (sale.status !== "active" || (sale.activeBuyerRoundId && sale.activeBuyerRound?.transactionId !== sale.id)) throw unavailable();
  await db.$queryRaw`SELECT id FROM "EnquiryTracker" WHERE "transactionId" = ${sale.id} FOR UPDATE`;
  const tracker = await db.enquiryTracker.findFirst({
    where: { transactionId: sale.id, closedAt: null },
    select: { id: true, openedAt: true, updatedAt: true, currentlyWith: true, partialRepliesAt: true, lastMovementAt: true,
      snoozedUntil: true, snoozeKind: true, awaitingPackAt: true, chaseClaimedAt: true, escalatedAt: true },
  });
  if (!tracker || tracker.chaseClaimedAt) throw unavailable();
  const partial = request.kind === "partial_replies";
  const raise = request.kind === "raised";
  const next = partial ? null : raise ? "seller_solicitor" : "buyer_solicitor";
  if ((request.flipsCourtTo && request.flipsCourtTo !== next) ||
      tracker.currentlyWith !== (raise ? "buyer_solicitor" : "seller_solicitor")) throw unavailable();
  const heading = partial ? "Record partial replies" : raise ? "Record further enquiries" : "Record full replies";
  const note = request.note || (partial ? "Some replies sent across" : raise ? "Further enquiries raised" : "Replies sent");
  if (!safeActivityInput(note)) throw new FileRefusal("Leave private links, credentials and payment details in TSP.");
  const today = toUKDateStr(new Date());
  if (request.occurredAt && (request.occurredAt > today || request.occurredAt < toUKDateStr(tracker.openedAt)))
    throw new FileRefusal("Choose a date between the opening of these enquiries and today.");
  const people = await db.contact.findMany({
    where: { propertyTransactionId: sale.id, ...liveContacts(sale.activeBuyerRoundId), roleType: { in: ["vendor", "purchaser"] } },
    orderBy: { id: "asc" }, select: { id: true, name: true, roleType: true, portalToken: true, portalEligible: true },
  });
  const updates = (["vendor", "purchaser"] as const).flatMap(side => {
    const contacts = people.filter(p => p.roleType === side);
    const content = enquiryEchoLine(request.kind, side);
    if (!contacts.length || !content) return [];
    return [{ update: { transactionId: sale.id, agencyId: sale.agencyId, side, activeBuyerRoundId: sale.activeBuyerRoundId,
      content, actorUserId: who.id, addressShort: sale.propertyAddress.split(",")[0] }, contacts }];
  });
  const live = !!updates.length && await isMcpDeliveryLive();
  const held = updates.length > 0 && !live;
  const client = held ? "The tracker will change. Portal updates and device alerts are held for testing."
    : live ? "Signed portal updates for the people below. Installed devices may receive an alert." : "No client update.";
  const rows = [
    { label: "Property", value: sale.propertyAddress },
    { label: "Date", value: request.occurredAt ?? today },
    { label: "With now", value: court(tracker.currentlyWith) },
    { label: "Afterwards", value: court(next ?? tracker.currentlyWith) },
    { label: "Progress", value: "Restart the reply clock and clear any escalation. Enquiries stay open." },
    ...(tracker.snoozedUntil ? [{ label: tracker.snoozeKind === "personal" ? "Reminder" : "Expected replies",
      value: (partial ? "Keep " : "Clear ") + toUKDateStr(tracker.snoozedUntil) }] : []),
    ...(tracker.awaitingPackAt ? [{ label: "Management pack", value: "Hold stays in place" }] : []),
    { label: "Internal note", value: note },
    { label: "Clients", value: client },
  ];
  const body = ["No email or milestone confirmation.", ...updates.map(({ update, contacts }) =>
    (update.side === "vendor" ? "Seller" : "Buyer") + " · " + contacts.map(p => p.name).join(", ") + "\n" + update.content)].join("\n\n");
  return {
    heading, rows, bodyLabel: "Client wording", body,
    state: { sale, tracker, updates, note, live, today, who: who.id }, enquiryProgress: request,
    save: async () => {
      const saved = await logEnquiryMovement({ transactionId: sale.id, note, kind: request.kind, mode: partial ? "touch" : "handover",
        flipsCourtTo: next, createdByUserId: who.id, occurredAt: request.occurredAt ? new Date(request.occurredAt) : undefined,
      }, db, { deferReminders: true });
      if (!saved) throw unavailable();
      if (live) {
        for (const { update, contacts } of updates) {
          await db.outboundMessage.create({ data: signedUpdateData(update, contacts.map(c => c.id)), select: { id: true } });
        }
      }
      const notice = held ? "Client updates held. No client alert sent." : live ?
        "Portal updates recorded. Device delivery is unconfirmed." : "No client update.";
      return {
        note: "Recorded. Still open with the " + court(next ?? tracker.currentlyWith).toLowerCase() + ". " + notice,
        result: { saved: true, kind: request.kind, currentlyWith: next ?? tracker.currentlyWith,
          delivery: held ? "intercepted_held" : live ? "portal" : "none", portalUpdates: live ? updates.length : 0 },
        afterCommit: async () => {
          if (live) await pushReviewedUpdates(ctx, sale, updates);
          if (next) {
            const { evaluateTransactionReminders } = await import("./reminders");
            await evaluateTransactionReminders(sale.id);
          }
          try {
            revalidatePath("/agent/enquiries");
            revalidatePath("/agent/transactions/" + sale.id);
          } catch { /* Isolated MCP tests have no Next cache. */ }
          return {};
        },
      };
    },
  };
}

export async function currentEnquiryProgress(ctx: SaleClient, raw: unknown) {
  return reviewedState(await plan(prisma, ctx, input.parse(raw))).display;
}

export function reviewEnquiryProgress(ctx: SaleClient, raw: Record<string, unknown>) {
  const { transactionId, approvalRef, idempotencyKey: _key, ...fields } = raw;
  const parsed = input.safeParse({ ...fields, saleRef: transactionId });
  if (!parsed.success) return fileReply("Check the enquiry event, date and side. Partial replies stay with the same solicitor.", { applicable: false });
  return reviewSaleChange(ctx, "manage_enquiry", parsed.data, typeof approvalRef === "string" ? approvalRef : undefined,
    (db, fresh) => plan(db, fresh, parsed.data));
}

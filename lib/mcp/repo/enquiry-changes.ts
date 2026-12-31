import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { FileRefusal, fileReply, reviewedFileChange, type FileContext } from "@/lib/mcp/actions/reviewed-file";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { logEnquiryMovement, setEnquiryOutstandingNote, setEnquiryPersonalSnoozeUntil, setEnquirySnooze } from "@/lib/enquiries/tracker";
import { reminderWakeTime } from "@/lib/reminders/snooze-time";
import { toUKDateStr } from "@/lib/utils";

export const reviewActions = ["set_outstanding", "snooze_replies", "wake_replies", "snooze_raise"] as const;
const date = z.string().date();
const common = { saleRef: z.string().min(1), reason: z.string().trim().min(1).max(500).optional() };
const change = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_outstanding"), saleRef: common.saleRef, note: z.string().trim().min(1).max(4000).nullable() }).strict(),
  z.object({ action: z.literal("snooze_replies"), ...common, dateISO: date }).strict(),
  z.object({ action: z.literal("wake_replies"), saleRef: common.saleRef }).strict(),
  z.object({ action: z.literal("snooze_raise"), ...common, dateISO: date }).strict(),
]);
type Request = z.infer<typeof change>;
const headings = {
  set_outstanding: "Change the outstanding enquiry note",
  snooze_replies: "Delay the reply reminder",
  wake_replies: "Bring the reply reminder back",
  snooze_raise: "Delay the reminder to raise enquiries",
};
const changed = () => new FileRefusal("The enquiry changed or is unavailable. Check the sale and request another review.");
const when = (d: Date | null) => d ? toUKDateStr(d) : "None";

async function prepare(db: Prisma.TransactionClient, ctx: FileContext, request: Request) {
  const { saleRef, action } = request;
  const file = await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(ctx.scope, saleRef), { status: "active", isDemo: false }] },
    select: { id: true, propertyAddress: true, assignedUserId: true, agentUserId: true, activeBuyerRoundId: true },
  });
  if (!file || !await ctx.canOpen(file)) throw changed();
  const rows = [{ label: "Sale", value: file.propertyAddress }];
  if ("dateISO" in request && request.dateISO <= toUKDateStr(new Date())) throw new FileRefusal("Choose a future date.");
  if (request.action === "snooze_raise") {
    const { dateISO, reason } = request;
    const hold = reminderWakeTime({ untilISO: dateISO });
    const step = await db.milestoneCompletion.findFirst({
      where: { transactionId: saleRef, buyerRoundId: file.activeBuyerRoundId, milestoneDefinition: { is: { code: "PM14" } },
        state: "available" },
      select: { id: true, updatedAt: true, expectedDate: true },
    });
    if (!step || await db.enquiryTracker.count({ where: { transactionId: saleRef, closedAt: null } })) throw changed();
    rows.push({ label: "Step", value: "Buyer’s solicitor to raise enquiries" },
      { label: "Current date", value: when(step.expectedDate) }, { label: "Requested", value: dateISO },
      { label: "Reminder returns", value: when(hold) + " at 6 am UK time" });
    if (reason) rows.push({ label: "Activity note", value: reason });
    return {
      state: { file, step, hold }, rows,
      consequence: "Delay the reminder and automatic chase for enquiries to be raised. The milestone stays open. No message will be sent now.",
      async apply() {
        const { setRaiseChaseDate } = await import("@/lib/services/chase-reschedule");
        const updated = await setRaiseChaseDate(db, saleRef, file.activeBuyerRoundId, hold, step);
        if (updated.count !== 1) throw changed();
        if (reason) {
          await db.outboundMessage.create({ data: {
            transactionId: saleRef, type: "internal_note", contactIds: [], isAuditNote: true, createdById: ctx.actor.userId,
            content: `Enquiries reminder snoozed until ${when(hold)}. Reason: ${reason}`,
          } });
          await db.propertyTransaction.update({ where: { id: saleRef }, data: { lastActivityAt: new Date() } });
        }
        return "The reminder to raise enquiries will return on " + when(hold) + ".";
      },
    };
  }

  // Serialize with edits in the app, then compare the precise state that was reviewed.
  await db.$queryRaw`SELECT id FROM "EnquiryTracker" WHERE "transactionId" = ${saleRef} FOR UPDATE`;
  const tracker = await db.enquiryTracker.findFirst({
    where: { transactionId: saleRef, closedAt: null },
    select: { id: true, currentlyWith: true, updatedAt: true, outstandingNote: true, snoozedUntil: true,
      snoozeKind: true, awaitingPackAt: true, chaseClaimedAt: true, lastChasedAt: true, lastMovementAt: true },
  });
  if (!tracker || tracker.chaseClaimedAt) throw changed();
  const state = { file, tracker };
  rows.push({ label: "Waiting for", value: tracker.currentlyWith === "buyer_solicitor" ? "Buyer’s solicitor" : "Seller’s solicitor" });
  if (request.action === "set_outstanding") {
    const { note } = request;
    if (note === tracker.outstandingNote) throw new FileRefusal("The outstanding note is already up to date.");
    rows.push({ label: "Current note", value: tracker.outstandingNote ?? "None" }, { label: "New note", value: note ?? "Clear the note" });
    return {
      state, rows, consequence: "Change the internal note only. Keep the enquiry open and leave the chase schedule unchanged.",
      async apply() {
        await setEnquiryOutstandingNote(saleRef, note, db);
        return note === null ? "Cleared the outstanding note." : "Saved the outstanding note.";
      },
    };
  }
  if (tracker.awaitingPackAt) throw new FileRefusal("The file is waiting on a management pack. Check the hold in TSP.");
  const personal = tracker.snoozeKind === "personal";
  rows.push({ label: personal ? "Personal reminder" : "Expected replies", value: when(tracker.snoozedUntil) });
  if (request.action === "wake_replies") {
    if (!personal || !tracker.snoozedUntil || tracker.snoozedUntil <= new Date()) throw new FileRefusal("There is no active personal reminder to bring back.");
    return {
      state, rows, consequence: "Remove the personal delay. Normal chase rules resume. No message will be sent now.",
      async apply() {
        await setEnquirySnooze(saleRef, null, db);
        return "Removed the personal delay.";
      },
    };
  }
  const { dateISO, reason } = request;
  const until = new Date(dateISO);
  rows.push({ label: "New reminder", value: dateISO });
  if (reason) rows.push({ label: "Reason", value: reason });
  return {
    state, rows, consequence: "Replace the date above with a personal reminder. This delays the reply chase and records the change in activity. It does not record a solicitor’s promise or send an email.",
    async apply() {
      await setEnquiryPersonalSnoozeUntil(saleRef, until, db);
      const saved = await logEnquiryMovement({ transactionId: saleRef, createdByUserId: ctx.actor.userId, mode: "relabel", kind: "update",
        note: `Snoozed until ${until.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}${reason ? ": " + reason : ""}`,
      }, db);
      if (!saved) throw changed();
      return "Delayed the reply chase until " + dateISO + ".";
    },
  };
}

export function reviewEnquiry(ctx: FileContext | undefined, args: Record<string, unknown>) {
  const { approvalRef, transactionId, idempotencyKey: _key, ...input } = args;
  const parsed = change.safeParse({ ...input, saleRef: transactionId });
  if (!ctx || !parsed.success) return fileReply("Check the fields for this enquiry change.", { applicable: false });
  const request = parsed.data;
  return reviewedFileChange(ctx, { request, action: "manage_enquiry", heading: headings[request.action],
    load: db => prepare(db, ctx, request) }, typeof approvalRef === "string" ? approvalRef : undefined);
}

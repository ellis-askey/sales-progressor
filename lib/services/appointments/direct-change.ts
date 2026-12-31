import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { z } from "zod";
import { appendAudit } from "@/lib/services/activity";
import { createManualTask } from "@/lib/services/manual-tasks";
import { check, type DB, type Access } from "./access";
import { booking, type BookingChange } from "./booking";
import { identity, replay, type Request } from "./records";
import { translateConflict } from "./index";
import {
  eventLabels,
  locked,
  options,
  snapshot,
  targetSchema,
  versionSchema,
  type DirectTarget,
} from "./direct";
import { media, participantPlatform } from "./meeting-link";
import type { Rules } from "./slots";

const outcome = { notes: z.string().max(20000).optional(), task: z.string().trim().max(300).optional() };
const requestSchema = z.strictObject({
  requestId: z.uuid(),
  target: targetSchema,
  stamp: versionSchema,
  change: z.discriminatedUnion("action", [
    z.strictObject({
      action: z.enum(["book", "move"]),
      start: z.iso.datetime(),
      link: z.string().trim().max(4096),
    }),
    z.strictObject({ action: z.enum(["cancel", "skip", "restore", "withdraw"]) }),
    z.strictObject({ action: z.literal("complete"), occurred: z.iso.date(), ...outcome }),
    z.strictObject({ action: z.literal("missed"), ...outcome }),
  ]),
});
export type DirectRequest = z.infer<typeof requestSchema>;
export type Entry = "sale" | "introduction" | "hub";
type MeetingChange = Extract<DirectRequest["change"], { action: "book" | "move" }>;
const uk = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/London",
});

// A test-only envelope. Its stable identity is the committed appointment event.
// The harness can inspect the result. Server actions never return it or enqueue it.
async function capture(
  db: DB,
  target: DirectTarget,
  event: string,
  change: MeetingChange | null,
  when: Date,
) {
  const c = await db.contact.findFirstOrThrow({
    where: { id: target.contactId, propertyTransactionId: target.transactionId },
    select: { email: true, emailBouncedAt: true, unsubscribedAt: true, name: true },
  });
  if (!c.email?.trim() || c.emailBouncedAt || c.unsubscribedAt) return null;
  const service = change ? participantPlatform(change.link) : null;
  const subject = change
    ? change.action === "move"
      ? "Your video call has moved"
      : "Your video call is booked"
    : "Your video call has been cancelled";
  return {
    event,
    to: c.email,
    subject,
    body:
      "Hi " +
      c.name +
      ",\n" +
      subject +
      ".\n" +
      uk.format(when) +
      " UK time" +
      (service && change ? "\nJoin " + media[service] + ": " + change.link : ""),
  };
}

async function saveOutcomeExtras(
  db: DB,
  access: Access,
  id: string,
  change: Extract<DirectRequest["change"], { action: "complete" | "missed" }>,
) {
  const { transactionId, operatorAgencyId, operator } = access.binding;
  // Use the existing staff note and to-do readers, never a portal update or event payload.
  if (change.notes !== undefined) {
    const where = {
      id: "video-note-" + id,
      transactionId,
      type: "internal_note" as const,
      visibleToClient: false,
    };
    const content = change.notes.trim();
    const existing = await db.outboundMessage.findFirst({ where, select: { id: true } });
    if (existing) await db.outboundMessage.update({ where, data: { content } });
    else if (content)
      await db.outboundMessage.create({
        data: {
          ...where,
          content,
          contactIds: [],
          createdById: access.staffId,
          businessOnly: operator === "independent",
        },
      });
  }
  if (change.task)
    await createManualTask(
      {
        agencyId: operatorAgencyId,
        createdById: access.staffId,
        assignedToId: access.staffId,
        title: change.task,
        transactionId,
        isInternalSelfAssigned: operator !== "agency",
      },
      db,
    );
}

export async function changeDirect(client: PrismaClient, session: Session, source: Entry, input: unknown) {
  const parsed = requestSchema.safeParse(input);
  check(parsed.success, "invalid");
  const { stamp, change, requestId } = parsed.data;
  check(source !== "introduction" || change.action === "book", "denied");
  try {
    return await locked(client, session, parsed.data.target, async (db, access, target, now) => {
      const { transactionId, side, buyerRoundId, contactId } = target;
      const request = { transactionId, side, buyerRoundId, version: stamp.version, requestId, source };
      const payload = { ...request, contactId, stamp, change };
      const audit = identity(access, payload);
      const previous = await replay(db, access, audit);
      if (previous) return { transactionId, receipt: previous, captured: null };

      const state = await snapshot(db, access, target, now);
      const { row, occurrence, schedule } = state;
      check(
        stamp.appointmentId === state.stamp.appointmentId &&
          stamp.version === state.stamp.version &&
          stamp.hostUserId === state.stamp.hostUserId,
        "stale",
      );
      const rules: Rules = {
        zone: schedule.zone,
        beforeMin: schedule.beforeMin,
        afterMin: schedule.afterMin,
        dailyLimit: schedule.dailyLimit,
        durationMin: 0,
        holdMin: 5,
        linkMin: 0,
      };
      const command = (cmd: BookingChange, version: number, intermediate = false) => {
        const req: Request = { ...request, version };
        const key = intermediate ? identity(access, { ...req, requestId: "internal:" + requestId }) : audit;
        return booking(db, access, key, { ...req, ...cmd }, rules, now);
      };

      let receipt;
      let label: string;
      let captured = null;
      const booked = row?.status === "booked";
      const waiting = row?.status === "invited";
      const action = change.action;
      if (action === "book" || action === "move") {
        check(
          stamp.policyVersion === state.stamp.policyVersion &&
            stamp.availabilityVersion === state.stamp.availabilityVersion,
          "stale",
        );
        check(
          action === "move"
            ? booked
            : !booked && state.status !== "Completed" && state.status !== "Not required",
          "stale",
        );
        const platform = participantPlatform(change.link);
        check(platform && (!booked || platform === occurrence?.platform), "invalid");
        const offer = await options(db, access, state, now);
        const slot = offer.slots.find((s) => s.id === change.start);
        check(slot, "busy");
        const start = new Date(slot.id);
        rules.durationMin = offer.duration;
        const existing = waiting || booked ? row : null;
        const held = await command(
          { action: "hold", contactId, start, platform, appointmentId: existing?.id },
          existing?.version ?? 0,
          true,
        );
        check(held.occurrenceId, "stale");
        receipt = await command(
          { action: "confirm", appointmentId: held.id, slot: held.occurrenceId, link: change.link },
          held.version,
        );
        label = eventLabels[booked ? "rescheduled" : "booked"] + " for " + uk.format(start) + " UK time";
        captured = await capture(db, target, receipt.id + ":" + receipt.version, change, start);
      } else if (action === "skip") {
        check(!["Outcome required", "Completed", "Not required"].includes(state.status), "invalid");
        if (row && (booked || waiting))
          await command({ action: booked ? "cancel" : "withdraw", appointmentId: row.id }, row.version, true);
        receipt = await command({ action: "skip" }, 0);
        if (booked && occurrence)
          captured = await capture(db, target, receipt.id + ":" + receipt.version, null, occurrence.startsAt);
        label = eventLabels.video_skipped!;
      } else {
        check(row, "stale");
        if (action === "complete" || action === "missed") {
          check(
            state.status === "Outcome required" ||
              (action === "complete" && ["Completed", "No-show"].includes(state.status)),
            "invalid",
          );
          const day = action === "complete" ? change.occurred : null;
          receipt = await command({ action: "outcome", appointmentId: row.id, day }, row.version);
          await saveOutcomeExtras(db, access, row.id, change);
          label = (booked ? eventLabels[day ? "completed" : "no_show"] : eventLabels.outcome_corrected)!;
          if (day)
            label +=
              " on " +
              new Date(day + "T12:00Z").toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
        } else {
          receipt = await command({ action, appointmentId: row.id }, row.version);
          if (action === "cancel" && occurrence)
            captured = await capture(
              db,
              target,
              receipt.id + ":" + receipt.version,
              null,
              occurrence.startsAt,
            );
          label =
            eventLabels[
              action === "cancel"
                ? "cancelled"
                : action === "restore"
                  ? "video_restored"
                  : "invitation_withdrawn"
            ]!;
        }
      }
      await appendAudit(
        db,
        transactionId,
        (side === "vendor" ? "Seller" : "Buyer") + " · " + label,
        access.staffId,
      );
      return { transactionId, receipt, captured };
    });
  } catch (e) {
    return translateConflict(e);
  }
}

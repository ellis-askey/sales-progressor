// lib/services/chase-reschedule.ts
//
// The canonical per-lane "move the next chase to a chosen day" write, extracted
// from rescheduleChaseThreadAction (app/actions/chase-timeline.ts) so the UI
// action and the MCP write path share ONE implementation. It writes the lane's
// OWN hold field — the one its sender already respects — so nothing sends before
// the chosen morning and the chase resumes by itself:
//   client    -> ReminderLog.snoozedUntil (client-chase cron + agent reminders)
//   solicitor -> SolicitorChaseState.snoozeUntil (solicitor-chase cron)
//   raise     -> MilestoneCompletion(PM14).expectedDate (raise-chase cron)
//   reply     -> EnquiryTracker.snoozedUntil (enquiries reply-loop cron)
// It touches ONE lane only (narrow blast radius) and never another lane,
// party or scheduling field. Weekend/bank-holiday picks roll to the next working
// day (critique #281) so the stored hold matches the day the chase actually fires.
//
// Input validation (date format, not-in-the-past) and ownership/revalidation stay
// in the caller. The injectable `db` defaults to the app singleton (UI byte-
// identical); the MCP path passes its scoped restricted-role tx (RLS-guarded).

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { rollToWorkingDay } from "@/lib/emails/working-hours";

type InjectableDb = Prisma.TransactionClient | PrismaClient;

export type ChaseLaneTarget =
  | { kind: "client"; contactId: string }
  | { kind: "solicitor"; side: "vendor" | "purchaser" }
  | { kind: "enquiry"; scope: "raise" | "reply" };

export function chaseHoldDate(dateISO: string) {
  return rollToWorkingDay(new Date(`${dateISO}T00:00:00Z`));
}

export async function rescheduleChaseThread(
  input: { transactionId: string; target: ChaseLaneTarget; milestoneCode: string; dateISO: string },
  movedByName: string,
  db: InjectableDb = prisma,
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Stored as midnight UTC of the chosen day (before the UK morning run in both
  // GMT and BST), rolled forward off weekends/bank holidays.
  const hold = chaseHoldDate(input.dateISO);
  const movedBy = `Next chase moved by ${movedByName}`;
  const target = input.target;

  if (target.kind === "client") {
    const tx = await db.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { activeBuyerRoundId: true },
    });
    const log = await db.reminderLog.findFirst({
      where: {
        transactionId: input.transactionId,
        status: "active",
        reminderRule: { targetMilestoneCode: input.milestoneCode },
        OR: [{ buyerRoundId: null }, { buyerRoundId: tx?.activeBuyerRoundId ?? null }],
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (!log) return { ok: false, error: "This chase has already finished." };
    await db.reminderLog.update({
      where: { id: log.id },
      data: { snoozedUntil: hold, statusReason: movedBy },
    });
  } else if (target.kind === "solicitor") {
    await db.solicitorChaseState.upsert({
      where: {
        transactionId_side_milestoneCode: {
          transactionId: input.transactionId, side: target.side, milestoneCode: input.milestoneCode,
        },
      },
      create: {
        transactionId: input.transactionId, side: target.side, milestoneCode: input.milestoneCode,
        snoozeUntil: hold, statusReason: movedBy,
      },
      update: { snoozeUntil: hold, statusReason: movedBy },
    });
  } else if (target.scope === "raise") {
    // The raise chaser holds behind PM14's expected date — the same field the
    // enquiries page's date control writes. Round-scoped to the active buyer so a
    // relisted file never parks a previous buyer's row.
    const tx = await db.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { activeBuyerRoundId: true },
    });
    const updated = await setRaiseChaseDate(db, input.transactionId, tx?.activeBuyerRoundId ?? null, hold);
    if (updated.count === 0) return { ok: false, error: "This chase has already finished." };
  } else {
    const updated = await db.enquiryTracker.updateMany({
      where: { transactionId: input.transactionId, closedAt: null },
      data: { snoozedUntil: hold },
    });
    if (updated.count === 0) return { ok: false, error: "This chase has already finished." };
  }

  return { ok: true };
}

// Same non-confirming PM14 date write for a chase move or a reviewed reminder.
// A reviewed reminder additionally pins the exact completion and revision.
export function setRaiseChaseDate(db: InjectableDb, transactionId: string, buyerRoundId: string | null,
  hold: Date, reviewed?: { id: string; updatedAt: Date }) {
  return db.milestoneCompletion.updateMany({
    where: {
      transactionId,
      buyerRoundId,
      milestoneDefinition: { is: { code: "PM14" } },
      ...(reviewed ? { id: reviewed.id, updatedAt: reviewed.updatedAt, state: "available" as const } : { state: { not: "complete" as const } }),
    },
    data: { expectedDate: hold },
  });
}

import { testFile } from "./pilot";
import { getAccessScope } from "@/lib/security/access-scope";
import { participantPlatform } from "./meeting-link";
import { pilot, pilotUser } from "./pilot";
import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { check, AppointmentError } from "./access";
import { locked, snapshot, type DirectTarget } from "./direct";
import { applyChange } from "./direct-change";
import { hostScope, withAppointment } from "./scoped";
import { simulations, connectedFlow } from "./test-boundary";
import { identity } from "./records";
import { booking } from "./booking";
import { plan } from "./jobs";
import { calendarFor, cancelMeeting } from "./calendar";
import { appendAudit } from "@/lib/services/activity";
import { scheduledActivity } from "./activity";

type Trigger = "creation" | "handover" | "introduction";
export const automated = () =>
  pilot() || (simulations() && process.env.APPOINTMENT_AUTOMATION_TEST === "true");

// Only called from the original unsuppressed sale/assignment or completion event.
// There is deliberately no existing-file scanner.
export async function trigger(
  client: PrismaClient,
  transactionId: string,
  kind: Trigger,
  side?: DirectTarget["side"],
) {
  if (!automated() || (pilot() && !testFile(transactionId))) return [];
  const sale = await client.propertyTransaction.findFirst({
    where: { id: transactionId, isDemo: false, isMigrated: false, status: "active", heldPendingCardAt: null },
    select: { agentUserId: true, assignedUserId: true, serviceType: true },
  });
  const id = sale?.assignedUserId ?? (sale?.serviceType === "self_managed" ? sale.agentUserId : null);
  if (!id || (pilot() && !pilotUser(id))) return [];
  const result = await inviteSides(client, await hostScope(client, id), transactionId, kind, side);
  if (pilot() && result.some((r) => r.status === "queued"))
    await (await import("./jobs")).runPilotJobs(client);
  return result;
}
export async function inviteSides(
  client: PrismaClient,
  session: Session,
  transactionId: string,
  kind: Trigger | "both",
  only?: DirectTarget["side"],
  requestId?: string,
) {
  check(connectedFlow(), "disabled");
  const { scopeOwnershipWhere } = await import("@/lib/security/access-scope");
  const sale = await client.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(getAccessScope(session), transactionId),
    select: {
      activeBuyerRoundId: true,
      contacts: { where: { isPrincipal: true }, select: { id: true, buyerRoundId: true, roleType: true } },
    },
  });
  check(sale, "denied");
  const results = [];
  for (const side of ["vendor", "purchaser"] as const) {
    if (only && side !== only) continue;
    const buyerRoundId = side === "vendor" ? null : sale.activeBuyerRoundId;
    const contacts = sale.contacts.filter((c) => c.roleType === side && c.buyerRoundId === buyerRoundId);
    if (contacts.length !== 1) {
      results.push({ side, status: "recipient" });
      continue;
    }
    const t = { transactionId, side, buyerRoundId, contactId: contacts[0].id };
    try {
      const status = await locked(client, session, t, async (db, access, target, now) => {
        const state = await snapshot(db, access, target, now);
        const { policy: p } = state;
        if (kind !== "both") {
          if (
            !automated() ||
            p.trigger !== kind ||
            !(p.recipients === "both" || p.recipients === side) ||
            state.row ||
            (kind === "introduction" && !access.introductionAt)
          )
            return "skipped";
        }
        if (!state.connected || !["Not invited", "Cancelled", "No-show"].includes(state.status))
          return "skipped";
        const c = await db.contact.findUniqueOrThrow({ where: { id: target.contactId } });
        if (c.emailsPausedAt) return "paused";
        await applyChange(db, access, target, now, kind === "both" ? "sale" : "worker", {
          requestId: requestId ?? "automatic:" + kind,
          stamp: state.stamp,
          target,
          change: { action: "invite" },
        });
        return "queued";
      });
      results.push({ side, status });
    } catch (e) {
      if (!(e instanceof AppointmentError)) throw e;
      results.push({ side, status: e.code });
    }
  }
  return results;
}

// Reconcile only after a definitive result for the original operation.
// Never blindly create a second remote event on a timeout.
export async function reconcile(
  client: PrismaClient,
  occurrenceId: string,
  answer: "confirmed" | "absent" | "unknown",
  liveLink?: string,
) {
  check(connectedFlow(), "disabled");
  const row = await client.appointmentOccurrence.findUniqueOrThrow({ where: { id: occurrenceId } });
  if (answer === "unknown") return;
  return withAppointment(client, row.appointmentId, async (db, access, target, now) => {
    const sync = await db.appointmentSync.findUniqueOrThrow({ where: { occurrenceId } });
    if (!["review", "pending"].includes(sync.state)) return;
    if (row.state === "cancelled") return cancelMeeting(db, occurrenceId);
    const a = await db.appointment.findUniqueOrThrow({
      where: { id: row.appointmentId },
      include: { occurrences: { where: { state: "confirmed" } } },
    });
    const old = a.occurrences[0];
    check(a.reviewRequiredAt && row.state === "held", "review");
    const request = {
      ...target,
      requestId: "sync:" + occurrenceId,
      version: a.version,
      source: "worker" as const,
    };
    const rules = {
      zone: row.zone,
      beforeMin: row.bufferBeforeMin,
      afterMin: row.bufferAfterMin,
      durationMin: (+row.endsAt - +row.startsAt) / 60000,
      linkMin: 0,
      holdMin: 5,
      dailyLimit: 1,
    };
    const ok = answer === "confirmed";
    if (ok && pilot()) check(liveLink && participantPlatform(liveLink) === row.platform, "review");
    if (ok && simulations()) {
      const account = await calendarFor(db, access.binding.hostUserId, row.platform);
      check(
        !account.broken && account.response === "ready" && account.destination === sync.destination,
        "review",
      );
    }
    const receipt = await booking(
      db,
      access,
      identity(access, request),
      {
        ...request,
        appointmentId: a.id,
        slot: occurrenceId,
        ...(ok
          ? {
              action: "confirm" as const,
              link: pilot()
                ? liveLink!
                : "https://meeting.invalid/" + row.platform + "/" + encodeURIComponent("sim:" + a.id),
              reconciled: true,
            }
          : { action: "fail_hold" as const }),
      },
      rules,
      now,
    );
    await db.appointmentSync.update({
      where: { occurrenceId },
      data: { state: ok ? "confirmed" : "failed", revision: { increment: 1 } },
    });
    if (ok && old)
      await db.appointmentSync.updateMany({
        where: { occurrenceId: old.id },
        data: { state: "superseded", revision: { increment: 1 } },
      });
    if (ok || old)
      await plan(
        db,
        access,
        ok ? receipt : { ...receipt, occurrenceId: old.id },
        now,
        ok && old ? "move" : "book",
      );
    await appendAudit(
      db,
      target.transactionId,
      ok
        ? (target.side === "vendor" ? "Seller" : "Buyer") + " · " + scheduledActivity(row.startsAt, old?.startsAt)
        : "Calendar check found no new booking",
      null,
    );
  });
}

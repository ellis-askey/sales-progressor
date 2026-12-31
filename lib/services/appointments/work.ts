import { getAccessScope } from "@/lib/security/access-scope";
import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { todayInLondon } from "@/lib/todo/recurrence";
import { connectedFlow } from "./test-boundary";
import { settingsAccess } from "./settings";
import { check, AppointmentError } from "./access";
import { readDirect, locked, snapshot, versionSchema } from "./direct";
import { enqueue, contents } from "./jobs";

export async function personalReminder(
  client: PrismaClient,
  session: Session,
  input: unknown,
  version: unknown,
  minutes?: number | "snooze",
) {
  check(connectedFlow(), "disabled");
  const stamp = versionSchema.parse(version);
  return locked(client, session, input, async (db, access, target, now) => {
    const state = await snapshot(db, access, target, now);
    const { row, occurrence: o } = state;
    check(
      session.user.id === access.binding.hostUserId &&
        row?.id === stamp.appointmentId &&
        row &&
        row.version === stamp.version &&
        row.status === "booked" &&
        o &&
        o.startsAt > now,
      "stale",
    );
    const where = { appointmentId: row.id, kind: "personal", state: "waiting" };
    const previous = await db.appointmentJob.findFirst({ where });
    if (minutes === "snooze") {
      check(previous && +o.startsAt > +now + 300000, "stale");
      await db.appointmentJob.update({
        where: { id: previous.id },
        data: { dueAt: new Date(+now + 300000), attempts: { increment: 1 } },
      });
      return;
    }
    check(!minutes || [5, 15, 30, 60].includes(minutes), "invalid");
    await db.appointmentJob.deleteMany({ where });
    if (minutes)
      await enqueue(
        db,
        { ...row, replay: false, occurrenceId: o.id },
        "personal",
        new Date(+o.startsAt - minutes * 60000),
        { email: null, index: minutes, occurrence: o.id },
      );
  });
}
export async function work(client: PrismaClient, session: Session, taskId?: string) {
  if (!connectedFlow() || !settingsAccess(session)?.personal) return [];
  const now = new Date();
  const rows = await client.appointment.findMany({
    where: {
      hostUserId: session.user.id,
      reviewRequiredAt: null,
      status: "booked",
      ...(taskId ? { id: taskId } : {}),
      transaction: scopeTransactionWhere(getAccessScope(session)),
    },
    select: {
      id: true,
      transactionId: true,
      contactId: true,
      side: true,
      buyerRoundId: true,
      transaction: { select: { propertyAddress: true } },
      jobs: {
        where: { state: "waiting", kind: { in: ["reminder", "personal"] } },
        orderBy: { dueAt: "asc" },
        select: { id: true, kind: true, dueAt: true, attempts: true, payload: true, dedupeKey: true },
      },
    },
  });
  const result = [];
  for (const { id, jobs, transaction, ...input } of rows) {
    try {
      const { target, call, stamp } = await readDirect(client, session, input, false);
      if (stamp.appointmentId !== id || !call.scheduled || stamp.hostUserId !== session.user.id) continue;
      const start = new Date(call.scheduled.id);
      const reminders = jobs
        .filter((j) => start > now && (j.kind === "personal" || j.dueAt > now))
        .map((j) => {
          const client = j.kind === "reminder";
          const group = client
            ? "autopilot"
            : j.dueAt <= now
              ? "attention"
              : j.attempts
                ? "snoozed"
                : "upcoming";
          return {
            id: j.id,
            name: call.name,
            side: target.side,
            client,
            group,
            heading: client ? "Client reminder" : "Video call",
            detail: call.party,
            when: j.dueAt.toLocaleString("en-GB", {
              timeZone: "Europe/London",
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
          };
        });
      const personal = jobs.find((j) => j.kind === "personal");
      result.push({
        id,
        target,
        day: todayInLondon(start),
        address: transaction.propertyAddress,
        photoUrl: null,
        call,
        caption: call.status === "Outcome required" ? "Outcome due" : call.medium,
        joinable: call.status === "Appointment booked" && +start - +now <= 900000,
        reminders,
        minutes: personal ? contents(personal).index : undefined,
      });
    } catch (e) {
      if (!(e instanceof AppointmentError)) throw e;
    }
  }
  return result.sort((a, b) => a.call.scheduled!.id.localeCompare(b.call.scheduled!.id));
}

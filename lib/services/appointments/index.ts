// Internal domain boundary. Only the local direct adapter accepts staff input.
// Never pass an untrusted command, session or schedule through this interface.
import type { Session } from "next-auth";
import { Prisma, type PrismaClient } from "@prisma/client";
import { AppointmentError, authorize, check, type DB, type Target } from "./access";
import { changeIntroduction, readIntroduction, type IntroductionChange } from "./introduction";
import { identity, replay, type Request } from "./records";
import { booking, type BookingChange } from "./booking";
import type { Rules } from "./slots";

export type Command = Request & (BookingChange | IntroductionChange);
export type Context = {
  enabled: boolean;
  session: Session;
  rules: Rules;
};

// Useful within an existing transaction (e.g. immediately before relisting).
// No read or write when disabled. Use database time after waiting for locks.
export async function execute(db: DB, context: Context, command: Command) {
  check(context.enabled === true, "disabled");
  const access = await authorize(db, context.session, command);
  const audit = identity(access, command);
  const previous = await replay(db, access, audit);
  if (previous) return previous;
  const [clock] = await db.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  if (
    command.action === "intro_skipped" ||
    command.action === "intro_restored" ||
    command.action === "round_notes_updated"
  ) {
    return changeIntroduction(db, access, audit, command, clock.now);
  }
  return booking(db, access, audit, command, context.rules, clock.now);
}

export async function submit(client: PrismaClient, context: Context, command: Command) {
  check(context.enabled === true, "disabled");
  try {
    return await client.$transaction((db) => execute(db, context, command));
  } catch (error) {
    return translateConflict(error);
  }
}

export function translateConflict(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2034" || error.code === "P2025") throw new AppointmentError("stale");
      if (
        error.code === "P2002" ||
        (error.code === "P2004" && String(error.meta?.database_error).includes("appointment_host_time"))
      ) {
        throw new AppointmentError("busy");
      }
    }
    throw error;
}

export async function introduction(client: PrismaClient, context: Context, target: Target) {
  check(context.enabled === true, "disabled");
  return client.$transaction(async (db) => readIntroduction(db, await authorize(db, context.session, target)));
}

export async function current(client: PrismaClient, context: Context, target: Target) {
  check(context.enabled === true, "disabled");
  return client.$transaction(async (db) => {
    const { binding } = await authorize(db, context.session, target);
    const appointment = await db.appointment.findFirst({
      where: { ...binding, status: { in: ["booked", "invited", "reserving", "not_required"] } },
      select: {
        id: true,
        version: true,
        status: true,
        reviewRequiredAt: true,
        occurrences: {
          where: { state: "confirmed" },
          select: { startsAt: true, endsAt: true, confirmedAt: true, zone: true },
        },
      },
    });
    if (!appointment) return null;
    const { occurrences, ...row } = appointment;
    const scheduled = occurrences[0] ?? null;
    return { ...row, scheduled, outcomeRequired: !!scheduled && scheduled.endsAt.getTime() <= Date.now() };
  });
}

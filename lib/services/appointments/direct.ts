import { pilot } from "./pilot";
import { testFile } from "./pilot";
import { getAccessScope } from "@/lib/security/access-scope";
import type { PrismaClient, AppointmentAction } from "@prisma/client";
import type { Session } from "next-auth";
import { z } from "zod";
import type { Appointment, Slot, Status } from "@/components/appointments/Appointment";
import { scopeOwnershipWhere, scopeTransactionWhere } from "@/lib/security/access-scope";
import { addDays, londonWallTimeToUtc, todayInLondon } from "@/lib/todo/recurrence";
import { AppointmentError, authorize, check, recipient, type Access, type DB } from "./access";
import { durations } from "./availability";
import { loadPersonal, loadPolicy, settingsAccess, settingsEnabled } from "./settings";
import { media, participantPlatform } from "./meeting-link";
import { forSale } from "./sale-availability";
import { unseal } from "./records";

import { directEnabled, connectedFlow, simulations } from "./test-boundary";
import { calendarFor } from "./calendar";
export { directEnabled };

const id = z.string().min(1).max(128);
export const targetSchema = z.strictObject({
  transactionId: id,
  buyerRoundId: id.nullable(),
  side: z.enum(["vendor", "purchaser"]),
  contactId: id,
});
export type DirectTarget = z.infer<typeof targetSchema>;
export const versionSchema = z.strictObject({
  appointmentId: id.nullable(),
  version: z.int().nonnegative(),
  hostUserId: id,
  policyVersion: z.int().nonnegative(),
  availabilityVersion: z.int().nonnegative(),
});

export async function locked<T>(
  client: PrismaClient,
  session: Session,
  input: unknown,
  run: (db: DB, access: Access, target: DirectTarget, now: Date) => Promise<T>,
) {
  check(directEnabled(), "disabled");
  check(settingsAccess(session), "denied");
  const parsed = targetSchema.safeParse(input);
  check(parsed.success, "invalid");
  const target = parsed.data;
  return client.$transaction(
    async (db) => {
      const access = await authorize(db, session, target);
      await recipient(db, access, target.contactId, false);
      const b = access.binding;
      // Settings writes lock the user first. Keep that ordering here too.
      await db.$queryRaw`SELECT id FROM "AppointmentPolicy" WHERE operator::text = ${b.operator}
      AND "agencyId" IS NOT DISTINCT FROM ${b.operatorAgencyId}::text
      AND "businessId" IS NOT DISTINCT FROM ${b.operatorBusinessId}::text FOR SHARE`;
      const [clock] = await db.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
      return run(db, access, target, clock.now);
    },
    { timeout: 20000 },
  );
}

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/London",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});
export function asSlot(row: { startsAt: Date; endsAt: Date; time?: string; end?: string }): Slot {
  return {
    id: row.startsAt.toISOString(),
    day: dayFormat.format(row.startsAt),
    time: row.time ?? timeFormat.format(row.startsAt),
    end: row.end ?? timeFormat.format(row.endsAt),
  };
}

const statuses: Partial<Record<string, Status>> = {
  invited: "Awaiting booking",
  booked: "Appointment booked",
  completed: "Completed",
  no_show: "No-show",
  cancelled: "Cancelled",
  not_required: "Not required",
};
export const eventLabels: Partial<Record<AppointmentAction, string>> = {
  invitation_created: "Booking invitation created",
  invitation_reissued: "Booking invitation replaced",
  booked: "Video appointment booked",
  rescheduled: "Video appointment rescheduled",
  cancelled: "Video appointment cancelled",
  completed: "Video call attended",
  no_show: "Video call missed",
  outcome_corrected: "Attendance corrected",
  video_skipped: "Video appointment marked as not required",
  video_restored: "Video appointment restored",
  invitation_withdrawn: "Video invitation withdrawn",
};

export async function snapshot(db: DB, access: Access, target: DirectTarget, now: Date) {
  const b = access.binding;
  const policy = await loadPolicy(db, b);
  const row = await db.appointment.findFirst({
    where: { ...b, OR: [{ contactId: target.contactId }, { status: "not_required" }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      version: true,
      status: true,
      reviewRequiredAt: true,
      questionCiphertext: true,
      occurrences: {
        orderBy: { sequence: "desc" },
        where: { state: { in: ["confirmed", "closed", "cancelled", "held", "releasing"] } },
        select: {
          id: true,
          state: true,
          startsAt: true,
          endsAt: true,
          confirmedAt: true,
          attendedOn: true,
          platform: true,
        },
      },
    },
  });
  check(
    !row?.reviewRequiredAt && !row?.occurrences.some((o) => ["held", "releasing"].includes(o.state)),
    "review",
  );
  const occurrence = row?.occurrences[0];
  const manual =
    policy.settings.enabled &&
    policy.settings.platform === "manual" &&
    (!policy.settings.hostUserId || policy.settings.hostUserId === b.hostUserId);
  // Existing bookings retain their stored host and duration even after a policy change.
  const connected =
    connectedFlow() &&
    policy.settings.enabled &&
    !manual &&
    (!policy.settings.hostUserId || policy.settings.hostUserId === b.hostUserId);
  check(manual || connected || row?.status === "booked", "disabled");
  const schedule = await loadPersonal(db, b.hostUserId);
  const stamp = {
    appointmentId: row?.id ?? null,
    version: row?.version ?? 0,
    hostUserId: b.hostUserId,
    policyVersion: policy.version,
    availabilityVersion: schedule.version,
  };
  const status: Status =
    row?.status === "booked" && occurrence && occurrence.endsAt <= now
      ? "Outcome required"
      : (statuses[row?.status ?? ""] ?? "Not invited");
  return {
    stamp,
    row,
    occurrence,
    status,
    schedule: schedule.settings,
    manual,
    connected,
    policy: policy.settings,
  };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;

export async function options(db: DB, access: Access, state: Snapshot, now: Date) {
  check(state.manual || state.connected, "disabled");
  const moving = state.row?.status === "booked" ? state.row.id : undefined;
  if (moving) check(state.occurrence && state.occurrence.startsAt > now, "stale");
  const account = connectedFlow()
    ? await calendarFor(
        db,
        access.binding.hostUserId,
        state.policy.platform,
        moving ? state.occurrence?.id : undefined,
      )
    : null;
  if (account?.broken || (moving && !state.manual && state.occurrence?.platform !== state.policy.platform))
    return { slots: [], duration: state.policy.durationMin };
  const times = await forSale(
    db,
    access,
    {
      hostUserId: access.binding.hostUserId,
      lengths: account?.provider.lengths ?? { manual: durations },
      calendar: account?.provider.calendar ?? { status: "internal" },
    },
    { mode: "direct" },
    now,
    moving,
  );
  const slots = times.days
    .flatMap((d) => d.slots.map(asSlot))
    .filter((s) => !moving || s.id !== state.occurrence?.startsAt.toISOString());
  return { slots, duration: times.durationMin };
}

export async function readDirect(client: PrismaClient, session: Session, input: unknown, picker = true) {
  return locked(client, session, input, async (db, access, target, now) => {
    const state = await snapshot(db, access, target, now);
    const { row, occurrence, status, stamp } = state;
    const contact = await db.contact.findFirstOrThrow({
      where: { id: target.contactId, propertyTransactionId: target.transactionId },
      select: { name: true, email: true },
    });
    const host = await db.user.findUniqueOrThrow({ where: { id: stamp.hostUserId }, select: { name: true } });
    const canPick =
      (state.manual || state.connected) &&
      !["Not required", "Completed", "Outcome required"].includes(status) &&
      (status !== "Appointment booked" || (!!occurrence && occurrence.startsAt > now));
    const offer = picker && canPick ? await options(db, access, state, now) : null;
    const scheduled = occurrence ? asSlot(occurrence) : undefined;
    const events = picker
      ? await db.appointmentEvent.findMany({
          where: {
            appointment: { ...access.binding, contactId: target.contactId },
            action: { in: Object.keys(eventLabels) as AppointmentAction[] },
          },
          orderBy: { recordedAt: "desc" },
          select: { action: true, recordedAt: true },
        })
      : [];
    const note =
      picker && row && ["completed", "no_show"].includes(row.status)
        ? await db.outboundMessage.findFirst({
            where: {
              id: "video-note-" + row.id,
              transactionId: target.transactionId,
              type: "internal_note",
              visibleToClient: false,
            },
            select: { content: true },
          })
        : null;
    const call: Appointment = {
      party: target.side === "vendor" ? "Vendor" : "Purchaser",
      name: contact.name,
      email: contact.email ?? "",
      host: host.name,
      medium: media[occurrence?.platform ?? state.policy.platform],
      manualLink: !state.connected,
      question:
        picker && row?.questionCiphertext ? unseal("question:" + row.id, row.questionCiphertext) : undefined,
      status,
      scheduled,
      duration: occurrence ? (+occurrence.endsAt - +occurrence.startsAt) / 60000 : (offer?.duration ?? 0),
      confirmed: occurrence?.confirmedAt ? dateFormat.format(occurrence.confirmedAt) : undefined,
      occurred: occurrence?.attendedOn?.toISOString().slice(0, 10),
      notes: note?.content,
      history: events.map((e) => eventLabels[e.action] + " · " + dateFormat.format(e.recordedAt)),
    };
    return {
      target,
      stamp,
      call,
      today: todayInLondon(now),
      slots: offer?.slots ?? [],
      canPick,
      nextDuration: offer?.duration,
      replacement: access.replacement,
      reminders: connectedFlow() && access.binding.hostUserId === access.staffId,
    };
  });
}
export type DirectView = Awaited<ReturnType<typeof readDirect>>;

export async function contactCalls(client: PrismaClient, session: Session, transactionId: string) {
  if (!directEnabled() || !settingsAccess(session)) return [];
  if (pilot() && !testFile(transactionId)) return [];
  const sale = await client.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(getAccessScope(session), transactionId),
    select: {
      activeBuyerRoundId: true,
      contacts: {
        where: { isPrincipal: true, roleType: { in: ["vendor", "purchaser"] } },
        select: { id: true, roleType: true, buyerRoundId: true },
      },
    },
  });
  if (!sale) return [];
  const views: DirectView[] = [];
  for (const c of sale.contacts) {
    if (
      c.roleType === "purchaser" &&
      (!sale.activeBuyerRoundId || c.buyerRoundId !== sale.activeBuyerRoundId)
    )
      continue;
    try {
      views.push(
        await readDirect(
          client,
          session,
          { transactionId, side: c.roleType, buyerRoundId: c.buyerRoundId, contactId: c.id },
          false,
        ),
      );
    } catch (e) {
      if (!(e instanceof AppointmentError)) throw e;
    }
  }
  return views;
}

export async function directDiary(client: PrismaClient, session: Session) {
  if (!directEnabled() || !settingsAccess(session)) return [];
  const today = todayInLondon(new Date());
  const rows = await client.appointmentOccurrence.findMany({
    where: {
      state: "confirmed",
      hostUserId: session.user.id,
      startsAt: {
        gte: londonWallTimeToUtc(today, "00:00"),
        lt: londonWallTimeToUtc(addDays(today, 1), "00:00"),
      },
      appointment: {
        status: "booked",
        reviewRequiredAt: null,
        transaction: scopeTransactionWhere(getAccessScope(session)),
      },
    },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      appointment: {
        select: {
          transactionId: true,
          side: true,
          contactId: true,
          buyerRoundId: true,
          transaction: { select: { propertyAddress: true, photoStoragePath: true } },
        },
      },
    },
  });
  const result = [];
  for (const {
    id,
    appointment: { transaction, ...target },
  } of rows) {
    try {
      const view = await readDirect(client, session, target, false);
      if (
        view.stamp.hostUserId !== session.user.id ||
        !view.call.scheduled ||
        !["Appointment booked", "Outcome required"].includes(view.call.status) ||
        todayInLondon(new Date(view.call.scheduled.id)) !== today
      )
        continue;
      const minutes = Math.ceil((Date.parse(view.call.scheduled.id) - Date.now()) / 60000);
      result.push({
        id,
        target: view.target,
        call: view.call,
        address: transaction.propertyAddress,
        photoStoragePath: transaction.photoStoragePath,
        caption: minutes > 0 ? "In " + minutes + " min" : "Now",
        joinable: minutes <= 15 && view.call.status === "Appointment booked",
      });
    } catch (e) {
      if (!(e instanceof AppointmentError)) throw e;
    }
  }
  return result;
}

export async function joinDirect(client: PrismaClient, session: Session, input: unknown, versions: unknown) {
  const request = versionSchema.safeParse(versions);
  check(request.success, "invalid");
  return locked(client, session, input, async (db, access, target, now) => {
    const { occurrence, row, stamp } = await snapshot(db, access, target, now);
    check(
      row?.status === "booked" &&
        row.id === request.data.appointmentId &&
        stamp.version === request.data.version &&
        occurrence &&
        occurrence.state === "confirmed" &&
        occurrence.endsAt > now,
      "stale",
    );
    const data = await db.appointmentOccurrence.findFirst({
      where: { id: occurrence.id, appointmentId: row.id, state: "confirmed" },
      select: { joinLinkCiphertext: true },
    });
    check(data?.joinLinkCiphertext, "review");
    const link = unseal("join:" + occurrence.id, data.joinLinkCiphertext);
    check(
      participantPlatform(link) === occurrence.platform ||
        (simulations() && link.startsWith("https://meeting.invalid/" + occurrence.platform + "/")),
      "invalid",
    );
    return link;
  });
}

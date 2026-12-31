import type { PrismaClient } from "@prisma/client";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveStudioTheme } from "@/lib/email/email-theme-studio";
import { renderAppointmentEmail } from "@/lib/email/appointment";
import { check, type Access, type DB } from "./access";
import { newGrant, issue, seal, unseal, grantDigest, type Receipt } from "./records";
import { simulations } from "./test-boundary";
import { media } from "./meeting-link";
import { loadPolicy } from "./settings";
import { asSlot } from "./direct";
import { addDays, londonWallTimeToUtc, todayInLondon } from "@/lib/todo/recurrence";
import { withAppointment } from "./scoped";

export type Envelope = {
  email: string | null;
  grant?: string;
  token?: string;
  occurrence?: string;
  index?: number;
};
const hour = 3600000;
export async function enqueue(db: DB, r: Receipt, kind: string, dueAt: Date, payload: Envelope) {
  const key = [r.id, r.version, kind, payload.index ?? 0, payload.grant ?? ""].join(":");
  return db.appointmentJob.create({
    data: {
      appointmentId: r.id,
      kind,
      dueAt,
      dedupeKey: key,
      payload: seal("job:" + key, JSON.stringify(payload)),
    },
  });
}
export function contents(job: { dedupeKey: string; payload: Uint8Array | null }): Envelope {
  check(simulations() && job.payload, "denied");
  return JSON.parse(unseal("job:" + job.dedupeKey, job.payload));
}
export async function suppress(db: DB, id: string) {
  await db.appointmentJob.updateMany({
    where: { appointmentId: id, state: { in: ["waiting", "review"] } },
    data: { state: "cancelled", payload: null },
  });
  await db.manualTask.updateMany({
    where: { id: { in: ["appointment:" + id, "appointment-callback:" + id] }, status: "open" },
    data: { status: "done", completedAt: new Date() },
  });
}
export async function plan(db: DB, access: Access, r: Receipt, now: Date, action: string, token?: string) {
  check(simulations(), "disabled");
  await suppress(db, r.id);
  const row = await db.appointment.findFirstOrThrow({
    where: { ...access.binding, id: r.id },
    include: { contact: true },
  });
  const email = row.contact?.email?.trim() ?? null;
  const policy = (await loadPolicy(db, access.binding)).settings;
  if (r.status === "invited" && token) {
    const g = await db.appointmentGrant.findUniqueOrThrow({
      where: { tokenDigest: Buffer.from(grantDigest(token), "hex") },
    });
    const payload = { email, grant: g.id, token };
    await enqueue(db, r, "invite", now, payload);
    const f = policy.followUp;
    if (f)
      for (let index = 1; index <= f.count; index++) {
        const date = addDays(todayInLondon(now), f.days * index);
        const due = londonWallTimeToUtc(date, asSlot({ startsAt: now, endsAt: now }).time);
        if (due < g.expiresAt) await enqueue(db, r, "chase", due, { ...payload, index });
      }
    return;
  }
  if (!r.occurrenceId || !["cancelled", "booked"].includes(r.status ?? "")) return;
  const slot = await db.appointmentOccurrence.findUniqueOrThrow({ where: { id: r.occurrenceId } });
  const payload: Envelope = { email, occurrence: slot.id };
  if (r.status === "booked") {
    const secret = newGrant();
    const g = await issue(db, r.id, secret.digest, now, Math.ceil((+slot.endsAt - +now) / 60000), "manage");
    Object.assign(payload, { grant: g.id, token: secret.token });
    for (const index of [24, 1]) {
      const due = new Date(+slot.startsAt - index * hour);
      if (+due > +now + 15 * 60000) await enqueue(db, r, "reminder", due, { ...payload, index });
    }
    await enqueue(db, r, "outcome", slot.endsAt, { email: null, occurrence: slot.id });
  }
  const kind = r.status === "cancelled" ? "cancel" : action === "move" ? "move" : "confirm";
  await enqueue(db, r, kind, now, payload);
  await enqueue(db, r, "host-" + kind, now, { email: null, occurrence: slot.id });
  return payload.token;
}
function ical(id: string, seq: number, start: Date, end: Date, now: Date, cancel: boolean) {
  const stamp = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").replace(".000Z", "Z").split(".")[0].replace(/(\d)$/, "$1Z");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TSP//Appointments//EN",
    "METHOD:" + (cancel ? "CANCEL" : "REQUEST"),
    "BEGIN:VEVENT",
    "UID:" + grantDigest(id).slice(0, 32) + "@appointments.invalid",
    "SEQUENCE:" + seq,
    "DTSTAMP:" + stamp(now),
    "DTSTART:" + stamp(start),
    "DTEND:" + stamp(end),
    "SUMMARY:Video appointment",
    "CLASS:PRIVATE",
    "STATUS:" + (cancel ? "CANCELLED" : "CONFIRMED"),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
async function message(db: DB, access: Access, id: string, kind: string, p: Envelope, now: Date) {
  const row = await db.appointment.findFirstOrThrow({
    where: { id, ...access.binding },
    include: {
      contact: {
        select: {
          email: true,
          name: true,
          unsubscribedAt: true,
          emailBouncedAt: true,
          emailsPausedAt: true,
          chasesPausedUntil: true,
        },
      },
      host: { select: { name: true, email: true } },
      transaction: {
        select: {
          propertyAddress: true,
          agency: { select: { name: true, emailTheme: true } },
          progressionBusiness: { select: { emailTheme: true } },
        },
      },
    },
  });
  const c = row.contact;
  const staff = kind.startsWith("host-");
  const intent = kind.replace(/^host-/, "");
  const invitation = intent === "invite" || intent === "chase";
  if (
    !c ||
    !row.host ||
    row.reviewRequiredAt ||
    (!staff && (!p.email || c.email?.trim() !== p.email || c.unsubscribedAt || c.emailBouncedAt))
  )
    return;
  const policy = (await loadPolicy(db, access.binding)).settings;
  if (
    invitation &&
    (!policy.enabled || row.status !== "invited" || c.emailsPausedAt || policy.platform === "manual")
  )
    return;
  if (
    intent === "chase" &&
    (!policy.followUp ||
      !p.index ||
      p.index > policy.followUp.count ||
      (c.chasesPausedUntil && c.chasesPausedUntil > now))
  )
    return;
  const grant = p.grant
    ? await db.appointmentGrant.findFirst({
        where: { id: p.grant, appointmentId: id, consumedAt: null, revokedAt: null, expiresAt: { gt: now } },
      })
    : null;
  if (p.grant && (!grant || !p.token || grantDigest(p.token) !== grant.tokenDigest.toString("hex"))) return;
  if (intent === "chase" && !grant?.firstSentAt) return;
  const slot = p.occurrence
    ? await db.appointmentOccurrence.findFirst({ where: { id: p.occurrence, appointmentId: id } })
    : null;
  const cancel = intent === "cancel";
  if (
    !invitation &&
    (!slot || (cancel ? slot.state !== "cancelled" : slot.state !== "confirmed" || slot.endsAt <= now))
  )
    return;
  if (intent === "reminder" && slot && slot.startsAt <= now) return;
  const medium = media[slot?.platform ?? policy.platform];
  const address = row.transaction.propertyAddress;
  const host = row.host.name;
  const headline = invitation
    ? intent === "invite"
      ? "Book your video call"
      : "Choose a time for your video call"
    : cancel
      ? "Video call cancelled"
      : intent === "move"
        ? "Video call rescheduled"
        : intent === "reminder"
          ? "Your upcoming video call"
          : "Video call confirmed";
  const when = slot ? asSlot(slot) : null;
  const label = when ? when.day + " · " + when.time + " – " + when.end + " UK time" : undefined;
  const url = p.token ? "https://preview.invalid/portal/appointments#" + p.token : undefined;
  const join = slot?.joinLinkCiphertext ? unseal("join:" + slot.id, slot.joinLinkCiphertext) : undefined;
  const sender =
    access.binding.operator === "agency"
      ? await resolveAgencySenderForTransaction(row.transactionId, { persona: "automated" }, db)
      : null;
  const agency = row.transaction.agency.name;
  const theme =
    sender?.studioTheme ??
    resolveStudioTheme(
      (row.transaction.agency.emailTheme ?? row.transaction.progressionBusiness?.emailTheme) as Parameters<
        typeof resolveStudioTheme
      >[0],
    );
  const name = staff ? host : c.name;
  const message = staff
    ? c.name + " · " + headline
    : invitation
      ? "Choose a time to talk with " + host + "."
      : cancel
        ? "This appointment has been cancelled."
        : headline + ".";
  const cta = staff
    ? "View sale"
    : invitation
      ? "Choose a time"
      : cancel
        ? "Contact your team"
        : "Join " + medium;
  const target = staff
    ? "https://preview.invalid/agent/transactions/" + encodeURIComponent(row.transactionId)
    : (join ?? url ?? "mailto:team@example.invalid");
  const body = {
    theme,
    agency,
    host,
    name,
    address,
    headline,
    message,
    detail: invitation ? "This link is just for you." : "",
    cta,
    url: target,
    manage: join ? url : undefined,
    slot: label,
    medium,
  };
  return {
    to: staff ? row.host.email : p.email,
    from: sender?.from ?? "team@example.invalid",
    replyTo: sender?.replyTo ?? "team@example.invalid",
    subject: headline,
    html: renderAppointmentEmail(body),
    text: [name, address, message, label, medium, target, join ? url : null].filter(Boolean).join("\n"),
    calendar:
      !staff && slot && intent !== "reminder"
        ? ical(row.id, slot.sequence * 2 + Number(cancel), slot.startsAt, slot.endsAt, now, cancel)
        : undefined,
  };
}

// Single-transaction capture. A rollback cannot leave an external send behind.
// A future network transport needs a separate claim and acknowledgement boundary.
export async function drain(client: PrismaClient, now = new Date(), fault?: "retry" | "uncertain") {
  check(simulations(), "disabled");
  const jobs = await client.appointmentJob.findMany({
    where: { state: "waiting", kind: { not: "personal" }, dueAt: { lte: now } },
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    take: 100,
    select: { id: true, appointmentId: true },
  });
  for (const candidate of jobs) {
    try {
      await withAppointment(client, candidate.appointmentId, async (db, access) => {
        const job = await db.appointmentJob.findFirst({
          where: { id: candidate.id, state: "waiting", dueAt: { lte: now } },
        });
        if (!job) return;
        const p = contents(job);
        const where = { id: job.id, state: "waiting" };
        const attempts = job.attempts + 1;
        const finish = (state: string, payload: Buffer | null = null) =>
          db.appointmentJob.update({ where, data: { attempts, state, payload } });
        if (job.kind === "outcome") {
          const slot = await db.appointmentOccurrence.findFirst({
            where: {
              id: p.occurrence,
              state: "confirmed",
              endsAt: { lte: now },
              appointment: {
                id: job.appointmentId,
                ...access.binding,
                status: "booked",
                reviewRequiredAt: null,
              },
            },
          });
          if (!slot) return finish("cancelled");
          const b = access.binding;
          await db.manualTask.create({
            data: {
              id: "appointment:" + job.appointmentId,
              assignedToId: b.hostUserId,
              createdById: b.hostUserId,
              transactionId: b.transactionId,
              agencyId: b.operatorAgencyId,
              title: "Record video call outcome",
              dueDate: slot.endsAt,
              isInternalSelfAssigned: false,
            },
          });
          return finish("done");
        }
        const m = await message(db, access, job.appointmentId, job.kind, p, now);
        if (!m) return finish("cancelled");
        if (fault === "uncertain" || (attempts >= 4 && fault)) return finish("review", job.payload);
        if (fault === "retry")
          return db.appointmentJob.update({
            where,
            data: { attempts, dueAt: new Date(+now + 60000 * 2 ** job.attempts) },
          });
        if (job.kind === "invite")
          await db.appointmentGrant.update({
            where: { id: p.grant, firstSentAt: null },
            data: { firstSentAt: now },
          });
        return finish("captured", seal("job:" + job.dedupeKey, JSON.stringify({ ...p, message: m })));
      });
    } catch (error) {
      if (!(error instanceof Error && ["denied", "stale", "recipient", "review"].includes(error.message)))
        throw error;
      await client.appointmentJob.updateMany({
        where: { id: candidate.id, state: "waiting" },
        data: { state: "cancelled", payload: null },
      });
    }
  }
}

import type { AppointmentPlatform } from "@prisma/client";
import { check, type DB } from "./access";
import { seal } from "./records";

// Server-resolved settings only. The availability service supplies these in
// Phase 3. Use an instant rather than an ambiguous wall-clock input.
export type Rules = {
  zone: string;
  durationMin: number;
  beforeMin: number;
  afterMin: number;
  dailyLimit: number;
  holdMin: number;
  linkMin: number;
};

export async function reserve(
  db: DB,
  appointmentId: string,
  host: string,
  start: Date,
  platform: AppointmentPlatform,
  rules: Rules,
  now: Date,
) {
  const { durationMin, beforeMin, afterMin, dailyLimit, holdMin, zone } = rules;
  check(
    [durationMin, beforeMin, afterMin, dailyLimit, holdMin].every((n) => Number.isSafeInteger(n) && n >= 0) &&
      durationMin > 0 &&
      holdMin > 0 &&
      dailyLimit > 0 &&
      start instanceof Date &&
      start > now &&
      !!zone &&
      start.getTime() % 60000 === 0,
    "invalid",
  );
  const blockedFrom = new Date(start.getTime() - beforeMin * 60000);
  const endsAt = new Date(start.getTime() + durationMin * 60000);
  const blockedUntil = new Date(endsAt.getTime() + afterMin * 60000);
  // Only counts and occupancy for this already locked, authorised host.
  // Do not fetch other customers' appointments or calendar contents.
  const [usage] = await db.$queryRaw<{ full: boolean; clash: boolean }[]>`
    SELECT count(DISTINCT "appointmentId") FILTER (
      WHERE ("startsAt" AT TIME ZONE ${zone})::date = (${start}::timestamptz AT TIME ZONE ${zone})::date
    ) >= ${dailyLimit} AS full,
    coalesce(bool_or("blockedFrom" < ${blockedUntil} AND "blockedUntil" > ${blockedFrom}),false) AS clash
    FROM "AppointmentOccurrence" WHERE "hostUserId" = ${host}
      AND "appointmentId" <> ${appointmentId} AND state IN ('held','confirmed','releasing')`;
  check(!usage.clash, "busy");
  check(!usage.full, "limit");
  const last = await db.appointmentOccurrence.findFirst({
    where: { appointmentId },
    orderBy: { sequence: "desc" },
    select: { sequence: true },
  });
  return db.appointmentOccurrence.create({
    data: {
      appointmentId,
      hostUserId: host,
      state: "held",
      platform,
      sequence: (last?.sequence ?? 0) + 1,
      startsAt: start,
      endsAt,
      zone,
      blockedFrom,
      blockedUntil,
      bufferBeforeMin: beforeMin,
      bufferAfterMin: afterMin,
      holdExpiresAt: new Date(Math.min(start.getTime(), now.getTime() + holdMin * 60000)),
      createdAt: now,
    },
    select: { id: true },
  });
}

export function meeting(occurrenceId: string, link: string) {
  check(link && link.length <= 4096 && URL.canParse(link), "invalid");
  const url = new URL(link);
  check(url.protocol === "https:" && !url.username && !url.password && !url.port, "invalid");
  return seal("join:" + occurrenceId, url.href);
}

export function attendance(day: string | null, instant: Date | undefined, zone: string, now: Date) {
  if (day === null) {
    check(!instant, "invalid");
    return { attendedOn: null, actualStartAt: null };
  }
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const attendedOn = new Date(day + "T00:00:00Z");
  check(
    /^\d{4}-\d\d-\d\d$/.test(day) &&
      Number.isFinite(+attendedOn) &&
      attendedOn.toISOString().slice(0, 10) === day &&
      day <= format.format(now),
    "invalid",
  );
  if (instant) check(instant <= now && format.format(instant) === day, "invalid");
  return { attendedOn, actualStartAt: instant ?? null };
}

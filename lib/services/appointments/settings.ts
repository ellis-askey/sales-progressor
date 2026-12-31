import { getAccessScope } from "@/lib/security/access-scope";
import { pilot, pilotUser } from "./pilot";
import type { Session } from "next-auth";
import { Prisma, type PrismaClient } from "@prisma/client";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { addDays, todayInLondon, londonWallTimeToUtc } from "@/lib/todo/recurrence";
import { AppointmentError, check, type DB } from "./access";
import { availability, callLength, type CalendarSnapshot } from "./availability";
import { validPolicy, type Policy } from "./policy";
import {
  availabilityShape,
  initialPolicy,
  initialSchedule,
  policyShape,
  saveRequest,
} from "./settings-model";

export type Section = "appointments" | "availability";
type Owner = Policy["owner"];
export const settingsEnabled = () =>
  pilot() || (!process.env.VERCEL && process.env.APPOINTMENT_SETTINGS_ENABLED === "true");

export function settingsAccess(session: Session) {
  const user = session.user;
  const scope = getAccessScope(session);
  if (
    !user.id ||
    (pilot() &&
      (!user.agencyId || user.progressionBusinessId || !["director", "negotiator"].includes(user.role))) ||
    (pilot() && !pilotUser(user.id)) ||
    user.viewAsOperatorId ||
    user.needsSignupCompletion ||
    user.demoSandboxTransactionIds ||
    scope.kind === "demo" ||
    scope.kind === "platform"
  )
    return null;
  const { agencyId, progressionBusinessId, role } = user;
  if (agencyId && !progressionBusinessId && (role === "director" || role === "negotiator")) {
    return { business: false, manages: role === "director", personal: true };
  }
  if (!agencyId && role === "sales_progressor") {
    if (progressionBusinessId && !progressionBusinessesEnabled()) return null;
    return {
      business: !!progressionBusinessId,
      personal: true,
      manages: !!progressionBusinessId && user.progressionBusinessRole === "owner",
    };
  }
  if (!agencyId && !progressionBusinessId && role === "admin") {
    return { business: false, manages: true, personal: false };
  }
  return null;
}

export async function authorizeSettings(db: DB, session: Session, section: Section) {
  const access = settingsAccess(session);
  check(
    access && (section === "appointments" ? access.manages : section === "availability" && access.personal),
    "denied",
  );
  const { id, role, agencyId, progressionBusinessId } = session.user;
  await db.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
  // NextAuth represents no agency as an empty string. Prisma stores null.
  const member = await db.user.findFirst({
    where: {
      id,
      role,
      agencyId: agencyId || null,
      progressionBusinessId: progressionBusinessId || null,
      isDemo: false,
      deactivatedAt: null,
      ...(access.business ? { progressionBusiness: { isTsp: false } } : {}),
    },
    select: { progressionBusinessRole: true },
  });
  check(
    member && (!access.business || member.progressionBusinessRole === session.user.progressionBusinessRole),
    "denied",
  );
  const owner: Owner = {
    operator: agencyId ? "agency" : progressionBusinessId ? "independent" : "tsp",
    operatorAgencyId: agencyId || null,
    operatorBusinessId: progressionBusinessId || null,
  };
  return owner;
}

export const policyKey = (o: Owner) => ({
  operator: o.operator,
  agencyId: o.operatorAgencyId,
  businessId: o.operatorBusinessId,
});

export async function loadPolicy(db: DB, owner: Owner) {
  const row = await db.appointmentPolicy.findFirst({
    where: policyKey(owner),
    select: { version: true, settings: true },
  });
  if (!row && pilot() && owner.operator === "agency") {
    // Until the pilot agency saves explicit defaults, use its host’s selected meeting provider.
    const hostUserId = process.env.APPOINTMENT_STAGING_USERS!.trim();
    const selections = await db.appointmentConnection.findMany({
      where: { hostUserId },
      select: { provider: true, settings: true },
    });
    const auto = selections.find((x) => (x.settings as { automatic?: boolean }).automatic)?.provider;
    const platform: Policy["platform"] =
      auto === "google" ? "meet" : auto === "outlook" ? "teams" : auto === "zoom" ? "zoom" : "manual";
    return {
      version: 0,
      settings: {
        ...initialPolicy,
        enabled: true,
        portal: true,
        allowPersonalDuration: true,
        platform,
        followUp: platform === "manual" ? null : { days: 3, count: 2 },
      },
    };
  }
  const settings = row ? policyShape.parse(row.settings) : initialPolicy;
  check(validPolicy({ ...settings, owner }, owner), "invalid");
  return { version: row?.version ?? 0, settings };
}

export async function loadPersonal(db: DB, hostUserId: string) {
  const row = await db.appointmentAvailability.findUnique({ where: { hostUserId } });
  if (!row) return { version: 0, settings: initialSchedule };
  const settings = availabilityShape.parse(row.schedule);
  check(settings.zone === row.zone, "invalid");
  return { version: row.version, settings };
}

async function team(db: DB, owner: Owner) {
  const names = await db.user.findMany({
    where: {
      agencyId: owner.operatorAgencyId,
      progressionBusinessId: owner.operatorBusinessId,
      deactivatedAt: null,
      isDemo: false,
      role: owner.operator === "agency" ? { in: ["director", "negotiator"] } : "sales_progressor",
    },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return names.map((u) => ({ value: u.id, label: u.name }));
}

export async function readSettings(client: PrismaClient, session: Session, section: Section) {
  check(settingsEnabled(), "disabled");
  return client.$transaction(async (db) => {
    const owner = await authorizeSettings(db, session, section);
    const policy = await loadPolicy(db, owner);
    if (section === "appointments") {
      const organisation = owner.operatorAgencyId
        ? await db.agency.findUniqueOrThrow({ where: { id: owner.operatorAgencyId }, select: { name: true } })
        : owner.operatorBusinessId
          ? await db.progressionBusiness.findUniqueOrThrow({
              where: { id: owner.operatorBusinessId },
              select: { name: true },
            })
          : { name: "TSP" };
      return {
        section,
        policyVersion: policy.version,
        policy: policy.settings,
        organisation: organisation.name,
        progression: owner.operator !== "agency",
        hosts: await team(db, owner),
      };
    }
    const hostUserId = session.user.id;
    const personal = await loadPersonal(db, hostUserId);
    const p = policy.settings;
    const accounts = pilot() ? await (await import("./calendar")).accounts(db, hostUserId) : null;
    const connected = accounts?.flatMap((a) =>
      a.state !== "ready"
        ? []
        : [
            ...(a.calendar ? [a.provider === "google" ? "Google Calendar" : "Outlook"] : []),
            ...(a.video && a.automatic
              ? [
                  a.provider === "google"
                    ? "Google Meet"
                    : a.provider === "outlook"
                      ? "Microsoft Teams"
                      : "Zoom",
                ]
              : []),
          ],
    );
    return {
      section,
      calendarSummary: accounts
        ? {
            connected: !!connected?.length,
            summary: accounts.some((a) => a.state === "expired")
              ? "Reconnect your calendar or video account"
              : connected?.join(" · ") || "TSP schedule only",
            href: owner.operatorBusinessId ? "/agent/settings/connections" : "/agent/account/connections",
          }
        : undefined,
      policyVersion: policy.version,
      version: personal.version,
      personal: personal.settings,
      policy: {
        enabled: p.enabled,
        platform: p.platform,
        durationMin: p.durationMin,
        allowPersonalDuration: p.allowPersonalDuration,
      },
      today: todayInLondon(),
    };
  });
}

export async function saveSettings(client: PrismaClient, session: Session, input: unknown) {
  check(settingsEnabled(), "disabled");
  const parsed = saveRequest.safeParse(input);
  check(parsed.success, "invalid");
  const request = parsed.data;
  try {
    return await client.$transaction(
      async (db) => {
        const owner = await authorizeSettings(db, session, request.section);
        const policy = await loadPolicy(db, owner);
        check(request.policyVersion === policy.version, "stale");
        if (request.section === "appointments") {
          const settings = request.data;
          check(validPolicy({ ...settings, owner }, owner), "invalid");
          if (settings.hostUserId !== null)
            check(
              (await team(db, owner)).some((h) => h.value === settings.hostUserId),
              "denied",
            );
          const key = policyKey(owner);
          if (policy.version === 0) await db.appointmentPolicy.create({ data: { ...key, settings } });
          else {
            const result = await db.appointmentPolicy.updateMany({
              where: { ...key, version: policy.version },
              data: { settings, version: { increment: 1 } },
            });
            check(result.count === 1, "stale");
          }
          return { policyVersion: policy.version + 1 };
        }
        const hostUserId = session.user.id;
        const current = await loadPersonal(db, hostUserId);
        check(current.version === request.version, "stale");
        const schedule = request.data;
        check(policy.settings.allowPersonalDuration || schedule.personalDuration === null, "denied");
        if (!request.version) await db.appointmentAvailability.create({ data: { hostUserId, schedule } });
        else {
          const result = await db.appointmentAvailability.updateMany({
            where: { hostUserId, version: request.version },
            data: { schedule, version: { increment: 1 } },
          });
          check(result.count === 1, "stale");
        }
        return { version: request.version + 1, policyVersion: policy.version };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(e.code)) {
      throw new AppointmentError("stale");
    }
    throw e;
  }
}

// Fetch intervals only, never the sale, other party or provider metadata.
export async function occupancy(db: DB, hostUserId: string, now: Date, aheadDays: number, moving?: string) {
  const day = todayInLondon(now);
  const rows = await db.appointmentOccurrence.findMany({
    where: {
      hostUserId,
      state: { in: ["held", "confirmed", "releasing"] },
      blockedUntil: { gt: londonWallTimeToUtc(day, "00:00") },
      blockedFrom: { lt: londonWallTimeToUtc(addDays(day, aheadDays + 1), "00:00") },
      ...(moving ? { appointmentId: { not: moving } } : {}),
    },
    select: { appointmentId: true, startsAt: true, endsAt: true, blockedFrom: true, blockedUntil: true },
  });
  return rows.map(({ appointmentId, startsAt, endsAt, blockedFrom: from, blockedUntil: to }) => ({
    appointmentId,
    startsAt,
    endsAt,
    from,
    to,
  }));
}

export async function previewSettings(
  client: PrismaClient,
  session: Session,
  input: unknown,
  calendar: CalendarSnapshot = { status: "internal" },
) {
  check(settingsEnabled(), "disabled");
  const parsed = saveRequest.safeParse(input);
  check(parsed.success && parsed.data.section === "availability", "invalid");
  const request = parsed.data;
  return client.$transaction(async (db) => {
    const owner = await authorizeSettings(db, session, "availability");
    const { version, settings: p } = await loadPolicy(db, owner);
    check(version === request.policyVersion, "stale");
    const current = await loadPersonal(db, session.user.id);
    check(current.version === request.version, "stale");
    const schedule = request.data;
    check(p.allowPersonalDuration || schedule.personalDuration === null, "denied");
    const durationMin = callLength(p.durationMin, schedule.personalDuration, p.allowPersonalDuration);
    const now = new Date();
    const occupied = await occupancy(db, session.user.id, now, schedule.aheadDays);
    if ((await import("./test-boundary")).connectedFlow()) {
      const provider = await (await import("./calendar")).calendarFor(db, session.user.id, p.platform);
      calendar = provider.lengths.includes(durationMin as (typeof provider.lengths)[number])
        ? provider.provider.calendar
        : { status: "unavailable" };
    }
    const offers = availability({ schedule, durationMin, now, occupied, calendar });
    return {
      duration: durationMin,
      today: todayInLondon(now),
      offers: offers.map((o) => ({
        ...o,
        slots: o.slots.map((x) => ({
          id: x.startsAt.toISOString(),
          time: x.time,
          end: x.end,
        })),
      })),
      bookings: occupied.map((b) => ({ start: b.startsAt.toISOString(), until: b.endsAt.toISOString() })),
    };
  });
}

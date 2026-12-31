import type { Session } from "next-auth";
import type { AppointmentPlatform, PrismaClient } from "@prisma/client";
import { authorize, check, type Access, type DB, type Target } from "./access";
import { availability, durations, type CalendarSnapshot } from "./availability";
import { loadPersonal, loadPolicy, occupancy, settingsEnabled } from "./settings";
import { resolvePolicy } from "./policy";

// Server-side input only. Future provider adapters supply limits and a complete
// busy window for this particular host. No fallback from a failed connection.
export type Provider = {
  hostUserId: string;
  calendar: CalendarSnapshot;
  lengths: Partial<Record<AppointmentPlatform, readonly number[]>>;
};
type Options = {
  mode: "direct" | "invitation";
  override?: { hostUserId?: string; platform?: AppointmentPlatform; durationMin?: number };
};

export async function forSale(db: DB, access: Access, provider: Provider, options: Options, now: Date, moving?: string) {
  const { binding } = access;
  const policy = await loadPolicy(db, binding);
  const hostId = options.override?.hostUserId ?? policy.settings.hostUserId ?? binding.hostUserId;
  check(provider.hostUserId === hostId, "denied");
  if (hostId !== binding.hostUserId) {
    check(!options.override?.hostUserId || policy.settings.allowOverride.host, "denied");
    const host = await db.user.findFirst({
      where: {
        id: hostId,
        agencyId: binding.operatorAgencyId,
        progressionBusinessId: binding.operatorBusinessId,
        deactivatedAt: null,
        isDemo: false,
        role: binding.operator === "agency" ? { in: ["director", "negotiator"] } : "sales_progressor",
      },
      select: { id: true },
    });
    check(host, "denied");
  }
  const personal = await loadPersonal(db, hostId);
  const schedule = personal.settings;
  const terms = resolvePolicy({
    binding,
    policy: { ...policy.settings, owner: binding },
    hosts: [
      {
        userId: hostId,
        lengths: durations,
        providers: provider.lengths,
        personalDuration: schedule.personalDuration,
      },
    ],
    mode: options.mode,
    override: options.override,
  });
  if (terms.problem) check(false, terms.problem === "disabled" ? "disabled" : "denied");
  if (moving) {
    const original = await db.appointment.findFirst({
      where: { ...binding, id: moving, hostUserId: hostId, status: "booked", reviewRequiredAt: null,
        occurrences: { some: { state: "confirmed" }, none: { state: { in: ["held","releasing"] } } } },
      select: { id: true },
    });
    check(original, "stale");
  }
  const occupied = await occupancy(db, hostId, now, schedule.aheadDays, moving);
  const days = availability({
    schedule,
    durationMin: terms.durationMin,
    now,
    occupied,
    calendar: provider.calendar,
  });
  return {
    hostUserId: hostId,
    policyVersion: policy.version,
    availabilityVersion: personal.version,
    platform: terms.platform,
    durationMin: terms.durationMin,
    // Deliberately omit cap usage, reasons, calendar sources and other bookings.
    days: days.filter((d) => d.slots.length).map(({ day, slots }) => ({ day, slots })),
  };
}

export async function saleAvailability(
  client: PrismaClient,
  session: Session,
  target: Target,
  provider: Provider,
  options: Options,
) {
  check(settingsEnabled(), "disabled");
  return client.$transaction(async (db) => {
    const access = await authorize(db, session, target);
    const [clock] = await db.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
    return forSale(db, access, provider, options, clock.now);
  });
}

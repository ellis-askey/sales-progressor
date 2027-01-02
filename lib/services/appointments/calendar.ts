import { busyTimes, stageEvent, stageRemoval } from "./live-calendar";
import { liveCredential } from "./provider-auth";
import { pilot } from "./pilot";
import { credentialScope, readCredential, type Credential } from "./provider-auth";
import type { AppointmentPlatform, PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { check, type DB } from "./access";
import { durations } from "./availability";
import type { Provider } from "./sale-availability";
import { authorizeSettings } from "./settings";
import { seal, unseal } from "./records";
import { simulations, connectedFlow } from "./test-boundary";

// Provider identity and busy intervals come only from server-side adapters.
const service = z.enum(["outlook", "google", "zoom"]);
const selection = z.object({
  calendar: z.boolean(),
  video: z.boolean(),
  destination: z.boolean(),
  automatic: z.boolean(),
  read: z.array(z.string().min(1).max(80)).max(128),
});
const settings = selection.extend({
  busy: z.array(
    z.strictObject({ id: z.enum(["primary", "shared"]), from: z.iso.datetime(), to: z.iso.datetime() }),
  ),
  limit: z.int().positive(),
  response: z.enum(["ready", "unavailable", "pending", "unknown"]),
});
const initial: z.infer<typeof settings> = {
  calendar: false,
  video: false,
  destination: false,
  automatic: false,
  read: [],
  busy: [],
  limit: 120,
  response: "ready",
};
const save = z.strictObject({
  provider: service,
  version: z.int().nonnegative(),
  reconnect: z.boolean().optional(),
  selection,
});
type ProviderName = z.infer<typeof service>;
const platform = { outlook: "teams", google: "meet", zoom: "zoom" } as const;
const scope = (id: string, p: string) => "simulation:" + id + ":" + p;

export async function accounts(db: DB, hostUserId: string) {
  const rows = await db.appointmentConnection.findMany({ where: { hostUserId } });
  return service.options.map((provider) => {
    const row = rows.find((x) => x.provider === provider);
    const preferences = row ? settings.parse(row.settings) : initial;
    let identity: Credential | undefined;
    if (pilot() && row?.credentials) identity = readCredential(hostUserId, provider, row.credentials);
    if (simulations() && row?.state === "ready")
      check(
        row.credentials && unseal(scope(hostUserId, provider), row.credentials).startsWith("sim:"),
        "review",
      );
    return {
      provider,
      identity,
      version: row?.version ?? 0,
      state: row?.state ?? "disconnected",
      ...preferences,
    };
  });
}

export async function connections(client: PrismaClient, session: Session, input?: unknown) {
  check(connectedFlow(), "disabled");
  return client.$transaction(async (db) => {
    await authorizeSettings(db, session, "availability");
    const hostUserId = session.user.id;
    if (input !== undefined) {
      const parsed = z.array(save).length(3).safeParse(input);
      check(parsed.success && new Set(parsed.data.map((x) => x.provider)).size === 3, "invalid");
      check(
        parsed.data.filter((x) => x.selection.destination).length <= 1 &&
          parsed.data.filter((x) => x.selection.automatic).length <= 1,
        "invalid",
      );
      const existing = await accounts(db, hostUserId);
      for (const { provider, version, selection: s, reconnect } of parsed.data) {
        const prev = existing.find((x) => x.provider === provider)!;
        check(prev.version === version, "stale");
        check(
          (!s.destination || s.calendar) &&
            (!s.automatic || s.video) &&
            (!s.calendar || provider !== "zoom") &&
            (s.calendar || !s.read.length),
          "invalid",
        );
        const { busy, limit, response } = prev;
        const next = { ...s, busy: s.calendar ? busy : [], limit, response };
        const enabled = s.calendar || s.video;
        if (!version && !enabled) continue;
        const state = enabled ? "ready" : "disconnected";
        if (pilot() && enabled) {
          check(prev.identity && prev.state === "ready" && !reconnect, "denied");
          const keys = prev.identity.calendars.map((c) => c.key);
          check(
            s.read.every((k) => keys.includes(k)) &&
              (!s.calendar || s.read.length > 0) &&
              (!s.destination || s.read.includes("primary")),
            "invalid",
          );
        }
        const credentials = enabled
          ? pilot()
            ? seal(credentialScope(hostUserId, provider), JSON.stringify(prev.identity))
            : seal(scope(hostUserId, provider), "sim:" + randomUUID())
          : null;
        const data = { settings: next, state, credentials };
        if (!version) await db.appointmentConnection.create({ data: { hostUserId, provider, ...data } });
        else if (reconnect || JSON.stringify(selection.parse(prev)) !== JSON.stringify(s)) {
          check(!enabled || prev.state !== "expired" || reconnect, "denied");
          await db.appointmentConnection.update({
            where: { hostUserId_provider: { hostUserId, provider }, version },
            data: { ...data, version: { increment: 1 } },
          });
        }
      }
    }
    return (await accounts(db, hostUserId)).map((row) => ({
      provider: row.provider,
      version: row.version,
      state: row.state,
      selection: selection.parse(row),
      identity: row.identity
        ? {
            email: row.identity.email,
            calendars: row.identity.calendars.map(({ key, name }) => ({ key, name })),
          }
        : undefined,
    }));
  });
}
export type Accounts = Awaited<ReturnType<typeof connections>>;

// Only the disposable fixture controls provider responses. No browser action accepts these fields.
export async function simulateProvider(
  db: DB,
  hostUserId: string,
  provider: ProviderName,
  changes: Partial<Pick<z.infer<typeof settings>, "busy" | "limit" | "response">>,
  expired = false,
) {
  check(simulations(), "disabled");
  const where = { hostUserId_provider: { hostUserId, provider } };
  const row = await db.appointmentConnection.findUniqueOrThrow({ where });
  await db.appointmentConnection.update({
    where,
    data: {
      settings: settings.parse({ ...settings.parse(row.settings), ...changes }),
      version: { increment: 1 },
      ...(expired ? { state: "expired", credentials: null } : {}),
    },
  });
}

export async function calendarFor(db: DB, hostUserId: string, medium: AppointmentPlatform, moving?: string) {
  check(connectedFlow(), "disabled");
  const all = await accounts(db, hostUserId);
  const calendars = all.filter((x) => x.calendar && (x.read.length || x.destination));
  const destination = calendars.find((x) => x.destination)?.provider ?? null;
  const video = all.find((x) => x.video && x.automatic && platform[x.provider] === medium);
  let broken =
    calendars.some((x) => x.state !== "ready" || x.response === "unavailable") ||
    (medium !== "manual" &&
      (!video ||
        video.state !== "ready" ||
        video.response === "unavailable" ||
        (medium !== "zoom" && destination !== video.provider)));
  const busy = calendars.flatMap((c) =>
    c.busy
      .filter((b) => c.read.includes(b.id) || (c.destination && b.id === "primary"))
      .map((x) => ({ from: new Date(x.from), to: new Date(x.to) })),
  );
  if (pilot() && !broken) {
    const old = moving ? await db.appointmentSync.findUnique({ where: { occurrenceId: moving } }) : null;
    for (const c of calendars) {
      if (c.provider === "zoom") continue;
      try {
        const auth = await liveCredential(db, hostUserId, c.provider);
        busy.push(
          ...(await busyTimes(
            c.provider,
            auth,
            c.read,
            c.destination ? (old?.calendarEventId ?? undefined) : undefined,
          )),
        );
      } catch (e) {
        if (e instanceof Error && e.message === "expired")
          await db.appointmentConnection.updateMany({
            where: { hostUserId, provider: c.provider, version: c.version },
            data: { state: "expired", credentials: null, version: { increment: 1 } },
          });
        broken = true;
      }
    }
  }
  const unresolved = await db.appointmentOccurrence.findMany({
    where: { hostUserId, state: "cancelled", sync: { state: { in: ["review", "pending"] } } },
    select: { blockedFrom: true, blockedUntil: true },
  });
  for (const row of unresolved) busy.push({ from: row.blockedFrom, to: row.blockedUntil });
  const lengths = durations.filter((n) => medium === "manual" || n <= (video?.limit ?? 0));
  const provider: Provider = {
    hostUserId,
    calendar: broken ? { status: "unavailable" } : { status: "ready", busy },
    lengths: { [medium]: lengths },
  };
  return { provider, destination, broken, response: video?.response ?? "ready", lengths };
}

export async function scheduleMeeting(
  db: DB,
  host: string,
  appointmentId: string,
  occurrenceId: string,
  medium: AppointmentPlatform,
  previous?: string,
) {
  if (pilot())
    return stageEvent(db, host, appointmentId, occurrenceId, medium, await accounts(db, host), previous);
  check(simulations(), "disabled");
  const account = await calendarFor(db, host, medium);
  check(!account.broken, "review");
  const old = previous ? await db.appointmentSync.findUnique({ where: { occurrenceId: previous } }) : null;
  check(
    !old || (old.state === "confirmed" && old.destination === account.destination && old.provider === medium),
    "review",
  );
  const key = "sim:" + appointmentId;
  const meetingId = medium === "manual" ? null : (old?.meetingId ?? key + ":" + medium);
  const calendarEventId = account.destination ? (old?.calendarEventId ?? key + ":event") : null;
  const state =
    account.response === "ready" ? "confirmed" : account.response === "pending" ? "pending" : "review";
  await db.appointmentSync.create({
    data: {
      occurrenceId,
      operationKey: key + ":" + occurrenceId,
      provider: medium,
      destination: account.destination,
      calendarEventId,
      meetingId,
      state,
    },
  });
  if (state !== "confirmed") return null;
  if (old)
    await db.appointmentSync.update({
      where: { occurrenceId: old.occurrenceId },
      data: { state: "superseded", revision: { increment: 1 } },
    });
  // Never launch a real conference or resolve a fabricated live meeting ID.
  return "https://meeting.invalid/" + medium + "/" + encodeURIComponent(key);
}
export async function cancelMeeting(db: DB, occurrenceId: string) {
  if (pilot()) return stageRemoval(db, occurrenceId);
  check(simulations(), "disabled");
  const row = await db.appointmentSync.findUnique({ where: { occurrenceId } });
  if (!row) return;
  const owner = await db.appointmentOccurrence.findUniqueOrThrow({
    where: { id: occurrenceId },
    select: { hostUserId: true },
  });
  check(owner.hostUserId, "review");
  const all = await accounts(db, owner.hostUserId);
  const available = (p: string) =>
    all.some((x) => x.provider === p && x.state === "ready" && x.response === "ready" && x.calendar);
  const safe =
    (!row.destination || available(row.destination)) &&
    (row.provider === "manual" ||
      all.some(
        (x) =>
          x.video && platform[x.provider] === row.provider && x.state === "ready" && x.response === "ready",
      ));
  await db.appointmentSync.update({
    where: { occurrenceId },
    data: { state: safe ? "cancelled" : "review", revision: { increment: 1 } },
  });
}

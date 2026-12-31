import { createHash } from "node:crypto";
import type { AppointmentPlatform } from "@prisma/client";
import { check, type DB } from "./access";
import { api, apiBase, liveCredential, type Credential, type ProviderName } from "./provider-auth";
import { pilotUser } from "./pilot";
import { participantPlatform } from "./meeting-link";
import { londonWallTimeToUtc } from "@/lib/todo/recurrence";
import { enqueue } from "./jobs";

const id = encodeURIComponent;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
type Calendar = "outlook" | "google";
const at = (t: { dateTime?: string; date?: string; timeZone?: string }) => {
  if (t.dateTime) return new Date(t.dateTime + (/Z$|[+-]\d\d:\d\d$/i.test(t.dateTime) ? "" : "Z"));
  check(t.date, "review");
  return londonWallTimeToUtc(t.date, "00:00");
};
export async function busyTimes(
  p: Calendar,
  auth: Credential,
  keys: string[],
  skip?: string,
  range?: { from: Date; to: Date },
) {
  const now = Date.now();
  const lo = (range?.from || new Date(now - 86400000)).toISOString(),
    hi = (range?.to || new Date(now + 93 * 86400000)).toISOString();
  const busy: { from: Date; to: Date }[] = [];
  for (const key of new Set(keys)) {
    const c = auth.calendars.find((x) => x.key === key);
    check(c, "review");
    const google = p === "google";
    const start = google
      ? "/calendars/" +
        id(c.id) +
        "/events?" +
        new URLSearchParams({
          singleEvents: "true",
          timeMin: lo,
          timeMax: hi,
          maxResults: "2500",
          fields: "nextPageToken,items(id,start,end,status,transparency)",
          timeZone: "Europe/London",
        })
      : "/me/calendars/" +
        id(c.id) +
        "/calendarView?" +
        new URLSearchParams({
          startDateTime: lo,
          endDateTime: hi,
          $top: "1000",
          $select: "id,start,end,isCancelled,showAs",
        });
    let path = start;
    for (let n = 0; path && n < 20; n++) {
      const page = await api(p, auth.access, path);
      for (const e of google ? page.items : page.value) {
        if (
          (skip && key === "primary" && skip === e.id) ||
          e.isCancelled ||
          e.status === "cancelled" ||
          e.transparency === "transparent" ||
          e.showAs === "free"
        )
          continue;
        const from = at(e.start),
          to = at(e.end);
        check(+to > +from, "review");
        busy.push({ from, to });
      }
      const next = page["@odata.nextLink"];
      if (next) check(next.startsWith(apiBase.outlook + "/"), "review");
      path = google
        ? page.nextPageToken
          ? start + "&pageToken=" + id(page.nextPageToken)
          : ""
        : next?.slice(apiBase.outlook.length) || "";
    }
    check(!path, "review");
  }
  return busy;
}

export const videoService = { teams: "outlook", meet: "google", zoom: "zoom" } as const;
export type LiveAccount = {
  provider: ProviderName;
  calendar: boolean;
  video: boolean;
  automatic: boolean;
  destination: boolean;
  read: string[];
  state: string;
  identity?: Credential;
};
function fingerprint(rows: LiveAccount[], destination: string | null, p: AppointmentPlatform) {
  const identity = (key: string | null) => (key ? rows.find((r) => r.provider === key)?.identity?.owner : "");
  return hash(
    JSON.stringify([destination, identity(destination), p, p === "manual" ? "" : identity(videoService[p])]),
  );
}

export async function stageEvent(
  db: DB,
  host: string,
  appointmentId: string,
  occurrenceId: string,
  medium: AppointmentPlatform,
  rows: LiveAccount[],
  previous?: string,
) {
  check(pilotUser(host) && medium !== "manual", "denied");
  const destination = rows.find((r) => r.destination && r.calendar)?.provider ?? null;
  check(destination !== "zoom" && (medium === "zoom" || videoService[medium] === destination), "invalid");
  const stamp = fingerprint(rows, destination, medium);
  const old = previous
    ? await db.appointmentSync.findUniqueOrThrow({ where: { occurrenceId: previous } })
    : null;
  if (old) check(old.state === "confirmed" && old.operationKey.startsWith("live:" + stamp + ":"), "review");
  await db.appointmentSync.create({
    data: {
      occurrenceId,
      operationKey: "live:" + stamp + ":" + occurrenceId,
      provider: medium,
      destination,
      calendarEventId: old?.calendarEventId,
      meetingId: old?.meetingId,
      state: "pending",
    },
  });
  return null;
}

export async function stageRemoval(db: DB, occurrenceId: string) {
  const sync = await db.appointmentSync.findUnique({
    where: { occurrenceId },
    include: { occurrence: true },
  });
  if (!sync) return;
  check(sync.operationKey.startsWith("live:") && sync.state === "confirmed", "review");
  await db.appointmentSync.update({
    where: { occurrenceId },
    data: { state: "pending", revision: { increment: 1 } },
  });
  await enqueue(
    db,
    {
      id: sync.occurrence.appointmentId,
      occurrenceId,
      version: sync.occurrence.sequence,
      status: "cancelled",
      replay: false,
    },
    "external-remove",
    new Date(),
    { email: null, occurrence: occurrenceId },
  );
}

export async function prepareExternal(
  db: DB,
  host: string,
  appointmentId: string,
  occurrenceId: string,
  remove: boolean,
  rows: LiveAccount[],
) {
  const sync = await db.appointmentSync.findUniqueOrThrow({
    where: { occurrenceId },
    include: { occurrence: true },
  });
  const slot = sync.occurrence;
  check(
    slot.hostUserId === host &&
      slot.appointmentId === appointmentId &&
      slot.platform !== "manual" &&
      slot.state === (remove ? "cancelled" : "held") &&
      sync.state === "pending",
    "stale",
  );
  const destination = sync.destination;
  check(!destination || destination === "outlook" || destination === "google", "denied");
  const stamp = fingerprint(rows, destination, slot.platform);
  check(sync.operationKey === "live:" + stamp + ":" + occurrenceId, "denied");
  const active = rows.filter(
    (c) => c.calendar && c.state === "ready" && c.provider !== "zoom" && (c.destination || c.read.length),
  );
  if (!remove) {
    check(
      rows.some(
        (r) =>
          r.provider === videoService[slot.platform as keyof typeof videoService] &&
          r.automatic &&
          r.video &&
          r.state === "ready",
      ),
      "review",
    );
    check(
      (active.find((r) => r.destination)?.provider ?? null) === destination && slot.startsAt > new Date(),
      "stale",
    );
  }
  const access = new Map<ProviderName, Credential>();
  for (const p of new Set([
    videoService[slot.platform],
    ...(destination ? [destination as Calendar] : []),
    ...(!remove ? active.map((r) => r.provider) : []),
  ]))
    access.set(p, await liveCredential(db, host, p));
  return {
    sync,
    slot,
    destination: destination as Calendar | null,
    access,
    active: active.map(({ read, provider, destination }) => ({ read, provider, destination })),
    remove,
  };
}

type Operation = Awaited<ReturnType<typeof prepareExternal>>;
export async function provision(
  op: Operation,
  save: (patch: { meetingId?: string; calendarEventId?: string }) => Promise<void>,
  retry: boolean,
) {
  const { sync, slot, destination, access, remove } = op;
  const medium = slot.platform;
  const zoom = medium === "zoom";
  const auth = destination ? access.get(destination) : undefined;
  const google = destination === "google";
  const base = google ? "/calendars/primary/events" : "/me/events";
  let event = sync.calendarEventId,
    meeting = sync.meetingId;
  if (remove) {
    if (event && auth && destination) await api(destination, auth.access, base + "/" + id(event), "DELETE");
    if (zoom && meeting) await api("zoom", access.get("zoom")!.access, "/meetings/" + id(meeting), "DELETE");
    return { removed: true };
  }
  if (!retry) {
    for (const c of op.active) {
      const busy = await busyTimes(
        c.provider as Calendar,
        access.get(c.provider)!,
        c.read,
        c.destination ? (event ?? undefined) : undefined,
        { from: slot.blockedFrom, to: slot.blockedUntil },
      );
      if (busy.some((x) => x.from < slot.blockedUntil && x.to > slot.blockedFrom)) return { conflict: true };
    }
  }
  const start = slot.startsAt.toISOString(),
    end = slot.endsAt.toISOString();
  const key = hash(sync.operationKey);
  let link: string | undefined;
  if (zoom) {
    const accessToken = access.get("zoom")!.access;
    const body = {
      topic: "Video appointment",
      type: 2,
      start_time: start,
      duration: (+slot.endsAt - +slot.startsAt) / 60000,
      timezone: "UTC",
      settings: { waiting_room: true, join_before_host: false },
    };
    if (!meeting) {
      check(!retry, "review"); // Zoom creation cannot be retried safely after a lost response.
      const created = await api("zoom", accessToken, "/users/me/meetings", "POST", body);
      check(created.id, "review");
      meeting = String(created.id);
      await save({ meetingId: meeting });
    } else await api("zoom", accessToken, "/meetings/" + id(meeting), "PATCH", body);
    const details = await api("zoom", accessToken, "/meetings/" + id(meeting));
    check(Date.parse(details.start_time) === +slot.startsAt && details.duration === body.duration, "review");
    link = details.join_url;
  }
  if (destination && auth) {
    const conference = zoom
      ? {}
      : google
        ? {
            conferenceData: {
              createRequest: { requestId: key, conferenceSolutionKey: { type: "hangoutsMeet" } },
            },
          }
        : { isOnlineMeeting: true, onlineMeetingProvider: "teamsForBusiness" };
    const body = google
      ? {
          start: { dateTime: start },
          end: { dateTime: end },
          ...(!event ? { id: key, summary: "Video appointment", visibility: "private", ...conference } : {}),
          ...(link ? { description: link, location: link } : {}),
        }
      : {
          start: { dateTime: start.slice(0, -1), timeZone: "UTC" },
          end: { dateTime: end.slice(0, -1), timeZone: "UTC" },
          ...(!event
            ? { subject: "Video appointment", sensitivity: "private", transactionId: key, ...conference }
            : {}),
          ...(link ? { location: { displayName: link } } : {}),
        };
    if (event) {
      if (!retry || slot.sequence > 1)
        await api(
          destination,
          auth.access,
          base + "/" + id(event) + (google ? "?conferenceDataVersion=1&sendUpdates=none" : ""),
          "PATCH",
          body,
        );
    } else {
      if (retry && google) event = key;
      else {
        const created = await api(
          destination,
          auth.access,
          base + (google ? "?conferenceDataVersion=1&sendUpdates=none" : ""),
          "POST",
          body,
        );
        check(typeof created.id === "string" && created.id.length, "review");
        event = String(created.id);
        await save({ calendarEventId: event });
      }
    }
    for (let i = 0; i < 3; i++) {
      if (i) await new Promise((r) => setTimeout(r, 500 * i));
      const e = await api(destination, auth.access, base + "/" + id(event!));
      check(
        e.id === event &&
          !e.isCancelled &&
          e.status !== "cancelled" &&
          +at(e.start) === +slot.startsAt &&
          +at(e.end) === +slot.endsAt,
        "review",
      );
      if (!zoom)
        link = google
          ? e.hangoutLink ||
            e.conferenceData?.entryPoints?.find(
              (x: { entryPointType: string }) => x.entryPointType === "video",
            )?.uri
          : e.onlineMeeting?.joinUrl;
      if (link) break;
    }
  }
  check(link && participantPlatform(link) === medium, "review");
  return { link };
}

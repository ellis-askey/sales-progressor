/** @jest-environment node */
import { randomBytes } from "node:crypto";
import { testFile, pilot, pilotOrigin, pilotRecipient, pilotUser } from "@/lib/services/appointments/pilot";
import { simulations, connectedFlow } from "@/lib/services/appointments/test-boundary";
import { consent, verifyConsent, type Credential } from "@/lib/services/appointments/provider-auth";
import { busyTimes, provision } from "@/lib/services/appointments/live-calendar";
import { grantDigest, seal } from "@/lib/services/appointments/records";
import { runPilotJobs, scheduleWake } from "@/lib/services/appointments/jobs";
import { sendEmail } from "@/lib/email";

jest.mock("@vercel/queue", () => ({ send: jest.fn() }));
jest.mock("@/lib/email/agency-sender", () => ({}));
jest.mock("@/lib/email", () => ({
  sendEmail: jest.fn(),
  isNonDeliverableRecipient: () => false,
  isSuppressed: () => false,
}));
jest.mock("@/lib/services/appointments/settings", () => ({
  loadPolicy: async () => ({ settings: { enabled: true, platform: "meet" } }),
}));
jest.mock("@/lib/services/appointments/scoped", () => ({
  withAppointment: (client: unknown, _id: string, fn: Function) =>
    fn(client, { binding: { operator: "tsp" } }, {}, new Date()),
}));
const env = process.env;
const network = global.fetch;
const mailbox = "recipient@example.invalid";
const auth: Credential = {
  owner: "self",
  email: mailbox,
  access: "test",
  refresh: "test",
  until: 0,
  calendars: [{ id: "mine", key: "primary", name: "Work" }],
};
beforeEach(() => {
  process.env = {
    ...env,
    VERCEL: "1",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "staging",
    ADMIN_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    APPOINTMENT_GOOGLE_CLIENT_ID: "client",
    APPOINTMENT_GOOGLE_CLIENT_SECRET: randomBytes(16).toString("hex"),
    APPOINTMENT_STAGING_ORIGIN: pilotOrigin,
    APPOINTMENT_STAGING_USERS: "host",
    APPOINTMENT_STAGING_SALE_ID: "file",
    APPOINTMENT_STAGING_RECIPIENTS: grantDigest(mailbox),
  };
  global.fetch = jest.fn(async () => {
    throw Error("Unexpected network call");
  });
});
afterEach(() => {
  process.env = env;
  global.fetch = network;
  jest.restoreAllMocks();
});
test("pilot and local simulations are exclusive and no other build can use either", () => {
  expect(connectedFlow()).toBe(true);
  expect(simulations()).toBe(false);
  expect(pilotUser("host")).toBe(true);
  expect(pilotUser("other")).toBe(false);
  expect(pilotRecipient(mailbox.toUpperCase())).toBe(true);
  expect(pilotRecipient(mailbox + ",extra@example.invalid")).toBe(false);
  for (const values of [
    { VERCEL_ENV: "production" },
    { VERCEL_GIT_COMMIT_REF: "feature/example" },
    { APPOINTMENT_STAGING_ORIGIN: "https://other.invalid" },
    { APPOINTMENT_STAGING_USERS: "" },
    { APPOINTMENT_STAGING_RECIPIENTS: "" },
  ]) {
    const current = process.env;
    process.env = { ...current, ...values };
    expect(pilot()).toBe(false);
    expect(connectedFlow()).toBe(false);
    process.env = current;
  }
});
test("the pilot is limited to one sale and one recipient", () => {
  expect(testFile("file")).toBe(true);
  expect(testFile("another")).toBe(false);
  process.env.APPOINTMENT_STAGING_RECIPIENTS += "," + grantDigest("other@example.invalid");
  expect(pilot()).toBe(false);
});
test("the OAuth cookie is tied to one host, provider, request and ten-minute window", () => {
  const { cookie, url } = consent("host", "google", 0, true);
  const params = new URL(url).searchParams;
  const state = params.get("state")!;
  expect(params.get("redirect_uri")).toBe(pilotOrigin + "/api/integrations/appointments/callback/google");
  expect(params.get("code_challenge_method")).toBe("S256");
  expect(params.get("scope")).not.toMatch(/mail\.|gmail/i);
  const v = verifyConsent("host", "google", state, cookie);
  expect(url).not.toContain(v.verifier);
  expect(() => verifyConsent("host", "outlook", state, cookie)).toThrow();
  expect(() => verifyConsent("host", "google", state + "x", cookie)).toThrow();
  expect(() => verifyConsent("other", "google", state, cookie)).toThrow();
  jest.spyOn(Date, "now").mockReturnValue(v.until + 1);
  expect(() => verifyConsent("host", "google", state, cookie)).toThrow();
});
test("Graph walks pages, ignores free and moving events, rejects a foreign pagination URL", async () => {
  const fetch = global.fetch as jest.Mock;
  const slot = {
    start: { dateTime: "2027-01-05T10:00:00.0000000" },
    end: { dateTime: "2027-01-05T10:30:00.0000000" },
  };
  fetch
    .mockResolvedValueOnce(
      Response.json({
        value: [{ showAs: "free" }, { id: "prior" }],
        "@odata.nextLink": "https://graph.microsoft.com/v1.0/events?page=2",
      }),
    )
    .mockResolvedValueOnce(Response.json({ value: [slot] }));
  expect(await busyTimes("outlook", auth, ["primary"], "prior")).toEqual([
    { from: new Date("2027-01-05T10:00:00Z"), to: new Date("2027-01-05T10:30:00Z") },
  ]);
  fetch.mockResolvedValueOnce(Response.json({ value: [], "@odata.nextLink": "https://untrusted.invalid" }));
  await expect(busyTimes("outlook", auth, ["primary"])).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(3);
});
function operation(platform: "teams" | "zoom") {
  const startsAt = new Date("2027-02-02T10:00:00Z"),
    endsAt = new Date("2027-02-02T10:30:00Z");
  return {
    sync: { operationKey: "operation" },
    slot: { startsAt, endsAt, platform, sequence: 1 },
    destination: platform === "teams" ? "outlook" : null,
    access: new Map([
      ["zoom", auth],
      ["outlook", auth],
    ]),
    active: [],
    remove: false,
  } as unknown as Parameters<typeof provision>[0];
}
test("Teams uses a private host-only event, reads back the participant URL and saves the provider ID", async () => {
  const op = operation("teams");
  const api = global.fetch as jest.Mock;
  const link = "https://teams.microsoft.com/l/meetup-join/test";
  api.mockResolvedValueOnce(Response.json({ id: "event" })).mockResolvedValueOnce(
    Response.json({
      id: "event",
      onlineMeeting: { joinUrl: link },
      start: { dateTime: op.slot.startsAt.toISOString() },
      end: { dateTime: op.slot.endsAt.toISOString() },
    }),
  );
  const save = jest.fn();
  expect(await provision(op, save, false)).toEqual({ link });
  expect(save).toHaveBeenCalledWith({ calendarEventId: "event" });
  const posted = JSON.parse(api.mock.calls[0][1].body);
  expect(posted.onlineMeetingProvider).toBe("teamsForBusiness");
  expect(posted.attendees).toBeUndefined();
});
test("Zoom never exposes start_url or repeats an unacknowledged create", async () => {
  const op = operation("zoom");
  const api = global.fetch as jest.Mock;
  const link = "https://zoom.us/j/123456789";
  api.mockResolvedValueOnce(Response.json({ id: 123456789, start_url: "private" })).mockResolvedValueOnce(
    Response.json({
      join_url: link,
      start_url: "private",
      start_time: op.slot.startsAt.toISOString(),
      duration: 30,
    }),
  );
  const save = jest.fn();
  expect(await provision(op, save, false)).toEqual({ link });
  expect(save).toHaveBeenCalledWith({ meetingId: "123456789" });
  await expect(provision(op, save, true)).rejects.toThrow();
  expect(api).toHaveBeenCalledTimes(2);
});
test("the delayed worker carries no invitation content and wakes before queue retention runs out", async () => {
  const { send } = await import("@vercel/queue");
  const client = {
    appointmentJob: { findFirst: async () => ({ dueAt: new Date(Date.now() + 90 * 86400000) }) },
  };
  await scheduleWake(client as Parameters<typeof scheduleWake>[0]);
  const [topic, wake, opts] = (send as jest.Mock).mock.calls[0];
  expect(topic).toBe("tsp-appointments-staging");
  expect(wake).not.toContain(mailbox);
  expect(opts.delaySeconds).toBeLessThan(opts.retentionSeconds);
});
test.each(["accepted", "ambiguous", "other-recipient"])(
  "pilot invitation dispatch is scoped and claimed once (%s)",
  async (outcome) => {
    process.env.SENDGRID_API_KEY = "mock";
    delete process.env.DEV_EMAIL_REDIRECT;
    const mail = sendEmail as jest.Mock;
    mail.mockReset();
    if (outcome === "ambiguous") mail.mockRejectedValue(new Error("timeout"));
    else mail.mockResolvedValue([{ statusCode: 202 }]);
    const to = outcome === "other-recipient" ? "other@example.invalid" : mailbox;
    const token = randomBytes(32).toString("base64url");
    const payload = seal("job:dedupe", JSON.stringify({ email: to, grant: "grant", token }));
    const job = {
      id: "job",
      dedupeKey: "dedupe",
      appointmentId: "call",
      state: "waiting",
      kind: "invite",
      attempts: 1,
      payload,
    };
    const stamp = jest.fn();
    const db = {
      appointmentJob: {
        findMany: async ({ where }: { where: { kind: { in: string[] } } }) =>
          job.state === "waiting" && where.kind.in.includes(job.kind) ? [job] : [],
        findFirst: async () => job,
        findFirstOrThrow: async () => job,
        updateMany: async ({
          where,
          data,
        }: {
          where: { id?: string; state: string };
          data: { state: string };
        }) => {
          if (where.id !== job.id || job.state !== where.state) return { count: 0 };
          job.state = data.state;
          return { count: 1 };
        },
      },
      appointment: {
        findFirstOrThrow: async () => ({
          contact: { email: to, name: "Test" },
          host: { name: "Host" },
          transaction: { propertyAddress: "Test file", agency: { name: "Team" } },
          status: "invited",
        }),
      },
      appointmentGrant: {
        findFirst: async () => ({ tokenDigest: Buffer.from(grantDigest(token), "hex") }),
        updateMany: stamp,
      },
      $transaction: async (fn: Function) => fn(db),
    };
    const client = db as unknown as Parameters<typeof runPilotJobs>[0];
    await runPilotJobs(client);
    await runPilotJobs(client);
    expect(mail).toHaveBeenCalledTimes(outcome === "other-recipient" ? 0 : 1);
    expect(job.state).toBe(
      outcome === "accepted" ? "done" : outcome === "ambiguous" ? "review" : "cancelled",
    );
    expect(stamp).toHaveBeenCalledTimes(outcome === "accepted" ? 1 : 0);
    if (outcome === "accepted") {
      expect(mail.mock.calls[0][0].disableClickTracking).toBe(true);
      expect(mail.mock.calls[0][0].text).toContain(pilotOrigin + "/portal/appointments#" + token);
    }
  },
);

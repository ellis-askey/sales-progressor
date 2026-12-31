import assert from "node:assert/strict";
import { connections, simulateProvider } from "../lib/services/appointments/calendar";
import { changeDirect } from "../lib/services/appointments/direct-change";
import { readDirect, joinDirect } from "../lib/services/appointments/direct";
import { clientAction, otherForPortal } from "../lib/services/appointments/client";
import { contents, drain } from "../lib/services/appointments/jobs";
import { personalReminder, work } from "../lib/services/appointments/work";
import { trigger, reconcile } from "../lib/services/appointments/automation";

export async function exerciseBooking({ test, client, makeSale, auth, team, req }: any) {
  const host = auth("host"),
    external = { user: { ...auth("external").user, progressionBusinessRole: "progressor" } };
  const prefs = {
    ...team,
    platform: "teams",
    portal: true,
    otherParty: "date",
    trigger: "creation",
    followUp: { days: 3, count: 2 },
  };
  const policy = (settings: any, business = false) =>
    client.appointmentPolicy.update({
      where: business ? { businessId: "business" } : { agencyId: "agency" },
      data: { settings, version: { increment: 1 } },
    });
  const connect = async (user: any, name: string, video = name) => {
    const accounts = await connections(client, user);
    const selection = accounts.map(({ provider, version }) => ({
      provider,
      version,
      reconnect: true,
      selection: {
        calendar: provider === name,
        video: provider === video,
        automatic: provider === video,
        destination: provider === name,
        read: provider === name ? ["primary", "shared"] : [],
      },
    }));
    await connections(client, user, selection);
    return selection;
  };
  const file = async (id: string) => ({ ...(await makeSale(id)), contactId: id + "-v" });
  const read = (target: any) => readDirect(client, host, target);
  const save = (view: any, action: string, start?: string) =>
    changeDirect(client, host, "sale", req(view, start ? { action, start, link: "" } : { action }));
  const clock = (ms = 1000) => new Date(Date.now() + ms);
  const jobs = async (id: string, kind: string) =>
    client.appointmentJob.findMany({ where: { appointmentId: id, kind }, orderBy: { id: "desc" } });
  const token = async (id: string, kind = "invite") => contents((await jobs(id, kind))[0]).token!;
  const link = (token: string) => ({ kind: "link" as const, token });
  const view = async (key: any) => (await clientAction(client, key, { action: "read" })).view!;
  const capture = async () => drain(client, clock());
  const active = await file("calendar");
  await test("provider gate stays closed until opted into local simulations", async () => {
    await assert.rejects(connections(client, host), { code: "disabled" });
    process.env.APPOINTMENT_SIMULATION = "true";
    await policy(prefs);
    const old = await connect(host, "outlook");
    await assert.rejects(connections(client, host, old), { code: "stale" });
    assert.ok((await connections(client, auth("rival"))).every((r) => r.state === "disconnected"));
    await assert.rejects(connections(client, auth("viewer")), { code: "denied" });
  });
  await test("Teams checks shared calendar at commit, updates one event and disconnect blocks new slots", async () => {
    const before = await read(active);
    const start = before.slots[8].id;
    await simulateProvider(client, "host", "outlook", {
      busy: [{ id: "shared", from: start, to: new Date(Date.parse(start) + 3600000).toISOString() }],
    });
    await assert.rejects(save(before, "book", start), { code: "busy" });
    const a = await save(before, "book", before.slots[30].id);
    const v = await read(active);
    assert.match(await joinDirect(client, host, active, v.stamp), /^https:\/\/meeting.invalid\/teams\//);
    const moved = await save(v, "move", v.slots[45].id);
    const byId = (id: string | null) =>
      client.appointmentSync.findUniqueOrThrow({ where: { occurrenceId: id } });
    const first = await byId(a.receipt.occurrenceId),
      second = await byId(moved.receipt.occurrenceId);
    assert.equal(first.state, "superseded");
    assert.equal(second.calendarEventId, first.calendarEventId);
    await connect(host, "none");
    assert.equal((await read(active)).slots.length, 0);
    await save(await read(active), "cancel");
    assert.equal((await byId(moved.receipt.occurrenceId)).state, "review");
    await connect(host, "outlook");
    await reconcile(client, moved.receipt.occurrenceId!, "absent");
    assert.equal((await byId(moved.receipt.occurrenceId)).state, "cancelled");
    await capture();
  });
  await test("invitation, replay, client UK booking, question, portal move, cancellation and revoked access", async () => {
    const t = await file("client"),
      v = await read(t);
    const cmd = req(v, { action: "invite" });
    const a = await changeDirect(client, host, "introduction", cmd);
    const id = a.receipt.id;
    assert.ok((await changeDirect(client, host, "introduction", cmd)).receipt.replay);
    assert.equal((await jobs(id, "invite")).length, 1);
    await Promise.all([capture(), capture()]);
    const j = (await jobs(id, "invite"))[0];
    assert.equal(j.state, "captured");
    const issued = contents(j) as any;
    assert.ok(issued.message.html.includes(issued.token));
    assert.equal(issued.message.to, "v@example.invalid");
    assert.ok(!j.payload.toString().includes(issued.token));
    const key = link(issued.token);
    const pick = await view(key);
    assert.equal(pick.other, undefined);
    assert.deepEqual(await clientAction(client, key, { action: "read", forAppointment: "0".repeat(64) }),
      { issue: "withdrawn" });
    const start = pick.days[2].slots[0].id;
    const confirmed = await clientAction(client, key, {
      action: "book",
      revision: pick.revision,
      start,
      question: "Survey timing?",
    });
    assert.equal(confirmed.view?.slot?.id, start);
    assert.equal(confirmed.view?.reference, pick.reference);
    assert.equal((await clientAction(client, key, { action: "read" })).issue, "withdrawn");
    assert.equal((await read(t)).call.question, "Survey timing?");
    assert.equal((await jobs(id, "chase")).filter((j: any) => j.state === "waiting").length, 0);
    assert.equal((await jobs(id, "reminder")).length, 2);
    await capture();
    const first = contents((await jobs(id, "confirm"))[0]) as any;
    const opposite = crypto.randomUUID();
    await client.contact.update({ where: { id: "client-p" }, data: { portalToken: opposite } });
    const other = await otherForPortal(client, opposite);
    assert.ok(other?.date);
    assert.deepEqual(Object.keys(other!).sort(), ["date", "party", "status"]);
    assert.equal(other?.party, "Seller");
    await assert.rejects(view({ kind: "portal", token: opposite }), { code: "denied" });
    await client.contact.update({ where: { id: "client-p" }, data: { portalEligible: false } });
    await assert.rejects(otherForPortal(client, opposite), { code: "denied" });
    assert.match(first.message.calendar, /SEQUENCE:2/);
    assert.ok(!first.message.text.includes("Survey timing"));
    const portal = { kind: "portal" as const, token: crypto.randomUUID() };
    await client.contact.update({ where: { id: t.contactId }, data: { portalToken: portal.token } });
    const own = await view(portal);
    assert.equal(own.slot?.id, start);
    const moved = await clientAction(client, portal, {
      action: "move",
      revision: own.revision,
      start: own.days[3].slots[1].id,
      question: own.question,
    });
    assert.ok(moved.view?.slot);
    assert.ok(!(await clientAction(client, link(confirmed.management!), { action: "read" })).view);
    await capture();
    const second = contents((await jobs(id, "move"))[0]) as any;
    assert.equal(second.message.calendar.match(/UID:.+/)[0], first.message.calendar.match(/UID:.+/)[0]);
    assert.match(second.message.calendar, /SEQUENCE:4/);
    const management = link(second.token);
    const refreshed = await clientAction(client, management, { action: "read", forAppointment: pick.reference });
    assert.equal(refreshed.view?.slot?.id, moved.view.slot.id);
    await clientAction(client, management, { action: "cancel", revision: moved.view.revision });
    await capture();
    assert.equal((await read(t)).call.status, "Cancelled");
    assert.equal(await client.appointmentJob.count({ where: { appointmentId: id, state: "waiting" } }), 0);
    assert.match((contents((await jobs(id, "cancel"))[0]) as any).message.calendar, /METHOD:CANCEL/);
    await assert.rejects(view(link(crypto.randomUUID())), { code: "denied" });
  });
  await test("automation is separate, retries one capture, independent sides, original recipient and privacy", async () => {
    const t = await file("automatic");
    assert.deepEqual(await trigger(client, t.transactionId, "creation"), []);
    process.env.APPOINTMENT_AUTOMATION_TEST = "true";
    const result = await trigger(client, t.transactionId, "creation");
    assert.deepEqual(
      result.map((x) => x.status),
      ["queued", "queued"],
    );
    assert.ok((await trigger(client, t.transactionId, "creation")).every((x) => x.status === "skipped"));
    const id = (await read(t)).stamp.appointmentId!;
    await drain(client, clock(), "retry");
    assert.equal((await jobs(id, "invite"))[0].attempts, 1);
    await drain(client, clock(70000));
    const first = await token(id);
    const f = await view(link(first));
    assert.equal(f.other, undefined);
    const portal = { kind: "portal" as const, token: crypto.randomUUID() };
    await client.contact.update({ where: { id: t.contactId }, data: { portalToken: portal.token } });
    assert.deepEqual(Object.keys((await view(portal)).other!).sort(), ["date", "party", "status"]);
    await policy({ ...prefs, otherParty: "private" });
    assert.equal((await view(portal)).other, undefined);
    await policy(prefs);
    await drain(client, clock(4 * 86400000));
    assert.equal((await jobs(id, "chase")).filter((j: any) => j.state === "captured").length, 1);
    await save(await read(t), "resend");
    const versions = await jobs(id, "invite");
    assert.equal(versions.length, 2);
    assert.equal(versions[0].state, "waiting");
    assert.ok(!(await clientAction(client, link(first), { action: "read" })).view);
    await client.contact.update({ where: { id: t.contactId }, data: { email: "changed@example.invalid" } });
    await assert.rejects(view(link(await token(id))), { code: "denied" });
    await capture();
    assert.equal((await jobs(id, "invite"))[0].state, "cancelled");
  });
  await test("intro is side specific, snooze is personal and a competing client gets a fresh choice", async () => {
    const sale = await file("intro-trigger");
    await policy({ ...prefs, trigger: "introduction" });
    assert.equal((await trigger(client, sale.transactionId, "introduction", "vendor"))[0].status, "skipped");
    await client.propertyTransaction.update({
      where: { id: sale.transactionId },
      data: { introCallVendorCompletedAt: new Date() },
    });
    assert.equal((await trigger(client, sale.transactionId, "introduction", "vendor"))[0].status, "queued");
    assert.equal(
      await client.appointment.count({ where: { transactionId: sale.transactionId, side: "purchaser" } }),
      0,
    );
    const a = await read(sale);
    const key = link(await token(a.stamp.appointmentId!));
    const before = await view(key);
    const other = await file("other-client");
    const slot = before.days[3].slots[6].id;
    const b = await save(await read(other), "book", slot);
    await assert.rejects(
      clientAction(client, key, { action: "book", start: slot, revision: before.revision, question: "" }),
      { code: "busy" },
    );
    const own = await read(other);
    const reminders = async () => (await jobs(b.receipt.id, "reminder")).map((j: any) => +j.dueAt);
    const scheduled = await reminders();
    await personalReminder(client, host, other, own.stamp, 15);
    await personalReminder(client, host, other, own.stamp, "snooze");
    assert.deepEqual(await reminders(), scheduled);
    assert.equal((await work(client, host, b.receipt.id))[0].minutes, 15);
    assert.deepEqual(await work(client, auth("rival")), []);
    await personalReminder(client, host, other, own.stamp);
    await save(own, "cancel");
    await save(a, "withdraw");
    await policy(prefs);
  });
  await test("Sunday delivery, duplicate workers and recipient suppression", async () => {
    const t = await file("weekend"),
      a = await save(await read(t), "invite");
    const id = a.receipt.id;
    const sunday = new Date();
    sunday.setUTCDate(sunday.getUTCDate() + 7 - sunday.getUTCDay());
    sunday.setUTCHours(12, 0, 0, 0);
    await Promise.all([drain(client, sunday), drain(client, sunday)]);
    assert.equal((await jobs(id, "invite"))[0].attempts, 1);
    await save(await read(t), "withdraw");
    assert.ok((await jobs(id, "chase")).every((j: any) => j.state !== "waiting"));
    const b = await file("blocked");
    await client.contact.update({ where: { id: b.contactId }, data: { unsubscribedAt: new Date() } });
    await assert.rejects(save(await read(b), "invite"), { code: "recipient" });
  });
  await test("a client can check an uncertain response without a second booking or a lost question", async () => {
    const t = await file("pending");
    const a = await save(await read(t), "invite");
    await capture();
    const key = link(await token(a.receipt.id));
    const first = await view(key);
    await simulateProvider(client, "host", "outlook", { response: "unknown" });
    const result = await clientAction(client, key, {
      action: "book",
      revision: first.revision,
      start: first.days[2].slots[2].id,
      question: "Discuss dates",
    });
    assert.equal(result.issue, "pending");
    const pending = link(result.management!);
    assert.equal((await clientAction(client, pending, { action: "read" })).issue, "pending");
    const held = await client.appointmentOccurrence.findFirstOrThrow({
      where: { appointmentId: a.receipt.id, state: "held" },
    });
    await simulateProvider(client, "host", "outlook", { response: "ready" });
    await reconcile(client, held.id, "confirmed");
    const fresh = await clientAction(client, pending, { action: "read" });
    assert.equal(fresh.view?.question, "Discuss dates");
    assert.ok(fresh.management);
    await save(await read(t), "cancel");
  });
  if (process.env.APPOINTMENT_BROWSER === "true")
    await test("client booking, move with question intact and cancellation at 390 px", async () => {
      const { exerciseDrawers } = await import("./appointment-drawer.mts");
      const t = await file("mobile");
      const a = await save(await read(t), "invite");
      await capture();
      await exerciseDrawers(client, host, t, await token(a.receipt.id));
    });
  await test("independent Google handover, pending response, recovery and explicit outcome only", async () => {
    const sale = await makeSale("google", "external", "business");
    const t = { ...sale, contactId: "google-v" };
    await connect(external, "google");
    await policy({ ...prefs, trigger: "handover", platform: "meet", recipients: "vendor" }, true);
    const result = await trigger(client, "google", "handover");
    assert.equal(result[0].status, "queued");
    const v = await readDirect(client, external, t);
    await assert.rejects(read(t), { code: "denied" });
    await simulateProvider(client, "external", "google", { response: "pending" });
    const a = await changeDirect(
      client,
      external,
      "sale",
      req(v, { action: "book", start: v.slots[20].id, link: "" }),
    );
    assert.equal(a.pending, true);
    const slot = a.receipt.occurrenceId!;
    await reconcile(client, slot, "unknown");
    assert.equal((await jobs(a.receipt.id, "confirm")).length, 0);
    await simulateProvider(client, "external", "google", { response: "ready" });
    await reconcile(client, slot, "confirmed");
    await reconcile(client, slot, "confirmed");
    assert.equal((await jobs(a.receipt.id, "confirm")).length, 1);
    await capture();
    await drain(client, clock(2 * 86400000));
    assert.equal(
      (await client.appointment.findUniqueOrThrow({ where: { id: a.receipt.id } })).status,
      "booked",
    );
    assert.equal(
      await client.manualTask.count({ where: { transactionId: "google", assignedToId: "external" } }),
      1,
    );
  });
  await test("Zoom limits, lost consent, reconnect, no silent fallback", async () => {
    await connect(host, "google", "zoom");
    await policy({ ...prefs, platform: "zoom" });
    const t = await file("zoom");
    await simulateProvider(client, "host", "zoom", { limit: 20 });
    await assert.rejects(read(t), { code: "denied" });
    await simulateProvider(client, "host", "zoom", { limit: 40 }, true);
    assert.equal((await read(t)).slots.length, 0);
    await connect(host, "google", "zoom");
    const v = await read(t);
    await save(v, "book", v.slots[8].id);
    await policy({ ...prefs, platform: "meet" });
    const saved = await read(t);
    assert.equal(saved.call.medium, "Zoom");
    assert.equal(saved.slots.length, 0);
    await save(saved, "cancel");
  });
  delete process.env.APPOINTMENT_AUTOMATION_TEST;
  delete process.env.APPOINTMENT_SIMULATION;
  await test("staging adapter holds a slot before external I/O, confirms, moves and removes a private event", async () => {
    const { pilotOrigin } = await import("../lib/services/appointments/pilot");
    const { credentialScope } = await import("../lib/services/appointments/provider-auth");
    const { runCalendar } = await import("../lib/services/appointments/jobs");
    const { seal, grantDigest } = await import("../lib/services/appointments/records");
    const original = process.env;
    const network = globalThis.fetch;
    let event: any = null;
    const calls: string[] = [];
    try {
      await policy({ ...prefs, platform: "meet" });
      const target = await file("pilot");
      process.env = {
        ...original,
        VERCEL: "1",
        VERCEL_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "staging",
        APPOINTMENT_STAGING_ORIGIN: pilotOrigin,
        APPOINTMENT_STAGING_USERS: "host",
        APPOINTMENT_STAGING_SALE_ID: "pilot",
        APPOINTMENT_STAGING_RECIPIENTS: grantDigest("v@example.invalid"),
      };
      await client.appointmentConnection.deleteMany({ where: { hostUserId: "host" } });
      await client.appointmentConnection.create({
        data: {
          hostUserId: "host",
          provider: "google",
          state: "ready",
          credentials: seal(
            credentialScope("host", "google"),
            JSON.stringify({
              access: "fake",
              refresh: "fake",
              owner: "test",
              until: Date.now() + 3600000,
              email: "host@example.invalid",
              calendars: [{ key: "primary", id: "primary", name: "Main" }],
            }),
          ),
          settings: {
            calendar: true,
            video: true,
            destination: true,
            automatic: true,
            read: ["primary"],
            busy: [],
            limit: 120,
            response: "ready",
          },
        },
      });
      globalThis.fetch = async (url, init) => {
        const u = new URL(String(url));
        assert.equal(u.origin, "https://www.googleapis.com");
        const method = init?.method;
        if (method === "GET" && u.pathname.endsWith("/events"))
          return Response.json({ items: event ? [event] : [] });
        if (method === "GET") return Response.json(event);
        if (method === "DELETE") {
          calls.push(method);
          event = null;
          return new Response(null, { status: 204 });
        }
        assert.ok(method === "POST" || method === "PATCH");
        const data = JSON.parse(String(init?.body));
        assert.equal(data.attendees, undefined);
        assert.ok(!JSON.stringify(data).includes("example.invalid"));
        calls.push(method);
        event = { ...event, ...data, hangoutLink: "https://meet.google.com/abc-defg-hij" };
        return Response.json(event);
      };
      await assert.rejects(read({ ...target, side: "purchaser", contactId: "pilot-p" }));
      const initial = await read(target);
      const invite = await save(initial, "invite");
      const a = invite.receipt.id;
      const grant = link(await token(a));
      const before = await view(grant);
      const held = await clientAction(client, grant, {
        action: "book",
        revision: before.revision,
        start: initial.slots[0].id,
        question: "Next steps?",
      });
      assert.equal(held.issue, "pending");
      assert.deepEqual(calls, []);
      await Promise.all([runCalendar(client, a), runCalendar(client, a)]);
      assert.deepEqual(calls, ["POST"]);
      const confirmed = await clientAction(client, link(held.management!), { action: "read" });
      assert.ok(confirmed.view?.slot);
      assert.equal(confirmed.view?.question, "Next steps?");
      const booked = await read(target);
      assert.equal(await joinDirect(client, host, target, booked.stamp), event.hangoutLink);
      const originalId = event.id;
      await save(booked, "move", booked.slots[1].id);
      await runCalendar(client, a);
      assert.equal(event.id, originalId);
      const moved = await read(target);
      assert.equal(moved.call.scheduled?.id, booked.slots[1].id);
      const notes = await client.outboundMessage.findMany({
        where: { transactionId: target.transactionId, isAuditNote: true },
        select: { content: true, visibleToClient: true },
      });
      const { scheduledActivity } = await import("../lib/services/appointments/activity");
      const from = new Date(initial.slots[0].id);
      const to = new Date(booked.slots[1].id);
      for (const text of [scheduledActivity(from), scheduledActivity(to, from)]) {
        assert.equal(notes.filter((n: any) => !n.visibleToClient && n.content === "Seller · " + text).length, 1);
      }
      assert.ok(!JSON.stringify(notes).includes("Next steps?") && !JSON.stringify(notes).includes(event.hangoutLink));
      await save(moved, "cancel");
      await runCalendar(client, a);
      assert.equal(event, null);
      assert.deepEqual(calls, ["POST", "PATCH", "DELETE"]);
      assert.equal(await runCalendar(client, a), undefined);
      assert.equal((await jobs(a, "cancel")).length, 1);
    } finally {
      globalThis.fetch = network;
      process.env = original;
    }
  });
}

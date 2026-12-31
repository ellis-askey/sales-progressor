// Run with node --test --test-force-exit --import tsx e2e/appointments-db.mts.
// All checks and cluster teardown belong to one awaited parent test.
import assert from "node:assert/strict";
import { test as suite } from "node:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { realpath, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { PrismaClient } from "@prisma/client";

await suite("Isolated appointments database", async (t) => {
  const test = t.test.bind(t);
  const port = await new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address && typeof address !== "string") server.close(() => resolve(address.port));
    });
  });
  const databaseDir = mkdtempSync(join(tmpdir(), "tsp-appointments-"));
  const password = randomBytes(24).toString("hex");
  const url = `postgresql://postgres:${password}@127.0.0.1:${port}/postgres`;
  process.env.DATABASE_URL = process.env.DIRECT_URL = url;
  process.env.ADMIN_TOTP_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  process.env.CHECKPOINT_DISABLE = "1";
  const pg = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password,
    port,
    persistent: false,
    postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
    onLog: () => {},
  });
  const admin = new Client({ connectionString: url });
  const client = new PrismaClient({ datasourceUrl: url });
  const migration = readFileSync("prisma/migrations/20261231112811_appointment_foundation/migration.sql", "utf8");
  const query = (sql: string) => admin.query(sql);
  const signature = async () =>
    (
      await query(`
  SELECT c.relname, c.relrowsecurity, has_table_privilege('anon',c.oid,'SELECT') AS anon_read,
    has_table_privilege('authenticated',c.oid,'INSERT') AS browser_write
  FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
  WHERE n.nspname='public' AND c.relkind='r'
    AND (c.relname LIKE 'Appointment%' OR c.relname='IntroductionSideState') ORDER BY 1`)
    ).rows;
  async function denied(sql: string, code = "23514") {
    await assert.rejects(query(sql), { code });
  }
  await pg.initialise();
  await pg.start();
  try {
    await admin.connect();
    const location = (await query("SHOW data_directory")).rows[0].data_directory;
    assert.equal(location.replaceAll("\\", "/").toLowerCase(), databaseDir.replaceAll("\\", "/").toLowerCase());
    // Reconstruct the pre-feature tables from the checked-in schema, omitting
    // only these additions. No db push, reset, migration history or shared target.
    const ddl = execFileSync(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "migrate",
        "diff",
        "--from-empty",
        "--to-schema-datamodel",
        "prisma/schema.prisma",
        "--script",
      ],
      { encoding: "utf8", maxBuffer: 8_000_000 },
    );
    const base = ddl
      .split(/;\s*(?:\r?\n|$)/)
      .filter((s) => !/"(?:Appointment[A-Za-z_]*|IntroductionSideState)[^"]*"/.test(s));
    await query(base.join(";\n"));
    await query(
      "CREATE ROLE anon; CREATE ROLE authenticated; ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO anon, authenticated",
    );
    assert.deepEqual(await signature(), []);
    await client.agency.create({ data: { id: "agency", name: "Example" } });
    await client.propertyTransaction.create({
      data: {
        id: "existing",
        agencyId: "agency",
        propertyAddress: "Example",
        introCallVendorCompletedAt: new Date(),
        introCallPurchaserNotes: "Historic",
        milestoneCompletions: {
          create: {
            milestoneDefinition: { create: { code: "VM1", name: "Existing step", side: "vendor", orderIndex: 1 } },
          },
        },
      },
    });
    const history = () =>
      client.propertyTransaction.findUniqueOrThrow({
        where: { id: "existing" },
        include: { milestoneCompletions: true },
      });
    const before = await history();
    await test("missing extension fails closed and rolls back", async () => {
      await assert.rejects(query(migration), /btree_gist required/);
      await query("ROLLBACK");
      assert.deepEqual(await signature(), []);
    });
    await query("CREATE SCHEMA extensions; CREATE EXTENSION btree_gist WITH SCHEMA extensions");
    await test("failure immediately before commit leaves no objects", async () => {
      await denied(migration.replace(/COMMIT;\s*$/, "SELECT 1/0; COMMIT;"), "22012");
      await query("ROLLBACK");
      assert.deepEqual(await signature(), []);
    });
    await query(migration);
    await test("installation preserves the sale and milestone history with zero backfill", async () => {
      assert.deepEqual(await history(), before);
      assert.deepEqual(
        await Promise.all([
          client.appointment.count(),
          client.appointmentGrant.count(),
          client.appointmentOccurrence.count(),
          client.appointmentEvent.count(),
          client.introductionSideState.count(),
        ]),
        [0, 0, 0, 0, 0],
      );
    });
    await test("new relations are private even with permissive default grants", async () => {
      const rows = await signature();
      console.table(rows);
      assert.equal(rows.length, 5);
      for (const row of rows) assert.ok(row.relrowsecurity && !row.anon_read && !row.browser_write);
      for (const role of ["anon", "authenticated"]) {
        await query("SET ROLE " + role);
        try {
          await denied('SELECT * FROM "Appointment"', "42501");
        } finally {
          await query("RESET ROLE");
        }
      }
    });
    const { submit, current, introduction } = await import("../lib/services/appointments/index.ts");
    const { retire } = await import("../lib/services/appointments/lifecycle.ts");
    const { newGrant } = await import("../lib/services/appointments/records.ts");
    const { attendance } = await import("../lib/services/appointments/slots.ts");
    const rules = {
      zone: "Europe/London",
      dailyLimit: 20,
      beforeMin: 0,
      afterMin: 10,
      durationMin: 30,
      holdMin: 5,
      linkMin: 1440,
    };
    const people = [
      ["host", "director", "agency"],
      ["other", "negotiator", "agency"],
      ["rival", "director", "agency2"],
      ["viewer", "viewer", "agency"],
      ["tsp", "sales_progressor"],
      ["admin", "admin"],
      ["ghost", "superadmin"],
      ["external", "sales_progressor", null, "business"],
      ["competitor", "sales_progressor", null, "second"],
    ] as const;
    await client.agency.create({ data: { id: "agency2", name: "Other" } });
    await client.progressionBusiness.createMany({
      data: [
        { id: "business", name: "One" },
        { id: "second", name: "Two" },
      ],
    });
    const users = people.map(([id, role, agencyId, progressionBusinessId]) => ({
      id,
      role,
      agencyId: agencyId ?? null,
      progressionBusinessId: progressionBusinessId ?? null,
      name: id,
      email: id + "@example.invalid",
    }));
    await client.user.createMany({ data: users });
    const as = (id: string) => ({ enabled: true, rules, session: { user: users.find((u) => u.id === id)! } });
    const staff = as("host");
    const settingsMigration = readFileSync("prisma/migrations/20261231123600_appointment_settings/migration.sql", "utf8");
    await test("settings install rolls back atomically, adds two private tables and leaves existing sales untouched", async () => {
      await denied(settingsMigration.replace(/COMMIT;\s*$/, "SELECT 1/0; COMMIT;"), "22012");
      await query("ROLLBACK");
      assert.equal((await signature()).length, 5);
      await query(settingsMigration);
      const rows = (await signature()).filter((row) => ["AppointmentPolicy", "AppointmentAvailability"].includes(row.relname));
      console.table(rows);
      assert.equal(rows.length, 2);
      assert.ok(rows.every((row) => row.relrowsecurity && !row.anon_read && !row.browser_write));
      assert.equal(await client.appointmentPolicy.count(), 0);
      assert.equal(await client.appointmentAvailability.count(), 0);
      assert.deepEqual(await history(), before);
      await denied(`INSERT INTO "AppointmentPolicy" (id,operator,settings,"updatedAt")
        VALUES ('unscoped','agency','{}',now())`);
    });
    const { readSettings, saveSettings, previewSettings } = await import("../lib/services/appointments/settings.ts");
    const { initialPolicy, initialSchedule } = await import("../lib/services/appointments/settings-model.ts");
    const auth = (id: string) => as(id).session as any;
    const teamRequest = {
      section: "appointments", policyVersion: 0, data: { ...initialPolicy, enabled: true, platform: "teams" },
    };
    const availabilityRequest = {
      section: "availability", policyVersion: 1, version: 0,
      data: { ...initialSchedule, week: Array(7).fill({
        start: 540, end: 1020, breaks: [{ from: 750, to: 810 }],
      }) },
    };
    process.env.APPOINTMENT_SETTINGS_ENABLED = "false";
    await test("off by default, then role-scoped settings and verified tenant membership", async () => {
      await assert.rejects(readSettings(client, auth("host"), "appointments"), { code: "disabled" });
      await assert.rejects(saveSettings(client, auth("host"), teamRequest), { code: "disabled" });
      process.env.APPOINTMENT_SETTINGS_ENABLED = "true";
      for (const id of ["viewer", "other", "ghost"]) {
        await assert.rejects(saveSettings(client, auth(id), teamRequest), { code: "denied" });
      }
      await assert.rejects(readSettings(client, auth("viewer"), "availability"), { code: "denied" });
      const forged = { user: { ...auth("host").user, agencyId: "agency2" } };
      await assert.rejects(saveSettings(client, forged, teamRequest), { code: "denied" });
      await assert.rejects(saveSettings(client, auth("host"), { ...teamRequest, agencyId: "agency2" }), { code: "invalid" });
      await assert.rejects(saveSettings(client, auth("host"), {
        ...teamRequest, data: { ...teamRequest.data, hostUserId: "rival" },
      }), { code: "denied" });
      const start = await readSettings(client, auth("host"), "appointments");
      assert.equal(start.policy.enabled, false);
      assert.equal(start.policy.trigger, "manual");
      assert.equal(start.policy.otherParty, "private");
      await saveSettings(client, auth("host"), teamRequest);
      await assert.rejects(saveSettings(client, auth("host"), teamRequest), { code: "stale" });
      assert.equal((await readSettings(client, auth("rival"), "appointments")).policy.enabled, false);
    });
    await test("a host only edits their own hours and cannot defeat locked duration or stale versions", async () => {
      const personal = auth("other");
      await assert.rejects(saveSettings(client, personal, {
        ...availabilityRequest, data: { ...availabilityRequest.data, personalDuration: 45 },
      }), { code: "denied" });
      await assert.rejects(saveSettings(client, personal, {
        ...availabilityRequest, data: { ...availabilityRequest.data, aheadDays: -1 },
      }), { code: "invalid" });
      assert.deepEqual(await saveSettings(client, personal, availabilityRequest), { version: 1, policyVersion: 1 });
      assert.equal((await readSettings(client, auth("host"), "availability")).version, 0);
      assert.equal((await readSettings(client, personal, "availability")).version, 1);
      const writes = await Promise.allSettled([1, 2].map(() =>
        saveSettings(client, personal, { ...availabilityRequest, version: 1 })));
      assert.equal(writes.filter((x) => x.status === "fulfilled").length, 1);
      assert.equal(writes.filter((x) => x.status === "rejected" && x.reason.code === "stale").length, 1);
      const preview = await previewSettings(client, personal, { ...availabilityRequest, version: 2 });
      assert.ok(preview.offers[1].slots.length);
      const blocked = await previewSettings(client, personal, { ...availabilityRequest, version: 2 }, { status: "unavailable" });
      assert.ok(blocked.offers.every((o) => o.slots.length === 0));
      await saveSettings(client, auth("host"), { ...teamRequest, policyVersion: 1, data: {
        ...teamRequest.data, durationMin: 45, allowPersonalDuration: true,
      } });
      await assert.rejects(saveSettings(client, personal, { ...availabilityRequest, version: 2 }), { code: "stale" });
    });
    await test("independent owner sets handover rules, team members edit only themselves", async () => {
      process.env.PROGRESSION_BUSINESSES_ENABLED = "true";
      await client.user.create({ data: { id: "owner", role: "sales_progressor", progressionBusinessRole: "owner",
        progressionBusinessId: "business", name: "Owner", email: "owner@example.invalid" } });
      const owner = { user: { ...auth("external").user, id: "owner", progressionBusinessRole: "owner" } };
      const member = { user: { ...auth("external").user, progressionBusinessRole: "progressor" } };
      const change = { ...teamRequest, data: { ...teamRequest.data, trigger: "handover" } };
      await assert.rejects(saveSettings(client, member, change), { code: "denied" });
      await assert.rejects(saveSettings(client, auth("rival"), change), { code: "invalid" });
      await saveSettings(client, owner, change);
      assert.equal((await readSettings(client, owner, "appointments")).policy.trigger, "handover");
      await client.user.update({ where: { id: "external" }, data: { progressionBusinessRole: "progressor" } });
      await saveSettings(client, member, availabilityRequest);
      assert.equal((await readSettings(client, member, "availability")).version, 1);
      assert.equal((await readSettings(client, auth("host"), "appointments")).policy.trigger, "manual");
      await client.user.update({ where: { id: "owner" }, data: { progressionBusinessRole: "progressor" } });
      await assert.rejects(readSettings(client, owner, "appointments"), { code: "denied" });
    });
    delete process.env.APPOINTMENT_SETTINGS_ENABLED;
    const makeSale = async (
      id: string,
      assignedUserId: string | null = null,
      progressionBusinessId: string | null = null,
    ) => {
      await client.propertyTransaction.create({
        data: {
          id,
          agencyId: "agency",
          agentUserId: "host",
          propertyAddress: id,
          assignedUserId,
          progressionBusinessId,
          serviceType: assignedUserId ? "outsourced" : "self_managed",
          progressedBy: assignedUserId ? "progressor" : "agent",
          introCallPurchaserNotes: "Previous free text",
        },
      });
      await client.buyerRound.create({ data: { id: id + "-1", transactionId: id, roundNumber: 1 } });
      await client.propertyTransaction.update({ where: { id }, data: { activeBuyerRoundId: id + "-1" } });
      await client.contact.createMany({
        data: [
          {
            id: id + "-v",
            roleType: "vendor",
            name: "Vendor",
            propertyTransactionId: id,
            email: "v@example.invalid",
          },
          {
            id: id + "-p",
            roleType: "purchaser",
            name: "Buyer",
            propertyTransactionId: id,
            email: "p@example.invalid",
            buyerRoundId: id + "-1",
          },
          {
            id: id + "-h",
            roleType: "purchaser",
            name: "Helper",
            propertyTransactionId: id,
            isPrincipal: false,
            buyerRoundId: id + "-1",
          },
        ],
      });
      return { transactionId: id, side: "vendor", buyerRoundId: null } as const;
    };
    const sale = await makeSale("one");
    const buyer = { ...sale, side: "purchaser", buyerRoundId: "one-1" } as const;
    const other = await makeSale("two");
    const independent = await makeSale("out", "external", "business");
    const tsp = await makeSale("internal", "tsp");
    await test("settings, purchaser and vendor share one slot calculation and expose only available times", async () => {
      const { saleAvailability } = await import("../lib/services/appointments/sale-availability.ts");
      const provider = { hostUserId: "host", calendar: { status: "internal" }, lengths: { teams: [15, 30, 45, 60] } } as const;
      const options = { mode: "invitation" } as const;
      await assert.rejects(saleAvailability(client, auth("host"), sale, provider, options), { code: "disabled" });
      process.env.APPOINTMENT_SETTINGS_ENABLED = "true";
      const request = { ...availabilityRequest, policyVersion: 2 };
      await saveSettings(client, auth("host"), request);
      const personal = await previewSettings(client, auth("host"), { ...request, version: 1 });
      const expected = personal.offers[1].slots.map((s) => s.id);
      assert.equal(personal.duration, 45);
      for (const target of [sale, buyer]) {
        const result = await saleAvailability(client, auth("host"), target, provider, options);
        const date = result.days.find((d) => d.day === personal.offers[1].day)!;
        assert.deepEqual(date.slots.map((s) => s.startsAt.toISOString()), expected);
        assert.deepEqual(Object.keys(date), ["day", "slots"]);
      }
      const taken = new Date(expected[1]);
      const withBusy = await saleAvailability(client, auth("host"), sale, { ...provider,
        calendar: { status: "ready", busy: [{ from: taken, to: new Date(taken.getTime() + 60000) }] },
      }, options);
      assert.ok(!withBusy.days.flatMap((d) => d.slots).some((s) => +s.startsAt === +taken));
      await assert.rejects(saleAvailability(client, auth("rival"), sale, provider, options), { code: "denied" });
      await assert.rejects(saleAvailability(client, auth("host"), sale, provider, {
        ...options, override: { durationMin: 60 },
      }), { code: "denied" });
      const holiday = personal.offers[1].day;
      await saveSettings(client, auth("host"), { ...request, version: 1, data: {
        ...request.data, personalDuration: 30, off: [{ start: holiday, end: holiday }],
      } });
      const after = await saleAvailability(client, auth("host"), sale, provider, options);
      assert.equal(after.durationMin, 30);
      assert.ok(!after.days.some((d) => d.day === holiday));
      delete process.env.APPOINTMENT_SETTINGS_ENABLED;
    });
    let next = 0;
    const command = (target: any, data: any) => ({
      ...target,
      requestId: String(++next),
      source: "sale",
      version: 0,
      ...data,
    });
    const run = (target: any, data: any, ctx = staff) => submit(client, ctx as any, command(target, data));
    const after = (receipt: any) => ({ appointmentId: receipt.id, version: receipt.version });
    const act = (target: any, receipt: any, action: string, extra = {}) =>
      run(target, { ...after(receipt), action, ...extra });
    const invite = (contactId: string) => ({ action: "invite", contactId, digest: newGrant().digest });
    const hold = (contactId: string, start: Date) => ({ action: "hold", start, contactId, platform: "manual" });
    const confirm = (target: any, row: any) =>
      act(target, row, "confirm", { slot: row.occurrenceId, link: "https://example.invalid/participant" });
    const day = new Date(Date.now() + 7 * 86400000);
    day.setUTCHours(10, 0, 0, 0);
    const at = (minutes: number) => new Date(day.getTime() + minutes * 60000);
    await test("off switch and reads produce no records", async () => {
      await assert.rejects(run(sale, { action: "skip" }, { ...staff, enabled: false }), { code: "disabled" });
      assert.equal(await current(client, staff as any, sale), null);
      assert.equal(await client.appointment.count(), 0);
    });
    await test("reject wrong agency, unauthorised colleague, ghost, demo, view-as and viewer", async () => {
      for (const id of ["rival", "other", "ghost", "viewer", "external", "admin"]) {
        await assert.rejects(run(sale, { action: "skip" }, as(id)), { code: "denied" });
      }
      for (const patch of [{ viewAsOperatorId: "ghost" }, { demoSandboxTransactionIds: ["one"] }]) {
        await assert.rejects(
          run(sale, { action: "skip" }, { ...staff, session: { user: { ...staff.session.user, ...patch } } }),
          { code: "denied" },
        );
      }
    });
    await test("outsourced files stay in the assigned operator's book", async () => {
      for (const id of ["tsp", "admin", "competitor", "host"])
        await assert.rejects(run(independent, invite("out-v"), as(id)), { code: "denied" });
      assert.equal((await run(independent, invite("out-v"), as("external"))).status, "invited");
      assert.equal((await run(tsp, invite("internal-v"), as("tsp"))).status, "invited");
      await assert.rejects(run(tsp, { action: "skip" }, as("external")), { code: "denied" });
    });
    await test("require an exact side, sale, principal and buyer round", async () => {
      for (const id of ["one-h", "one-v", "two-p"])
        await assert.rejects(run(buyer, invite(id)), { code: "recipient" });
      await assert.rejects(run({ ...buyer, buyerRoundId: "two-1" }, invite("two-p")), { code: "stale" });
      await assert.rejects(run({ ...buyer, buyerRoundId: null }, invite("one-p")), { code: "invalid" });
    });
    await test("skip and restore phone introduction separately with stale-write protection", async () => {
      await run(sale, { action: "intro_skipped" });
      assert.ok((await introduction(client, staff as any, sale)).skippedAt);
      assert.equal((await introduction(client, staff as any, buyer)).skippedAt, null);
      await assert.rejects(run(sale, { action: "intro_restored" }), { code: "stale" });
      await run(sale, { action: "intro_restored", version: 1 });
      assert.equal(await current(client, staff as any, sale), null);
    });
    await test("parallel invitations, idempotent replay, scoped digest, reissue and delivery retry", async () => {
      const request = command(buyer, invite("one-p"));
      const [one, two] = await Promise.all([
        submit(client, staff as any, request),
        submit(client, staff as any, request),
      ]);
      assert.equal(one.id, two.id);
      assert.notEqual(one.replay, two.replay);
      await assert.rejects(submit(client, staff as any, { ...request, digest: newGrant().digest }), {
        code: "stale",
      });
      await assert.rejects(run(buyer, invite("one-p")), { code: "busy" });
      const reissued = await act(buyer, one, "reissue", { digest: newGrant().digest });
      const grants = await client.appointmentGrant.findMany({
        where: { appointmentId: one.id },
        orderBy: { generation: "asc" },
      });
      assert.equal(grants.length, 2);
      assert.ok(grants[0].revokedAt);
      assert.equal(grants[1].firstSentAt, null);
      await assert.rejects(act(buyer, reissued, "delivery", { grantId: grants[0].id, accepted: true }), {
        code: "stale",
      });
      const failed = await act(buyer, reissued, "delivery", { grantId: grants[1].id, accepted: false });
      await act(buyer, failed, "delivery", { grantId: grants[1].id, accepted: true });
      assert.ok((await client.appointmentGrant.findUniqueOrThrow({ where: { id: grants[1].id } })).firstSentAt);
    });
    await test("direct booking has no invented invitation, notes or attendance", async () => {
      const held = await run(sale, hold("one-v", at(0)));
      assert.equal((await current(client, staff as any, sale))?.scheduled, null);
      const booked = await confirm(sale, held);
      await assert.rejects(confirm(sale, held), { code: "stale" });
      const row = await client.appointment.findUniqueOrThrow({
        where: { id: booked.id },
        include: { grants: true, occurrences: true },
      });
      assert.equal(row.grants.length, 0);
      assert.equal(row.questionCiphertext, null);
      assert.ok(row.occurrences[0].confirmedAt);
      assert.equal(row.occurrences[0].attendedOn, null);
      assert.ok(!row.occurrences[0].joinLinkCiphertext?.toString().includes("participant"));
      assert.equal((await introduction(client, staff as any, sale)).completedAt, null);
      assert.equal((await current(client, staff as any, buyer))?.status, "invited");
      await assert.rejects(act(sale, booked, "outcome", { day: null }), { code: "invalid" });
    });
    await test("buffered overlap rejected, adjacent interval allowed and cancellation releases it", async () => {
      await assert.rejects(run(other, hold("two-v", at(39))), { code: "busy" });
      const candidate = await run(other, hold("two-v", at(40)));
      const booked = await confirm(other, candidate);
      await act(other, booked, "cancel");
      assert.equal(await current(client, staff as any, other), null);
    });
    await test("pending, unknown and failed moves retain the old booking, success swaps once", async () => {
      const old = await current(client, staff as any, sale);
      const pending = await run(sale, { ...after(old), ...hold("one-v", at(10)) });
      assert.equal(+(await current(client, staff as any, sale))!.scheduled!.startsAt, +at(0));
      const review = await act(sale, pending, "unknown", { slot: pending.occurrenceId });
      await assert.rejects(act(sale, review, "expire_hold", { slot: pending.occurrenceId }), { code: "review" });
      const failed = await act(sale, review, "fail_hold", { slot: pending.occurrenceId });
      assert.equal(+(await current(client, staff as any, sale))!.scheduled!.startsAt, +at(0));
      const retry = await run(sale, { ...after(failed), ...hold("one-v", at(10)) });
      await confirm(sale, retry);
      assert.equal(+(await current(client, staff as any, sale))!.scheduled!.startsAt, +at(10));
      assert.equal(
        await client.appointmentOccurrence.count({ where: { appointmentId: failed.id, state: "superseded" } }),
        1,
      );
    });
    await test("two connections for different sales, one winner per slot and daily cap", async () => {
      const left = await makeSale("left"),
        right = await makeSale("right");
      for (const [index, limit] of [20, 3].entries()) {
        const ctx = { ...staff, rules: { ...rules, dailyLimit: limit } };
        const a = at(90 + index * 60),
          b = index ? at(210) : a;
        const both = await Promise.allSettled([
          run(left, hold(left.transactionId + "-v", a), ctx),
          run(right, hold(right.transactionId + "-v", b), ctx),
        ]);
        assert.equal(both.filter((x) => x.status === "fulfilled").length, 1);
        const loss = both.find((x) => x.status === "rejected")!;
        assert.equal(loss.reason.code, index ? "limit" : "busy");
        const winner = both.find((x) => x.status === "fulfilled")!.value;
        // Continue the cap race on a fresh file even if the first side won.
        if (!index) {
          const winnerTarget = both[0].status === "fulfilled" ? left : right;
          const booked = await confirm(winnerTarget, winner);
          assert.equal(booked.status, "booked");
          const extra = await makeSale(winnerTarget.transactionId + "-next");
          if (winnerTarget === left) Object.assign(left, extra);
          else Object.assign(right, extra);
        }
      }
    });
    await test("GiST rejects bypassing the app's buffered check, immutable event and immutable recipient", async () => {
      const file = await makeSale("guard");
      const reserved = await run(file, hold("guard-v", at(360)));
      const raw = await client.appointmentOccurrence.findUniqueOrThrow({ where: { id: reserved.occurrenceId! } });
      await assert.rejects(
        admin.query(
          `
      INSERT INTO "AppointmentOccurrence" (id,"appointmentId",sequence,"hostUserId",state,platform,zone,
        "startsAt","endsAt","bufferBeforeMin","bufferAfterMin","blockedFrom","blockedUntil","holdExpiresAt","updatedAt")
        SELECT 'bad-overlap',"appointmentId",sequence+1,"hostUserId",'held',platform,zone,
          $1::timestamptz,$1::timestamptz+interval '30 minutes',0,0,$1::timestamptz,
          $1::timestamptz+interval '30 minutes',"holdExpiresAt",now()
        FROM "AppointmentOccurrence" WHERE state='confirmed' AND "startsAt"=$2`,
          [raw.startsAt, at(10)],
        ),
        { code: "23P01" },
      );
      await denied(`UPDATE "AppointmentEvent" SET "reasonCode"='tampered' WHERE "appointmentId"='${reserved.id}'`);
      await denied(`UPDATE "Appointment" SET "contactId"='two-v' WHERE id='${reserved.id}'`);
      await denied(`DELETE FROM "Contact" WHERE id='guard-v'`);
      await act(file, reserved, "fail_hold", { slot: reserved.occurrenceId });
      await client.contact.delete({ where: { id: "guard-v" } });
      assert.equal((await client.appointment.findUniqueOrThrow({ where: { id: reserved.id } })).contactId, null);
    });
    await test("direct booking from an existing invitation removes its booking authority", async () => {
      const file = await makeSale("invited-direct");
      const invited = await run(file, invite("invited-direct-v"));
      const held = await run(file, { ...after(invited), ...hold("invited-direct-v", at(400)) });
      const result = await confirm(file, held);
      const token = await client.appointmentGrant.findFirstOrThrow({ where: { appointmentId: result.id } });
      assert.ok(token.consumedAt);
      await denied(`UPDATE "AppointmentGrant" SET "consumedAt"=NULL WHERE id='${token.id}'`);
      await assert.rejects(act(file, result, "reissue", { digest: newGrant().digest }), { code: "invalid" });
    });
    await test("relist abort restores old grant, committed relist isolates notes and denies delayed autosave", async () => {
      const swap = async (db: any) => {
        await retire(db, staff as any, buyer, "relist");
        await db.buyerRound.update({ where: { id: "one-1" }, data: { status: "superseded" } });
        await db.buyerRound.create({ data: { id: "one-2", transactionId: "one", roundNumber: 2 } });
        await db.propertyTransaction.update({
          where: { id: "one" },
          data: { activeBuyerRoundId: "one-2", introCallPurchaserCompletedAt: null },
        });
        await db.contact.create({
          data: {
            id: "one-new",
            name: "New",
            propertyTransactionId: "one",
            roleType: "purchaser",
            buyerRoundId: "one-2",
          },
        });
      };
      const prior = await current(client, staff as any, buyer);
      await assert.rejects(
        client.$transaction(async (db) => {
          await swap(db);
          throw Error("rollback");
        }),
        /rollback/,
      );
      assert.equal(
        await client.appointmentGrant.count({ where: { appointmentId: prior!.id, revokedAt: null } }),
        1,
      );
      await client.$transaction(swap);
      assert.equal(
        await client.appointmentGrant.count({ where: { appointmentId: prior!.id, revokedAt: null } }),
        0,
      );
      assert.equal((await current(client, staff as any, sale))!.status, "booked");
      await assert.rejects(run(buyer, { action: "round_notes_updated", text: "late" }), { code: "stale" });
      const replacement = { ...buyer, buyerRoundId: "one-2" };
      assert.equal((await introduction(client, staff as any, replacement)).replacementNotes?.text, "");
      await assert.rejects(run(replacement, invite("one-p")), { code: "recipient" });
      const saved = await run(replacement, { action: "round_notes_updated", text: "new private text" });
      assert.equal(
        (await introduction(client, staff as any, replacement)).replacementNotes?.text,
        "new private text",
      );
      const stored = await client.introductionSideState.findUniqueOrThrow({ where: { id: saved.id } });
      assert.ok(!stored.roundNotesCiphertext?.toString().includes("new private text"));
      await run(replacement, { action: "round_notes_updated", text: "", version: 1 });
      assert.equal((await introduction(client, staff as any, replacement)).replacementNotes?.text, "");
      assert.equal(
        (await client.propertyTransaction.findUniqueOrThrow({ where: { id: "one" } })).introCallPurchaserNotes,
        "Previous free text",
      );
    });
    await test("skipping video suppresses duplicate offers until explicit restore", async () => {
      const file = await makeSale("skip");
      const skip = await run(file, { action: "skip" });
      await assert.rejects(run(file, invite("skip-v")), { code: "busy" });
      await act(file, skip, "restore");
      assert.equal((await run(file, invite("skip-v"))).status, "invited");
      assert.equal((await introduction(client, staff as any, file)).skippedAt, null);
    });
    await test("past times require explicit attendance, correction keeps the first outcome", async () => {
      const file = await makeSale("past");
      await client.$transaction(async (db) => {
        const data = {
          id: "past-call",
          transactionId: "past",
          contactId: "past-v",
          side: "vendor",
          kind: "follow_up_video",
          operator: "agency",
          operatorAgencyId: "agency",
          hostUserId: "host",
          status: "booked",
        } as const;
        await db.appointment.create({ data });
        const start = at(-14 * 1440),
          end = new Date(+start + 1800000);
        await db.appointmentOccurrence.create({
          data: {
            id: "past-slot",
            appointmentId: "past-call",
            sequence: 1,
            hostUserId: "host",
            state: "confirmed",
            zone: rules.zone,
            startsAt: start,
            endsAt: end,
            bufferBeforeMin: 0,
            bufferAfterMin: 0,
            blockedFrom: start,
            blockedUntil: end,
            platform: "manual",
            createdAt: new Date(+start - 900000),
            confirmedAt: new Date(+start - 800000),
            holdExpiresAt: start,
          },
        });
        await db.appointmentEvent.create({
          data: {
            appointmentId: data.id,
            occurrenceId: "past-slot",
            revision: 1,
            actor: "system",
            action: "booked",
            source: "worker",
            statusAfter: "booked",
            requestDigest: randomBytes(32),
            requestKey: "past-event",
          },
        });
      });
      const due = await current(client, staff as any, file);
      assert.ok(due?.outcomeRequired);
      assert.equal(due.status, "booked");
      const missed = await act(file, due, "outcome", { day: null });
      assert.equal(missed.status, "no_show");
      const date = at(-14 * 1440)
        .toISOString()
        .slice(0, 10);
      const corrected = await act(file, missed, "outcome", { day: date });
      assert.equal(corrected.status, "completed");
      const call = await client.appointmentOccurrence.findUniqueOrThrow({ where: { id: "past-slot" } });
      assert.equal(call.attendedOn?.toISOString().slice(0, 10), date);
      assert.equal(call.actualStartAt, null);
      const events = await client.appointmentEvent.findMany({
        where: { appointmentId: "past-call" },
        orderBy: { revision: "asc" },
      });
      assert.deepEqual(
        events.map((x) => x.action),
        ["booked", "no_show", "outcome_corrected"],
      );
    });
    await test("summer time and repeated autumn times keep distinct instants and the local date", () => {
      const end = new Date("2026-11-05T18:00Z");
      for (const [date, stamp] of [
        ["2026-06-02", "2026-06-01T23:30Z"],
        ["2026-10-25", "2026-10-25T00:30Z"],
        ["2026-10-25", "2026-10-25T01:30Z"],
      ]) {
        const instant = new Date(stamp);
        assert.equal(+attendance(date, instant, rules.zone, end).actualStartAt!, +instant);
      }
      assert.throws(() => attendance("2026-02-30", undefined, rules.zone, end));
    });
    await test("stale session roles and deactivated hosts cannot change a sale", async () => {
      const file = await makeSale("inactive");
      await client.user.update({ where: { id: "host" }, data: { deactivatedAt: new Date() } });
      try {
        await assert.rejects(run(file, { action: "skip" }), { code: "denied" });
      } finally {
        await client.user.update({ where: { id: "host" }, data: { deactivatedAt: null } });
      }
      await assert.rejects(
        run(
          file,
          { action: "skip" },
          { ...staff, session: { user: { ...staff.session.user, role: "negotiator" } } },
        ),
        { code: "denied" },
      );
      await client.propertyTransaction.update({ where: { id: file.transactionId }, data: { status: "on_hold" } });
      await assert.rejects(run(file, invite("inactive-v")), { code: "denied" });
    });
    await test("a lapsed reservation can expire without losing an invitation or manufacturing attendance", async () => {
      const file = await makeSale("timeout");
      await client.$transaction(async (db) => {
        const time = at(510);
        await db.appointment.create({
          data: {
            id: "timed-out",
            transactionId: "timeout",
            contactId: "timeout-v",
            side: "vendor",
            kind: "follow_up_video",
            operator: "agency",
            operatorAgencyId: "agency",
            hostUserId: "host",
            status: "reserving",
          },
        });
        await db.appointmentGrant.create({
          data: {
            id: "unused",
            appointmentId: "timed-out",
            purpose: "book",
            generation: 1,
            tokenDigest: randomBytes(32),
            expiresAt: time,
          },
        });
        await db.appointmentOccurrence.create({
          data: {
            id: "expired-slot",
            appointmentId: "timed-out",
            sequence: 1,
            hostUserId: "host",
            state: "held",
            zone: rules.zone,
            platform: "manual",
            startsAt: time,
            endsAt: at(540),
            bufferBeforeMin: 0,
            bufferAfterMin: 0,
            blockedFrom: time,
            blockedUntil: at(540),
            createdAt: new Date(Date.now() - 120000),
            holdExpiresAt: new Date(Date.now() - 60000),
          },
        });
        await db.appointmentEvent.create({
          data: {
            appointmentId: "timed-out",
            revision: 1,
            actor: "system",
            source: "worker",
            statusAfter: "reserving",
            action: "hold_placed",
            requestKey: "expiry-fixture",
            requestDigest: randomBytes(32),
          },
        });
      });
      const due = await current(client, staff as any, file);
      await assert.rejects(act(file, due, "confirm", { slot: "expired-slot", link: "https://example.invalid/" }), {
        code: "expired",
      });
      const reverted = await act(file, due, "expire_hold", { slot: "expired-slot" });
      assert.equal(reverted.status, "invited");
      assert.equal((await client.appointmentGrant.findUniqueOrThrow({ where: { id: "unused" } })).revokedAt, null);
      await act(file, reverted, "withdraw");
      assert.ok((await client.appointmentGrant.findUniqueOrThrow({ where: { id: "unused" } })).revokedAt);
    });
    await test("sale closure cancels the reservation and releases host capacity", async () => {
      const file = await makeSale("closing");
      const held = await run(file, hold("closing-v", at(600)));
      await confirm(file, held);
      await client.$transaction(async (db) => {
        await retire(db, staff as any, file, "closed");
        await db.propertyTransaction.update({ where: { id: file.transactionId }, data: { status: "completed" } });
      });
      assert.equal(
        (await client.appointmentOccurrence.findUniqueOrThrow({ where: { id: held.occurrenceId! } })).state,
        "cancelled",
      );
      await assert.rejects(run(file, invite("closing-v")), { code: "denied" });
      const next = await makeSale("subsequent");
      const second = await run(next, hold("subsequent-v", at(600)));
      assert.equal(second.status, "reserving");
    });
    await test("independent host reassignment cannot silently transfer booking rights", async () => {
      const file = await makeSale("transfer", "external", "business");
      const operator = as("external");
      const offer = await run(file, invite("transfer-v"), operator);
      await client.$transaction(async (db) => {
        await retire(db, operator as any, file, "transfer");
        await db.propertyTransaction.update({
          where: { id: file.transactionId },
          data: { assignedUserId: "competitor", progressionBusinessId: "second" },
        });
      });
      const original = await client.appointment.findUniqueOrThrow({
        where: { id: offer.id },
        include: { grants: true },
      });
      assert.ok(original.grants[0].revokedAt);
      assert.equal(original.operatorBusinessId, "business");
      await assert.rejects(run(file, invite("transfer-v"), operator), { code: "denied" });
      assert.equal(await current(client, as("competitor") as any, file), null);
    });
    await test("operations install is atomic, private and empty", async () => {
      const sql = readFileSync("prisma/migrations/20261231133000_appointment_operations/migration.sql", "utf8");
      await denied(sql.replace(/COMMIT;\s*$/, "SELECT 1/0; COMMIT;"), "22012");
      await query("ROLLBACK");
      assert.equal((await signature()).length, 7);
      await query(sql);
      const rows = (await signature()).filter(row => ["AppointmentConnection","AppointmentSync","AppointmentJob"].includes(row.relname));
      console.table(rows);
      assert.equal(rows.length, 3);
      assert.ok(rows.every(row => row.relrowsecurity && !row.anon_read && !row.browser_write));
      assert.equal(await client.appointmentConnection.count() + await client.appointmentSync.count() + await client.appointmentJob.count(), 0);
      assert.deepEqual(await history(), before);
    });
    const { readDirect, joinDirect, contactCalls, directDiary, directEnabled } = await import("../lib/services/appointments/direct.ts");
    const { changeDirect } = await import("../lib/services/appointments/direct-change.ts");
    const active = staff.session as any;
    const own = { ...await makeSale("direct"), contactId:"direct-v" };
    const second = { ...await makeSale("second-call"), contactId:"second-call-v" };
    const firstLink = "https://zoom.us/j/00000000000";
    const req = (view:any, change:any) => ({requestId:crypto.randomUUID(), target:view.target,stamp:view.stamp,change});
    const commit = (input:any) => changeDirect(client,active,"sale",input);
    const view = (target:any=own) => readDirect(client,active,target);
    const book = (v:any, start=v.slots[0].id) => req(v,{action:"book",start,link:firstLink});
    const team = {...initialPolicy,enabled:true};
    const weekly={...initialSchedule,week:Array(7).fill({start:0,end:1440,breaks:[]}),noticeHours:0,dailyLimit:20,aheadDays:7};
    await test("direct test gate requires settings and a local database",async()=>{
      assert.equal(directEnabled(),false);
      await assert.rejects(view(),{code:"disabled"});
      process.env.APPOINTMENT_SETTINGS_ENABLED="true";
      process.env.APPOINTMENT_DIRECT_TEST="true";
      process.env.DATABASE_URL="postgresql://remote.invalid/postgres";
      assert.equal(directEnabled(),false);
      process.env.DATABASE_URL=url;
      await client.appointmentPolicy.update({where:{agencyId:"agency"},data:{settings:team,version:{increment:1}}});
      await client.appointmentAvailability.update({where:{hostUserId:"host"},data:{schedule:weekly,version:{increment:1}}});
      assert.equal((await contactCalls(client,active,"direct")).length,2);
      assert.equal((await contactCalls(client,as("rival").session as any,"direct")).length,0);
      await assert.rejects(view({...own,contactId:"direct-h"}),{code:"recipient"});
      await assert.rejects(view({...own,side:"purchaser",buyerRoundId:"other"}),{code:"stale"});
    });
    await test("abandon, forged time or host, stale settings and non-participant links cannot book",async()=>{
      const v=await view();
      assert.equal(v.call.status,"Not invited");
      const request=book(v);
      await assert.rejects(commit({...request,stamp:{...v.stamp,hostUserId:"other"}}),{code:"stale"});
      await assert.rejects(commit(book(v,new Date(Date.parse(v.slots[0].id)+123).toISOString())),{code:"busy"});
      await assert.rejects(commit(req(v,{...request.change,link:"https://zoom.us.bad.invalid/j/00000000000"})),{code:"invalid"});
      await assert.rejects(commit({...request,context:staff}),{code:"invalid"});
      await client.appointmentAvailability.update({where:{hostUserId:"host"},data:{version:{increment:1}}});
      await assert.rejects(commit(request),{code:"stale"});
      assert.equal(await client.appointment.count({where:{transactionId:"direct"}}),0);
    });
    await test("introduction can book, retry and see history without completing or inviting",async()=>{
      const v=await view();
      const request=book(v,v.slots[2].id);
      const result=await changeDirect(client,active,"introduction",request);
      assert.equal(result.receipt.status,"booked");
      assert.equal(result.captured?.to,"v@example.invalid");
      assert.ok(result.captured?.body.includes(firstLink));
      const retry=await changeDirect(client,active,"introduction",request);
      assert.equal(retry.receipt.replay,true);
      assert.equal(retry.captured,null);
      await assert.rejects(changeDirect(client,active,"introduction",{...request,change:{...request.change,start:v.slots[6].id}}),{code:"stale"});
      const next=await view();
      assert.equal(next.call.scheduled?.id,request.change.start);
      assert.ok(!JSON.stringify(next).includes(firstLink));
      assert.equal(await joinDirect(client,active,own,next.stamp),firstLink);
      await assert.rejects(joinDirect(client,as("rival").session as any,own,next.stamp),{code:"denied"});
      const sale=await client.propertyTransaction.findUniqueOrThrow({where:{id:"direct"}});
      assert.equal(sale.introCallVendorCompletedAt,null);
      assert.equal(sale.introCallPurchaserNotes,"Previous free text");
      const log=await client.outboundMessage.findMany({where:{transactionId:"direct"}});
      assert.equal(log.length,1);
      assert.ok(log[0].isAuditNote && !log[0].visibleToClient && !log[0].content.includes(firstLink));
      assert.equal(await client.appointmentGrant.count({where:{appointmentId:result.receipt.id}}),0);
    });
    await test("move failure keeps original, successful overlapping move swaps once, cancellation revokes access",async()=>{
      const v=await view();
      const move=(start:string)=>commit(req(v,{action:"move",start,link:"https://zoom.us/j/11111111111"}));
      await assert.rejects(move(v.call.scheduled!.id),{code:"busy"});
      assert.equal(await joinDirect(client,active,own,v.stamp),firstLink);
      const replacement=v.slots.find(s=>Math.abs(Date.parse(s.id)-Date.parse(v.call.scheduled!.id))===900000)!;
      const result=await move(replacement.id);
      assert.match(result.captured!.subject,/moved/);
      await assert.rejects(move(replacement.id),{code:"stale"});
      const moved=await view();
      assert.equal(moved.call.scheduled?.id,replacement.id);
      assert.equal((await client.appointmentOccurrence.count({where:{appointmentId:result.receipt.id,state:"confirmed"}})),1);
      assert.equal((await commit(req(moved,{action:"cancel"}))).receipt.status,"cancelled");
      await assert.rejects(joinDirect(client,active,own,moved.stamp),{code:"stale"});
      assert.ok((await view()).slots.some(s=>s.id===replacement.id));
    });
    await test("two authorised staff contest a single host slot across different sales",async()=>{
      await client.user.create({data:{id:"second-director",role:"director",agencyId:"agency",email:"second@example.invalid",name:"Second"}});
      const officer={user:{...active.user,id:"second-director"}};
      const a=await view(),b=await view(second);
      const instant=a.slots[6].id;
      const race=await Promise.allSettled([commit(book(a,instant)),changeDirect(client,officer,"sale",book(b,instant))]);
      assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
      assert.equal((race.find(r=>r.status==="rejected") as PromiseRejectedResult).reason.code,"busy");
      const winner=race[0].status==="fulfilled"?own:second;
      await commit(req(await view(winner),{action:"cancel"}));
    });
    await test("skip and restore, explicit no-show, rebook and correct an outcome with one follow-up",async()=>{
      const v=await view();
      await commit(req(v,{action:"skip"}));
      const skip=await view();
      assert.equal(skip.call.status,"Not required");
      await commit(req(skip,{action:"restore"}));
      // Occurrences are immutable. Seed elapsed records rather than rewriting a future time.
      const pastCall=(hours:number)=>client.$transaction(async db=>{
        const end=new Date(Date.now()-hours*3600000),start=new Date(+end-1800000);
        const row=await db.appointment.create({data:{...own,kind:"follow_up_video",operator:"agency",
          operatorAgencyId:"agency",hostUserId:"host",status:"booked"}});
        const slot=await db.appointmentOccurrence.create({data:{appointmentId:row.id,sequence:1,hostUserId:"host",
          state:"confirmed",platform:"zoom",zone:weekly.zone,startsAt:start,endsAt:end,bufferBeforeMin:0,
          bufferAfterMin:0,blockedFrom:start,blockedUntil:end,confirmedAt:new Date(+start-30000),
          createdAt:new Date(+start-60000),holdExpiresAt:start}});
        await db.appointmentEvent.create({data:{appointmentId:row.id,occurrenceId:slot.id,revision:1,
          actor:"system",action:"booked",source:"worker",statusAfter:"booked",
          requestDigest:randomBytes(32),requestKey:crypto.randomUUID()}});
        return row;
      });
      const booked=await pastCall(1);
      const due=await view();
      assert.equal(due.call.status,"Outcome required");
      const elapsed = new Date(due.call.scheduled!.id);
      const londonDay = (date:Date)=>date.toLocaleDateString("en-CA",{timeZone:"Europe/London"});
      assert.equal((await directDiary(client,active)).some(d=>d.target.contactId===own.contactId),londonDay(elapsed)===londonDay(new Date()));
      await commit(req(due,{action:"missed"}));
      const missed=await view();
      assert.equal(missed.call.status,"No-show");
      const again=await commit(book(missed,missed.slots[6].id));
      assert.notEqual(again.receipt.id,booked.id);
      await commit(req(await view(),{action:"cancel"}));
      await pastCall(8);
      const secondDue=await view();
      const outcome=req(secondDue,{action:"complete",occurred:secondDue.today,task:"Check dates",notes:"Survey timing"});
      await changeDirect(client,active,"hub",outcome);
      await changeDirect(client,active,"hub",outcome);
      assert.equal(await client.manualTask.count({where:{transactionId:"direct"}}),1);
      const completed=await view();
      assert.equal(completed.call.notes,"Survey timing");
      await commit(req(completed,{action:"complete",occurred:completed.today,notes:"Updated"}));
      assert.equal((await view()).call.notes,"Updated");
      assert.equal((await client.appointment.findUniqueOrThrow({where:{id:booked.id}})).status,"no_show");
    });
    await test("assigned independent host can book a purchaser, other operators and former buyers cannot open it",async()=>{
      const sale=await makeSale("independent-direct","external","business");
      const target={...sale,side:"purchaser",contactId:"independent-direct-p",buyerRoundId:"independent-direct-1"};
      await client.appointmentPolicy.update({where:{businessId:"business"},data:{settings:team,version:{increment:1}}});
      await client.appointmentAvailability.update({where:{hostUserId:"external"},data:{schedule:weekly,version:{increment:1}}});
      const operator=auth("external");
      const v=await readDirect(client,operator,target);
      const request=req(v,{action:"book",start:v.slots[4].id,link:"https://meet.google.com/abc-defg-hij"});
      const saved=await changeDirect(client,operator,"introduction",request);
      assert.equal(saved.captured?.to,"p@example.invalid");
      const live=await readDirect(client,operator,target);
      assert.equal(live.call.medium,"Google Meet");
      assert.equal((await readDirect(client,operator,{...sale,contactId:"independent-direct-v"})).call.status,"Not invited");
      for(const id of ["host","competitor","tsp","viewer","admin"]) {
        await assert.rejects(joinDirect(client,auth(id),target,live.stamp),{code:"denied"});
      }
      await client.$transaction(async db=>{
        await retire(db,as("external") as any,target as any,"relist");
        await db.propertyTransaction.update({where:{id:sale.transactionId},data:{activeBuyerRoundId:null}});
      });
      await assert.rejects(joinDirect(client,operator,target,live.stamp),{code:"stale"});
      await assert.rejects(changeDirect(client,operator,"introduction",request),{code:"stale"});
    });
    await test("policy change blocks stale booking, switching hosts cannot silently redirect the call",async()=>{
      const v=await view(second);
      const set=async(hostUserId:string|null)=>client.appointmentPolicy.update({where:{agencyId:"agency"},
        data:{settings:{...team,hostUserId},version:{increment:1}}});
      await set("other");
      await assert.rejects(view(second),{code:"disabled"});
      await set(null);
      await assert.rejects(commit(book(v)),{code:"stale"});
      assert.equal((await view(second)).stamp.hostUserId,"host");
    });
    if(process.env.APPOINTMENT_BROWSER==="true")await test("intro note draft, abandon, book, move on mobile and cancel through the reviewed drawers",async()=>{
      const {exerciseDrawers}=await import("./appointment-drawer.mts");
      await exerciseDrawers(client,active,{...await makeSale("browser"),contactId:"browser-v"});
    });
    const { exerciseBooking }=await import("./appointment-operations.mts");
    await exerciseBooking({test,client,makeSale,auth,team,req});
    delete process.env.APPOINTMENT_DIRECT_TEST;
    delete process.env.APPOINTMENT_SETTINGS_ENABLED;
    await test("sale offboarding cascades only its own records and leaves previous sales untouched", async () => {
      await client.propertyTransaction.delete({ where: { id: "one" } });
      assert.equal(await client.appointment.count({ where: { transactionId: "one" } }), 0);
      assert.equal(await client.introductionSideState.count({ where: { transactionId: "one" } }), 0);
      assert.deepEqual(await history(), before);
    });
  } finally {
    // The agency sender's existing mailbox lookup uses the app client too.
    const {prisma}=await import("../lib/prisma.ts");
    await prisma.$disconnect();
    await client.$disconnect();
    await admin.end();
    try {
      await pg.stop();
    } catch (error) {
      // On Windows embedded-postgres can attempt cleanup before the last
      // child releases its directory handle. Retry only this run's directory.
      const failure = error as NodeJS.ErrnoException;
      if (process.platform !== "win32" || failure.code !== "EBUSY" ||
          failure.syscall !== "rmdir" || failure.path !== databaseDir) throw error;
      const root = await realpath(tmpdir());
      const folder = await realpath(databaseDir);
      if (dirname(folder) !== root || basename(folder) !== basename(databaseDir) ||
          !/^tsp-appointments-[a-zA-Z0-9]{6}$/.test(basename(folder))) throw error;
      await rm(folder, { recursive: true, maxRetries: 10, retryDelay: 150 });
    }
  }
});

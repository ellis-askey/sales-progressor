// Investigate W051 and timestamp ordering in an isolated database. No live connection.
// node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/mcp-timing-verify.ts
import assert from "node:assert/strict";
import { mock } from "node:test";

async function run() {
  process.env.MCP_DELIVERY_MODE = "intercept";
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const pg = await startCanonicalPg();
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;
  process.env.MCP_DATABASE_URL = pg.mcpUrl;
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { prisma } = await import("@/lib/prisma");
  const db = new McpPrisma(pg.mcpUrl);
  try {
    const { FIC } = await import("@/lib/mcp/db/seed-canonical");
    const { canonicalTasks } = await import("@/lib/mcp/repo/canonical-detail");
    const { registerCanonicalChaseTools } = await import("@/lib/mcp/repo/canonical-chase");
    const scope = { kind: "agency" as const, agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
    type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }>;
    const handlers = new Map<string, Handler>();
    registerCanonicalChaseTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => handlers.set(n, h) } as never,
      scope, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, db,
    );
    const change = handlers.get("manage_chase")!;
    const { snoozeChoice } = await import("@/lib/services/mcp-reminders");
    const { isWorkingDay } = await import("@/lib/emails/working-hours");
    const from = new Date("2026-07-01T11:00:00Z");
    assert.equal(snoozeChoice(7, undefined, undefined, from).untilISO, "2026-07-10");
    assert.throws(() => snoozeChoice(undefined, "2026-07-01", undefined, from));
    let working = 0;
    const cursor = new Date(from);
    while (working < 365) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      if (isWorkingDay(cursor)) working++;
    }
    assert.equal(snoozeChoice(365, undefined, undefined, from).untilISO, cursor.toISOString().slice(0, 10));
    const task = await prisma.chaseTask.findFirstOrThrow({ where: { transactionId: FIC.saleA1 } });
    const logId = task.reminderLogId;
    assert(logId);
    const read = async () => {
      const view = await canonicalTasks(db, scope, FIC.saleA1);
      const reminder = view?.tasks.find(t => t.kind === "reminder" && t.logId === logId);
      assert(reminder && reminder.kind === "reminder");
      const log = await prisma.reminderLog.findUniqueOrThrow({ where: { id: logId } });
      assert.equal(reminder.nextDueAt, log.nextDueDate.toISOString());
      const badge = await prisma.reminderLog.count({ where: { transactionId: FIC.saleA1, chaseTasks: { some: { status: "pending" } } } });
      assert.equal(view!.pendingReminderCount, badge);
      return { due: reminder.dueNow, awaiting: view!.awaitingChaseRegeneration.some(r => r.logId === logId) };
    };
    await read();
    const snooze = await change({ action: "snooze", taskId: task.id, days: 5, reason: "Synthetic hold" });
    await read();
    assert.match(snooze.content[0].text, /Snoozed/);
    const checkAt = async (now: number, wakeAt: number) => {
      mock.timers.enable({ apis: ["Date"], now });
      try {
        const args = { action: "wake", logId, idempotencyKey: "timing-" + now };
        const response = await change(args);
        const log = await prisma.reminderLog.findUniqueOrThrow({ where: { id: logId } });
        assert.equal(log.snoozedUntil, null);
        assert.equal(log.nextDueDate.getTime(), wakeAt);
        const visible = await read();
        console.log(JSON.stringify({ checked: new Date().toISOString(), nextDue: log.nextDueDate.toISOString(),
          reply: response.content[0].text, ...visible }));
        assert.deepEqual(visible, { due: now >= wakeAt, awaiting: now >= wakeAt });
        const reply = response.content[0].text;
        assert.match(reply, /6 am UK time/);
        assert.match(reply, wakeAt === Date.parse("2026-12-30T06:00:00Z") ? /30 December 2026/ : /1 July 2026/);
        assert.match(reply, visible.due ? /due now/i : /will be due/i);
        assert.match(reply, /nothing was sent/i);
        const detail = JSON.parse(response.content[1].text);
        assert.equal(detail.nextDueDate, new Date(wakeAt).toISOString());
        assert.equal(detail.dueNow, visible.due);
        const again = await change(args);
        assert.equal(JSON.parse(again.content[1].text).duplicate, true);
        assert.doesNotMatch(again.content[0].text, /due now|will be due/i);
        if (now < wakeAt) {
          mock.timers.setTime(wakeAt);
          assert.deepEqual(await read(), { due: true, awaiting: true });
        }
      } finally {
        mock.timers.reset();
      }
    };
    // Exercise the actual writer and reader. The winter/summer fixtures use
    // independent UTC instants so the application cannot define its own test.
    for (const at of [Date.parse("2026-12-30T06:00:00Z"), Date.parse("2026-07-01T05:00:00Z")]) {
      for (const delta of [-1000, 0, 1000]) await checkAt(at + delta, at);
    }
    console.log("W051 PASS 6 WINDOWS. Wake reply, saved due time, task state, regeneration and replay agree.");
    const held = await change({ action: "hold_lane", transactionId: FIC.saleA1, side: "vendor", milestoneCode: "VM7", dateISO: "2029-07-07" });
    const saved = await prisma.solicitorChaseState.findFirstOrThrow({ where: { transactionId: FIC.saleA1, side: "vendor", milestoneCode: "VM7" } });
    assert.equal(saved.snoozeUntil?.toISOString(), "2029-07-09T00:00:00.000Z");
    assert.equal(JSON.parse(held.content[1].text).holdUntil, "2029-07-09");
    console.log("W053 PASS UK SUMMER HOLD. The stored UTC midnight and reply both say Monday.");

    // These are observations, not an alternative to the integration assertions.
    // The application and storage drivers can use clocks with different precision.
    const { markRead, unreadCountFor } = await import("@/lib/services/support/service");
    const { planPipelineReset, executePipelineReset } = await import("@/lib/command/prospect-pipeline-reset");
    const actor = { userId: FIC.userADirector, agencyId: FIC.agencyA, businessId: null, isSuperadmin: false };
    const conversation = await prisma.supportConversation.create({
      data: { agencyId: FIC.agencyA, openedById: FIC.userADirector },
    });
    await markRead(actor, conversation.id);
    const prospect = await prisma.prospect.create({ data: { agencyName: "Timing fixture" } });
    let skipped = 0, ahead = 0, unread = 0, behind = 0, maxAhead = 0, maxBehind = 0;
    const samples = 24;
    for (let i = 0; i < samples; i++) {
      const row = await prisma.prospect.update({ where: { id: prospect.id }, data: { notes: "Sample " + i } });
      const plan = await planPipelineReset(prisma);
      const diff = row.updatedAt.getTime() - Date.parse(plan.plannedAt);
      const res = await executePipelineReset(prisma, plan, { dryRun: true });
      if (diff > 0) ahead++;
      maxAhead = Math.max(maxAhead, diff);
      if (res.skipped.some(s => s.id === row.id && s.reason === "modified_since_plan")) skipped++;
      const message = await prisma.supportMessage.create({ data: {
        conversationId: conversation.id, senderUserId: FIC.userTspProgressor, senderKind: "tsp", body: "Fixture",
      } });
      await markRead(actor, conversation.id);
      const readMark = await prisma.supportReadState.findFirstOrThrow({
        where: { conversationId: conversation.id, side: "customer" },
      });
      assert.equal(readMark.lastReadMessageId, message.id);
      const ms = message.createdAt.getTime() - readMark.lastReadAt.getTime();
      assert.equal(ms, 0, "The read marker must match the stored message time");
      if (ms > 0) behind++;
      maxBehind = Math.max(maxBehind, ms);
      if (await unreadCountFor(actor)) unread++;
    }
    console.log("TIMESTAMP OBSERVATIONS", JSON.stringify({ samples, skipped, ahead, unread, behind, maxAhead, maxBehind }));
    assert.equal(unread, 0, "A read support message must not remain unread");
    // Separate control. The measurements above use no delay.
    await new Promise(resolve => setTimeout(resolve, 50));
    const later = await executePipelineReset(prisma, await planPipelineReset(prisma), { dryRun: true });
    await markRead(actor, conversation.id);
    assert(later.archivedIds.includes(prospect.id));
    assert.equal(await unreadCountFor(actor), 0);
    console.log("CONTROL Unmodified prospect eligible in dry run. No unread messages after the later read.");
  } finally {
    await db.end();
    await prisma.$disconnect();
    await pg.stop();
  }
}
// Like canonical-verify, exit only after the clients and disposable server
// have finished closing. A test timer can otherwise keep Node open on Windows.
run().then(() => {
  console.log("TIMING CHECKS PASSED. Disposable database closed.");
  process.exit(0);
}).catch(error => { console.error(error); process.exit(1); });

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
    const task = await prisma.chaseTask.findFirstOrThrow({ where: { transactionId: FIC.saleA1 } });
    const logId = task.reminderLogId;
    assert(logId);
    const read = async () => {
      const view = await canonicalTasks(db, scope, FIC.saleA1);
      const reminder = view?.tasks.find(t => t.kind === "reminder" && t.logId === logId);
      assert(reminder && reminder.kind === "reminder");
      return { due: reminder.dueNow, awaiting: view!.awaitingChaseRegeneration.some(r => r.logId === logId) };
    };
    const snooze = await change({ action: "snooze", taskId: task.id, days: 5, reason: "Synthetic hold" });
    assert.match(snooze.content[0].text, /Snoozed/);
    const checkAt = async (now: number, wakeAt: number) => {
      mock.timers.enable({ apis: ["Date"], now });
      try {
        const response = await change({ action: "wake", logId });
        const log = await prisma.reminderLog.findUniqueOrThrow({ where: { id: logId } });
        assert.equal(log.snoozedUntil, null);
        assert.equal(log.nextDueDate.getTime(), wakeAt);
        const visible = await read();
        console.log(JSON.stringify({ checked: new Date().toISOString(), nextDue: log.nextDueDate.toISOString(),
          reply: response.content[0].text, ...visible }));
        assert.deepEqual(visible, { due: now >= wakeAt, awaiting: now >= wakeAt });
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
    console.log("W051 OBSERVED 6 WINDOWS. Compare the reply against due and awaiting before deciding policy.");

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
run().catch(error => { console.error(error); process.exitCode = 1; });

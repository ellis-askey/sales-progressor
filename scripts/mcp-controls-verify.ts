// scripts/mcp-controls-verify.ts
//
// Verifies the Phase-3A operational safeguards (ADR-020/021/022) against the isolated DB:
// default-deny global/agency/user enablement + AND-logic, the runtime kill switch + env
// break-glass, delivery-mode resolution (fail-closed to intercept), the effects-runner
// HELD gate for external effects, and the outbound-drain HELD gate for MCP_* rows.
//   npx tsx scripts/mcp-controls-verify.ts

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "controls-verify-secret";
process.env.NODE_ENV ??= "development";
delete process.env.VERCEL_ENV; // ensure delivery mode reads the DB (not the non-prod hard-intercept)
delete process.env.MCP_GLOBAL_DISABLE;

import { randomUUID } from "node:crypto";
const say = (s: string) => process.stdout.write(s + "\n");
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-controls";

async function main() {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  say("\nBringing up the isolated dev DB (real schema + control flags)...");
  const pg = await startCanonicalPg({ port: 5465, dir: DIR, log: () => {} });
  process.env.DATABASE_URL = pg.appUrl; // point @/lib/prisma at the isolated DB BEFORE importing it
  process.env.DIRECT_URL = pg.appUrl;

  const { prisma } = await import("@/lib/prisma");
  const ctl = await import("@/lib/services/mcp-controls");
  const { processConfirmationEffects } = await import("@/lib/services/mcp-confirm/system-effects-runner");
  const { drainOutboundQueue } = await import("@/lib/email/outboundQueue");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");

  let fail = 0;
  const check = async (l: string, got: unknown, want: unknown) => { const ok = got === want; say(`  ${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : ` (got ${got}, want ${want})`}`); if (!ok) fail++; };
  const flush = () => ctl.invalidateMcpControlsCache();

  try {
    // ── default-deny (no SystemSetting row) ──
    await check("default: globally DISABLED", await ctl.isMcpGloballyEnabled(), false);
    await check("default: SUSPENDED", await ctl.isMcpSuspended(), true);
    await check("default: delivery INTERCEPT", await ctl.getMcpDeliveryMode(), "intercept");
    await check("default: user NOT enabled", await ctl.isMcpEnabledForUser(FIC.userADirector), false);

    // ── global kill switch ──
    await prisma.systemSetting.upsert({ where: { id: "singleton" }, update: { mcpEnabled: true }, create: { id: "singleton", mcpEnabled: true } }); flush();
    await check("global enabled -> globally enabled", await ctl.isMcpGloballyEnabled(), true);

    // ── AND-logic enablement (global on, but agency/user still default-deny) ──
    await check("global on, agency+user off -> user NOT enabled", await ctl.isMcpEnabledForUser(FIC.userADirector), false);
    await prisma.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: true } }); flush();
    await check("agency on, user off -> user NOT enabled", await ctl.isMcpEnabledForUser(FIC.userADirector), false);
    await prisma.user.update({ where: { id: FIC.userADirector }, data: { mcpEnabled: true } }); flush();
    await check("global+agency+user on -> user ENABLED", await ctl.isMcpEnabledForUser(FIC.userADirector), true);
    // a user in a DIFFERENT, non-enabled agency stays denied
    await check("user in non-enabled agency -> NOT enabled", await ctl.isMcpEnabledForUser(FIC.userBDirector), false);

    // ── env break-glass forces suspended + intercept ──
    process.env.MCP_GLOBAL_DISABLE = "true"; flush();
    await check("break-glass: globally DISABLED", await ctl.isMcpGloballyEnabled(), false);
    await check("break-glass: delivery INTERCEPT", await ctl.getMcpDeliveryMode(), "intercept");
    await check("break-glass: user NOT enabled", await ctl.isMcpEnabledForUser(FIC.userADirector), false);
    delete process.env.MCP_GLOBAL_DISABLE; flush();

    // ── delivery mode live (only when DB says live + prod/local, not non-prod) ──
    await prisma.systemSetting.update({ where: { id: "singleton" }, data: { mcpDeliveryMode: "live" } }); flush();
    await check("delivery live -> live", await ctl.getMcpDeliveryMode(), "live");
    process.env.VERCEL_ENV = "preview";
    await check("non-production env forces INTERCEPT even when DB says live", await ctl.getMcpDeliveryMode(), "intercept");
    delete process.env.VERCEL_ENV; flush();

    // ── effects-runner HELD gate (ADR-021): external effect held when intercept ──
    await prisma.systemSetting.update({ where: { id: "singleton" }, data: { mcpDeliveryMode: "intercept" } }); flush();
    const ck = `verify:${randomUUID()}`;
    await prisma.$executeRaw`INSERT INTO "McpConfirmationEffect" (id, confirmation_key, transaction_id, milestone_code, side, actor_user_id, agency_id, effect_kind, status) VALUES (${randomUUID()}, ${ck}, ${FIC.saleX1}, ${"VM1"}, ${"vendor"}, ${FIC.userADirector}, ${FIC.agencyA}, ${"client_notification"}, ${"pending"})`;
    const r1 = await processConfirmationEffects({ confirmationKey: ck });
    await check("intercept: external effect HELD (not done)", r1.held >= 1 && r1.done === 0, true);
    const st = (await prisma.$queryRaw<Array<{ status: string }>>`SELECT status FROM "McpConfirmationEffect" WHERE confirmation_key = ${ck}`)[0]?.status;
    await check("intercept: effect row status = held", st, "held");

    // internal effect (cc_events) still runs under intercept (consistency preserved)
    const ck2 = `verify2:${randomUUID()}`;
    await prisma.$executeRaw`INSERT INTO "McpConfirmationEffect" (id, confirmation_key, transaction_id, milestone_code, side, actor_user_id, agency_id, effect_kind, status) VALUES (${randomUUID()}, ${ck2}, ${FIC.saleX1}, ${"VM1"}, ${"vendor"}, ${FIC.userADirector}, ${FIC.agencyA}, ${"cc_events"}, ${"pending"})`;
    const r2 = await processConfirmationEffects({ confirmationKey: ck2 });
    // The gate must NOT hold an internal-consistency effect (it is attempted, not held) —
    // whether it then passes authoritative validation is a separate concern.
    await check("intercept: internal effect (cc_events) NOT held", r2.held === 0, true);

    // ── outbound-drain HELD gate (ADR-021): MCP_* row held when intercept ──
    const contactId = (await prisma.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Contact" WHERE "propertyTransactionId" = ${FIC.saleX1} LIMIT 1`)[0]?.id;
    const q = await prisma.outboundEmailQueue.create({ data: { emailType: "MCP_BESPOKE_COMM", sourceId: FIC.saleX1 + ":bespoke", recipientEmail: "held@fic.example", recipientContactId: contactId, payload: { subject: "x", text: "y" }, scheduledFor: new Date() } });
    await drainOutboundQueue();
    const after = await prisma.outboundEmailQueue.findUnique({ where: { id: q.id }, select: { sentAt: true } });
    await check("intercept: MCP_* queued email HELD (not sent)", after?.sentAt ?? null, null);

    say(`\n${fail === 0 ? "ALL MCP-CONTROLS CHECKS PASSED" : `${fail} CHECK(S) FAILED`}`);
  } finally {
    await prisma.$disconnect().catch(() => {}); await pg.stop().catch(() => {});
  }
  if (fail > 0) process.exit(1);
}
main().catch((e) => { say("controls-verify fatal: " + ((e as Error).stack ?? e)); process.exit(1); });

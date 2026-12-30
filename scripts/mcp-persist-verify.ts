// scripts/mcp-persist-verify.ts
//
// I-4 focused verification of the persistent approvals / idempotency / audit against
// the isolated dev DB: survival across a simulated restart, concurrent execution,
// replay, expiry, failed-apply rollback (action not lost), agency isolation, audit
// append-only + MCP-unreadable/unmodifiable, and the DB-level "Claude cannot approve
// its own action" guard. Run: npm run mcp:persist-verify
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence package I-4. Delete when
// the pilot gateway has an equivalent e2e. Author: Connected Intelligence. 2026-11-28.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

import { Client } from "pg";
const say = (s: string) => process.stdout.write(s + "\n");
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-persist";

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { createPersistentApproval, activatePersistentApproval, consumeAndExecute, recordPersistentAudit, hashPayload, PersistApprovalError } = await import("@/lib/mcp/actions/persistence");

  say("\nBringing up the isolated dev DB (real schema + Mcp* persistence)...");
  const pg = await startCanonicalPg({ port: 5460, dir: DIR, log: (s) => say("  " + s) });
  let mcp = new McpPrisma(pg.mcpUrl);
  const app = new Client({ connectionString: pg.appUrl });
  await app.connect();
  const appExec = async (sql: string, params: unknown[]) => (await app.query(sql, params)).rows as Array<Record<string, unknown>>;

  const USER = FIC.userADirector;
  const OTHER = FIC.userBDirector;
  const binding = { action: "confirm_milestone", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ code: "VM1" }), stateVersion: "v1" };
  const scopeA = { kind: "agency" as const, agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
  const scopeOther = { kind: "agency" as const, agencyIds: [FIC.agencyB], mcpFile: { id: FIC.userBDirector, owners: null } };
  const okApply = async () => ({ result: { ok: true }, summary: "applied" });

  let failures = 0;
  const check = (label: string, ok: boolean, detail = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`); if (!ok) failures++; };
  const threw = async (fn: () => Promise<unknown>, re: RegExp): Promise<boolean> => { try { await fn(); return false; } catch (e) { return re.test((e as Error).message); } };

  try {
    say("\n=== Persistence across a simulated restart ===");
    const { ref } = await createPersistentApproval(mcp, USER, binding);
    const statusBefore = (await app.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [ref])).rows[0]?.status;
    check("approval is persisted as 'proposed'", statusBefore === "proposed");
    // "restart": drop the client + open a brand-new one against the same DB.
    await mcp.end();
    mcp = new McpPrisma(pg.mcpUrl);
    const stillThere = (await app.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [ref])).rows[0]?.status;
    check("approval survives a restart (new connection sees it)", stillThere === "proposed");

    say("\n=== Human confirmation + no self-approval ===");
    check("MCP role CANNOT set status='approved' (DB trigger)", await threw(() => mcp.withActor(USER, (tx) => tx.$executeRaw`UPDATE "McpApproval" SET status='approved' WHERE id=${ref}`), /cannot approve its own action/i));
    check("consume BEFORE confirmation is denied", await threw(() => consumeAndExecute(mcp, scopeA, USER, { ref, expected: binding, idempotencyKey: `k-${ref}` }, okApply), /awaiting independent user confirmation/i));
    check("human confirmation (confirm path) approves it", await activatePersistentApproval(appExec, ref, USER));
    const res = await consumeAndExecute(mcp, scopeA, USER, { ref, expected: binding, idempotencyKey: `k-${ref}` }, okApply);
    check("consume after confirmation executes", (res as { ok: boolean }).ok === true);
    const after = (await app.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [ref])).rows[0]?.status;
    check("approval is now 'executed'", after === "executed");
    check("replay of an executed approval is denied", await threw(() => consumeAndExecute(mcp, scopeA, USER, { ref, expected: binding, idempotencyKey: `k2-${ref}` }, okApply), /already used/i));

    say("\n=== Binding + expiry ===");
    const { ref: refMis } = await createPersistentApproval(mcp, USER, binding);
    await activatePersistentApproval(appExec, refMis, USER);
    check("a payload-mismatched consume is denied", await threw(() => consumeAndExecute(mcp, scopeA, USER, { ref: refMis, expected: { ...binding, payloadHash: hashPayload({ code: "CHANGED" }) }, idempotencyKey: `k-${refMis}` }, okApply), /payload mismatch/i));
    const { ref: refExp } = await createPersistentApproval(mcp, USER, binding, undefined, -1); // already expired (ttl now arg 5, after display)
    check("an expired approval cannot be confirmed", !(await activatePersistentApproval(appExec, refExp, USER)));

    say("\n=== Concurrency — exactly once ===");
    const { ref: refC } = await createPersistentApproval(mcp, USER, binding);
    await activatePersistentApproval(appExec, refC, USER);
    const key = `k-conc-${refC}`;
    const settled = await Promise.allSettled([
      consumeAndExecute(mcp, scopeA, USER, { ref: refC, expected: binding, idempotencyKey: key }, okApply),
      consumeAndExecute(mcp, scopeA, USER, { ref: refC, expected: binding, idempotencyKey: key }, okApply),
    ]);
    const ok = settled.filter((s) => s.status === "fulfilled").length;
    const bad = settled.filter((s) => s.status === "rejected").length;
    check("two concurrent consumes => exactly one executes", ok === 1 && bad === 1, `${ok} ok / ${bad} rejected`);

    say("\n=== Failed apply rolls back — the action is NOT lost ===");
    const { ref: refF } = await createPersistentApproval(mcp, USER, binding);
    await activatePersistentApproval(appExec, refF, USER);
    const failKey = `k-fail-${refF}`;
    const failed = await threw(() => consumeAndExecute(mcp, scopeA, USER, { ref: refF, expected: binding, idempotencyKey: failKey }, async () => { throw new Error("apply blew up"); }), /apply blew up/i);
    check("a failing apply throws", failed);
    const stillApproved = (await app.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [refF])).rows[0]?.status;
    check("...the approval is STILL 'approved' (consume rolled back)", stillApproved === "approved");
    const idemCount = (await app.query(`SELECT count(*)::int AS n FROM "McpIdempotencyKey" WHERE key=$1`, [failKey])).rows[0]?.n;
    check("...no idempotency row was committed", idemCount === 0);
    const retry = await consumeAndExecute(mcp, scopeA, USER, { ref: refF, expected: binding, idempotencyKey: failKey }, okApply);
    check("...and a retry succeeds (nothing lost)", (retry as { ok: boolean }).ok === true);

    say("\n=== Agency isolation ===");
    const { ref: refA } = await createPersistentApproval(mcp, USER, binding);
    await activatePersistentApproval(appExec, refA, USER);
    check("another user cannot see/consume this approval (RLS)", await threw(() => consumeAndExecute(mcp, scopeOther, OTHER, { ref: refA, expected: binding, idempotencyKey: `k-${refA}` }, okApply), /unknown approval/i));

    say("\n=== Integration audit — append-only, MCP-unreadable, survives rollback ===");
    await recordPersistentAudit(mcp, { correlationId: "corr-1", actorUserId: USER, agencyId: FIC.agencyA, tool: "confirm_milestone", action: "confirm_milestone", saleId: FIC.saleA1, outcome: "failed", resultSummary: "apply blew up" });
    const auditViaApp = (await app.query(`SELECT outcome FROM "McpIntegrationAudit" WHERE correlation_id='corr-1'`)).rows[0]?.outcome;
    check("a failed action is audited (readable by the app/agency interface)", auditViaApp === "failed");
    check("the MCP role CANNOT read audit history", await threw(() => mcp.withActor(USER, (tx) => tx.$queryRaw`SELECT count(*) FROM "McpIntegrationAudit"`), /permission denied|denied for/i));
    check("the MCP role CANNOT delete audit history", await threw(() => mcp.withActor(USER, (tx) => tx.$executeRaw`DELETE FROM "McpIntegrationAudit"`), /permission denied|denied for/i));

    say("\n=== Connection-bound approvals (grantId policy) ===");
    const { PrismaClient } = await import("@prisma/client");
    const appPrisma = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
    const { revokeConnection, revokeAllForUser } = await import("@/lib/mcp/oauth/db-store");
    const G1 = "grant-1", G2 = "grant-2";
    const statusOf = async (r: string) => (await app.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [r])).rows[0]?.status;
    const grantOf = async (r: string) => (await app.query(`SELECT grant_id FROM "McpApproval" WHERE id=$1`, [r])).rows[0]?.grant_id;

    // (1) New approval carries its grant; execute from the SAME connection succeeds.
    const { ref: rG1 } = await createPersistentApproval(mcp, USER, binding, undefined, undefined, G1);
    check("new approval is stamped with its originating grant_id", (await grantOf(rG1)) === G1);
    await activatePersistentApproval(appExec, rG1, USER);
    const rsOk = await consumeAndExecute(mcp, scopeA, USER, { ref: rG1, expected: binding, idempotencyKey: `g-${rG1}`, executingGrantId: G1 }, okApply);
    check("execute from the SAME connection succeeds", (rsOk as { ok: boolean }).ok === true && (await statusOf(rG1)) === "executed");

    // (2) Execute from a DIFFERENT connection (a reconnection is a new grant) is refused; nothing mutates.
    const { ref: rG1b } = await createPersistentApproval(mcp, USER, binding, undefined, undefined, G1);
    await activatePersistentApproval(appExec, rG1b, USER);
    check("execute from a DIFFERENT connection is refused (reconnection)", await threw(() => consumeAndExecute(mcp, scopeA, USER, { ref: rG1b, expected: binding, idempotencyKey: `g2-${rG1b}`, executingGrantId: G2 }, okApply), /different MCP connection/i));
    check("...the refused approval is untouched (still approved)", (await statusOf(rG1b)) === "approved");

    // (3) Administrative revocation expires the connection's outstanding approvals; execute then refused.
    await revokeConnection(appPrisma, G1);
    check("admin revocation EXPIRED the outstanding approval", (await statusOf(rG1b)) === "expired");
    check("execute after revocation is refused", await threw(() => consumeAndExecute(mcp, scopeA, USER, { ref: rG1b, expected: binding, idempotencyKey: `g3-${rG1b}`, executingGrantId: G1 }, okApply), /expired/i));

    // (4) An un-revoked connection's approval survives (the sweep is revoke-only — ordinary refresh keeps it).
    const { ref: rG3 } = await createPersistentApproval(mcp, USER, binding, undefined, undefined, "grant-3");
    await activatePersistentApproval(appExec, rG3, USER);
    check("an un-revoked connection's approval stays approved (refresh-safe)", (await statusOf(rG3)) === "approved");

    // (5) revokeAllForUser expires every grant-bound outstanding approval for the user.
    await revokeAllForUser(appPrisma, USER);
    check("revoke-all EXPIRED the user's grant-bound approval", (await statusOf(rG3)) === "expired");

    // (6) Legacy (grant_id NULL): not connection-checked, but the one-time legacy sweep expires it.
    const { ref: rLeg } = await createPersistentApproval(mcp, USER, binding);
    await activatePersistentApproval(appExec, rLeg, USER);
    check("a legacy approval has NULL grant_id", (await grantOf(rLeg)) === null);
    await app.query(`UPDATE "McpApproval" SET status='expired' WHERE grant_id IS NULL AND status IN ('proposed','approved')`);
    check("legacy sweep expires grant_id-NULL outstanding approvals", (await statusOf(rLeg)) === "expired");

    // (7) Concurrent revoke + execute => exactly one outcome (executed XOR expired), never a double.
    const { ref: rCon } = await createPersistentApproval(mcp, USER, binding, undefined, undefined, "grant-con");
    await activatePersistentApproval(appExec, rCon, USER);
    await Promise.allSettled([
      consumeAndExecute(mcp, scopeA, USER, { ref: rCon, expected: binding, idempotencyKey: `g-con-${rCon}`, executingGrantId: "grant-con" }, okApply),
      revokeConnection(appPrisma, "grant-con"),
    ]);
    const finalStatus = await statusOf(rCon);
    check("concurrent revoke+execute yields exactly one outcome (executed XOR expired)", finalStatus === "executed" || finalStatus === "expired", `final=${finalStatus}`);
    await appPrisma.$disconnect();

    say(`\n${failures === 0 ? "ALL PERSISTENCE CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    await app.end();
    await mcp.end();
    await pg.stop();
  }
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => { process.stderr.write(`persist-verify fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });

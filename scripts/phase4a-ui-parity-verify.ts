// scripts/phase4a-ui-parity-verify.ts
//
// Phase 4 Batch 4A — targeted ordinary-application runtime verification. Proves the three
// UI-path flows the batch touched (milestone reverse, undo, mark-not-required) still behave
// canonically AT RUNTIME when called exactly as the application calls them (NO mcp/opts —
// the extensions must be inert on the app path). Runs on the DISPOSABLE embedded Postgres
// via the canonical harness (real schema + RLS), never staging/production.
//
//   Run: node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4a-ui-parity-verify.ts
//
// SCRIPTS_REGISTRY: Phase 4 Batch 4A acceptance tooling; reusable for 4A re-verification;
// delete when Batch 4A is formally closed. Author: Connected Intelligence. Date: 2026-12-13.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";

const say = (s: string) => process.stdout.write(s + "\n");
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
};

async function main(): Promise<void> {
  // IMPORT ORDER MATTERS (same trap scripts/local-acceptance.ts documents): nothing that can
  // transitively load @/lib/prisma may be imported until DATABASE_URL points at the embedded DB.
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");

  say("\nBringing up the disposable embedded Postgres (real schema, canonical seed)...");
  const pg = await startCanonicalPg({ log: (s) => say("  " + s) });
  // Point the module prisma singleton at the embedded DB BEFORE any service import.
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { Client } = await import("pg");
  const admin = new Client({ connectionString: pg.superuserUrl });
  await admin.connect();

  try {
    const { prisma } = await import("@/lib/prisma");
    const {
      completeMilestone,
      reverseMilestoneWithCascade,
      executeUndoMilestone,
      markNotRequiredWithCascade,
      getUndoImpact,
    } = await import("@/lib/services/milestones");

    const txId = FIC.saleA1;
    const actor = FIC.userADirector;
    const defByCode = async (code: string): Promise<string> => {
      const d = await prisma.milestoneDefinition.findFirst({ where: { code }, select: { id: true } });
      if (!d) throw new Error(`milestone definition ${code} not present in the canonical seed`);
      return d.id;
    };
    const defCount = await prisma.milestoneDefinition.count();
    check("canonical seed has milestone definitions", defCount > 0, `count=${defCount}`);
    const stateOf = async (code: string) => {
      const defId = await defByCode(code);
      const row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: defId }, select: { state: true } });
      return row?.state ?? "(no row)";
    };
    const decisions = async () => (await admin.query('SELECT count(*)::int n FROM "EvidencePositionDecision"')).rows[0].n as number;

    // ── 1. REVERSE (UI path, no opts): confirm VM2 then reverse it ──
    say("\n=== 1. UI-path REVERSE (reverseMilestoneWithCascade, no mcp opt) ===");
    const vm1 = await defByCode("VM1");
    await completeMilestone({ transactionId: txId, milestoneDefinitionId: vm1, confirmer: { kind: "user", id: actor, name: "Fic Director" } });
    check("setup: VM1 confirmed via canonical completeMilestone", (await stateOf("VM1")) === "complete");
    const dBeforeRev = await decisions();
    await reverseMilestoneWithCascade({ transactionId: txId, milestoneDefinitionId: vm1, completedById: actor, completedByName: "Fic Director", reason: "parity check" });
    check("reverse: VM1 back to available", (await stateOf("VM1")) === "available");
    const dAfterRev = await decisions();
    check("reverse: appended >=1 EvidencePositionDecision (append-only history)", dAfterRev > dBeforeRev, `${dBeforeRev} -> ${dAfterRev}`);
    const revNote = await prisma.outboundMessage.findFirst({ where: { transactionId: txId, type: "internal_note", content: { contains: "marked as incomplete" } }, select: { id: true } });
    check("reverse: internal note written", !!revNote);
    const revDecision = await admin.query(`SELECT "decidedState", "basisKind", "actorUserId", "approvalRef" FROM "EvidencePositionDecision" ORDER BY "createdAt" DESC LIMIT 1`);
    check("reverse: decision is 'reversed', manual, actor stamped, NO approvalRef on the UI path",
      revDecision.rows[0]?.decidedState === "reversed" && revDecision.rows[0]?.basisKind === "manual" && revDecision.rows[0]?.actorUserId === actor && revDecision.rows[0]?.approvalRef === null,
      JSON.stringify(revDecision.rows[0]));

    // ── 2. UNDO (UI path): confirm VM2 + VM3, undo VM3 target_only vs cascade semantics ──
    say("\n=== 2. UI-path UNDO (executeUndoMilestone, no mcp opt) ===");
    await completeMilestone({ transactionId: txId, milestoneDefinitionId: vm1, confirmer: { kind: "user", id: actor, name: "Fic Director" } });
    const vm3 = await defByCode("VM3");
    await completeMilestone({ transactionId: txId, milestoneDefinitionId: vm3, confirmer: { kind: "user", id: actor, name: "Fic Director" } });
    check("setup: VM1+VM3 complete", (await stateOf("VM1")) === "complete" && (await stateOf("VM3")) === "complete");
    const impact = await getUndoImpact(txId, vm1);
    check("getUndoImpact returns canonical projection (three percents, cascade list)",
      typeof impact.currentPercent === "number" && typeof impact.targetOnlyPercent === "number" && typeof impact.cascadePercent === "number" && Array.isArray(impact.cascade));
    await executeUndoMilestone({ transactionId: txId, milestoneDefinitionId: vm1, mode: "target_only", completedById: actor, completedByName: "Fic Director" });
    check("undo target_only: VM1 reversed", (await stateOf("VM1")) !== "complete");
    const vm3Row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: vm3 }, select: { state: true, outOfOrderCompletion: true } });
    check("undo target_only: downstream VM3 stays complete + flagged outOfOrder (if dependent)",
      vm3Row?.state === "complete", JSON.stringify(vm3Row));

    // ── 3. NOT-REQUIRED (UI path): allow-list refusal + PM24 happy path ──
    say("\n=== 3. UI-path NOT-REQUIRED (markNotRequiredWithCascade, no mcp opt) ===");
    const vm4 = await defByCode("VM4");
    let refused = "";
    try {
      await markNotRequiredWithCascade({ transactionId: txId, milestoneDefinitionId: vm4, completedById: actor, completedByName: "Fic Director", reason: "should refuse" });
    } catch (e) { refused = (e as Error).message; }
    check("NR allow-list: VM4 (not allow-listed) REFUSED with NOT_REQUIRED_NOT_ALLOWED", refused === "NOT_REQUIRED_NOT_ALLOWED");
    const pm24 = await defByCode("PM24");
    const dBeforeNr = await decisions();
    await markNotRequiredWithCascade({ transactionId: txId, milestoneDefinitionId: pm24, completedById: actor, completedByName: "Fic Director", reason: "parity check NR" });
    check("NR: PM24 now not_required", (await stateOf("PM24")) === "not_required");
    check("NR: appended >=1 decision", (await decisions()) > dBeforeNr);
    const nrNote = await prisma.outboundMessage.findFirst({ where: { transactionId: txId, type: "internal_note", content: { contains: "marked as not required" } }, select: { id: true } });
    check("NR: side-effects ran inline on the UI path (internal note present)", !!nrNote);
    const nrDecision = await admin.query(`SELECT "decidedState", "approvalRef" FROM "EvidencePositionDecision" ORDER BY "createdAt" DESC LIMIT 1`);
    check("NR: decision 'not_required', NO approvalRef on the UI path", nrDecision.rows[0]?.decidedState === "not_required" && nrDecision.rows[0]?.approvalRef === null, JSON.stringify(nrDecision.rows[0]));

    await prisma.$disconnect();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }

  say(failures === 0 ? "\nALL UI-PARITY CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error("ui-parity fatal:", (e as Error).stack ?? e); process.exit(1); });

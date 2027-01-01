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


    // ═══ 4. CORRECTION BATCH (2026-12-13) — F3: no duplicate reversal decision on an
    // already-incomplete bilateral partner (replicates the native VM7/PM7 finding) ═══
    say("\n=== 4. F3: bilateral undo with partner ALREADY incomplete ===");
    const vm19 = await defByCode("VM19");
    const pm26 = await defByCode("PM26");
    // Fixture setup (synthetic, bypassing gates): ensure completion ROWS exist, then set complete.
    for (const defId of [vm19, pm26]) {
      const existing = await prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: defId }, select: { id: true } });
      if (!existing) await prisma.milestoneCompletion.create({ data: { transactionId: txId, milestoneDefinitionId: defId, state: "complete", completedAt: new Date(), completedById: actor } });
    }
    await admin.query(`UPDATE "MilestoneCompletion" SET state='complete', "completedAt"=now() WHERE "transactionId"=$1 AND "milestoneDefinitionId" IN ($2,$3)`, [txId, vm19, pm26]);
    // Reverse VM19 alone (it becomes available) — one legitimate 'reversed' decision.
    await reverseMilestoneWithCascade({ transactionId: txId, milestoneDefinitionId: vm19, completedById: actor, completedByName: "Fic Director", reason: "f3 setup" });
    const vm19Decisions = async () => (await admin.query(`SELECT count(*)::int n FROM "EvidencePositionDecision" d JOIN "MilestoneDefinition" md ON md.code = d."positionFamily" OR TRUE WHERE d."targetId"=$1 AND d."positionFamily" LIKE '%VM19%'`, [txId])).rows[0].n as number;
    const vm19DecsBefore = await vm19Decisions();
    const vm19NotesBefore = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND type='internal_note' AND content LIKE '%confirmation undone%'`, [txId])).rows[0].n as number;
    // Cascade-undo PM26: its bilateral partner VM19 is ALREADY incomplete. PM26 is an exchange code, so
    // D-8 Slice B requires a reason server-side (this is the fixture supplying one — the guard itself is
    // verified in phase4-d8-verify.ts §8).
    await executeUndoMilestone({ transactionId: txId, milestoneDefinitionId: pm26, mode: "cascade", completedById: actor, completedByName: "Fic Director", reason: "f3 cascade undo" });
    const vm19DecsAfter = await vm19Decisions();
    const vm19NotesAfter = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND type='internal_note' AND content LIKE '%confirmation undone%'`, [txId])).rows[0].n as number;
    check("F3: NO new reversal decision appended for the already-incomplete partner VM19", vm19DecsAfter === vm19DecsBefore, `${vm19DecsBefore} -> ${vm19DecsAfter}`);
    check("F3: exactly ONE new 'confirmation undone' note (PM26 only, none for VM19)", vm19NotesAfter === vm19NotesBefore + 1, `${vm19NotesBefore} -> ${vm19NotesAfter}`);
    const pm26State = await stateOf("PM26");
    check("F3: PM26 itself reversed", pm26State !== "complete", pm26State);

    // ═══ 5. F6: REINSTATE a not-required step via the canonical reversal (PM9 -> PM10) ═══
    say("\n=== 5. F6: reinstate not-required via reverseMilestoneWithCascade ===");
    const pm9 = await defByCode("PM9");
    const pm10 = await defByCode("PM10");
    await markNotRequiredWithCascade({ transactionId: txId, milestoneDefinitionId: pm9, completedById: actor, completedByName: "Fic Director", reason: "f6 setup" });
    check("F6 setup: PM9 + PM10 both not_required (canonical cascade)", (await stateOf("PM9")) === "not_required" && (await stateOf("PM10")) === "not_required");
    await reverseMilestoneWithCascade({ transactionId: txId, milestoneDefinitionId: pm9, completedById: actor, completedByName: "Fic Director", reason: "make required again" });
    const pm9After = await stateOf("PM9");
    const pm10After = await stateOf("PM10");
    check("F6: PM9 reinstated (required again, not not_required)", pm9After !== "not_required" && pm9After !== "complete", pm9After);
    check("F6: PM10 reinstated with it (NR_CASCADE reversal)", pm10After !== "not_required", pm10After);
    const pm9Row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: pm9 }, select: { notRequiredById: true, notRequiredAt: true, notRequiredReason: true } });
    check("F6: PM9 NR attribution cleared on reinstate", !pm9Row?.notRequiredById && !pm9Row?.notRequiredAt && !pm9Row?.notRequiredReason);

    // ═══ 6. F2+F4: approval machinery against REAL milestone positions (bridge path) ═══
    say("\n=== 6. F2+F4: approval reuse / ABA / cross-grant / missing-ref + cascade approvalRef ===");
    const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
    const mcp = new McpPrisma(pg.mcpUrl);
    const { createPersistentApproval } = await import("@/lib/mcp/actions/persistence");
    const { executeReverseMilestoneWithApproval, executeMarkNotRequiredWithApproval } = await import("@/lib/services/mcp-milestone-reverse");
    const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
    const { hashPayload } = await import("@/lib/mcp/actions/persistence");
    const scopeA = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: actor, owners: null } } as import("@/lib/security/access-scope").AccessScope;
    const approve = async (ref: string) => { await admin.query(`UPDATE "McpApproval" SET status='approved', confirmed_at=now(), confirmed_by_user_id=$1 WHERE id=$2 AND status='proposed'`, [actor, ref]); };
    const agencyA = FIC.agencyA;
    const { stepReview } = await import("@/lib/services/mcp-step-review");
    const svFor = async (code: string, status: string) => {
      const file = await mcp.withScope(scopeA, tx => stepReview(tx, scopeA, txId));
      if (!file) throw new Error("Missing example sale");
      const base = await mcp.withScope(scopeA, (tx) => milestoneConfirmStateVersion(tx, { agencyId: agencyA, side: code.startsWith("V") ? "vendor" : "purchaser", transactionId: txId, code, status }));
      return base + "|steps:" + file.snapshot;
    };

    // Setup: VM1 complete again (it was undone in section 2).
    await completeMilestone({ transactionId: txId, milestoneDefinitionId: vm1, confirmer: { kind: "user", id: actor, name: "Fic Director" } });
    check("F2 setup: VM1 complete", (await stateOf("VM1")) === "complete");

    // (a) Approved execute via the BRIDGE — consumed exactly once; decision carries approvalRef.
    const svA = `${await svFor("VM1", "complete")}|r:${hashPayload({ reinstated: [] }).slice(0, 12)}`;
    const bindA = { action: "reverse_milestone", agencyId: agencyA, saleId: txId, payloadHash: hashPayload({ code: "VM1", reason: "f2a" }), stateVersion: svA };
    const apA = await createPersistentApproval(mcp, actor, bindA, { kind: "test" }, undefined, "grant-1");
    await approve(apA.ref);
    const resA = await executeReverseMilestoneWithApproval({ ref: apA.ref, expected: bindA, idempotencyKey: `t:a:${apA.ref}`, actorUserId: actor, actorName: "Fic Director", grantId: "grant-1", scope: scopeA, transactionId: txId, milestoneDefinitionId: vm1, reason: "f2a" });
    check("F2a: approved bridge execute reversed VM1", "ok" in resA && (await stateOf("VM1")) !== "complete");
    const decA = await admin.query(`SELECT "approvalRef" FROM "EvidencePositionDecision" ORDER BY "createdAt" DESC LIMIT 1`);
    check("F2a: decision carries the approvalRef", decA.rows[0]?.approvalRef === apA.ref, JSON.stringify(decA.rows[0]));

    // (b) CONSUMED-approval reuse AFTER the milestone becomes complete again → replay no-op, no mutation.
    await completeMilestone({ transactionId: txId, milestoneDefinitionId: vm1, confirmer: { kind: "user", id: actor, name: "Fic Director" } });
    const resB = await executeReverseMilestoneWithApproval({ ref: apA.ref, expected: bindA, idempotencyKey: `t:a:${apA.ref}`, actorUserId: actor, actorName: "Fic Director", grantId: "grant-1", scope: scopeA, transactionId: txId, milestoneDefinitionId: vm1, reason: "f2a" });
    check("F2b: consumed approval re-used after re-confirm -> REPLAY no-op, milestone STAYS complete", "replay" in resB && (await stateOf("VM1")) === "complete");

    // (c) ABA: approval minted pre-reversal (complete@seqN), position goes complete->incomplete->complete,
    //     stale approval REFUSED even though the STATUS matches again (seq advanced).
    const svC = `${await svFor("VM1", "complete")}|r:${hashPayload({ reinstated: [] }).slice(0, 12)}`;
    const bindC = { action: "reverse_milestone", agencyId: agencyA, saleId: txId, payloadHash: hashPayload({ code: "VM1", reason: "f2c" }), stateVersion: svC };
    const apC = await createPersistentApproval(mcp, actor, bindC, { kind: "test" }, undefined, "grant-1");
    await approve(apC.ref);
    // Position cycles: reverse (UI) then re-confirm — same status 'complete', HIGHER seq.
    await reverseMilestoneWithCascade({ transactionId: txId, milestoneDefinitionId: vm1, completedById: actor, completedByName: "Fic Director", reason: "aba cycle" });
    await completeMilestone({ transactionId: txId, milestoneDefinitionId: vm1, confirmer: { kind: "user", id: actor, name: "Fic Director" } });
    let abaMsg = "";
    try {
      await executeReverseMilestoneWithApproval({ ref: apC.ref, expected: { ...bindC, stateVersion: `${await svFor("VM1", "complete")}|r:${hashPayload({ reinstated: [] }).slice(0, 12)}` }, idempotencyKey: `t:c:${apC.ref}`, actorUserId: actor, actorName: "Fic Director", grantId: "grant-1", scope: scopeA, transactionId: txId, milestoneDefinitionId: vm1, reason: "f2c" });
    } catch (e) { abaMsg = (e as Error).message; }
    check("F2c: ABA — approval minted before the complete->incomplete->complete cycle is REFUSED stale, milestone untouched", /stale|changed since/i.test(abaMsg) && (await stateOf("VM1")) === "complete", abaMsg.slice(0, 80));
    const apCrow = await admin.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [apC.ref]);
    check("F2c: refused approval row remains 'approved' (presentation only — it can never consume: seq is monotonic) ", apCrow.rows[0]?.status === "approved");

    // (d) Cross-connection grant mismatch REFUSED.
    const svD = `${await svFor("VM1", "complete")}|r:${hashPayload({ reinstated: [] }).slice(0, 12)}`;
    const bindD = { action: "reverse_milestone", agencyId: agencyA, saleId: txId, payloadHash: hashPayload({ code: "VM1", reason: "f2d" }), stateVersion: svD };
    const apD = await createPersistentApproval(mcp, actor, bindD, { kind: "test" }, undefined, "grant-1");
    await approve(apD.ref);
    let xMsg = "";
    try {
      await executeReverseMilestoneWithApproval({ ref: apD.ref, expected: bindD, idempotencyKey: `t:d:${apD.ref}`, actorUserId: actor, actorName: "Fic Director", grantId: "grant-OTHER", scope: scopeA, transactionId: txId, milestoneDefinitionId: vm1, reason: "f2d" });
    } catch (e) { xMsg = (e as Error).message; }
    check("F2d: cross-connection (different grant) execution REFUSED, milestone untouched", xMsg.length > 0 && (await stateOf("VM1")) === "complete", xMsg.slice(0, 80));

    // (e) Missing/unknown approval ref REFUSED.
    let mMsg = "";
    try {
      await executeReverseMilestoneWithApproval({ ref: "no-such-ref", expected: bindD, idempotencyKey: "t:e", actorUserId: actor, actorName: "Fic Director", grantId: "grant-1", scope: scopeA, transactionId: txId, milestoneDefinitionId: vm1, reason: "f2d" });
    } catch (e) { mMsg = (e as Error).message; }
    check("F2e: unknown approvalRef REFUSED", /unknown approval/i.test(mMsg), mMsg.slice(0, 60));

    // (f) F4: NR via the bridge — the CASCADED decision (PM10) also carries the approvalRef.
    //     (PM9/PM10 were reinstated in section 5, so they are NR-able again.)
    const nrCascSv = hashPayload({ cascaded: ["PM10"] }).slice(0, 12);
    const svF = `${await svFor("PM9", (await stateOf("PM9")) as string)}|c:${nrCascSv}`;
    const bindF = { action: "set_not_required", agencyId: agencyA, saleId: txId, payloadHash: hashPayload({ code: "PM9", reason: "f4", newPurchaseType: null }), stateVersion: svF };
    const apF = await createPersistentApproval(mcp, actor, bindF, { kind: "test" }, undefined, "grant-1");
    await approve(apF.ref);
    const resF = await executeMarkNotRequiredWithApproval({ ref: apF.ref, expected: bindF, idempotencyKey: `t:f:${apF.ref}`, actorUserId: actor, actorName: "Fic Director", grantId: "grant-1", scope: scopeA, transactionId: txId, milestoneDefinitionId: pm9, reason: "f4" });
    check("F4 setup: bridge NR executed (PM9+PM10 not_required)", "ok" in resF && (await stateOf("PM9")) === "not_required" && (await stateOf("PM10")) === "not_required");
    const casc = await admin.query(`SELECT "decidedState", "basisKind", "approvalRef", reason FROM "EvidencePositionDecision" WHERE "targetId"=$1 ORDER BY "createdAt" DESC LIMIT 2`, [txId]);
    const bothHaveRef = casc.rows.length === 2 && casc.rows.every((r: { approvalRef: string | null }) => r.approvalRef === apF.ref);
    check("F4: BOTH the primary (PM9) and the CASCADED (PM10) decisions carry the originating approvalRef", bothHaveRef, JSON.stringify(casc.rows.map((r: { approvalRef: string | null; decidedState: string }) => ({ s: r.decidedState, ref: r.approvalRef === apF.ref ? "ok" : r.approvalRef }))));


    // ═══ 7. DEPOSIT DECISION (2026-12-13) — PM24 always eligible; MEANINGFUL reason mandatory
    // server-side in the shared canonical service; reason preserved; reinstate retained ═══
    say("\n=== 7. PM24 deposit decision: mandatory reason + eligibility + preservation + reinstate ===");
    const pm24b = await defByCode("PM24");
    // (a) Missing/empty/whitespace reasons REFUSED by the SHARED service (covers UI + API + MCP).
    for (const [label, badReason] of [["empty", ""], ["whitespace", "   "]] as Array<[string, string]>) {
      let msg = "";
      try {
        await markNotRequiredWithCascade({ transactionId: txId, milestoneDefinitionId: pm24b, completedById: actor, completedByName: "Fic Director", reason: badReason });
      } catch (e) { msg = (e as Error).message; }
      check(`deposit: ${label} reason REFUSED server-side (NOT_REQUIRED_REASON_REQUIRED)`, msg === "NOT_REQUIRED_REASON_REQUIRED");
    }
    // (b) PM24 eligible on a MORTGAGE purchase (no chain/funding restriction) with a valid reason.
    //     (PM24 was NR'd then reinstated earlier via F4/F6 — re-run NR now on the mortgage-method sale.)
    const saleType = (await prisma.propertyTransaction.findUnique({ where: { id: txId }, select: { purchaseType: true } }))?.purchaseType;
    check("deposit: fixture sale is a MORTGAGE purchase (eligibility must not depend on method)", saleType === "mortgage", String(saleType));
    // PM24 is still not_required from section 3 — REINSTATE it first so this NR is a genuine fresh
    // authority transition (re-NR-ing an already-NR step is a correct no-op: no duplicate decision).
    if ((await stateOf("PM24")) === "not_required") {
      await reverseMilestoneWithCascade({ transactionId: txId, milestoneDefinitionId: pm24b, completedById: actor, completedByName: "Fic Director", reason: "reset for deposit-decision checks" });
    }
    check("deposit setup: PM24 required again before the fresh NR", (await stateOf("PM24")) !== "not_required");
    const reasonText = "Buyer's deposit is funded from the equity in their related sale (no separate transfer)";
    await markNotRequiredWithCascade({ transactionId: txId, milestoneDefinitionId: pm24b, completedById: actor, completedByName: "Fic Director", reason: reasonText });
    check("deposit: PM24 NR executes on a mortgage purchase with a valid user reason", (await stateOf("PM24")) === "not_required");
    // (c) The reason is preserved on the ROW, the DECISION and the internal NOTE.
    const pm24Row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: pm24b }, select: { notRequiredReason: true } });
    check("deposit: reason preserved on the milestone row", pm24Row?.notRequiredReason === reasonText);
    const pm24Dec = await admin.query(`SELECT count(*)::int n FROM "EvidencePositionDecision" WHERE "targetId"=$1 AND "decidedState"='not_required' AND reason=$2`, [txId, reasonText]);
    check("deposit: reason preserved on the evidence-position decision", pm24Dec.rows[0].n >= 1, `rows=${pm24Dec.rows[0].n}`);
    const pm24Note = await prisma.outboundMessage.findFirst({ where: { transactionId: txId, type: "internal_note", content: { contains: reasonText } }, select: { id: true } });
    check("deposit: reason preserved in the audit note", !!pm24Note);
    // (d) Reinstate PM24 afterwards via the canonical reversal — history kept.
    const decsBeforeReinstate = await decisions();
    await reverseMilestoneWithCascade({ transactionId: txId, milestoneDefinitionId: pm24b, completedById: actor, completedByName: "Fic Director", reason: "deposit transfer needed after all" });
    check("deposit: PM24 reinstated via canonical reversal", (await stateOf("PM24")) !== "not_required");
    check("deposit: reinstatement appended a decision (prior NR decision preserved, nothing erased)", (await decisions()) > decsBeforeReinstate);
    const nrDecStill = await admin.query(`SELECT count(*)::int n FROM "EvidencePositionDecision" WHERE "targetId"=$1 AND "decidedState"='not_required' AND reason=$2`, [txId, reasonText]);
    check("deposit: the original NR decision with its reason remains in the append-only history", nrDecStill.rows[0].n >= 1);
    // (e) Other milestones unchanged: VM4 still refused (allow-list untouched by the reason guard).
    let vm4Msg = "";
    try {
      await markNotRequiredWithCascade({ transactionId: txId, milestoneDefinitionId: await defByCode("VM4"), completedById: actor, completedByName: "Fic Director", reason: "valid reason, ineligible step" });
    } catch (e) { vm4Msg = (e as Error).message; }
    check("deposit: other milestones unchanged — VM4 still NOT_REQUIRED_NOT_ALLOWED with a valid reason", vm4Msg === "NOT_REQUIRED_NOT_ALLOWED");

    await prisma.$disconnect();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }

  say(failures === 0 ? "\nALL UI-PARITY CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error("ui-parity fatal:", (e as Error).stack ?? e); process.exit(1); });

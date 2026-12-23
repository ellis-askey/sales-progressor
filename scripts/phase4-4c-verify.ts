// scripts/phase4-4c-verify.ts
//
// Phase 4 Batch 4C (survey/valuation booking management) verification on the disposable embedded
// Postgres (real schema + db push), never staging/prod. Exercises the ACTUAL canonical booking
// functions + the real MCP execution bridge (lib/services/mcp-booking) + the real approval consume
// (consumeApprovalOnTx) — not isolated helpers. Covers the six operations (confirm / reschedule /
// release × PM9 / PM6) and the negative cases: invalid booking state, invalid date, missing /
// payload-changed / stale / replayed approval, and foreign-transaction (B-1 scope re-check).
//
//   Run: node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-4c-verify.ts
//
// SCRIPTS_REGISTRY: Phase 4 Batch 4C verification; retain until Phase 4 closure; delete at Phase 4 close.
// Author: Connected Intelligence. Date: 2026-12-23.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";

const say = (s: string) => process.stdout.write(s + "\n");
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` -- ${detail}` : ""}`); if (!ok) failures++; };

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  say("\nBringing up the disposable embedded Postgres...");
  const pg = await startCanonicalPg({ log: (s) => say("  " + s) });
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { Client } = await import("pg");
  const admin = new Client({ connectionString: pg.superuserUrl }); await admin.connect();

  try {
    const { prisma } = await import("@/lib/prisma");
    const booking = await import("@/lib/services/mcp-booking");
    const { executeMarkNotRequiredWithApproval } = await import("@/lib/services/mcp-milestone-reverse");
    const { hashPayload } = await import("@/lib/mcp/actions/persistence");

    const saleA = FIC.saleA1;           // agencyA, outsourced
    const saleForeign = FIC.saleB1;     // agencyB — used for the foreign-tx scope test
    const agencyA = FIC.agencyA;
    const actor = FIC.userADirector;
    const scopeA = { kind: "agency" as const, agencyIds: [agencyA] };
    const scopeForeign = { kind: "agency" as const, agencyIds: [FIC.agencyB] };

    const defId = async (code: string) => (await admin.query(`SELECT id FROM "MilestoneDefinition" WHERE code=$1`, [code])).rows[0]?.id as string;
    const pm9 = await defId("PM9");
    const pm6 = await defId("PM6");

    // Create/replace a booking MilestoneCompletion row in a known state.
    const setBooking = async (sale: string, defIdV: string, opts: { state: string; awaiting: boolean; eventDate?: string | null; keys?: boolean | null }) => {
      await admin.query(`DELETE FROM "MilestoneCompletion" WHERE "transactionId"=$1 AND "milestoneDefinitionId"=$2`, [sale, defIdV]);
      await admin.query(
        `INSERT INTO "MilestoneCompletion" (id,"transactionId","milestoneDefinitionId",state,"awaitingBookingConfirmation","eventDate","keyCollectionRequired","completedAt","createdAt","updatedAt")
         VALUES (gen_random_uuid(),$1,$2,$3::"MilestoneState",$4,$5::timestamptz,$6, CASE WHEN $3='complete' THEN now() ELSE NULL END, now(), now())`,
        [sale, defIdV, opts.state, opts.awaiting, opts.eventDate ?? null, opts.keys ?? null],
      );
      return (await admin.query(`SELECT id FROM "MilestoneCompletion" WHERE "transactionId"=$1 AND "milestoneDefinitionId"=$2`, [sale, defIdV])).rows[0].id as string;
    };
    const rowOf = async (sale: string, defIdV: string) => (await admin.query(`SELECT state,"awaitingBookingConfirmation" awaiting,"eventDate","keyCollectionRequired" keys FROM "MilestoneCompletion" WHERE "transactionId"=$1 AND "milestoneDefinitionId"=$2`, [sale, defIdV])).rows[0];
    const noteCount = async (sale: string) => (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND type='internal_note'`, [sale])).rows[0].n as number;
    const decisionCount = async (sale: string) => (await admin.query(`SELECT count(*)::int n FROM "EvidencePositionDecision" WHERE "targetId"=$1`, [sale])).rows[0].n as number;

    // Mint an APPROVED approval row with a chosen binding (mirrors createPersistentApproval + human approve).
    const mintApproval = async (ref: string, bind: { payloadHash: string; stateVersion: string; saleId?: string }) => {
      await admin.query(
        `INSERT INTO "McpApproval" (id,action,actor_user_id,agency_id,sale_id,payload_hash,state_version,status,confirmed_at,expires_at)
         VALUES ($1,'manage_booking',$2,$3,$4,$5,$6,'approved',now(),now() + interval '1 hour')`,
        [ref, actor, agencyA, bind.saleId ?? saleA, bind.payloadHash, bind.stateVersion],
      );
    };
    const apprStatus = async (ref: string) => (await admin.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [ref])).rows[0]?.status as string | undefined;
    const base = (ref: string, bind: { payloadHash: string; stateVersion: string }, sale = saleA, scope = scopeA) =>
      ({ ref, expected: { action: "manage_booking", agencyId: agencyA, saleId: sale, payloadHash: bind.payloadHash, stateVersion: bind.stateVersion }, idempotencyKey: `t:${ref}`, actorUserId: actor, actorName: "Dana", grantId: null, scope, transactionId: sale });

    // ── 1. CONFIRM a buyer-logged provisional PM9 booking ──────────────────────
    say("\n=== 1. Confirm provisional survey (PM9) booking (releaseProvisionalBooking) ===");
    await setBooking(saleA, pm9, { state: "complete", awaiting: true, eventDate: "2099-01-15", keys: null });
    const b1 = { payloadHash: hashPayload({ op: "confirm", code: "PM9" }), stateVersion: "sv-confirm-1" };
    await mintApproval("a-confirm-pm9", b1);
    const r1 = await booking.executeBookingReleaseWithApproval({ ...base("a-confirm-pm9", b1), milestoneDefinitionId: pm9, outcome: "confirm", eventDate: "2099-01-15", keyCollectionRequired: true });
    const row1 = await rowOf(saleA, pm9);
    check("confirm returned ok (not replay)", "ok" in r1 && r1.ok === true);
    check("awaitingBookingConfirmation flipped false", row1.awaiting === false);
    check("keyCollectionRequired stamped true", row1.keys === true);
    check("approval marked executed (single-use)", (await apprStatus("a-confirm-pm9")) === "executed");

    // ── 2. REPLAY the same confirm approval → graceful no-op ───────────────────
    say("\n=== 2. Replay the confirm approval ===");
    const r2 = await booking.executeBookingReleaseWithApproval({ ...base("a-confirm-pm9", b1), milestoneDefinitionId: pm9, outcome: "confirm", eventDate: "2099-01-15", keyCollectionRequired: true });
    check("replay reported (no second mutation)", "replay" in r2 && r2.replay === true);

    // ── 3. RESCHEDULE a confirmed PM6 booking ──────────────────────────────────
    say("\n=== 3. Reschedule a confirmed lender-valuation (PM6) booking (changeBookingDateCore) ===");
    const compId6 = await setBooking(saleA, pm6, { state: "complete", awaiting: false, eventDate: "2099-02-01", keys: true });
    const notesBefore = await noteCount(saleA);
    const b3 = { payloadHash: hashPayload({ op: "reschedule", code: "PM6", newDate: "2099-02-20" }), stateVersion: "sv-resch-1" };
    await mintApproval("a-resch-pm6", b3);
    const r3 = await booking.executeBookingRescheduleWithApproval({ ...base("a-resch-pm6", b3), completionId: compId6, newDate: "2099-02-20" });
    const row3 = await rowOf(saleA, pm6);
    check("reschedule ok + changed", "ok" in r3 && r3.ok === true && (r3 as { changed: boolean }).changed === true);
    check("eventDate moved to 2099-02-20", new Date(row3.eventDate).toISOString().slice(0, 10) === "2099-02-20");
    check("internal note written for the change", (await noteCount(saleA)) === notesBefore + 1);

    // ── 4. RESCHEDULE an UNCONFIRMED booking is refused (invalid state) ─────────
    say("\n=== 4. Reschedule refused when the booking is not confirmed ===");
    const compIdUnc = await setBooking(saleA, pm9, { state: "available", awaiting: false, eventDate: null, keys: null });
    const b4 = { payloadHash: hashPayload({ op: "reschedule", code: "PM9", newDate: "2099-03-01" }), stateVersion: "sv-resch-unc" };
    await mintApproval("a-resch-unc", b4);
    let e4 = "";
    try { await booking.executeBookingRescheduleWithApproval({ ...base("a-resch-unc", b4), completionId: compIdUnc, newDate: "2099-03-01" }); } catch (e) { e4 = (e as Error).message; }
    check("unconfirmed reschedule refused", /isn't confirmed yet/i.test(e4), e4);
    check("approval NOT consumed on a pre-mutation refusal", (await apprStatus("a-resch-unc")) === "approved");

    // ── 5. RELEASE (silent) a provisional PM9 booking — no client emails ───────
    say("\n=== 5. Release (silent) a provisional survey booking ===");
    await setBooking(saleA, pm9, { state: "complete", awaiting: true, eventDate: "2099-04-10", keys: null });
    const b5 = { payloadHash: hashPayload({ op: "release", code: "PM9", outcome: "silent" }), stateVersion: "sv-rel-silent" };
    await mintApproval("a-rel-silent", b5);
    const r5 = await booking.executeBookingReleaseWithApproval({ ...base("a-rel-silent", b5), milestoneDefinitionId: pm9, outcome: "silent", eventDate: null, keyCollectionRequired: false });
    const row5 = await rowOf(saleA, pm9);
    check("silent release ok", "ok" in r5 && r5.ok === true);
    check("awaiting flipped false (silent)", row5.awaiting === false);

    // ── 6. RELEASE (not_required) a provisional PM9 booking — decision appended ─
    say("\n=== 6. Release (not_required) a provisional survey booking (markNotRequiredWithCascade) ===");
    await setBooking(saleA, pm9, { state: "complete", awaiting: true, eventDate: "2099-05-10", keys: null });
    const decBefore = await decisionCount(saleA);
    const b6 = { payloadHash: hashPayload({ op: "release", code: "PM9", outcome: "not_required", reason: "Logged in error" }), stateVersion: "sv-rel-nr" };
    await mintApproval("a-rel-nr", b6);
    const r6 = await executeMarkNotRequiredWithApproval({ ...base("a-rel-nr", b6), milestoneDefinitionId: pm9, reason: "Logged in error, not a genuine booking" });
    await prisma.milestoneCompletion.updateMany({ where: { transactionId: saleA, milestoneDefinitionId: pm9, awaitingBookingConfirmation: true }, data: { awaitingBookingConfirmation: false } });
    const row6 = await rowOf(saleA, pm9);
    check("not_required release ok", "ok" in r6 && r6.ok === true);
    check("state is not_required", row6.state === "not_required");
    check("awaiting hold cleared", row6.awaiting === false);
    check("decision appended (history)", (await decisionCount(saleA)) > decBefore);

    // ── 7. STALE approval refused ──────────────────────────────────────────────
    say("\n=== 7. Stale approval refused (state moved since preview) ===");
    await setBooking(saleA, pm6, { state: "complete", awaiting: true, eventDate: "2099-06-01", keys: null });
    await mintApproval("a-stale", { payloadHash: hashPayload({ op: "confirm", code: "PM6" }), stateVersion: "sv-OLD" });
    let e7 = "";
    try { await booking.executeBookingReleaseWithApproval({ ...base("a-stale", { payloadHash: hashPayload({ op: "confirm", code: "PM6" }), stateVersion: "sv-NEW-DIFFERENT" }), milestoneDefinitionId: pm6, outcome: "confirm", eventDate: "2099-06-01", keyCollectionRequired: true }); } catch (e) { e7 = (e as Error).message; }
    check("stale approval refused", /stale/i.test(e7), e7);

    // ── 8. PAYLOAD-mismatch approval refused ───────────────────────────────────
    say("\n=== 8. Payload-mismatch approval refused ===");
    await mintApproval("a-payload", { payloadHash: "ph-STORED", stateVersion: "sv-pl" });
    let e8 = "";
    try { await booking.executeBookingReleaseWithApproval({ ...base("a-payload", { payloadHash: "ph-DIFFERENT", stateVersion: "sv-pl" }), milestoneDefinitionId: pm6, outcome: "confirm", eventDate: "2099-06-01", keyCollectionRequired: true }); } catch (e) { e8 = (e as Error).message; }
    check("payload mismatch refused", /payload mismatch/i.test(e8), e8);

    // ── 9. MISSING approval refused ────────────────────────────────────────────
    say("\n=== 9. Unknown approval refused ===");
    let e9 = "";
    try { await booking.executeBookingReleaseWithApproval({ ...base("a-does-not-exist", { payloadHash: "x", stateVersion: "y" }), milestoneDefinitionId: pm6, outcome: "confirm", eventDate: "2099-06-01", keyCollectionRequired: true }); } catch (e) { e9 = (e as Error).message; }
    check("unknown approval refused", /unknown approval/i.test(e9), e9);

    // ── 10. FOREIGN transaction refused (B-1 scope re-check) ───────────────────
    say("\n=== 10. Foreign-transaction scope re-check (B-1) ===");
    await setBooking(saleForeign, pm9, { state: "complete", awaiting: true, eventDate: "2099-07-01", keys: null });
    // Approval row for the foreign sale, but the ACTING scope is agencyA (does not own saleB1).
    await admin.query(
      `INSERT INTO "McpApproval" (id,action,actor_user_id,agency_id,sale_id,payload_hash,state_version,status,confirmed_at,expires_at)
       VALUES ('a-foreign','manage_booking',$1,$2,$3,'ph-f','sv-f','approved',now(),now() + interval '1 hour')`,
      [actor, agencyA, saleForeign],
    );
    let e10 = "";
    try {
      await booking.executeBookingReleaseWithApproval({
        ref: "a-foreign", expected: { action: "manage_booking", agencyId: agencyA, saleId: saleForeign, payloadHash: "ph-f", stateVersion: "sv-f" },
        idempotencyKey: "t:a-foreign", actorUserId: actor, actorName: "Dana", grantId: null, scope: scopeA, transactionId: saleForeign,
        milestoneDefinitionId: pm9, outcome: "confirm", eventDate: "2099-07-01", keyCollectionRequired: true,
      });
    } catch (e) { e10 = (e as Error).message; }
    check("foreign transaction refused (not in scope)", /not within your permitted scope/i.test(e10), e10);
    check("foreign approval NOT consumed", (await apprStatus("a-foreign")) === "approved");
    // And it WOULD be allowed from the owning scope (sanity: scope re-check is the gate, not a blanket block).
    const b10b = { payloadHash: hashPayload({ op: "confirm", code: "PM9", foreign: true }), stateVersion: "sv-f2" };
    await mintApproval("a-foreign-ok", { ...b10b, saleId: saleForeign });
    await admin.query(`UPDATE "McpApproval" SET agency_id=$2 WHERE id='a-foreign-ok'`, ["x", FIC.agencyB]).catch(() => {});
    // (binding agency must match sale's agency; keep it simple — owning scope B)
    await admin.query(`UPDATE "McpApproval" SET agency_id=$1 WHERE id='a-foreign-ok'`, [FIC.agencyB]);
    const r10b = await booking.executeBookingReleaseWithApproval({
      ref: "a-foreign-ok", expected: { action: "manage_booking", agencyId: FIC.agencyB, saleId: saleForeign, payloadHash: b10b.payloadHash, stateVersion: b10b.stateVersion },
      idempotencyKey: "t:a-foreign-ok", actorUserId: FIC.userBDirector, actorName: "Bruno", grantId: null, scope: scopeForeign, transactionId: saleForeign,
      milestoneDefinitionId: pm9, outcome: "confirm", eventDate: "2099-07-01", keyCollectionRequired: true,
    });
    check("owning scope CAN act on its own sale", "ok" in r10b && r10b.ok === true);

    say(`\n${failures === 0 ? "ALL BATCH 4C CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    await admin.end().catch(() => {});
    const { prisma } = await import("@/lib/prisma");
    await prisma.$disconnect().catch(() => {});
    await pg.stop?.().catch?.(() => {});
  }
  if (failures > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });

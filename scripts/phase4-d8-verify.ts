// scripts/phase4-d8-verify.ts
//
// D-8 financial-core verification on the disposable embedded Postgres (real schema + db push), never
// staging/prod. Exercises the canonical billing-adjustment services + the reversal-path request-raise
// directly (no HTTP/MCP), covering the scenario matrix + safeguards: reversal raises a request and does
// NOT auto-credit; approve credits the ACTUAL issued line (never recompute) + clears billedAtExchange;
// uninvoiced approve clears without a credit; decline leaves the charge; withdraw; stale-guard;
// idempotent approve; £0-net (first-free) + external ring-fence raise NO request; D-8.5 completion-
// before-exchange guard; D-8.2 reconfirm auto-withdraw.
//
//   Run: node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-d8-verify.ts
//
// SCRIPTS_REGISTRY: Phase 4 D-8 verification; retain until Phase 4 closure; delete at Phase 4 close.
// Author: Connected Intelligence. Date: 2026-12-13.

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
    const { maybeStampExchange } = await import("@/lib/services/billing-trigger");
    const { billingMonthStart } = await import("@/lib/billing/period");
    const bax = await import("@/lib/services/billing-adjustment");

    const sale = FIC.saleA1, agencyA = FIC.agencyA, actor = FIC.userADirector;
    await admin.query(`INSERT INTO "ProgressionBusiness" (id,name,"isTsp","createdAt","updatedAt") VALUES ('progression_business_tsp','TSP',true,now(),now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`INSERT INTO "ProgressionBusiness" (id,name,"isTsp","createdAt","updatedAt") VALUES ('d8-ext','D8 External',false,now(),now()) ON CONFLICT (id) DO NOTHING`);
    const resetFile = async (cfg: Record<string, unknown>) => {
      await admin.query(`UPDATE "PropertyTransaction" SET "exchangedAt"=NULL,"billedAtExchange"=NULL,"priceAtExchange"=NULL,"firstOutsourcedFree"=false,"freeReason"=NULL,"serviceType"=COALESCE($2,"serviceType"),"freeOnExchange"=COALESCE($3,"freeOnExchange"),"isDemo"=COALESCE($4,"isDemo"),"progressionBusinessId"=$5,"businessPerSaleChargedAt"=$6,"pricingVersion"=$7,"isMigrated"=COALESCE($8,"isMigrated"),"purchasePrice"=COALESCE($9,"purchasePrice") WHERE id=$1`,
        [sale, cfg.serviceType ?? null, cfg.freeOnExchange ?? null, cfg.isDemo ?? null, cfg.progressionBusinessId ?? null, cfg.businessPerSaleChargedAt ?? null, cfg.pricingVersion ?? null, cfg.isMigrated ?? null, cfg.purchasePrice ?? null]);
      await admin.query(`DELETE FROM "BillingAdjustmentRequest" WHERE "transactionId"=$1`, [sale]);
      await admin.query(`DELETE FROM "CreditNote" WHERE "transactionId"=$1`, [sale]);
      await admin.query(`DELETE FROM "InvoiceLine" WHERE "transactionId"=$1`, [sale]);
    };
    const openReqs = async () => (await admin.query(`SELECT count(*)::int n FROM "BillingAdjustmentRequest" WHERE "transactionId"=$1 AND status IN ('pending','info_requested')`, [sale])).rows[0].n as number;
    const billed = async () => (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date | null;
    const creditCount = async () => (await admin.query(`SELECT count(*)::int n FROM "CreditNote" WHERE "transactionId"=$1`, [sale])).rows[0].n as number;
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=false, "feeTier"='standard' WHERE id=$1`, [agencyA]);

    // ── 1. Reverse a billed exchange: operational un-stamp + request raised, NO auto-credit ──
    say("\n=== 1. Reversal raises a pending request, does NOT auto-credit ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    const chargedAt1 = await billed();
    await prisma.$transaction(async (tx) => {
      await bax.reverseExchangeOperational(tx, sale);
      await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19", "PM26"], requestedByUserId: actor, reason: "test reverse" });
    });
    check("exchangedAt cleared (operational)", (await admin.query(`SELECT "exchangedAt" e FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].e === null);
    check("billedAtExchange KEPT (no auto billing reversal)", (await billed())?.getTime() === chargedAt1?.getTime());
    check("exactly ONE pending request raised", (await openReqs()) === 1);
    check("NO CreditNote auto-written", (await creditCount()) === 0);

    // ── 2. £0-net (first-outsourced-free) + external ring-fence raise NO request ──
    say("\n=== 2. £0-net + external raise NO request ===");
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=true WHERE id=$1`, [agencyA]);
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19"); // first-outsourced-free → billedAtExchange set, £0 net
    await prisma.$transaction((tx) => bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "x" }).then(() => {}));
    check("first-outsourced-free (£0 net) raises NO request", (await openReqs()) === 0);
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=false WHERE id=$1`, [agencyA]);
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: "d8-ext", businessPerSaleChargedAt: new Date("2026-01-10T00:00:00Z") });
    await maybeStampExchange(sale, "VM19"); // external ring-fence → billedAtExchange stays null
    await prisma.$transaction((tx) => bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "x" }).then(() => {}));
    check("external progression raises NO request (agency never billed)", (await openReqs()) === 0);
    check("external £5-at-add preserved", String((await admin.query(`SELECT "businessPerSaleChargedAt" p FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].p) === String(new Date("2026-01-10T00:00:00Z")));

    // ── 3. APPROVE pre-invoice → clears billedAtExchange, NO credit ──
    say("\n=== 3. Approve pre-invoice clears the charge, no credit ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    let reqId = "";
    await prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); reqId = (await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "r" }))!; });
    const r3 = await bax.approveBillingAdjustment(prisma, { requestId: reqId, adminUserId: "admin", decisionReason: "ok" });
    check("approve(pre-invoice): outcome=cleared, no credit", r3.ok && r3.outcome === "cleared" && (await creditCount()) === 0);
    check("approve(pre-invoice): billedAtExchange cleared", (await billed()) === null);
    check("approve(pre-invoice): request now approved, no longer open", (await openReqs()) === 0);
    const r3b = await bax.approveBillingAdjustment(prisma, { requestId: reqId, adminUserId: "admin" });
    check("approve is idempotent (second approve = not_open, no 2nd effect)", !r3b.ok && r3b.reason === "not_open" && (await creditCount()) === 0);

    // ── 4. APPROVE post-invoice → credits the ACTUAL issued line (not recompute), then clears ──
    say("\n=== 4. Approve post-invoice credits the ACTUAL issued line ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    const chargedAt4 = await billed();
    const monthStart = billingMonthStart(chargedAt4!);
    // Issue an invoice with a fee line whose stored amount DIFFERS from computeFee (prove we credit the
    // stored line, not a recompute — forward-compat with marginal pricing).
    const invId = "d8-inv";
    await admin.query(`INSERT INTO "Invoice" (id,"agencyId","monthStart",status,"createdAt","updatedAt") VALUES ($1,$2,$3,'issued',now(),now()) ON CONFLICT ("agencyId","monthStart") DO UPDATE SET status='issued'`, [invId, agencyA, monthStart]);
    const realInvId = (await admin.query(`SELECT id FROM "Invoice" WHERE "agencyId"=$1 AND "monthStart"=$2`, [agencyA, monthStart])).rows[0].id;
    await admin.query(`INSERT INTO "InvoiceLine" (id,"invoiceId","transactionId",kind,description,"amountPence","vatPence","totalPence","createdAt") VALUES ('d8-line',$1,$2,'outsourced_fee','Exchange fee',11111,0,11111,now())`, [realInvId, sale]);
    await prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); reqId = (await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "r" }))!; });
    const r4 = await bax.approveBillingAdjustment(prisma, { requestId: reqId, adminUserId: "admin" });
    check("approve(post-invoice): outcome=credited, amount == the ACTUAL stored line (11111), not a recompute", r4.ok && r4.outcome === "credited" && r4.amountPence === 11111);
    const cn4 = (await admin.query(`SELECT "amountPence" a FROM "CreditNote" WHERE "transactionId"=$1`, [sale])).rows;
    check("exactly ONE CreditNote for the actual line amount", cn4.length === 1 && cn4[0].a === 11111);
    check("approve(post-invoice): billedAtExchange cleared (D-8.1 — reconfirm will re-charge)", (await billed()) === null);

    // ── 5. DECLINE leaves the charge intact ──
    say("\n=== 5. Decline leaves the charge ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    const chargedAt5 = await billed();
    await prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); reqId = (await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "r" }))!; });
    const r5 = await bax.declineBillingAdjustment(prisma, { requestId: reqId, adminUserId: "admin", decisionReason: "fee stands" });
    check("decline: ok, charge INTACT (billedAtExchange kept), no credit", r5.ok && (await billed())?.getTime() === chargedAt5?.getTime() && (await creditCount()) === 0);
    check("decline: request no longer open", (await openReqs()) === 0);

    // ── 6. STALE guard: episode changed (billedAtExchange differs) → approve refuses, no credit ──
    say("\n=== 6. Stale guard ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    await prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); reqId = (await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "r" }))!; });
    // Simulate a re-exchange that mints a NEW billedAtExchange (different episode).
    await admin.query(`UPDATE "PropertyTransaction" SET "billedAtExchange"=now() + interval '1 hour' WHERE id=$1`, [sale]);
    const r6 = await bax.approveBillingAdjustment(prisma, { requestId: reqId, adminUserId: "admin" });
    check("approve on a changed episode = stale, no credit, no clear", !r6.ok && r6.reason === "stale" && (await creditCount()) === 0);

    // ── 7. WITHDRAW (D-8.2 reconfirm) ──
    say("\n=== 7. Withdraw open requests (reconfirm path) ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    await prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "r" }); });
    const w = await prisma.$transaction((tx) => bax.withdrawOpenExchangeAdjustments(tx, sale, "re-confirmed"));
    check("withdraw sets the open request to withdrawn (count 1), none left open", w === 1 && (await openReqs()) === 0);

    // ── 8. SLICE B — mandatory reason (server), permission-aware disclosure, respond-to-info ──
    say("\n=== 8. Slice B: mandatory reason + disclosure + respond-to-info ===");
    const { reverseMilestoneWithCascade, executeUndoMilestone } = await import("@/lib/services/milestones");
    const vm19 = (await admin.query(`SELECT id FROM "MilestoneDefinition" WHERE code='VM19' LIMIT 1`)).rows[0]?.id as string | undefined;
    check("VM19 definition present in seed (precondition)", !!vm19);

    // 8a. SERVER-SIDE mandatory reason — reversing exchange with NO reason is refused (both paths),
    //     BEFORE any mutation. This is the founder's "do not silently substitute a default" guarantee.
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    let threwReverse = "";
    if (vm19) {
      try { await reverseMilestoneWithCascade({ transactionId: sale, milestoneDefinitionId: vm19, completedById: actor, completedByName: "x" }); }
      catch (e) { threwReverse = (e as Error).message; }
    }
    check("reverseMilestoneWithCascade refuses exchange reversal with no reason", threwReverse === "EXCHANGE_REVERSAL_REASON_REQUIRED", threwReverse);
    check("the refusal happened BEFORE any mutation (exchange still stamped)", (await admin.query(`SELECT "exchangedAt" e FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].e !== null);
    let threwUndo = "";
    if (vm19) {
      try { await executeUndoMilestone({ transactionId: sale, milestoneDefinitionId: vm19, mode: "target_only", completedById: actor, completedByName: "x", reason: "   " }); }
      catch (e) { threwUndo = (e as Error).message; }
    }
    check("executeUndoMilestone refuses exchange reversal with a blank/whitespace reason", threwUndo === "EXCHANGE_REVERSAL_REASON_REQUIRED", threwUndo);

    // 8b. Permission-aware disclosure: a billed outsourced sale discloses the fee + 'does not remove'.
    const disc = await bax.describeExchangeReversalBilling(prisma, sale);
    check("disclosure: a billed sale will raise a request, amount known, >£0", disc.willRaiseRequest && disc.amountKnown && disc.amountPence > 0);
    check("disclosure note states the fee is not removed", /does not remove/i.test(disc.note));
    await resetFile({ serviceType: "self_managed", purchasePrice: 40000000, progressionBusinessId: null });
    const discSelf = await bax.describeExchangeReversalBilling(prisma, sale);
    check("disclosure: a never-billed (self-managed) sale raises no request", !discSelf.willRaiseRequest && discSelf.amountPence === 0);

    // 8c. Respond-to-info: agency-scoped, flips info_requested → pending, records the response;
    //     wrong agency = not_found; responding when not info_requested = not_open.
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    let rid = "";
    await prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); rid = (await bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "operator reason" }))!; });
    const respBeforeInfo = await bax.respondToInfoRequest(prisma, { requestId: rid, agencyId: agencyA, userId: actor, response: "early" });
    check("respond rejected while the request is still pending (not info_requested)", !respBeforeInfo.ok && respBeforeInfo.reason === "not_open");
    await bax.requestInfoBillingAdjustment(prisma, { requestId: rid, adminUserId: "admin", decisionReason: "Need the solicitor's note" });
    const respWrongAgency = await bax.respondToInfoRequest(prisma, { requestId: rid, agencyId: "some-other-agency", userId: "intruder", response: "hi" });
    check("respond from a DIFFERENT agency = not_found (tenant isolation)", !respWrongAgency.ok && respWrongAgency.reason === "not_found");
    const respOk = await bax.respondToInfoRequest(prisma, { requestId: rid, agencyId: agencyA, userId: actor, response: "Here is the completion statement." });
    const after = (await admin.query(`SELECT status, "requesterResponse" r FROM "BillingAdjustmentRequest" WHERE id=$1`, [rid])).rows[0];
    check("respond (owning agency): ok, status back to pending, response recorded", respOk.ok && after.status === "pending" && after.r === "Here is the completion statement.");

    // ── 9. REVIEW FIXES — cascade-aware reason guard + billing-position fingerprint (handler-level) ──
    say("\n=== 9. Indirect-cascade reason guard + billing fingerprint ===");
    const { assertExchangeReversalReason } = await import("@/lib/services/milestones");
    // 9a. The canonical guard enforces a reason when ANY code in the reversed set is an exchange code —
    //     including a DOWNSTREAM cascade code (VM19) alongside a non-exchange target (VM10). This is the
    //     exact gap: an indirect cascade reversal that reverses exchange must still carry a reason.
    const guardThrows = (codes: string[], reason: string) => { try { assertExchangeReversalReason(codes, reason); return ""; } catch (e) { return (e as Error).message; } };
    check("guard: cascade set [VM10,VM19] with NO reason is refused", guardThrows(["VM10", "VM19"], "") === "EXCHANGE_REVERSAL_REASON_REQUIRED");
    check("guard: cascade set [VM10,VM19] WITH a reason passes", guardThrows(["VM10", "VM19"], "contracts not exchanged") === "");
    check("guard: non-exchange set [VM10,VM11] needs no reason (ordinary reversal unaffected)", guardThrows(["VM10", "VM11"], "") === "");
    check("guard: whitespace-only reason on an exchange set is refused", guardThrows(["PM26"], "   ") === "EXCHANGE_REVERSAL_REASON_REQUIRED");

    // 9b. The billing fingerprint (bound into the MCP stateVersion) tracks the ACTUAL disclosed financial
    //     position: it changes when the net fee moves or the charge is cleared, so a stale approval is refused.
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    const discBilled = await bax.describeExchangeReversalBilling(prisma, sale);
    const fpBilled = bax.exchangeReversalBillingFingerprint(discBilled);
    check("fingerprint on a billed sale encodes willRaiseRequest + the £ amount", discBilled.willRaiseRequest && fpBilled === `1:1:${discBilled.amountPence}`, fpBilled);
    // Clear the charge (as an approval would) WITHOUT touching milestone positions → fingerprint MUST change.
    await admin.query(`UPDATE "PropertyTransaction" SET "billedAtExchange"=NULL,"priceAtExchange"=NULL WHERE id=$1`, [sale]);
    const discCleared = await bax.describeExchangeReversalBilling(prisma, sale);
    const fpCleared = bax.exchangeReversalBillingFingerprint(discCleared);
    check("fingerprint CHANGES when the charge is cleared (approval would go stale)", fpBilled !== fpCleared && !discCleared.willRaiseRequest, `${fpBilled} -> ${fpCleared}`);
    check("fingerprint is deterministic (same disclosure → same value)", bax.exchangeReversalBillingFingerprint(discBilled) === fpBilled);

    // ── 10. ACTUAL undo HANDLER (executeUndoMilestone) — reason enforcement, billing-summary return,
    //        and the supplied reason preserved in the append-only decision history (not generic "undo"). ──
    say("\n=== 10. executeUndoMilestone handler: reason enforcement + billing summary + decision reason ===");
    // executeUndoMilestone is already imported in §8.
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    const vm19Id = (await admin.query(`SELECT id FROM "MilestoneDefinition" WHERE code='VM19' LIMIT 1`)).rows[0]?.id as string;
    const pm26Id = (await admin.query(`SELECT id FROM "MilestoneDefinition" WHERE code='PM26' LIMIT 1`)).rows[0]?.id as string | undefined;
    // Ensure fresh VM19 (+ PM26) completion rows exist + complete (via Prisma, so defaults/@updatedAt apply).
    await prisma.milestoneCompletion.deleteMany({ where: { transactionId: sale, milestoneDefinitionId: { in: [vm19Id, pm26Id].filter(Boolean) as string[] } } });
    await prisma.milestoneCompletion.create({ data: { transactionId: sale, milestoneDefinitionId: vm19Id, state: "complete" } });
    if (pm26Id) await prisma.milestoneCompletion.create({ data: { transactionId: sale, milestoneDefinitionId: pm26Id, state: "complete" } });
    const vm19done = (await admin.query(`SELECT count(*)::int n FROM "MilestoneCompletion" WHERE "transactionId"=$1 AND "milestoneDefinitionId"=$2 AND state='complete'`, [sale, vm19Id])).rows[0].n as number;
    check("precondition: VM19 completion row is complete", vm19done === 1);

    // 10a — HANDLER enforces the mandatory reason (not just the helper): no reason → throws, no mutation.
    let undoNoReasonErr = "";
    try { await executeUndoMilestone({ transactionId: sale, milestoneDefinitionId: vm19Id, mode: "target_only", completedById: actor, completedByName: "x", reason: "" }); }
    catch (e) { undoNoReasonErr = (e as Error).message; }
    check("executeUndoMilestone refuses exchange reversal with NO reason (handler)", undoNoReasonErr === "EXCHANGE_REVERSAL_REASON_REQUIRED", undoNoReasonErr);
    check("the refusal left the exchange still stamped (pre-mutation guard)", ((await admin.query(`SELECT "exchangedAt" e FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].e) !== null);

    // 10b — WITH a reason: billing summary is returned, the request carries the reason, and the
    //        append-only EvidencePositionDecision carries the reason (the correction — not "undo").
    const undoReason = "Contracts had not actually exchanged — recorded in error.";
    const undoRes = await executeUndoMilestone({ transactionId: sale, milestoneDefinitionId: vm19Id, mode: "target_only", completedById: actor, completedByName: "x", reason: undoReason });
    check("undo handler returns a billing summary (raised + £ amount + note)", !!undoRes.billingAdjustment && undoRes.billingAdjustment.raised === true && undoRes.billingAdjustment.amountPence > 0, JSON.stringify(undoRes.billingAdjustment));
    const undoReq = (await admin.query(`SELECT reason FROM "BillingAdjustmentRequest" WHERE "transactionId"=$1 AND status='pending' ORDER BY "createdAt" DESC LIMIT 1`, [sale])).rows[0];
    check("the raised request carries the user's reason", undoReq?.reason === undoReason, undoReq?.reason);
    const undoDec = (await admin.query(`SELECT reason FROM "EvidencePositionDecision" WHERE "targetId"=$1 AND "positionFamily" ILIKE '%VM19%' ORDER BY seq DESC LIMIT 1`, [sale])).rows[0];
    check("VM19 decision history carries the reason, NOT generic 'undo'", undoDec?.reason === undoReason, undoDec?.reason);

    // ── 11. ACTUAL approval CONSUMPTION guard (consumeApprovalOnTx) — single-use, payload binding, staleness. ──
    // SCOPE NOTE: these use CONSTRUCTED payload/stateVersion values to prove the guard's binding + staleness
    // behaviour at the consumption layer. They do NOT reconstruct the live preview→execution binding (the
    // real payloadHash/stateVersion are derived by the tool handlers from the canonical projection + the
    // billing fingerprint). The full live preview-to-execution path is proven by NATIVE MCP acceptance,
    // not by this unit-level guard test.
    say("\n=== 11. approval consumption + payload binding + staleness (consumeApprovalOnTx) ===");
    const { consumeApprovalOnTx } = await import("@/lib/mcp/actions/persistence");
    const bind = { action: "undo_milestone", agencyId: agencyA, saleId: sale, payloadHash: "ph-fixed", stateVersion: "sv-fixed" };
    const mint = async (id: string) => admin.query(
      `INSERT INTO "McpApproval" (id,action,actor_user_id,agency_id,sale_id,payload_hash,state_version,status,confirmed_at,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,'approved',now(),now() + interval '1 hour')`,
      [id, bind.action, actor, bind.agencyId, bind.saleId, bind.payloadHash, bind.stateVersion]);

    // 11a — consume once (ok, marked executed), then replay (graceful no-op).
    await mint("appr-ok");
    const c1 = await prisma.$transaction((tx) => consumeApprovalOnTx(tx, { ref: "appr-ok", expected: bind, idempotencyKey: "idem-1", actorUserId: actor }, async () => "applied"));
    check("approval consumed once (ok)", "ok" in c1 && c1.ok === true);
    check("approval marked executed (single-use)", ((await admin.query(`SELECT status FROM "McpApproval" WHERE id='appr-ok'`)).rows[0].status) === "executed");
    const c2 = await prisma.$transaction((tx) => consumeApprovalOnTx(tx, { ref: "appr-ok", expected: bind, idempotencyKey: "idem-1b", actorUserId: actor }, async () => "applied-AGAIN"));
    check("re-consume of an executed approval is a replay no-op", "replay" in c2);

    // 11b — PAYLOAD binding: a changed payloadHash is refused (the resolution changed since preview).
    await mint("appr-pb");
    let pbErr = "";
    try { await prisma.$transaction((tx) => consumeApprovalOnTx(tx, { ref: "appr-pb", expected: { ...bind, payloadHash: "ph-DIFFERENT" }, idempotencyKey: "idem-2", actorUserId: actor }, async () => "x")); } catch (e) { pbErr = (e as Error).message; }
    check("payload-hash mismatch is refused (approval binding)", /payload mismatch/i.test(pbErr), pbErr);

    // 11c — STALENESS: a changed stateVersion (e.g. the financial position moved) is refused.
    await mint("appr-stale");
    let stErr = "";
    try { await prisma.$transaction((tx) => consumeApprovalOnTx(tx, { ref: "appr-stale", expected: { ...bind, stateVersion: "sv-CHANGED" }, idempotencyKey: "idem-3", actorUserId: actor }, async () => "x")); } catch (e) { stErr = (e as Error).message; }
    check("stateVersion change is refused as stale (financial-position staleness)", /stale/i.test(stErr), stErr);

    // ── 12. PERMISSION-AWARE disclosure — the exact policy the MCP execute response applies to scope the
    //        figure: a scope that cannot read the Agency row gets the FACT a request was raised but NO
    //        confidential figure/request id. (This is the agency-confidential-fee protection, finding 1.) ──
    say("\n=== 12. permission-aware billing disclosure (figure hidden when agency config unreadable) ===");
    await resetFile({ serviceType: "outsourced", purchasePrice: 40000000, progressionBusinessId: null });
    await maybeStampExchange(sale, "VM19");
    // Agency-visible (privileged executor): the figure IS disclosed.
    const discKnown = await bax.describeExchangeReversalBilling(prisma, sale);
    check("agency-visible scope: willRaiseRequest + amountKnown + a £ figure in the note", discKnown.willRaiseRequest && discKnown.amountKnown && discKnown.amountPence > 0 && /£/.test(discKnown.note), JSON.stringify({ known: discKnown.amountKnown, amt: discKnown.amountPence }));
    // Restricted scope that cannot read the Agency row (RLS-hidden) — simulate agency.findFirst → null,
    // exactly as the restricted MCP client behaves for an external/business scope. Same tx, no agency read.
    const txRow = await prisma.propertyTransaction.findUnique({ where: { id: sale }, select: { agencyId: true, billedAtExchange: true, priceAtExchange: true, serviceType: true, serviceTypeAtExchange: true, pricingVersion: true, firstOutsourcedFree: true } });
    const scopedFakeDb = { propertyTransaction: { findUnique: async () => txRow }, agency: { findFirst: async () => null } } as unknown as typeof prisma;
    const discHidden = await bax.describeExchangeReversalBilling(scopedFakeDb, sale);
    check("restricted scope: request still disclosed, but amountKnown=false and NO £ figure leaked", discHidden.willRaiseRequest && !discHidden.amountKnown && discHidden.amountPence === 0 && !/£\s?\d/.test(discHidden.note), JSON.stringify({ raise: discHidden.willRaiseRequest, known: discHidden.amountKnown, note: discHidden.note }));
    check("the approval-binding fingerprint carries no figure for a restricted scope (1:0:0)", bax.exchangeReversalBillingFingerprint(discHidden) === "1:0:0", bax.exchangeReversalBillingFingerprint(discHidden));

    // ── 13. D-8.5 completion-before-exchange guard — the EXPORTED canonical guard both MCP reversal
    //        PREVIEWS now call BEFORE minting (previously they minted an approval despite it). Same guard
    //        the execution call sites use; verifying it here proves what the previews now enforce. ──
    say("\n=== 13. D-8.5 guard enforced before mint (exported assertCompletionReversedBeforeExchange) ===");
    const { assertCompletionReversedBeforeExchange } = await import("@/lib/services/milestones");
    const vm20Id = (await admin.query(`SELECT id FROM "MilestoneDefinition" WHERE code='VM20' LIMIT 1`)).rows[0]?.id as string | undefined;
    const pm27Id = (await admin.query(`SELECT id FROM "MilestoneDefinition" WHERE code='PM27' LIMIT 1`)).rows[0]?.id as string | undefined;
    const compIds = [vm20Id, pm27Id].filter(Boolean) as string[];
    await prisma.milestoneCompletion.deleteMany({ where: { transactionId: sale, milestoneDefinitionId: { in: compIds } } });
    if (vm20Id) await prisma.milestoneCompletion.create({ data: { transactionId: sale, milestoneDefinitionId: vm20Id, state: "complete" } });
    if (pm27Id) await prisma.milestoneCompletion.create({ data: { transactionId: sale, milestoneDefinitionId: pm27Id, state: "complete" } });
    const guard = async (codes: string[]) => { try { await assertCompletionReversedBeforeExchange(prisma, sale, codes); return ""; } catch (e) { return (e as Error).message; } };
    check("completion complete + reverse [VM19,PM26] → REVERSE_COMPLETION_FIRST (both previews now refuse to mint)", (await guard(["VM19", "PM26"])) === "REVERSE_COMPLETION_FIRST");
    check("completion complete + non-exchange set [VM10] → allowed (ordinary reversal unaffected)", (await guard(["VM10"])) === "");
    await prisma.milestoneCompletion.updateMany({ where: { transactionId: sale, milestoneDefinitionId: { in: compIds } }, data: { state: "available" } });
    check("completion NOT complete + reverse [VM19,PM26] → allowed (guard is not over-broad)", (await guard(["VM19", "PM26"])) === "");

    await prisma.$disconnect();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }
  say(failures === 0 ? "\nALL D-8 CORE CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}
main().catch((e) => { console.error("d8-verify fatal:", (e as Error).stack ?? e); process.exit(1); });

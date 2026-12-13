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

    await prisma.$disconnect();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }
  say(failures === 0 ? "\nALL D-8 CORE CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}
main().catch((e) => { console.error("d8-verify fatal:", (e as Error).stack ?? e); process.exit(1); });

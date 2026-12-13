// scripts/phase4-d8-concurrency.ts
//
// D-8 financial-integrity + concurrency verification on the disposable embedded Postgres. Applies the
// RAW-SQL partial-unique index (the one `db push` does not create) to the embedded DB and proves it
// blocks duplicate OPEN requests — this is the logical proof of the staging constraint (the staging
// manual-apply plan is in doc 53). Also covers: concurrent approvals, reconfirm racing approval,
// invoice issuance between request and approval, repeated charge lifecycles in one month, multiple
// legitimate credits against distinct episodes, duplicate-credit prevention, and atomic decision+audit.
//
//   Run: node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-d8-concurrency.ts
//
// SCRIPTS_REGISTRY: D-8 concurrency/integrity verification; retain until Phase 4 closure. Author:
// Connected Intelligence. 2026-12-13.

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

  // Apply the raw-SQL partial-unique (mirror of the migration's final statement).
  await admin.query(`CREATE UNIQUE INDEX IF NOT EXISTS "BillingAdjustmentRequest_open_per_charge_uq" ON "BillingAdjustmentRequest"("transactionId","chargedAt") WHERE "status" IN ('pending','info_requested')`);
  say("  applied raw-SQL partial-unique index to the embedded DB");

  try {
    const { prisma } = await import("@/lib/prisma");
    const { maybeStampExchange } = await import("@/lib/services/billing-trigger");
    const { billingMonthStart } = await import("@/lib/billing/period");
    const bax = await import("@/lib/services/billing-adjustment");
    const sale = FIC.saleA1, agencyA = FIC.agencyA, actor = FIC.userADirector;
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=false, "feeTier"='standard', "vatRegisteredAt"=now(), "vatRateBps"=2000 WHERE id=$1`, [agencyA]);
    const resetFile = async () => {
      await admin.query(`UPDATE "PropertyTransaction" SET "exchangedAt"=NULL,"billedAtExchange"=NULL,"priceAtExchange"=NULL,"firstOutsourcedFree"=false,"serviceType"='outsourced',"progressionBusinessId"=NULL,"pricingVersion"=NULL,"purchasePrice"=40000000 WHERE id=$1`, [sale]);
      await admin.query(`DELETE FROM "BillingAdjustmentRequest" WHERE "transactionId"=$1`, [sale]);
      await admin.query(`DELETE FROM "CreditNote" WHERE "transactionId"=$1`, [sale]);
      await admin.query(`DELETE FROM "InvoiceLine" WHERE "transactionId"=$1`, [sale]);
    };
    const raise = () => prisma.$transaction(async (tx) => { await bax.reverseExchangeOperational(tx, sale); return bax.raiseExchangeReversalAdjustment(tx, { transactionId: sale, reversedCodes: ["VM19"], requestedByUserId: actor, reason: "r" }); });
    const creditCount = async () => (await admin.query(`SELECT count(*)::int n FROM "CreditNote" WHERE "transactionId"=$1`, [sale])).rows[0].n as number;
    const auditCount = async () => (await admin.query(`SELECT count(*)::int n FROM "AdminAuditLog" WHERE "targetType"='BillingAdjustmentRequest'`)).rows[0].n as number;
    const issueInvoice = async (chargedAt: Date, totalPence: number, vatPence: number) => {
      const monthStart = billingMonthStart(chargedAt);
      await admin.query(`INSERT INTO "Invoice" (id,"agencyId","monthStart",status,"createdAt","updatedAt") VALUES (gen_random_uuid()::text,$1,$2,'issued',now(),now()) ON CONFLICT ("agencyId","monthStart") DO UPDATE SET status='issued'`, [agencyA, monthStart]);
      const invId = (await admin.query(`SELECT id FROM "Invoice" WHERE "agencyId"=$1 AND "monthStart"=$2`, [agencyA, monthStart])).rows[0].id;
      // One fee line per (invoice, tx): clear any prior then insert the frozen issued line.
      await admin.query(`DELETE FROM "InvoiceLine" WHERE "invoiceId"=$1 AND "transactionId"=$2 AND kind IN ('in_house_fee','outsourced_fee')`, [invId, sale]);
      await admin.query(`INSERT INTO "InvoiceLine" (id,"invoiceId","transactionId",kind,description,"amountPence","vatPence","totalPence","createdAt") VALUES (gen_random_uuid()::text,$1,$2,'outsourced_fee','Exchange fee',$3::int,$4::int,$5::int,now())`, [invId, sale, totalPence, vatPence, totalPence + vatPence]);
      return invId;
    };

    // ── 1. DB partial-unique blocks a duplicate OPEN request for the same episode ──
    say("\n=== 1. DB partial-unique: duplicate OPEN request rejected ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const chargedAt = (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date;
    const id1 = await raise();
    // Force a second INSERT with the same (transactionId, chargedAt) bypassing the service guard → DB must reject.
    let dbBlocked = false;
    try {
      await admin.query(`INSERT INTO "BillingAdjustmentRequest" (id,kind,status,"agencyId","transactionId","milestoneCode","chargedAt","billingMonthStart","snapshotFeeAmountPence","requestedByUserId",reason,"createdAt","updatedAt") VALUES ('dup1','exchange_reversal','pending',$1,$2,'VM19',$3,$4,30000,$5,'dup',now(),now())`, [agencyA, sale, chargedAt, billingMonthStart(chargedAt), actor]);
    } catch { dbBlocked = true; }
    check("second OPEN request for the same (transactionId, chargedAt) is DB-rejected", dbBlocked);
    check("service raise() is idempotent — returns the existing open request id", (await raise()) === id1);

    // ── 2. Concurrent approvals: exactly one credit, one 'not_open' ──
    say("\n=== 2. Concurrent approvals ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const ca = (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date;
    await issueInvoice(ca, 25000, 5000);
    const rid = await raise();
    const [a1, a2] = await Promise.all([
      bax.approveBillingAdjustment(prisma, { requestId: rid!, adminUserId: "admin" }),
      bax.approveBillingAdjustment(prisma, { requestId: rid!, adminUserId: "admin" }),
    ]);
    const oks = [a1, a2].filter((r) => r.ok).length;
    check("exactly ONE approve succeeds under concurrency (other = not_open)", oks === 1);
    check("exactly ONE CreditNote created (no double-credit)", (await creditCount()) === 1);
    const cnAmt = (await admin.query(`SELECT "amountPence" a FROM "CreditNote" WHERE "transactionId"=$1`, [sale])).rows[0].a;
    check("credit uses the ACTUAL issued line total (25000+5000=30000), not a recompute", cnAmt === 30000);

    // ── 3. Invoice issued BETWEEN request and approval → credits (branch decided at approval) ──
    say("\n=== 3. Invoice issuance between request and approval ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const cb = (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date;
    const rid3 = await raise(); // raised while uninvoiced (building/absent)
    await issueInvoice(cb, 20000, 4000); // invoice issued AFTER the request
    const a3 = await bax.approveBillingAdjustment(prisma, { requestId: rid3!, adminUserId: "admin" });
    check("approve credits the now-issued line (branch decided at approval, safeguard 6)", a3.ok && a3.outcome === "credited" && a3.amountPence === 24000);

    // ── 4. Reconfirm withdraw racing approval: withdrawn → approve is not_open ──
    say("\n=== 4. Reconfirm-withdraw then approve ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const rid4 = await raise();
    await prisma.$transaction((tx) => bax.withdrawOpenExchangeAdjustments(tx, sale, "reconfirmed"));
    const a4 = await bax.approveBillingAdjustment(prisma, { requestId: rid4!, adminUserId: "admin" });
    check("after reconfirm-withdraw, approve = not_open, no credit", !a4.ok && (await creditCount()) === 0);

    // ── 5. Repeated charge lifecycle in one month + multiple distinct-episode credits ──
    say("\n=== 5. Repeated lifecycles / distinct episodes ===");
    await resetFile();
    // Episode 1: exchange + invoice + request + approve (credit) + clear.
    await maybeStampExchange(sale, "VM19");
    const e1 = (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date;
    await issueInvoice(e1, 25000, 5000);
    const r5a = await raise(); await bax.approveBillingAdjustment(prisma, { requestId: r5a!, adminUserId: "admin" });
    check("episode 1 approved → billedAtExchange cleared (D-8.1)", (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b === null);
    // Episode 2: re-exchange (new chargedAt), new invoice, request + approve.
    await new Promise((res) => setTimeout(res, 5));
    await maybeStampExchange(sale, "VM19");
    const e2 = (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date;
    check("episode 2 has a DISTINCT chargedAt", e2.getTime() !== e1.getTime());
    await issueInvoice(e2, 25000, 5000);
    const r5b = await raise(); const a5b = await bax.approveBillingAdjustment(prisma, { requestId: r5b!, adminUserId: "admin" });
    check("episode 2 credited independently (two distinct credits, no reuse)", a5b.ok && (await creditCount()) === 2);
    check("episode-1 request did NOT bind episode-2 (distinct rows)", r5a !== r5b);

    // ── 6. Atomic decision + audit ──
    say("\n=== 6. Atomic decision + audit ===");
    const auditBefore = await auditCount();
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const r6 = await raise();
    await bax.declineBillingAdjustment(prisma, { requestId: r6!, adminUserId: "admin", decisionReason: "stands" });
    check("decline wrote an AdminAuditLog row in the same commit", (await auditCount()) === auditBefore + 1);
    const st = (await admin.query(`SELECT status FROM "BillingAdjustmentRequest" WHERE id=$1`, [r6])).rows[0].status;
    check("declined status persisted; charge intact", st === "declined" && (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b !== null);

    // ══ 7. GENUINE concurrent races (Promise.all) — the three staging scenarios, run as real races on
    //       real Postgres (embedded). NOT sequential. Each asserts the invariant that survives ANY
    //       interleaving; the partial-unique + the conditional status-flip lock + the episode guard are
    //       what make the outcome safe under true concurrency. (To be re-run against staging once a DB
    //       connection is available — see doc 53 §13.) ══
    const openCount = async () => (await admin.query(`SELECT count(*)::int n FROM "BillingAdjustmentRequest" WHERE "transactionId"=$1 AND status IN ('pending','info_requested')`, [sale])).rows[0].n as number;
    const statusOf = async (id: string) => (await admin.query(`SELECT status FROM "BillingAdjustmentRequest" WHERE id=$1`, [id])).rows[0]?.status as string;
    const billed = async () => (await admin.query(`SELECT "billedAtExchange" b FROM "PropertyTransaction" WHERE id=$1`, [sale])).rows[0].b as Date | null;

    // 7a. CONCURRENT REVERSAL REQUESTS for the same episode → exactly ONE open request survives.
    say("\n=== 7a. GENUINE RACE: concurrent reversal requests (same episode) ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const race7a = await Promise.allSettled([raise(), raise(), raise()]);
    const fulfilled7a = race7a.filter((r) => r.status === "fulfilled").length;
    check("concurrent raises: exactly ONE OPEN request exists (partial-unique + guard hold)", (await openCount()) === 1);
    check("concurrent raises: no more than one distinct INSERT won (others deduped or DB-rejected)", fulfilled7a >= 1 && (await openCount()) === 1);

    // 7b. RECONFIRM (withdraw) racing APPROVAL on the SAME request → never both effects.
    say("\n=== 7b. GENUINE RACE: reconfirm-withdraw vs approve ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const cb7 = await billed();
    await issueInvoice(cb7!, 25000, 5000); // issued, so a winning approve would credit 30000
    const rid7b = (await raise())!;
    const [wR, aR] = await Promise.allSettled([
      prisma.$transaction((tx) => bax.withdrawOpenExchangeAdjustments(tx, sale, "reconfirmed")),
      bax.approveBillingAdjustment(prisma, { requestId: rid7b, adminUserId: "admin" }),
    ]);
    const st7b = await statusOf(rid7b);
    const credits7b = await creditCount();
    const approved7b = aR.status === "fulfilled" && aR.value.ok;
    check("race outcome is terminal: approved XOR withdrawn (never both, never still open)", st7b === "approved" || st7b === "withdrawn");
    check("credit exists IFF the approve won (no credit on a withdrawn request)", credits7b === (st7b === "approved" ? 1 : 0));
    check("billedAtExchange cleared IFF approved (D-8.1); kept if withdrawn-only", (await billed()) === null ? st7b === "approved" : st7b === "withdrawn", `status=${st7b} approvedResult=${approved7b}`);
    void wR;

    // 7c. INVOICE ISSUANCE racing APPROVAL → credit-the-actual-line OR clean clear, never a double-charge.
    say("\n=== 7c. GENUINE RACE: invoice issuance vs approve ===");
    await resetFile(); await maybeStampExchange(sale, "VM19");
    const cc7 = await billed();
    const rid7c = (await raise())!; // raised while uninvoiced
    const [, aR7c] = await Promise.allSettled([
      issueInvoice(cc7!, 20000, 4000), // issuance commits on the admin connection, concurrently
      bax.approveBillingAdjustment(prisma, { requestId: rid7c, adminUserId: "admin" }),
    ]);
    const okR7c = aR7c.status === "fulfilled" && aR7c.value.ok;
    const res7c = aR7c.status === "fulfilled" ? aR7c.value : null;
    const credits7c = await creditCount();
    check("approve succeeded exactly once", okR7c);
    check("outcome is EITHER credited(24000 actual line) OR cleared — never a recompute, never double", !!res7c && res7c.ok && ((res7c.outcome === "credited" && res7c.amountPence === 24000 && credits7c === 1) || (res7c.outcome === "cleared" && credits7c === 0)), res7c && res7c.ok ? `${res7c.outcome}/${res7c.amountPence ?? 0}` : "n/a");
    check("billedAtExchange cleared regardless (D-8.1)", (await billed()) === null);

    await prisma.$disconnect();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }
  say(failures === 0 ? "\nALL D-8 CONCURRENCY/INTEGRITY CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}
main().catch((e) => { console.error("d8-concurrency fatal:", (e as Error).stack ?? e); process.exit(1); });

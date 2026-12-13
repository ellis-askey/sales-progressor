// scripts/phase4b-exchange-verify.ts
//
// Phase 4 Batch 4B — focused canonical verification for the two carried-forward Batch-4A assertions
// and the exchange billing/reconciliation determinants, on the DISPOSABLE embedded Postgres (real
// schema + RLS), never staging/production. These exercise the NODE-SAFE canonical pieces directly:
//   • describeExchangeBilling (the MCP preview's billing source) MATCHES what maybeStampExchange
//     actually stamps — the carried FINANCIAL assertion, drift-proof against the write path;
//   • duplicate/re-confirm billing prevention (idempotent stamp);
//   • the external £5-at-add is preserved on exchange reversal; agency fee → CreditNote (post-invoice)
//     or cleared (pre-invoice) — the carried CreditNote assertion;
//   • exchange-readiness GATE state flips available on prereqs and re-locks on reversal — the carried
//     gate-state assertion.
// The full exchange FLOW (sweep + confirm + fan-out) and the D-3 confirm_milestone cap run through a
// server-only import graph (next/cache, next/headers via app/actions) and are verified in NATIVE
// acceptance, exactly like confirm_milestone / create_sale.
//
//   Run: node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4b-exchange-verify.ts
//
// SCRIPTS_REGISTRY: Phase 4 Batch 4B canonical verification; retain until Phase 4 closure (later
// batches touch exchange billing); delete at Phase 4 close. Author: Connected Intelligence. 2026-12-13.

process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";

const say = (s: string) => process.stdout.write(s + "\n");
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` -- ${detail}` : ""}`);
  if (!ok) failures++;
};

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  say("\nBringing up the disposable embedded Postgres (real schema, canonical seed)...");
  const pg = await startCanonicalPg({ log: (s) => say("  " + s) });
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { Client } = await import("pg");
  const admin = new Client({ connectionString: pg.superuserUrl });
  await admin.connect();

  try {
    const { prisma } = await import("@/lib/prisma");
    const { maybeStampExchange, describeExchangeBilling } = await import("@/lib/services/billing-trigger");

    const txId = FIC.saleA1;
    const agencyId = FIC.agencyA;

    // Helper: reset the file's exchange/billing fields + commercial config, then compare the billing
    // PREDICTION (describeExchangeBilling) against the ACTUAL post-stamp DB state (maybeStampExchange).
    async function resetFile(cfg: Partial<{ serviceType: string; freeOnExchange: boolean; isDemo: boolean; isMigrated: boolean; progressionBusinessId: string | null; businessPerSaleChargedAt: Date | null; pricingVersion: string | null; purchasePrice: number }>) {
      await admin.query(
        `UPDATE "PropertyTransaction" SET "exchangedAt"=NULL, "billedAtExchange"=NULL, "priceAtExchange"=NULL, "firstOutsourcedFree"=false, "freeReason"=NULL,
           "serviceType"=COALESCE($2,"serviceType"), "freeOnExchange"=COALESCE($3,"freeOnExchange"), "isDemo"=COALESCE($4,"isDemo"),
           "isMigrated"=COALESCE($5,"isMigrated"), "progressionBusinessId"=$6, "businessPerSaleChargedAt"=$7, "pricingVersion"=$8, "purchasePrice"=COALESCE($9,"purchasePrice")
         WHERE id=$1`,
        [txId, cfg.serviceType ?? null, cfg.freeOnExchange ?? null, cfg.isDemo ?? null, cfg.isMigrated ?? null,
         cfg.progressionBusinessId ?? null, cfg.businessPerSaleChargedAt ?? null, cfg.pricingVersion ?? null, cfg.purchasePrice ?? null],
      );
    }
    async function billedRow() {
      return (await admin.query(`SELECT "exchangedAt" IS NOT NULL AS exch, "billedAtExchange" IS NOT NULL AS billed, "priceAtExchange", "firstOutsourcedFree", "businessPerSaleChargedAt" FROM "PropertyTransaction" WHERE id=$1`, [txId])).rows[0];
    }

    // ═══ 1. FINANCIAL carried assertion: describeExchangeBilling PREDICTS maybeStampExchange ═══
    say("\n=== 1. Billing preview matches the actual stamp (carried 4A financial assertion) ===");
    // First, prove the first-outsourced-free giveaway is predicted correctly while the agency is still
    // eligible and saleA1 is its first outsourced exchange (kind=first-outsourced-free, £0 net, billed).
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=true, "feeTier"='standard' WHERE id=$1`, [agencyId]);
    await resetFile({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    const predFirstFree = await describeExchangeBilling(txId, prisma);
    check("first-outsourced-free predicted (eligible agency, first outsourced exchange): £0 net, still billed", predFirstFree.kind === "first-outsourced-free" && predFirstFree.amountPence === 0 && predFirstFree.willBillAgency, `kind=${predFirstFree.kind} amt=${predFirstFree.amountPence}`);
    // Now make the agency INELIGIBLE for the giveaway so the remaining outsourced scenarios exercise the
    // real band-fee path (the normal agency charge).
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=false WHERE id=$1`, [agencyId]);
    const scenarios: Array<{ name: string; cfg: Parameters<typeof resetFile>[0]; expectBilledAgency: boolean }> = [
      { name: "self-managed (free)", cfg: { serviceType: "self_managed", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null }, expectBilledAgency: false },
      { name: "outsourced sliding-scale (bills)", cfg: { serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 }, expectBilledAgency: true },
      { name: "trial freeOnExchange", cfg: { serviceType: "outsourced", freeOnExchange: true, isDemo: false, progressionBusinessId: null, pricingVersion: null }, expectBilledAgency: false },
      { name: "demo", cfg: { serviceType: "outsourced", isDemo: true, freeOnExchange: false, progressionBusinessId: null, pricingVersion: null }, expectBilledAgency: false },
    ];
    for (const sc of scenarios) {
      await resetFile(sc.cfg);
      const predicted = await describeExchangeBilling(txId, prisma);
      await maybeStampExchange(txId, "VM19", undefined); // actual canonical stamp
      const row = await billedRow();
      const actualBilled = !!row.billed;
      check(`[${sc.name}] describeExchangeBilling.willBillAgency === actual billedAtExchange`, predicted.willBillAgency === actualBilled && actualBilled === sc.expectBilledAgency, `predicted=${predicted.willBillAgency} actual=${actualBilled} kind=${predicted.kind}`);
      check(`[${sc.name}] exchangedAt stamped regardless of billing`, !!row.exch);
    }

    // Outsourced bill: assert the predicted amount equals the canonical computeFee amount actually used.
    await resetFile({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    const predOutsourced = await describeExchangeBilling(txId, prisma);
    const { computeFee } = await import("@/lib/billing/fee");
    const agencyRow = await prisma.agency.findUnique({ where: { id: agencyId }, select: { feeTier: true, legacyOutsourcedFeePence: true, vatRegisteredAt: true, vatRateBps: true } });
    const canonicalFee = computeFee("outsourced", 40000000, { vatRegisteredAt: agencyRow!.vatRegisteredAt, vatRateBps: agencyRow!.vatRateBps }, { feeTier: agencyRow!.feeTier, legacyOutsourcedFeePence: agencyRow!.legacyOutsourcedFeePence }, null);
    check("outsourced predicted amountPence === canonical computeFee", predOutsourced.amountPence === canonicalFee.totalPence, `${predOutsourced.amountPence} vs ${canonicalFee.totalPence}`);

    // ═══ 2. Duplicate / re-confirm billing prevention (idempotent stamp) ═══
    say("\n=== 2. Re-confirm does not double-charge (bilateral + retry idempotency) ===");
    await resetFile({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    await maybeStampExchange(txId, "VM19");
    const firstBilledAt = (await admin.query(`SELECT "billedAtExchange" FROM "PropertyTransaction" WHERE id=$1`, [txId])).rows[0].billedAtExchange;
    await maybeStampExchange(txId, "PM26"); // bilateral partner fire
    await maybeStampExchange(txId, "VM19"); // retry
    const secondBilledAt = (await admin.query(`SELECT "billedAtExchange" FROM "PropertyTransaction" WHERE id=$1`, [txId])).rows[0].billedAtExchange;
    check("billedAtExchange stamped once; bilateral + retry are no-ops", String(firstBilledAt) === String(secondBilledAt), `${firstBilledAt} vs ${secondBilledAt}`);
    const describeAfter = await describeExchangeBilling(txId, prisma);
    check("describeExchangeBilling reports already-billed (no second charge) after the stamp", describeAfter.alreadyBilled && describeAfter.kind === "already-billed");

    // ═══ 3. SUPERSEDED by D-8 (2026-12-13) ═══
    // The old automatic credit-note-on-reversal behaviour is REMOVED: reversing exchange no longer
    // auto-reverses billing. The financial reversal is now a TSP-approved billing adjustment —
    // verified by scripts/phase4-d8-verify.ts (reversal raises a request, no auto-credit; approve
    // credits the actual issued line / clears; decline; stale; £0/external skip; £5 preserved) and
    // scripts/phase4-d8-concurrency.ts (DB partial-unique, concurrent approvals, invoice-issued-
    // between, multiple distinct-episode credits, atomic decision+audit). Do NOT resume the old test.
    say("\n=== 3. (superseded by D-8 — see phase4-d8-verify.ts + phase4-d8-concurrency.ts) ===");

    // ═══ 4. GATE-state carried assertion: VM18 flips available when every vendor blocker clears, and
    //        stays shut while any blocker is incomplete ═══
    say("\n=== 4. Exchange-readiness gate opens only when every vendor blocker clears ===");
    await resetFile({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null });
    const { maybeUnlockExchangeGate } = await import("@/lib/services/milestones");
    const vm18 = (await prisma.milestoneDefinition.findFirst({ where: { code: "VM18" }, select: { id: true } }))!.id;
    const stateOf = async (defId: string) => (await prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: defId, buyerRoundId: null }, select: { state: true } }))?.state ?? "(none)";
    // The gate's real condition: every same-side blocksExchange milestone complete/not_required. Build
    // that fixture: create each vendor blocker complete (file-level, buyerRoundId null) + VM18 locked.
    // In the embedded seed blocksExchange DEFAULTS true for every def — including the gate/exchange/
    // completion steps, which in the real catalogue are NOT their own blockers. Mirror the real shape
    // for this fixture: the gate (VM18), exchange (VM19) and completion/post (VM20/VM21) are not
    // blockers; every earlier vendor step is. (The true production flags are exercised in native
    // acceptance.) Gate logic under test: it opens iff EVERY remaining blocker is complete/NR.
    await admin.query(`UPDATE "MilestoneDefinition" SET "blocksExchange"=false WHERE code IN ('VM18','VM19','VM20','VM21')`);
    const vendorBlockers = await prisma.milestoneDefinition.findMany({ where: { side: "vendor", blocksExchange: true }, select: { id: true, code: true } });
    // UPDATE-or-INSERT for a file-level (vendor, buyerRoundId NULL) completion row — the uniqueness is a
    // PARTIAL index so a plain ON CONFLICT target does not apply.
    const upsertState = async (defId: string, state: string) => {
      const r = await admin.query(`UPDATE "MilestoneCompletion" SET state=$3 WHERE "transactionId"=$1 AND "milestoneDefinitionId"=$2 AND "buyerRoundId" IS NULL`, [txId, defId, state]);
      if (r.rowCount === 0) await admin.query(`INSERT INTO "MilestoneCompletion" (id, "transactionId", "milestoneDefinitionId", state, "completedAt", "updatedAt", "buyerRoundId") VALUES (gen_random_uuid(),$1,$2,$3,now(),now(),NULL)`, [txId, defId, state]);
    };
    for (const b of vendorBlockers) await upsertState(b.id, "complete");
    await upsertState(vm18, "locked");
    const flippedOpen = await maybeUnlockExchangeGate(txId, "vendor", null, prisma, null).catch((e) => { say("    gate err: " + (e as Error).message); return false; });
    check("gate VM18 opens (locked -> available) when every vendor blocker is complete", flippedOpen === true && (await stateOf(vm18)) === "available", `flipped=${flippedOpen} state=${await stateOf(vm18)}`);
    // Now set one blocker back to incomplete + re-lock the gate: it must STAY shut.
    if (vendorBlockers[0]) await upsertState(vendorBlockers[0].id, "available");
    await upsertState(vm18, "locked");
    const flippedShut = await maybeUnlockExchangeGate(txId, "vendor", null, prisma, null).catch(() => false);
    check("gate stays shut while a vendor blocker is incomplete", flippedShut === false && (await stateOf(vm18)) === "locked", `flipped=${flippedShut} state=${await stateOf(vm18)}`);

    await prisma.$disconnect();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }

  say(failures === 0 ? "\nALL BATCH-4B CANONICAL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error("4b-verify fatal:", (e as Error).stack ?? e); process.exit(1); });

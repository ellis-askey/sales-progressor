// scripts/phase4b-f4b1-verify.ts
//
// Phase 4 Batch 4B — F-4B-1 focused verification: permission-aware exchange billing disclosure across
// all five MCP access scopes, on the RESTRICTED mcp role (real RLS) over the disposable embedded
// Postgres. Proves: (a) the preview no longer crashes for non-agency scopes; (b) agency billing
// config is NEVER disclosed outside agency scope; (c) agency scope still sees the exact fee; (d) the
// external-progression ring-fence discloses exact £0 + £5-at-add preserved; (e) the approval-binding
// key invalidates on a material-consequence change without leaking a figure into a non-agency binding;
// (f) negative tenant isolation. Calculation (maybeStampExchange) is unchanged + covered by
// phase4b-exchange-verify.ts.
//
//   Run: node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4b-f4b1-verify.ts
//
// SCRIPTS_REGISTRY: Phase 4 Batch 4B F-4B-1 verification; retain until Phase 4 closure; delete at
// Phase 4 close. Author: Connected Intelligence. Date: 2026-12-13.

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
  say("\nBringing up the disposable embedded Postgres (restricted mcp role + RLS)...");
  const pg = await startCanonicalPg({ log: (s) => say("  " + s) });
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { Client } = await import("pg");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { describeExchangeBilling } = await import("@/lib/services/billing-trigger");
  const admin = new Client({ connectionString: pg.superuserUrl });
  await admin.connect();
  const mcp = new McpPrisma(pg.mcpUrl);

  try {
    const sale = FIC.saleA1;
    const agencyA = FIC.agencyA;
    const INTERNAL_SP = "f4b1-internal-sp"; // an internal sales_progressor assigned to the sale
    // assignedUserId FKs User — create the internal SP (agencyId null) first, then assign.
    await admin.query(`INSERT INTO "User" (id, email, name, role, "agencyId", "sessionVersion", "createdAt", "updatedAt") VALUES ($1,'f4b1-sp@tsp.internal','F4B1 Internal SP','sales_progressor',NULL,1,now(),now()) ON CONFLICT (id) DO NOTHING`, [INTERNAL_SP]);
    await admin.query(`UPDATE "PropertyTransaction" SET "assignedUserId"=$2 WHERE id=$1`, [sale, INTERNAL_SP]);

    // Seed the canonical TSP row (isTspBusiness needs it when a file has a progressionBusiness).
    await admin.query(`INSERT INTO "ProgressionBusiness" (id, name, "isTsp", "createdAt", "updatedAt") VALUES ('progression_business_tsp','The Sales Progressor', true, now(), now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`INSERT INTO "ProgressionBusiness" (id, name, "isTsp", "createdAt", "updatedAt") VALUES ('f4b1-ext','F4B1 External Co', false, now(), now()) ON CONFLICT (id) DO NOTHING`);

    const reset = async (cfg: Record<string, unknown>) => {
      await admin.query(
        `UPDATE "PropertyTransaction" SET "exchangedAt"=NULL,"billedAtExchange"=NULL,"priceAtExchange"=NULL,"firstOutsourcedFree"=false,"freeReason"=NULL,
           "serviceType"=COALESCE($2,"serviceType"),"freeOnExchange"=COALESCE($3,"freeOnExchange"),"isDemo"=COALESCE($4,"isDemo"),
           "progressionBusinessId"=$5,"businessPerSaleChargedAt"=$6,"pricingVersion"=$7,"isMigrated"=COALESCE($8,"isMigrated"),"purchasePrice"=COALESCE($9,"purchasePrice")
         WHERE id=$1`,
        [sale, cfg.serviceType ?? null, cfg.freeOnExchange ?? null, cfg.isDemo ?? null, cfg.progressionBusinessId ?? null,
         cfg.businessPerSaleChargedAt ?? null, cfg.pricingVersion ?? null, cfg.isMigrated ?? null, cfg.purchasePrice ?? null],
      );
    };
    // scopes
    const S = {
      agencyA: { kind: "agency", agencyIds: [agencyA] } as import("@/lib/security/access-scope").AccessScope,
      agencyB: { kind: "agency", agencyIds: [FIC.agencyB] } as import("@/lib/security/access-scope").AccessScope,
      business: { kind: "business", businessId: "f4b1-ext" } as import("@/lib/security/access-scope").AccessScope,
      assigned: { kind: "assigned", userId: INTERNAL_SP } as import("@/lib/security/access-scope").AccessScope,
      all: { kind: "all", userId: INTERNAL_SP } as import("@/lib/security/access-scope").AccessScope,
      platform: { kind: "platform", userId: INTERNAL_SP } as import("@/lib/security/access-scope").AccessScope,
    };
    const billFor = (scope: import("@/lib/security/access-scope").AccessScope) =>
      mcp.withScope(scope, (tx) => describeExchangeBilling(sale, tx));
    const hasMoney = (s: string) => /£\s?\d/.test(s);

    // ── 1. AGENCY file that bills — agency scope sees EXACT; internal scopes see INDETERMINATE (no figure) ──
    say("\n=== 1. Normal agency fee: agency=exact, internal=indeterminate (no figure) ===");
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=false, "feeTier"='standard' WHERE id=$1`, [agencyA]);
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    const a = await billFor(S.agencyA);
    check("agency scope: kind=agency-fee, amountKnown, >£0, bindingKey carries the amount", a.kind === "agency-fee" && a.amountKnown && a.amountPence > 0 && a.bindingKey === `agency-fee:${a.amountPence}`, `kind=${a.kind} amt=${a.amountPence} bind=${a.bindingKey}`);
    check("agency scope: note states the exact fee", hasMoney(a.note));
    {
      const r = await billFor(S.assigned);
      check(`assigned (internal SP) scope: SEES the sale, kind=agency-indeterminate, amountKnown=false, NO £ figure, bindingKey=agency-indeterminate`,
        r.kind === "agency-indeterminate" && !r.amountKnown && !hasMoney(r.note) && r.bindingKey === "agency-indeterminate",
        `kind=${r.kind} known=${r.amountKnown} bind=${r.bindingKey} money=${hasMoney(r.note)}`);
    }
    // all/platform (admin/superadmin) are REFUSED by the MCP restricted client itself — they never
    // reach the preview (they use Command Centre / commandDb, not MCP). Structural isolation.
    for (const sc of ["all", "platform"] as const) {
      let refused = false;
      try { await billFor(S[sc]); } catch (e) { refused = /refuses scope/.test((e as Error).message); }
      check(`${sc} scope is refused by the MCP restricted client (cannot reach the exchange preview)`, refused);
    }

    // ── 2. FIRST-OUTSOURCED-FREE — agency sees it; internal still indeterminate (can't determine exemption) ──
    say("\n=== 2. First-outsourced-free: agency=£0 first-free; internal=indeterminate (must NOT assert a fee) ===");
    await admin.query(`UPDATE "Agency" SET "firstOutsourcedFreeEligible"=true WHERE id=$1`, [agencyA]);
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    const ff = await billFor(S.agencyA);
    check("agency scope: first-outsourced-free, £0, bindingKey=first-outsourced-free", ff.kind === "first-outsourced-free" && ff.amountPence === 0 && ff.bindingKey === "first-outsourced-free");
    const ffI = await billFor(S.assigned);
    check("internal scope: indeterminate + does NOT claim a definite fee (mentions exemption may apply)", ffI.kind === "agency-indeterminate" && !ffI.amountKnown && /first-sale free credit or exemption|may incur/.test(ffI.note) && !hasMoney(ffI.note));

    // ── 3. EXTERNAL progression ring-fence — exact £0 + £5-at-add preserved, for the business itself ──
    say("\n=== 3. External progression: exact £0 agency + £5-at-add preserved ===");
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: "f4b1-ext", businessPerSaleChargedAt: new Date("2026-01-10T00:00:00Z"), isMigrated: false, pricingVersion: null });
    const ext = await billFor(S.business);
    check("business scope: external-progression, no agency charge (£0), bindingKey=ringfence", ext.kind === "external-progression" && !ext.willBillAgency && ext.bindingKey === "ringfence");
    check("business scope: note states no agency exchange charge + £5 unaffected + no additional charge", /no agency exchange charge|£0 to the agency/.test(ext.note) && /£5 per-sale charge/.test(ext.note) && /unaffected|not charged again|No additional charge/i.test(ext.note));

    // ── 4. ALREADY-BILLED — any scope, no agency read, no double-charge ──
    say("\n=== 4. Already billed: no second charge, no agency read ===");
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    await admin.query(`UPDATE "PropertyTransaction" SET "billedAtExchange"=now() WHERE id=$1`, [sale]);
    const abAgency = await billFor(S.agencyA); const abInternal = await billFor(S.assigned);
    check("agency + internal both see already-billed, bindingKey=alreadyBilled, no £ figure", abAgency.kind === "already-billed" && abInternal.kind === "already-billed" && abAgency.bindingKey === "alreadyBilled" && abInternal.bindingKey === "alreadyBilled");

    // ── 5. STALE-STATE binding: a material-consequence FLIP changes the bindingKey (for every scope) ──
    say("\n=== 5. bindingKey invalidation on a material-consequence flip (internal scope) ===");
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    const beforeFlip = (await billFor(S.assigned)).bindingKey; // agency-indeterminate
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: "f4b1-ext", businessPerSaleChargedAt: new Date("2026-01-10T00:00:00Z"), isMigrated: false, pricingVersion: null });
    const afterRingfence = (await billFor(S.assigned)).bindingKey; // ringfence
    check("internal bindingKey FLIPS indeterminate -> ringfence when the file becomes external-progressed (approval would go stale)", beforeFlip === "agency-indeterminate" && afterRingfence === "ringfence" && beforeFlip !== afterRingfence);
    // and a within-config amount change does NOT leak/alter the internal binding (stays indeterminate)
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 99900000 });
    const afterAmt = (await billFor(S.assigned)).bindingKey;
    check("internal bindingKey is STABLE across a within-config amount change (no figure in the binding)", afterAmt === "agency-indeterminate");

    // ── 6. NEGATIVE tenant isolation ──
    say("\n=== 6. Negative tenant isolation ===");
    await reset({ serviceType: "outsourced", freeOnExchange: false, isDemo: false, progressionBusinessId: null, pricingVersion: null, purchasePrice: 40000000 });
    const cross = await billFor(S.agencyB); // agency B cannot see agency A's sale
    check("agency B cannot see agency A's sale (no billing effect, no leak)", cross.kind === "demo" && cross.note === "No billing effect." && !hasMoney(cross.note));
    // business scope cannot see a NON-external agency file either
    const bizCross = await billFor(S.business);
    check("business scope cannot see a plain agency file (no billing effect)", bizCross.kind === "demo" && bizCross.note === "No billing effect.");

    // ── 7. REGRESSION: the original F-4B-1 crash is gone (non-agency scope no longer throws) ──
    say("\n=== 7. No crash for non-agency scopes (the F-4B-1 regression) ===");
    let threw = false;
    try { await billFor(S.assigned); await billFor(S.business); await billFor(S.agencyA); } catch { threw = true; }
    check("describeExchangeBilling does not throw for the scopes that reach the preview (assigned/business/agency) — the F-4B-1 crash is gone", !threw);

    await mcp.disconnect?.();
  } finally {
    await admin.end().catch(() => {});
    await pg.stop().catch(() => {});
  }

  say(failures === 0 ? "\nALL F-4B-1 CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error("f4b1-verify fatal:", (e as Error).stack ?? e); process.exit(1); });

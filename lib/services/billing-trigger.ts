// lib/services/billing-trigger.ts
//
// Exchange-time hook for the payments model. Called from completeMilestone
// when a milestone with code VM19 or PM26 is recorded.
//
// VM19 and PM26 are bilateral pairs in completeMilestone's caller layer
// (confirmMilestoneAction wraps both completions in a single $transaction).
// So this helper fires TWICE per exchange: once for the primary (the side the
// user explicitly confirmed) and once for the bilateral partner. The
// idempotency guards below ensure the database state is identical regardless
// of which side fires first or whether the helper is called once or twice.
//
// Behaviour:
//   1. Set exchangedAt = now() if not already set. Fires for trial and paying
//      files alike — this is "did it exchange?" not "did it bill?".
//   2. If freeOnExchange = true → stop. Trial files exchange without billing.
//   3. If billedAtExchange is already set → stop. This is the bilateral
//      re-entry guard: the second completeMilestone call (whichever side it
//      is) sees the first call's write and is a no-op.
//   4. Otherwise: snapshot purchasePrice → priceAtExchange and set
//      billedAtExchange = now(). Billing reads from the snapshot months
//      later, so later edits to purchasePrice never alter what we bill.
//
// Concurrency: both writes use updateMany with a NULL guard in the WHERE
// clause, so even under a race (e.g. two confirmMilestoneAction calls
// firing concurrently) only one UPDATE succeeds. Postgres re-evaluates the
// WHERE clause after row-lock acquisition — the second statement matches 0
// rows and writes nothing.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { isTspBusiness } from "@/lib/progression/business";
import { claimFirstExchange } from "@/lib/billing/welcome-offer";
import { WELCOME_EXCHANGE_VERSION, isFlatFiftyVersion } from "@/lib/billing/pricing-version";
import { computeFee } from "@/lib/billing/fee";

export const EXCHANGE_CODES = new Set(["VM19", "PM26"]);

export async function maybeStampExchange(
  transactionId: string,
  milestoneCode: string,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  if (!EXCHANGE_CODES.has(milestoneCode)) return;

  const db = tx ?? prisma;

  const txn = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { freeOnExchange: true, purchasePrice: true, isDemo: true, serviceType: true, agencyId: true, progressionBusinessId: true, isMigrated: true, businessPerSaleChargedAt: true, pricingVersion: true },
  });
  if (!tx && txn?.pricingVersion === WELCOME_EXCHANGE_VERSION) {
    return prisma.$transaction(db => maybeStampExchange(transactionId,milestoneCode,db));
  }
  if (!txn) return; // defensive — completeMilestone shouldn't fire on a missing row

  const now = new Date();

  // 1. exchangedAt — always, race-safe via NULL guard in WHERE
  await db.propertyTransaction.updateMany({
    where: { id: transactionId, exchangedAt: null },
    data: { exchangedAt: now },
  });

  // 1b. Ring-fence external progression businesses (docs/active/progression-
  // businesses/10-signup-team-billing-spec.md, Arc B1). A file progressed by an
  // EXTERNAL progression business is billed to THAT business (its own per-sale
  // charge), never to the client's agency — the agency didn't buy TSP's
  // progression service, the progressor did. exchangedAt is stamped above (it
  // DID exchange); we stop before any agency billing, so billedAtExchange is
  // never set and the agency accrual (lib/billing/accrual.ts keys on
  // billedAtExchange) never picks it up. TSP files (progressionBusinessId = null)
  // and normal agency files fall through unchanged — isTspBusiness(null) returns
  // true with no query, so the common path pays no cost. (TSP's £5 per-sale charge
  // to the business is billed when the sale is ADDED, in createTransaction — not
  // here. The business's own rate-card fee to the agency IS at exchange, computed
  // off exchangedAt in lib/progression/business-client-invoice.ts.)
  if (!(await isTspBusiness(txn.progressionBusinessId))) {
    // Lock the sale price for the business's own rate-card invoice (audit F4): a
    // tiered/percent fee must not move if purchasePrice is edited after exchange.
    // Flat fees don't depend on price, but stamping unconditionally keeps the
    // invoice snapshot honest for every fee type. priceAtExchange is NOT a billing
    // trigger — agency accrual + the running total key on billedAtExchange, which is
    // never set here — so this stays fully ring-fenced. Race/bilateral-safe via the
    // NULL guard.
    await db.propertyTransaction.updateMany({
      where: { id: transactionId, priceAtExchange: null },
      data: { priceAtExchange: txn.purchasePrice },
    });
    // A brought-in (migrated) sale is NOT charged TSP's £5 at add — only if it
    // reaches exchange. Stamp the per-sale charge now so the next business billing
    // cron pushes it (idempotent via the NULL guard). Normal sales were stamped at
    // add in createTransaction and already have this set.
    if (txn.isMigrated && txn.businessPerSaleChargedAt == null) {
      await db.propertyTransaction.updateMany({
        where: { id: transactionId, businessPerSaleChargedAt: null },
        data: { businessPerSaleChargedAt: now },
      });
    }
    return;
  }

  // 2a. Demo showcase files never bill (guarding the source here keeps every
  // downstream billing reader safe — a demo never gets billedAtExchange set).
  if (txn.isDemo) return;

  // 2b. Self-progress is free (2026-08 model). A sale the agency runs itself
  // exchanges but is never billed — decided here by service type, so it holds
  // regardless of the frozen freeOnExchange stamp (which pre-dates this model).
  //
  // Outsourced-sunset exception: a flat-fifty file (stamped after the switch
  // flipped) bills £50 per exchange even when self-managed, so it must NOT take
  // this free early-return — it falls through to "bill normally" below, where
  // accrual values it at the flat fee via its pricingVersion. freeOnExchange
  // (the manual per-sale free grant) is still honoured at step 2 below.
  if (txn.serviceType === "self_managed" && !isFlatFiftyVersion(txn.pricingVersion)) return;

  // 2. Trial files exchange but don't bill
  if (txn.freeOnExchange) return;

  // One per agency, at actual exchange. Ignore the order the files were added.
  if (txn.pricingVersion === WELCOME_EXCHANGE_VERSION && !txn.isMigrated &&
      await claimFirstExchange(db, txn.agencyId, transactionId, now)) return;

  // 3. First outsourced file free (D3/D4/D5). The agency's FIRST outsourced
  //    file to reach exchange is on us; agencies that have already exchanged an
  //    outsourced file are grandfathered out (D3, new agencies only). Recorded
  //    as a normal bill PLUS a full-value CreditNote (D4) so the invoice shows
  //    "£X · first file free −£X = £0" — visible, not a silent zero. Consumed
  //    once, at exchange, and exchange is final (D5).
  //
  //    Concurrency: the count check is safe at current (pre-launch) scale — two
  //    outsourced files for the SAME agency exchanging in the same instant is
  //    the only race, and cannot happen yet. A DB-level guard (advisory lock on
  //    agencyId, so it never throws inside this shared exchange transaction) is
  //    the hardening before real volume — see the build log's deferred items.
  //
  //    Representation: the file gets billedAtExchange + priceAtExchange + the
  //    firstOutsourcedFree flag stamped. The £0 net and the visible "first file
  //    free" line are rendered from that flag by accrual and the running total
  //    (they zero the band fee for a flagged file), so no CreditNote is needed
  //    and nothing double-counts. The giveaway's value stays recoverable from
  //    freeReason + priceAtExchange for reporting.
  if (txn.serviceType === "outsourced" && !isFlatFiftyVersion(txn.pricingVersion)) {
    // Legacy fixed-fee agencies are grandfathered OUT of the first-outsourced-
    // free giveaway: their contract charges the fixed fee from their first
    // outsourced sale (matches the legacy Charges/Free-sales override in
    // lib/billing/terms-sections.ts). This also hardens the count below, which
    // excludes migrated files — without this guard, an agency whose outsourced
    // history is all imported/migrated could be mis-granted a free file on its
    // next real outsourced exchange.
    const agency = await db.agency.findUnique({
      where: { id: txn.agencyId },
      select: { feeTier: true, firstOutsourcedFreeEligible: true },
    });
    // Ineligible = legacy fee tier OR explicitly flagged out. The flag covers the
    // pre-existing agencies that were already outsourcing before this giveaway
    // existed — including standard-tier ones whose only exchanged outsourced
    // history is migrated/imported, which the count below would otherwise treat
    // as "no prior outsourced file" and wrongly grant a free file.
    const ineligible = agency?.feeTier === "legacy" || agency?.firstOutsourcedFreeEligible === false;
    const priorOutsourcedExchanged = ineligible
      ? 1 // force "not first" so an ineligible agency never gets the free file
      : await db.propertyTransaction.count({
          where: {
            agencyId: txn.agencyId,
            id: { not: transactionId },
            serviceType: "outsourced",
            exchangedAt: { not: null },
            isMigrated: false,
          },
        });
    if (priorOutsourcedExchanged === 0) {
      // Bilateral-safe via the NULL guard: the second fire matches 0 rows.
      await db.propertyTransaction.updateMany({
        where: { id: transactionId, billedAtExchange: null },
        data: {
          firstOutsourcedFree: true,
          freeReason: "first_outsourced_free",
          billedAtExchange: now,
          priceAtExchange: txn.purchasePrice,
          // Freeze the fee basis at exchange (audit BILL-001).
          serviceTypeAtExchange: txn.serviceType,
        },
      });
      return;
    }
  }

  // 4. Bill normally. Snapshot purchasePrice and stamp billing — race-safe and
  // bilateral-safe via NULL guard. Second call (bilateral partner OR concurrent
  // fire) matches 0 rows and writes nothing.
  await db.propertyTransaction.updateMany({
    where: {
      id: transactionId,
      billedAtExchange: null,
      freeOnExchange: false,
    },
    data: {
      billedAtExchange: now,
      priceAtExchange: txn.purchasePrice,
      // Freeze the fee basis at exchange (audit BILL-001).
      serviceTypeAtExchange: txn.serviceType,
    },
  });
}

// ─── Phase 4 Batch 4B — read-only billing PREVIEW ───────────────────────────────────────────────
//
// describeExchangeBilling predicts what maybeStampExchange WOULD do if the given exchange code were
// confirmed on this file now, WITHOUT writing anything. It is a READ-MIRROR of maybeStampExchange
// above — deliberately co-located in the canonical billing module (NOT in MCP), its branch order
// MUST stay in lockstep with maybeStampExchange, and the monetary amount is taken from the canonical
// computeFee, never recomputed. The MCP exchange preview surfaces this so the human sees the exact
// financial consequence for THIS file's commercial configuration before approving. A test asserts
// this prediction matches the actual post-confirm stamp, so any drift from maybeStampExchange is
// caught (the carried Batch-4A financial assertion).
export type ExchangeBillingOutcome = {
  willBillAgency: boolean;        // true only when a >£0 agency fee is KNOWN to apply (agency scope)
  amountPence: number;            // exact agency fee, only when known (0 otherwise)
  amountKnown: boolean;           // false when the agency's billing config is not visible to this scope
  alreadyBilled: boolean;         // billedAtExchange already set — re-confirm does NOT double-charge
  kind:
    | "already-billed"
    | "demo"
    | "trial-free"
    | "self-managed-free"
    | "external-progression"      // billed to the progression business, never the agency
    | "first-outsourced-free"
    | "agency-fee"
    | "agency-indeterminate";     // agency billing applies but its config is confidential to this scope
  note: string;                   // scope-appropriate, VOICE-safe consequence line
  businessPerSaleAtAdd: boolean;  // the external £5-at-add already taken (never re-charged at exchange)
  // The approval-binding component folded into the MCP stateVersion. It encodes EXACTLY what this
  // scope was shown and consented to — so a change to the APPROVED-VISIBLE consequence invalidates the
  // approval, without leaking any agency figure into a non-agency scope's binding. For agency scope it
  // includes the exact amount (they approved a figure); for a confidential scope it is the coarse
  // classification (they approved "a fee may apply, finalised on the invoice"), which a within-config
  // amount change does not alter — but a ring-fence / already-billed / free-vs-billable flip DOES.
  bindingKey: string;
};

// Separation of concerns (F-4B-1): the canonical CALCULATION of the real fee happens at EXECUTE on the
// privileged client (maybeStampExchange/computeFee) regardless of who previews. describeExchangeBilling
// is the PREVIEW read-mirror: it runs on the caller's (possibly restricted) client and DISCLOSES only
// what that scope is authorised to see. Agency billing config is confidential to the agency itself
// (matching the Invoice RLS: never exposed to external-business or internal scopes). So a scope that
// cannot read the Agency row (business / assigned / all / platform) is NEVER shown agency figures; it
// gets the ring-fence £0 (external files) or an honest "a fee may apply, finalised on the agency's
// invoice" (agency files). NO privileged fallback, NO agency-config exposure, NO RLS widening.
export async function describeExchangeBilling(
  transactionId: string,
  // Prisma.TransactionClient so the MCP preview can pass its restricted, scoped read client; the
  // ordinary caller/default uses the module client. (PrismaClient is assignable to TransactionClient.)
  db: Prisma.TransactionClient = prisma,
): Promise<ExchangeBillingOutcome> {
  // Scalars only — NEVER the required `agency` relation here (a scope that can't see the Agency row
  // would get a "required relation returned null" error). Agency config is read separately + optionally
  // in the one branch that needs it, tolerating RLS-null.
  const txn = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      freeOnExchange: true, purchasePrice: true, isDemo: true,
      serviceType: true, agencyId: true, progressionBusinessId: true, isMigrated: true,
      businessPerSaleChargedAt: true, pricingVersion: true, billedAtExchange: true,
    },
  });
  if (!txn) {
    return { willBillAgency: false, amountPence: 0, amountKnown: true, alreadyBilled: false, kind: "demo", note: "No billing effect.", businessPerSaleAtAdd: false, bindingKey: "none" };
  }

  // Already billed (bilateral re-entry / re-confirm after a prior exchange): never double-charges.
  if (txn.billedAtExchange != null) {
    return { willBillAgency: false, amountPence: 0, amountKnown: true, alreadyBilled: true, kind: "already-billed", businessPerSaleAtAdd: txn.businessPerSaleChargedAt != null, note: "This sale has already been billed for exchange; confirming again does not charge a second time.", bindingKey: "alreadyBilled" };
  }

  // External progression business: billed to the business (its own per-sale charge), NEVER the agency
  // (ring-fence, maybeStampExchange step 1b). The £0-to-agency here is a RULE outcome, not agency config
  // — safe to disclose to the external business itself. The £5-at-add status is the business's own
  // billing on its own sale. No agency read.
  if (!(await isTspBusiness(txn.progressionBusinessId))) {
    const perSaleNow = txn.isMigrated && txn.businessPerSaleChargedAt == null;
    return {
      willBillAgency: false, amountPence: 0, amountKnown: true, alreadyBilled: false, kind: "external-progression",
      businessPerSaleAtAdd: txn.businessPerSaleChargedAt != null,
      note: perSaleNow
        ? "Progressed by an external progression business: there is no agency exchange charge (£0 to the agency). This brought-in sale's £5 per-sale charge is recorded now (it was not taken when the sale was added). No additional charge."
        : "Progressed by an external progression business: there is no agency exchange charge (£0 to the agency). The £5 per-sale charge was already taken when the sale was added and is unaffected — no additional charge.",
      bindingKey: "ringfence",
    };
  }

  if (txn.isDemo) return { willBillAgency: false, amountPence: 0, amountKnown: true, alreadyBilled: false, kind: "demo", businessPerSaleAtAdd: false, note: "Demo file: never billed.", bindingKey: "demo" };

  if (txn.serviceType === "self_managed" && !isFlatFiftyVersion(txn.pricingVersion)) {
    return { willBillAgency: false, amountPence: 0, amountKnown: true, alreadyBilled: false, kind: "self-managed-free", businessPerSaleAtAdd: false, note: "The agency runs this sale itself, so exchange is not billed.", bindingKey: "self-free" };
  }
  if (txn.freeOnExchange) return { willBillAgency: false, amountPence: 0, amountKnown: true, alreadyBilled: false, kind: "trial-free", businessPerSaleAtAdd: false, note: "This file is on a free-at-exchange grant, so exchange is not billed.", bindingKey: "trial-free" };

  // A TSP/agency file that would bill the agency. The exact fee (and the first-outsourced-free
  // determination) depend on the AGENCY's confidential billing config. Read it on the SAME scoped
  // client — tolerating null (findFirst on Agency, NOT the required relation). Visible only to agency
  // scope (RLS mcp_agency_self keys on agency_ids); null for business/assigned/all/platform.
  const agency = await db.agency.findFirst({
    where: { id: txn.agencyId },
    select: { feeTier: true, legacyOutsourcedFeePence: true, firstOutsourcedFreeEligible: true, vatRegisteredAt: true, vatRateBps: true },
  });

  // The restricted preview client has no access to the private offer ledger.
  if (!agency || (db !== prisma && txn.pricingVersion === WELCOME_EXCHANGE_VERSION && !txn.isMigrated)) {
    // CONFIDENTIAL: this scope may not see the agency's billing config. Do NOT assert a definite fee —
    // first-outsourced-free or another exemption may apply but cannot be determined here. Disclose the
    // material possibility honestly; the exact outcome is finalised on the agency's invoice at execute.
    return {
      willBillAgency: false, amountPence: 0, amountKnown: false, alreadyBilled: false, kind: "agency-indeterminate",
      businessPerSaleAtAdd: false,
      note: "Recording exchange may incur the agency's standard exchange fee, applied on the agency's invoice (any first-sale free credit or exemption is applied there). The exact amount is the agency's confidential billing information and is not shown in this view.",
      // Coarse binding: the within-config amount / first-free-vs-fee distinction is NOT part of what
      // this scope saw, so it must not force staleness. A ring-fence / already-billed / free flip DOES
      // change the disclosed consequence and lands in a DIFFERENT branch (different bindingKey) → stale.
      bindingKey: "agency-indeterminate",
    };
  }

  // Agency scope — authorised to see its own figures. First-outsourced-free giveaway (mirrors step 3).
  if (txn.pricingVersion === WELCOME_EXCHANGE_VERSION && !txn.isMigrated) {
    const offer = await db.agencyExchangeOffer.findUnique({where:{agencyId:txn.agencyId}});
    if (offer && (!offer.awardedSaleId || offer.awardedSaleId === transactionId)) return {
      willBillAgency:false,amountPence:0,amountKnown:true,alreadyBilled:false,kind:"trial-free",
      businessPerSaleAtAdd:false,note:"The first sale your agency exchanges is free.",bindingKey:"first-agency-exchange"
    };
  }
  if (txn.serviceType === "outsourced" && !isFlatFiftyVersion(txn.pricingVersion)) {
    const ineligible = agency.feeTier === "legacy" || agency.firstOutsourcedFreeEligible === false;
    const priorOutsourcedExchanged = ineligible
      ? 1
      : await db.propertyTransaction.count({
          where: { agencyId: txn.agencyId, id: { not: transactionId }, serviceType: "outsourced", exchangedAt: { not: null }, isMigrated: false },
        });
    if (priorOutsourcedExchanged === 0) {
      return { willBillAgency: true, amountPence: 0, amountKnown: true, alreadyBilled: false, kind: "first-outsourced-free", businessPerSaleAtAdd: false, note: "This is the agency's first outsourced sale to reach exchange, so the exchange fee is on us: it is recorded then fully credited, showing as £0 on the invoice.", bindingKey: "first-outsourced-free" };
    }
  }

  // Bill normally — reuse the canonical fee (never recompute): priceAtExchange is stamped AT exchange
  // from purchasePrice, so preview off purchasePrice (what the stamp will capture).
  const fee = computeFee(
    txn.serviceType,
    txn.purchasePrice,
    { vatRegisteredAt: agency.vatRegisteredAt, vatRateBps: agency.vatRateBps },
    { feeTier: agency.feeTier, legacyOutsourcedFeePence: agency.legacyOutsourcedFeePence },
    txn.pricingVersion,
  );
  const gbp = (fee.totalPence / 100).toFixed(2);
  return {
    willBillAgency: fee.totalPence > 0, amountPence: fee.totalPence, amountKnown: true, alreadyBilled: false, kind: "agency-fee",
    businessPerSaleAtAdd: false,
    note: fee.totalPence > 0
      ? `Confirming exchange records the agency's exchange fee of £${gbp} (${fee.bandLabel}) on this month's invoice.`
      : "No agency exchange fee applies to this sale.",
    // Agency scope approved a specific figure, so bind it — a within-config fee change invalidates.
    bindingKey: `agency-fee:${fee.totalPence}`,
  };
}

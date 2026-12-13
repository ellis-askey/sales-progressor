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
import { isFlatFiftyVersion } from "@/lib/billing/pricing-version";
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
  willBillAgency: boolean;
  amountPence: number;          // the agency fee that will accrue (0 when free/not-billed)
  alreadyBilled: boolean;       // billedAtExchange already set — re-confirm does NOT double-charge
  kind:
    | "already-billed"
    | "demo"
    | "trial-free"
    | "self-managed-free"
    | "external-progression"    // billed to the progression business, never the agency
    | "first-outsourced-free"
    | "agency-fee";
  note: string;                 // plain-English, VOICE-safe consequence line
  businessPerSaleAtAdd: boolean; // the external £5-at-add already taken (never re-charged at exchange)
};

export async function describeExchangeBilling(
  transactionId: string,
  // Prisma.TransactionClient so the MCP preview can pass its restricted, scoped read client; the
  // ordinary caller/default uses the module client. (PrismaClient is assignable to TransactionClient.)
  db: Prisma.TransactionClient = prisma,
): Promise<ExchangeBillingOutcome> {
  const txn = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      freeOnExchange: true, purchasePrice: true, priceAtExchange: true, isDemo: true,
      serviceType: true, agencyId: true, progressionBusinessId: true, isMigrated: true,
      businessPerSaleChargedAt: true, pricingVersion: true, billedAtExchange: true,
      agency: { select: { feeTier: true, legacyOutsourcedFeePence: true, firstOutsourcedFreeEligible: true, vatRegisteredAt: true, vatRateBps: true } },
    },
  });
  if (!txn) {
    return { willBillAgency: false, amountPence: 0, alreadyBilled: false, kind: "demo", note: "No billing effect.", businessPerSaleAtAdd: false };
  }

  // Already billed (bilateral re-entry / re-confirm after a prior exchange): never double-charges.
  if (txn.billedAtExchange != null) {
    return { willBillAgency: false, amountPence: 0, alreadyBilled: true, kind: "already-billed", businessPerSaleAtAdd: txn.businessPerSaleChargedAt != null, note: "This sale has already been billed for exchange; confirming again does not charge a second time." };
  }

  // External progression business: billed to the business (its own per-sale charge), never the agency.
  // Mirrors maybeStampExchange step 1b (isTspBusiness guard). The £5-at-add was taken when the sale
  // was added (or deferred to here only for a migrated file); it is never a duplicate at exchange.
  if (!(await isTspBusiness(txn.progressionBusinessId))) {
    const perSaleNow = txn.isMigrated && txn.businessPerSaleChargedAt == null;
    return {
      willBillAgency: false, amountPence: 0, alreadyBilled: false, kind: "external-progression",
      businessPerSaleAtAdd: txn.businessPerSaleChargedAt != null,
      note: perSaleNow
        ? "Progressed by an external progression business: the agency is not charged. This brought-in sale's £5 per-sale charge to the progression business is recorded now (it was not taken at add)."
        : "Progressed by an external progression business: the agency is not charged at exchange. The £5 per-sale charge was already taken when the sale was added, so it is not charged again.",
    };
  }

  if (txn.isDemo) return { willBillAgency: false, amountPence: 0, alreadyBilled: false, kind: "demo", businessPerSaleAtAdd: false, note: "Demo file: never billed." };

  if (txn.serviceType === "self_managed" && !isFlatFiftyVersion(txn.pricingVersion)) {
    return { willBillAgency: false, amountPence: 0, alreadyBilled: false, kind: "self-managed-free", businessPerSaleAtAdd: false, note: "The agency runs this sale itself, so exchange is not billed." };
  }
  if (txn.freeOnExchange) return { willBillAgency: false, amountPence: 0, alreadyBilled: false, kind: "trial-free", businessPerSaleAtAdd: false, note: "This file is on a free-at-exchange grant, so exchange is not billed." };

  // First-outsourced-free giveaway (mirrors step 3). Eligibility gate first.
  if (txn.serviceType === "outsourced" && !isFlatFiftyVersion(txn.pricingVersion)) {
    const ineligible = txn.agency?.feeTier === "legacy" || txn.agency?.firstOutsourcedFreeEligible === false;
    const priorOutsourcedExchanged = ineligible
      ? 1
      : await db.propertyTransaction.count({
          where: { agencyId: txn.agencyId, id: { not: transactionId }, serviceType: "outsourced", exchangedAt: { not: null }, isMigrated: false },
        });
    if (priorOutsourcedExchanged === 0) {
      return { willBillAgency: true, amountPence: 0, alreadyBilled: false, kind: "first-outsourced-free", businessPerSaleAtAdd: false, note: "This is the agency's first outsourced sale to reach exchange, so the exchange fee is on us: it is recorded then fully credited, showing as £0 on the invoice." };
    }
  }

  // Bill normally — reuse the canonical fee (never recompute): priceAtExchange is stamped AT exchange
  // from purchasePrice, so preview off purchasePrice (what the stamp will capture).
  const fee = computeFee(
    txn.serviceType,
    txn.purchasePrice,
    txn.agency ? { vatRegisteredAt: txn.agency.vatRegisteredAt, vatRateBps: txn.agency.vatRateBps } : null,
    txn.agency ? { feeTier: txn.agency.feeTier, legacyOutsourcedFeePence: txn.agency.legacyOutsourcedFeePence } : null,
    txn.pricingVersion,
  );
  const gbp = (fee.totalPence / 100).toFixed(2);
  return {
    willBillAgency: fee.totalPence > 0, amountPence: fee.totalPence, alreadyBilled: false, kind: "agency-fee",
    businessPerSaleAtAdd: false,
    note: fee.totalPence > 0
      ? `Confirming exchange records the agency's exchange fee of £${gbp} (${fee.bandLabel}) on this month's invoice.`
      : "No agency exchange fee applies to this sale.",
  };
}

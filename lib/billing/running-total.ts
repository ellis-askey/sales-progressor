// lib/billing/running-total.ts
//
// The director-facing /agent/billing page reads from HERE, not from Invoice/
// InvoiceLine rows. The locked model says: "watch it build" must feel
// instant regardless of cron cadence. So the page query goes direct to the
// source of truth — PropertyTransaction rows with billedAtExchange in the
// current London billing month — and aggregates lines on the fly using the
// shared computeFee helper.
//
// The accrual cron (lib/billing/accrual.ts) writes durable InvoiceLine
// rows for billing history and Stripe issuance. Both reads come from the
// same underlying truth (the row's billedAtExchange + priceAtExchange +
// serviceType), so the page total and the issued invoice always agree.
// The cron is just a periodic aggregator for billing-history purposes.

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { billingMonthRange } from "@/lib/billing/period";
import { computeFee, type FeeKind } from "@/lib/billing/fee";

export type RunningTotalLine = {
  transactionId: string;
  propertyAddress: string;
  exchangedAt: Date;
  kind: FeeKind;
  bandLabel: string;
  /** Snapshot taken at exchange — immune to later edits of purchasePrice. */
  priceAtExchangePence: number | null;
  /** Ex-VAT when agency is VAT-registered; inclusive otherwise. */
  amountPence: number;
  vatPence: number;
  totalPence: number;
};

export type RunningTotal = {
  /** UTC instants for the London billing month boundary [start, end). */
  monthStart: Date;
  monthEnd: Date;
  lines: RunningTotalLine[];
  /** Sum of line.totalPence — the gross amount to charge. */
  totalPence: number;
  /** Sum of line.amountPence (ex-VAT when registered; equals totalPence otherwise). */
  subtotalPence: number;
  /** Sum of line.vatPence. Zero when not VAT-registered. */
  vatPence: number;
  inHouseCount: number;
  outsourcedCount: number;
  /** True iff agency is currently VAT-registered (drives UI breakdown). */
  vatActive: boolean;
  /** Trial-file exchanges this month — billedAtExchange null, exchangedAt set,
      freeOnExchange true. Surfaced for "value given away" visibility. */
  trialExchangeCount: number;
  /** What those trial files WOULD have charged at gross rates if not in trial.
      Useful for the founder's "trial cost" mental model. */
  trialValuePence: number;
  /** Sum of unapplied CreditNote.amountPence for this agency, regardless of
      when the credits were written. They'll be applied to the next building
      invoice run. Director-facing surface so credits are visible BEFORE the
      cron applies them. */
  pendingCreditPence: number;
};

export async function getCurrentMonthRunningTotal(agencyId: string, now: Date = new Date(), db: Prisma.TransactionClient = prisma): Promise<RunningTotal> {
  const { start, end } = billingMonthRange(now);

  // Pull the agency's VAT state + fee tier override once — both apply to all
  // this agency's lines. The fee tier handles legacy agencies (locked-in flat
  // fee instead of the £250/£300/£350 sliding scale); without it, the page
  // and the issued invoice would silently overcharge them.
  const agency = await db.agency.findUnique({
    where: { id: agencyId },
    select: {
      vatRegisteredAt: true,
      vatRateBps: true,
      feeTier: true,
      legacyOutsourcedFeePence: true,
    },
  });
  const vat = agency ?? null;
  const feeOverride = agency
    ? { feeTier: agency.feeTier, legacyOutsourcedFeePence: agency.legacyOutsourcedFeePence }
    : null;
  const vatActive = agency !== null && agency.vatRegisteredAt !== null && agency.vatRateBps !== null && agency.vatRateBps > 0;

  // Source of truth: PropertyTransaction rows that have a billing stamp in
  // this month. Trial-file exchanges leave billedAtExchange null and so
  // never appear here — they aren't "value given away" for billing
  // purposes either, they're just not billable.
  const rows = await db.propertyTransaction.findMany({
    where: {
      agencyId,
      billedAtExchange: { gte: start, lt: end },
    },
    select: {
      id: true,
      propertyAddress: true,
      serviceType: true,
      serviceTypeAtExchange: true,
      priceAtExchange: true,
      billedAtExchange: true,
      firstOutsourcedFree: true,
      pricingVersion: true,
    },
    orderBy: { billedAtExchange: "asc" },
  });

  let totalPence = 0;
  let subtotalPence = 0;
  let vatPence = 0;
  let inHouseCount = 0;
  let outsourcedCount = 0;
  const lines: RunningTotalLine[] = [];

  for (const r of rows) {
    // BILL-001: fee basis frozen at exchange so the running total matches the
    // issued invoice even if the service type is switched post-exchange.
    const fee = computeFee(r.serviceTypeAtExchange ?? r.serviceType, r.priceAtExchange, vat, feeOverride, r.pricingVersion);
    // First outsourced file free (D3/D4): bills its band but nets to £0 with a
    // clear "first file free" label, matching the durable invoice. Keeps the
    // live director total correct regardless of whether the accrual cron has run.
    const firstFree = r.firstOutsourcedFree;
    const amountPence = firstFree ? 0 : fee.amountPence;
    const vatPence_ = firstFree ? 0 : fee.vatPence;
    const totalPence_ = firstFree ? 0 : fee.totalPence;
    totalPence += totalPence_;
    subtotalPence += amountPence;
    vatPence += vatPence_;
    if (fee.kind === "in_house_fee") inHouseCount++;
    else outsourcedCount++;
    lines.push({
      transactionId: r.id,
      propertyAddress: r.propertyAddress,
      exchangedAt: r.billedAtExchange!, // non-null per WHERE clause
      kind: fee.kind,
      bandLabel: firstFree ? "Outsourced — First file free" : fee.bandLabel,
      priceAtExchangePence: r.priceAtExchange,
      amountPence,
      vatPence: vatPence_,
      totalPence: totalPence_,
    });
  }

  // Trial exchanges this month — value given away in the trial window.
  // freeOnExchange=true files exchange normally (exchangedAt set) but don't bill.
  const trialRows = await db.propertyTransaction.findMany({
    where: {
      agencyId,
      freeOnExchange: true,
      exchangedAt: { gte: start, lt: end },
    },
    select: { serviceType: true, priceAtExchange: true, purchasePrice: true, pricingVersion: true },
  });
  let trialValuePence = 0;
  for (const r of trialRows) {
    // priceAtExchange isn't set for trial files (PR 3 stops at exchangedAt for them),
    // so fall back to purchasePrice for the "would have charged" estimate.
    const fee = computeFee(r.serviceType, r.priceAtExchange ?? r.purchasePrice, vat, feeOverride, r.pricingVersion);
    trialValuePence += fee.totalPence;
  }

  // Pending credits — unapplied CreditNote rows for this agency, will apply
  // to the next building-invoice run.
  const creditAgg = await db.creditNote.aggregate({
    where: { agencyId, appliedAt: null },
    _sum: { amountPence: true },
  });
  const pendingCreditPence = creditAgg._sum.amountPence ?? 0;

  return {
    monthStart: start, monthEnd: end, lines, totalPence, subtotalPence, vatPence,
    inHouseCount, outsourcedCount, vatActive,
    trialExchangeCount: trialRows.length, trialValuePence,
    pendingCreditPence,
  };
}

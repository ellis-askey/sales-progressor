import "server-only";
import type { Prisma } from "@prisma/client";
import { getCurrentMonthRunningTotal } from "@/lib/billing/running-total";
import { getLifetimeMetrics } from "@/lib/billing/lifetime";
import { getActiveTermsVersion } from "@/lib/billing/acknowledgement";
import { outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { billingMonthKey } from "@/lib/billing/period";

// Account > Billing. Read the agency totals inside the same snapshot as
// the live membership and grant. Never fetch payment details from Stripe.
export async function agencyBilling(
  db: Prisma.TransactionClient,
  me: { role: string; agencyId: string | null; progressionBusinessId: string | null },
) {
  if (me.role !== "director" || !me.agencyId || me.progressionBusinessId) throw new Error();
  const agencyId = me.agencyId;
  const now = new Date();
  const [running, lifetime, terms, offer, historyCount] = await Promise.all([
    getCurrentMonthRunningTotal(agencyId, now, db),
    getLifetimeMetrics(agencyId, db),
    getActiveTermsVersion(now, db),
    outsourcedIntakeEnabled() ? null : db.agencyExchangeOffer.findUnique({
      where: { agencyId }, select: { awardedSaleId: true },
    }),
    db.invoice.count({ where: { agencyId, status: { in: ["issued", "paid", "failed"] } } }),
  ]);
  const ack = terms && await db.pricingAcknowledgement.findFirst({
    where: { agencyId, termsVersionId: terms.id },
    orderBy: { acknowledgedAt: "desc" }, select: { acknowledgedAt: true },
  });
  // Explicit projection. Never spread sale lines, terms text, pricing signatories or internal IDs.
  return { agencyBilling: {
    month: billingMonthKey(running.monthStart),
    current: {
      // Account hides Preview PDF when all three groups have no rows.
      previewAvailable: running.lines.length > 0 || running.trialExchangeCount > 0 || running.pendingCreditPence > 0,
      exchanges: running.lines.length, inHouse: running.inHouseCount, outsourced: running.outsourcedCount,
      trialExchanges: running.trialExchangeCount, subtotalPence: running.subtotalPence, vatPence: running.vatPence,
      beforeCreditPence: running.totalPence, pendingCreditPence: running.pendingCreditPence,
      afterCreditPence: running.totalPence - running.pendingCreditPence,
    },
    history: { invoiceCount: historyCount, billedLifetimePence: lifetime.billedLifetimePence,
      trialExchanges: lifetime.trialExchangeCountLifetime, savedViaTrialLifetimePence: lifetime.savedViaTrialLifetimePence },
    firstExchangeOffer: offer ? (offer.awardedSaleId ? "used" : "unused") : null,
    terms: terms ? { version: terms.versionTag, acknowledgedAt: ack?.acknowledgedAt.toISOString() ?? null } : null,
    note: "The agency’s current UK billing month can change. Pending credits are shown separately. Check recorded invoices with get_billing. Use Account › Billing in TSP for terms, charges and payment details. No payment has been made here.",
  } };
}

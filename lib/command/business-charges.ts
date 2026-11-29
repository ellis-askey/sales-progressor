// Command Centre read model for a progression business's per-sale (£5) charge
// timing. Brought-in ("migrated") sales carry no charge date until one is set,
// which decides WHICH monthly invoice their £5 rides (lib/progression/
// business-billing.ts + the daily business-billing cron). This surfaces those
// sales so the founder can set/defer the date from the Billing tab. Command-only
// (Law 8): reads go through commandDb.

import { commandDb } from "@/lib/command/prisma";

export type PerSaleChargeRow = {
  id: string;
  address: string;
  agencyName: string;
  chargedAtISO: string | null; // yyyy-mm-dd the £5 is dated to (which month it bills), or null = not set
  invoiced: boolean;           // already pushed to Stripe — locked, cannot be changed
  createdAtISO: string;        // the sale's (backdated) start, for context
};

/**
 * The business's brought-in sales and their per-sale charge state. Only migrated
 * sales appear (organic sales are charged automatically on add, nothing to set).
 * Drafts / withdrawn are excluded (they never bill); demo files excluded.
 */
export async function getBusinessPerSaleCharges(businessId: string): Promise<PerSaleChargeRow[]> {
  const txs = await commandDb.propertyTransaction.findMany({
    where: {
      progressionBusinessId: businessId,
      isMigrated: true,
      isDemo: false,
      status: { notIn: ["draft", "withdrawn"] },
    },
    orderBy: [{ businessPerSaleChargedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    select: {
      id: true,
      propertyAddress: true,
      createdAt: true,
      businessPerSaleChargedAt: true,
      businessPerSaleInvoicedAt: true,
      agency: { select: { name: true } },
    },
  });
  return txs.map((t) => ({
    id: t.id,
    address: t.propertyAddress,
    agencyName: t.agency?.name ?? "Unknown agency",
    chargedAtISO: t.businessPerSaleChargedAt ? t.businessPerSaleChargedAt.toISOString().slice(0, 10) : null,
    invoiced: t.businessPerSaleInvoicedAt != null,
    createdAtISO: t.createdAt.toISOString().slice(0, 10),
  }));
}

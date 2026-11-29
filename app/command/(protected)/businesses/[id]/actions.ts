"use server";

// Command Centre → progression business → Billing: set (or defer) the per-sale
// £5 charge date on a business's brought-in sales. This is the FIRST mutation on
// the otherwise read-only business workspace. Superadmin-only (Law 8), scoped to
// one business, and it refuses any sale already invoiced to Stripe (locked — the
// £5 is a committed line). The date chosen decides which monthly statement the
// £5 shows under; the nightly business-billing cron then pushes it to Stripe to
// ride the business's next subscription invoice.

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { commandDb } from "@/lib/command/prisma";
import { recordAdminActionSafe } from "@/lib/command/audit/write";

async function requireSuperadmin() {
  const session = await requireSession();
  if (session.user.role !== "superadmin") throw new Error("Forbidden");
  return session;
}

export type SetChargeDateResult = { ok: true; updated: number } | { ok: false; error: string };

export async function setPerSaleChargeDateAction(input: {
  businessId: string;
  saleIds: string[];
  dateISO: string; // yyyy-mm-dd
}): Promise<SetChargeDateResult> {
  const session = await requireSuperadmin();

  const { businessId, saleIds } = input;
  if (!Array.isArray(saleIds) || saleIds.length === 0) {
    return { ok: false, error: "Select at least one sale." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateISO)) {
    return { ok: false, error: "Pick a valid charge date." };
  }
  // Stored at midday UTC on the chosen day so the statement-month grouping (which
  // uses London-time month boundaries) can never slip to the wrong month, even if
  // a summer (BST) date is ever picked. Collection itself rides the next Stripe
  // invoice regardless of the stored day.
  const chargeDate = new Date(`${input.dateISO}T12:00:00.000Z`);
  if (Number.isNaN(chargeDate.getTime())) {
    return { ok: false, error: "Pick a valid charge date." };
  }

  // Only touch sales that belong to THIS business, are brought-in (migrated), and
  // are NOT yet invoiced. The invoicedAt-null guard is the safety rail: an
  // already-invoiced sale is a committed Stripe line and is never re-dated.
  const result = await commandDb.propertyTransaction.updateMany({
    where: {
      id: { in: saleIds },
      progressionBusinessId: businessId,
      isMigrated: true,
      isDemo: false,
      businessPerSaleInvoicedAt: null,
    },
    data: { businessPerSaleChargedAt: chargeDate },
  });

  await recordAdminActionSafe({
    adminUserId: session.user.id,
    action: "command.business_persale.set_charge_date",
    targetType: "progression_business",
    targetId: businessId,
    afterValue: { dateISO: input.dateISO, saleIds, updated: result.count },
  });

  revalidatePath(`/command/businesses/${businessId}`);
  return { ok: true, updated: result.count };
}

// lib/services/professional-assign.ts
//
// Scope+db-injectable professional-assignment services, extracted verbatim from the server
// actions in app/actions/transactions.ts so BOTH the UI action (session -> scope) and the MCP
// assign tools (actor -> scope, restricted tx) run ONE implementation. The services do the
// scoped read + invariant check + write and RETURN; the UI action keeps logActivity +
// revalidate, the MCP tool writes an inline audit note under the restricted tx. No parallel
// logic; no behaviour change on the UI path.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { resolveSolicitorReferralVat } from "@/lib/services/referral-vat";
import { solicitorPairViolation, solicitorHandlerRequiredMessage } from "@/lib/services/handover-readiness";

type Db = Prisma.TransactionClient | PrismaClient;

export type SolicitorPatch = {
  vendorSolicitorFirmId?: string | null;
  vendorSolicitorContactId?: string | null;
  purchaserSolicitorFirmId?: string | null;
  purchaserSolicitorContactId?: string | null;
  referredFirmId?: string | null;
  referralFee?: number | null;
};

/**
 * Apply a solicitor patch to a sale with the universal firm-needs-a-handler invariant,
 * the per-side merge (only the touched side is re-validated), and the clear-firm-clears-handler
 * rule — the exact canonical saveSolicitorsAction behaviour. Scope-guarded via the transaction.
 * referredFirmId/referralFee are the agency-income referral ledger (director-only in the UI);
 * the MCP assign path never passes them, so the VAT snapshot read is skipped entirely there.
 */
export async function saveSolicitorsForScope(
  transactionId: string,
  patch: SolicitorPatch,
  scope: AccessScope,
  db: Db = prisma,
): Promise<void> {
  const { referredFirmId, referralFee, ...solicitorPatch } = patch;
  const data: Record<string, unknown> = { ...solicitorPatch };
  if (referredFirmId !== undefined) {
    data.referredFirmId = referredFirmId;
    data.referralFee = referralFee ?? null;
  }

  const current = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      agencyId: true, referredFirmId: true,
      vendorSolicitorFirmId: true, vendorSolicitorContactId: true,
      purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true,
    },
  });
  if (!current) throw new Error("Transaction not found");

  // Snapshot the referral VAT from the firm's Partners default ONLY when the firm actually
  // changes — frozen at attach time. (MCP never reaches this; referredFirmId is undefined.)
  if (referredFirmId && referredFirmId !== current.referredFirmId) {
    data.referralFeeVat = await resolveSolicitorReferralVat(current.agencyId, referredFirmId);
  }
  const merged = (key: keyof typeof current) =>
    key in solicitorPatch ? (solicitorPatch as Record<string, string | null | undefined>)[key] ?? null : current[key];
  // Enforce the firm-needs-a-handler invariant only on the side this patch TOUCHES (see the
  // action's note re: stale pre-invariant data on the untouched side).
  const touchesVendor = "vendorSolicitorFirmId" in solicitorPatch || "vendorSolicitorContactId" in solicitorPatch;
  const touchesPurchaser = "purchaserSolicitorFirmId" in solicitorPatch || "purchaserSolicitorContactId" in solicitorPatch;
  if (touchesVendor && solicitorPairViolation(merged("vendorSolicitorFirmId"), merged("vendorSolicitorContactId"))) {
    throw new Error(solicitorHandlerRequiredMessage("seller"));
  }
  if (touchesPurchaser && solicitorPairViolation(merged("purchaserSolicitorFirmId"), merged("purchaserSolicitorContactId"))) {
    throw new Error(solicitorHandlerRequiredMessage("buyer"));
  }
  // Clearing a firm clears its handler too (only for the side being changed).
  if (touchesVendor && merged("vendorSolicitorFirmId") == null) data.vendorSolicitorContactId = null;
  if (touchesPurchaser && merged("purchaserSolicitorFirmId") == null) data.purchaserSolicitorContactId = null;

  const result = await db.propertyTransaction.updateMany({
    where: scopeOwnershipWhere(scope, transactionId),
    data,
  });
  if (result.count === 0) throw new Error("Transaction not found");
}

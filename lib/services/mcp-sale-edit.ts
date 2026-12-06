// lib/services/mcp-sale-edit.ts
//
// Phase 3 — scope+db-injectable cores for the MCP sale-AMENDMENT write tools, extracted
// verbatim from the server actions in app/actions/transactions.ts so BOTH the UI action
// (session -> scope) and the MCP amend tools (actor -> scope) run ONE implementation (the
// professional-assign.ts pattern). Each core does the scoped read + invariant check + write
// and RETURNS; the UI action keeps its logActivity + revalidate + role gate, the MCP bridge
// consumes the bound approval ATOMICALLY with the write (consumeApprovalOnTx) on the app
// client — PriceHistory / Referral ledger are not granted to the restricted tsp_mcp role, so
// these run on the app client exactly as the broker-assignment + chain-growth bridges do.
// Isolation is the app-layer gate: the approval binding is re-checked AND the core re-applies
// scopeOwnershipWhere, so a cross-scope transactionId writes nothing. No parallel business
// logic; no behaviour change on the UI path. Tenure / purchaseType / sharedOwnership /
// managedDevelopment (the milestone-cascading change) are NOT here — they run through the
// canonical confirmSaleDetailsAction (reused via its additive ctx), bridged in the tool file.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { resolveSolicitorReferralVat } from "@/lib/services/referral-vat";
import { syncReferralRow } from "@/lib/services/referrals";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";

type Db = Prisma.TransactionClient | PrismaClient;

// ── Sale price (stored in PENCE) ─────────────────────────────────────────────────
// Verbatim savePriceAction core: the buyer-round-attributed PriceHistory row + the audit
// internal note (only when the figure actually changes), then the update. Returns the prior
// figure so the caller can report the before/after.
export async function savePriceForScope(transactionId: string, purchasePrice: number, scope: AccessScope, actorUserId: string, db: Db = prisma): Promise<{ changed: boolean; oldPence: number | null }> {
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, purchasePrice: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error("Transaction not found");
  const changed = tx.purchasePrice !== purchasePrice;
  if (changed) {
    await db.priceHistory.create({ data: { transactionId, oldPrice: tx.purchasePrice, newPrice: purchasePrice, changedById: actorUserId, buyerRoundId: tx.activeBuyerRoundId } });
    const oldFmt = tx.purchasePrice ? `£${(tx.purchasePrice / 100).toLocaleString("en-GB")}` : "not set";
    const newFmt = `£${(purchasePrice / 100).toLocaleString("en-GB")}`;
    await db.outboundMessage.create({ data: { transactionId, type: "internal_note", contactIds: [], content: `Purchase price updated from ${oldFmt} to ${newFmt}.`, createdById: actorUserId, isAuditNote: true } });
  }
  await db.propertyTransaction.update({ where: { id: transactionId }, data: { purchasePrice } });
  return { changed, oldPence: tx.purchasePrice };
}

// ── Director-income solicitor referral (fee in PENCE) ────────────────────────────
// Verbatim saveReferralAction core (minus the role gate, which stays in the UI action /
// is enforced director-only by the MCP tool): VAT snapshot on firm change, the ledger
// dual-write with buyer/seller side inferred from the referred firm.
export type ReferralPatch = { referredFirmId: string | null; referralFee: number | null; referralFeeReceived: boolean };
export async function saveReferralForScope(transactionId: string, data: ReferralPatch, scope: AccessScope, db: Db = prisma): Promise<{ oldFeePence: number | null; oldFirmId: string | null }> {
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, agencyId: true, referredFirmId: true, referralFee: true, referralFeeVat: true, status: true, activeBuyerRoundId: true, purchaserSolicitorFirmId: true, vendorSolicitorFirmId: true },
  });
  if (!tx) throw new Error("Transaction not found");
  const referralFeeVat = data.referredFirmId && data.referredFirmId !== tx.referredFirmId
    ? await resolveSolicitorReferralVat(tx.agencyId, data.referredFirmId)
    : undefined;
  const upd = await db.propertyTransaction.updateMany({
    where: scopeOwnershipWhere(scope, transactionId),
    data: { referredFirmId: data.referredFirmId, referralFee: data.referralFee, referralFeeReceived: data.referralFeeReceived, ...(referralFeeVat ? { referralFeeVat } : {}) },
  });
  if (upd.count === 0) throw new Error("Transaction not found");
  const solKind = data.referredFirmId && data.referredFirmId === tx.purchaserSolicitorFirmId ? "buyer_solicitor" : "seller_solicitor";
  await syncReferralRow(db, {
    transactionId,
    buyerRoundId: solKind === "buyer_solicitor" ? tx.activeBuyerRoundId : null,
    kind: solKind,
    firmField: "solicitor",
    firmId: data.referredFirmId,
    feePence: data.referralFee,
    vat: referralFeeVat ?? tx.referralFeeVat,
    received: data.referralFeeReceived,
    earned: tx.status === "completed",
  });
  return { oldFeePence: tx.referralFee, oldFirmId: tx.referredFirmId };
}

// ── Share of freehold (leasehold-only; mutually exclusive with shared ownership) ─────
// Verbatim saveIsShareOfFreeholdAction core. Milestone-safe (leasehold pack steps are live
// either way), so no cascade — a plain flag write with the leasehold-only invariant.
export async function saveIsShareOfFreeholdForScope(transactionId: string, isShareOfFreehold: boolean, scope: AccessScope, db: Db = prisma): Promise<{ changed: boolean }> {
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, tenure: true, isShareOfFreehold: true, isSharedOwnership: true },
  });
  if (!tx) throw new Error("Transaction not found");
  if (tx.isShareOfFreehold === isShareOfFreehold) return { changed: false };
  if (isShareOfFreehold && tx.tenure !== "leasehold") throw new Error("Share of freehold only applies to leasehold properties");
  const upd = await db.propertyTransaction.updateMany({
    where: scopeOwnershipWhere(scope, transactionId),
    data: { isShareOfFreehold, ...(isShareOfFreehold ? { isSharedOwnership: false } : {}) },
  });
  if (upd.count === 0) throw new Error("Transaction not found");
  return { changed: true };
}

// ── Approval bridges (app client; approval consumed atomically with the write) ───────

export async function executePriceChangeWithApproval(
  params: { ref: string; expected: ApprovalBinding; idempotencyKey: string; actorUserId: string; grantId?: string | null; transactionId: string; purchasePrice: number; scope: AccessScope },
  db: PrismaClient = prisma,
): Promise<{ ok: true; changed: boolean; oldPence: number | null } | { replay: true }> {
  return db.$transaction(async (tx) => {
    let core: { changed: boolean; oldPence: number | null } = { changed: false, oldPence: null };
    const res = await consumeApprovalOnTx(tx, { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId }, async (innerTx) => {
      core = await savePriceForScope(params.transactionId, params.purchasePrice, params.scope, params.actorUserId, innerTx);
    });
    return "replay" in res ? { replay: true } : { ok: true, ...core };
  });
}

export async function executeReferralChangeWithApproval(
  params: { ref: string; expected: ApprovalBinding; idempotencyKey: string; actorUserId: string; grantId?: string | null; transactionId: string; data: ReferralPatch; scope: AccessScope },
  db: PrismaClient = prisma,
): Promise<{ ok: true } | { replay: true }> {
  return db.$transaction(async (tx) => {
    const res = await consumeApprovalOnTx(tx, { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId }, async (innerTx) => {
      await saveReferralForScope(params.transactionId, params.data, params.scope, innerTx);
      await innerTx.outboundMessage.create({ data: { transactionId: params.transactionId, type: "internal_note", contactIds: [], content: "Referral details updated.", createdById: params.actorUserId, isAuditNote: true } });
    });
    return "replay" in res ? { replay: true } : { ok: true };
  });
}

export async function executeShareOfFreeholdChangeWithApproval(
  params: { ref: string; expected: ApprovalBinding; idempotencyKey: string; actorUserId: string; grantId?: string | null; transactionId: string; isShareOfFreehold: boolean; scope: AccessScope },
  db: PrismaClient = prisma,
): Promise<{ ok: true; changed: boolean } | { replay: true }> {
  return db.$transaction(async (tx) => {
    let core = { changed: false };
    const res = await consumeApprovalOnTx(tx, { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId }, async (innerTx) => {
      core = await saveIsShareOfFreeholdForScope(params.transactionId, params.isShareOfFreehold, params.scope, innerTx);
      await innerTx.outboundMessage.create({ data: { transactionId: params.transactionId, type: "internal_note", contactIds: [], content: `Property type changed to ${params.isShareOfFreehold ? "share of freehold" : "standard leasehold"}.`, createdById: params.actorUserId, isAuditNote: true } });
    });
    return "replay" in res ? { replay: true } : { ok: true, ...core };
  });
}

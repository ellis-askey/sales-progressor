// lib/services/professional-assign.ts
//
// Scope+db-injectable professional-assignment services, extracted verbatim from the server
// actions in app/actions/transactions.ts so BOTH the UI action (session -> scope) and the MCP
// assign tools (actor -> scope, restricted tx) run ONE implementation. The services do the
// scoped read + invariant check + write and RETURN; the UI action keeps logActivity +
// revalidate, the MCP tool writes an inline audit note under the restricted tx. No parallel
// logic. Check each new professional against the directory at save time.

import { prisma } from "@/lib/prisma";
import { checkSelection, directoryChoice, type DirectoryChoice } from "./professional-selection";
import type { Prisma, PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { resolveSolicitorReferralVat, resolveBrokerReferralVat } from "@/lib/services/referral-vat";
import { syncReferralRow, isBrokerEarned } from "@/lib/services/referrals";
import { solicitorPairViolation, solicitorHandlerRequiredMessage } from "@/lib/services/handover-readiness";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";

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
  directory: Prisma.TransactionClient = db,
  reviewedSide?: { side: "vendor" | "purchaser"; version: string },
): Promise<void> {
  if ("$transaction" in db) return db.$transaction(tx => saveSolicitorsForScope(transactionId, patch, scope, tx));
  const { referredFirmId, referralFee, ...solicitorPatch } = patch;
  const data: Record<string, unknown> = { ...solicitorPatch };
  if (referredFirmId !== undefined) {
    data.referredFirmId = referredFirmId;
    data.referralFee = referralFee ?? null;
  }

  const current = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      agencyId: true, referredFirmId: true, isDemo: true,
      vendorSolicitorFirmId: true, vendorSolicitorContactId: true,
      purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true,
    },
  });
  if (!current) throw new Error("Transaction not found");
  if (reviewedSide) {
    const version = reviewedSide.side === "vendor"
      ? "v:" + (current.vendorSolicitorFirmId ?? "") + "/" + (current.vendorSolicitorContactId ?? "")
      : "p:" + (current.purchaserSolicitorFirmId ?? "") + "/" + (current.purchaserSolicitorContactId ?? "");
    if (current.isDemo || version !== reviewedSide.version) throw new Error("The sale has changed. Review the assignment again.");
  }

  // Snapshot the referral VAT from the firm's Partners default ONLY when the firm actually
  // changes — frozen at attach time. (MCP never reaches this; referredFirmId is undefined.)
  if (referredFirmId && referredFirmId !== current.referredFirmId) {
    if (!current.isDemo) await checkSelection(directory, "solicitor", referredFirmId);
    data.referralFeeVat = await resolveSolicitorReferralVat(current.agencyId, referredFirmId);
  }
  const merged = (key: keyof typeof solicitorPatch) =>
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

  if (!current.isDemo) {
    if ((patch.vendorSolicitorContactId && !merged("vendorSolicitorFirmId")) ||
        (patch.purchaserSolicitorContactId && !merged("purchaserSolicitorFirmId"))) {
      throw new Error("Choose the contact’s firm.");
    }
    if (touchesVendor && merged("vendorSolicitorFirmId")) {
      await checkSelection(directory, "solicitor", merged("vendorSolicitorFirmId"), merged("vendorSolicitorContactId"));
    }
    if (touchesPurchaser && merged("purchaserSolicitorFirmId")) {
      await checkSelection(directory, "solicitor", merged("purchaserSolicitorFirmId"), merged("purchaserSolicitorContactId"));
    }
  }
  const result = await db.propertyTransaction.updateMany({
    where: { ...scopeOwnershipWhere(scope, transactionId),
      ...(touchesVendor ? { vendorSolicitorFirmId: current.vendorSolicitorFirmId, vendorSolicitorContactId: current.vendorSolicitorContactId } : {}),
      ...(touchesPurchaser ? { purchaserSolicitorFirmId: current.purchaserSolicitorFirmId, purchaserSolicitorContactId: current.purchaserSolicitorContactId } : {}) },
    data,
  });
  if (result.count === 0) throw new Error("Transaction not found");
}

export type BrokerPatch = {
  brokerFirmId: string | null;
  brokerContactId: string | null;
  brokerReferralFee: number | null;
  brokerReferralFeeReceived: boolean;
  purchaserBrokerReferral?: boolean;
};

/**
 * Apply a broker patch to a sale, verbatim from saveBrokerReferralAction: the progressor
 * fee-write guard (a progressor may set broker IDENTITY but never the agency FEE), the VAT
 * snapshot on firm change, the per-side onward/buyer columns, and the referral-ledger
 * dual-write (syncReferralRow). `isProgressor` is passed by the caller (the UI action from the
 * session role; the MCP assign tool always passes true, so it is attach-only and never writes
 * the fee). Scope-guarded via the transaction.
 */
export async function saveBrokerReferralForScope(
  transactionId: string,
  data: BrokerPatch,
  side: "purchaser" | "vendor",
  isProgressor: boolean,
  scope: AccessScope,
  db: Db = prisma,
  reviewedVersion?: string,
): Promise<void> {
  if ("$transaction" in db) return db.$transaction(inner =>
    saveBrokerReferralForScope(transactionId, data, side, isProgressor, scope, inner, reviewedVersion));
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true, agencyId: true, isDemo: true, brokerFirmId: true, onwardBrokerFirmId: true,
      brokerContactId: true, onwardBrokerContactId: true,
      activeBuyerRoundId: true, brokerReferralFeeVat: true, onwardBrokerReferralFeeVat: true,
      brokerReferralFee: true, brokerReferralFeeReceived: true,
      onwardBrokerReferralFee: true, onwardBrokerReferralFeeReceived: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");

  const currentFirmId = side === "vendor" ? tx.onwardBrokerFirmId : tx.brokerFirmId;
  const currentPerson = side === "vendor" ? tx.onwardBrokerContactId : tx.brokerContactId;
  if (reviewedVersion !== undefined) {
    const version = (side === "vendor" ? "on:" : "by:") + (currentFirmId ?? "") + "/" + (currentPerson ?? "");
    if (tx.isDemo || version !== reviewedVersion) throw new Error("The sale has changed. Review the broker again.");
  }
  if (data.brokerFirmId === undefined || data.brokerContactId === undefined) {
    throw new Error("Choose a broker firm and check the contact.");
  }
  if (!tx.isDemo && (data.brokerFirmId !== currentFirmId || data.brokerContactId !== currentPerson)) {
    await checkSelection(db, "broker", data.brokerFirmId, data.brokerContactId);
  }
  // A progressor may set identity but never the fee; when a progressor SETS a broker, leave the
  // fee + VAT columns untouched so an existing agency fee survives.
  const writeFee = !isProgressor || data.brokerFirmId == null;
  const brokerReferralVat = writeFee && data.brokerFirmId && data.brokerFirmId !== currentFirmId
    ? await resolveBrokerReferralVat(tx.agencyId)
    : undefined;

  const updateData = side === "vendor"
    ? {
        onwardBrokerFirmId: data.brokerFirmId,
        onwardBrokerContactId: data.brokerContactId,
        ...(writeFee ? { onwardBrokerReferralFee: data.brokerReferralFee, onwardBrokerReferralFeeReceived: data.brokerReferralFeeReceived } : {}),
        ...(brokerReferralVat ? { onwardBrokerReferralFeeVat: brokerReferralVat } : {}),
        ...(data.purchaserBrokerReferral !== undefined ? { onwardBrokerReferral: data.purchaserBrokerReferral } : {}),
      }
    : {
        brokerFirmId: data.brokerFirmId,
        brokerContactId: data.brokerContactId,
        ...(writeFee ? { brokerReferralFee: data.brokerReferralFee, brokerReferralFeeReceived: data.brokerReferralFeeReceived } : {}),
        ...(brokerReferralVat ? { brokerReferralFeeVat: brokerReferralVat } : {}),
        ...(data.purchaserBrokerReferral !== undefined ? { purchaserBrokerReferral: data.purchaserBrokerReferral } : {}),
      };

  const upd = await db.propertyTransaction.updateMany({
    where: { ...scopeOwnershipWhere(scope, transactionId),
      ...(side === "vendor" ? { onwardBrokerFirmId: currentFirmId, onwardBrokerContactId: currentPerson }
        : { brokerFirmId: currentFirmId, brokerContactId: currentPerson, activeBuyerRoundId: tx.activeBuyerRoundId }) },
    data: updateData,
  });
  if (upd.count === 0) throw new Error("Transaction not found");

  await syncReferralRow(db, {
    transactionId,
    buyerRoundId: side === "vendor" ? null : tx.activeBuyerRoundId,
    kind: side === "vendor" ? "onward_broker" : "buyer_broker",
    firmField: "broker",
    firmId: data.brokerFirmId,
    contactId: data.brokerContactId,
    feePence: writeFee ? data.brokerReferralFee : (side === "vendor" ? tx.onwardBrokerReferralFee : tx.brokerReferralFee),
    vat: brokerReferralVat ?? (side === "vendor" ? tx.onwardBrokerReferralFeeVat : tx.brokerReferralFeeVat),
    received: writeFee ? data.brokerReferralFeeReceived : (side === "vendor" ? tx.onwardBrokerReferralFeeReceived : tx.brokerReferralFeeReceived),
    earned: side === "vendor" ? false : await isBrokerEarned(db, transactionId, tx.activeBuyerRoundId),
  });
}

/**
 * Execute an approved MCP broker assignment on the privileged app client. BrokerFirm is a
 * global directory and syncReferralRow reads it + writes the Referral ledger, which the
 * restricted tsp_mcp role is not granted; this runs on the app client exactly as the chain
 * controlled-reapplication path does. Isolation is the app-layer gate: the approval binding is
 * re-checked here (consumeApprovalOnTx) AND saveBrokerReferralForScope re-applies
 * scopeOwnershipWhere, so a cross-scope transactionId writes nothing. Attach-only
 * (isProgressor=true => never writes the fee). `db` is injected in tests (the embedded DB).
 */
export async function executeBrokerAssignmentWithApproval(
  params: {
    ref: string;
    expected: ApprovalBinding;
    idempotencyKey: string;
    actorUserId: string;
    grantId?: string | null;
    transactionId: string;
    data: BrokerPatch;
    side: "purchaser" | "vendor";
    scope: AccessScope;
    noteContent: string;
    choice: DirectoryChoice;
  },
  db: PrismaClient = prisma,
): Promise<{ ok: true } | { replay: true }> {
  return db.$transaction(async (tx) => {
    const res = await consumeApprovalOnTx(
      tx,
      { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId },
      async (innerTx) => {
        const current = await directoryChoice("broker", params.data.brokerFirmId!, params.data.brokerContactId!, innerTx);
        if (JSON.stringify(current) !== JSON.stringify(params.choice)) throw new Error("Review the broker again.");
        await saveBrokerReferralForScope(params.transactionId, params.data, params.side, true, params.scope, innerTx, params.expected.stateVersion);
        await innerTx.outboundMessage.create({ data: { transactionId: params.transactionId, type: "internal_note", contactIds: [], content: params.noteContent, createdById: params.actorUserId, isAuditNote: true } });
      },
    );
    return "replay" in res ? { replay: true } : { ok: true };
  });
}

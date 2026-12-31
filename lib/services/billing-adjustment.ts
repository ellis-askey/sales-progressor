// lib/services/billing-adjustment.ts
//
// Phase 4 / D-8 — exchange reversal → TSP-reviewed billing adjustment (canonical services).
//
// Reversing exchange corrects the OPERATIONAL position immediately (clear exchangedAt) but no longer
// auto-reverses billing. Where a real >£0 agency charge exists, `raiseExchangeReversalAdjustment`
// records a PENDING `BillingAdjustmentRequest` in the SAME transaction as the operational reversal
// (safeguard 1, atomic). A Command Centre superadmin later approves or declines; the approval executor
// here applies the canonical financial reversal — crediting the ACTUAL issued invoice line amounts
// (never recomputing — safeguard 2) or clearing an uninvoiced charge — with the branch decided at
// APPROVAL time (safeguard 6) and bound to the specific charge episode (transactionId + chargedAt —
// safeguard 3). All mutations are transactional + idempotent (safeguard 5). Approver AUTHORITY
// (superadmin-only; never the agency/business, never via MCP) is enforced by the Command Centre action
// layer that calls these — these services must only be invoked from a superadmin context for approve/
// decline/request-info.
//
// NO new commercial logic: fee determination reuses the frozen basis; the credit reuses the already-
// issued line amounts. Forward-compatible with future marginal/monthly pricing precisely because the
// credit reads the actual line rather than recomputing, and an uninvoiced clear lets accrual re-derive.
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { EXCHANGE_CODES } from "@/lib/services/billing-trigger";
import { billingMonthStart } from "@/lib/billing/period";
import { computeFee } from "@/lib/billing/fee";

const FEE_LINE_KINDS = ["in_house_fee", "outsourced_fee"] as const;

type Db = Prisma.TransactionClient | typeof prisma;

/** Operational-only un-stamp: clears exchangedAt. NO financial effect. (Extracted from the old
 *  handleExchangeReversal so the reversal path keeps correcting the position without touching billing.) */
export async function reverseExchangeOperational(db: Db, transactionId: string): Promise<void> {
  await db.propertyTransaction.updateMany({
    where: { id: transactionId, exchangedAt: { not: null } },
    data: { exchangedAt: null },
  });
}

/**
 * Raise a pending billing-adjustment request for an exchange reversal, IF a real >£0 agency charge
 * exists. Call INSIDE the reversal $transaction (atomic with the operational reversal). Idempotent: at
 * most one OPEN request per (transactionId, chargedAt) — enforced by a service guard here AND a DB
 * partial-unique index. Returns the request id, or null when no adjustment is warranted (£0-net /
 * never-billed / external ring-fence / not an exchange reversal).
 */
export async function raiseExchangeReversalAdjustment(
  db: Db,
  params: { transactionId: string; reversedCodes: string[]; requestedByUserId: string; reason: string },
): Promise<string | null> {
  const exchangeCode = params.reversedCodes.find((c) => EXCHANGE_CODES.has(c));
  if (!exchangeCode) return null; // not an exchange reversal

  const txn = await db.propertyTransaction.findUnique({
    where: { id: params.transactionId },
    select: {
      agencyId: true, billedAtExchange: true, priceAtExchange: true,
      serviceType: true, serviceTypeAtExchange: true, pricingVersion: true, firstOutsourcedFree: true,
      agency: { select: { vatRegisteredAt: true, vatRateBps: true, feeTier: true, legacyOutsourcedFeePence: true } },
    },
  });
  // No agency charge exists → nothing to adjust (external ring-fence has billedAtExchange null;
  // trial/self/demo likewise). D-8.3: £0-net raises no request.
  if (!txn || txn.billedAtExchange === null) return null;

  // Net chargeable fee on the frozen basis (first-outsourced-free nets to £0 → no request).
  const grossFee = computeFee(
    txn.serviceTypeAtExchange ?? txn.serviceType,
    txn.priceAtExchange,
    txn.agency ? { vatRegisteredAt: txn.agency.vatRegisteredAt, vatRateBps: txn.agency.vatRateBps } : null,
    txn.agency ? { feeTier: txn.agency.feeTier, legacyOutsourcedFeePence: txn.agency.legacyOutsourcedFeePence } : null,
    txn.pricingVersion,
  );
  const netPence = txn.firstOutsourcedFree ? 0 : grossFee.totalPence;
  if (netPence <= 0) return null; // D-8.3

  const chargedAt = txn.billedAtExchange;
  const monthStart = billingMonthStart(chargedAt);

  // Service-level dedup: one OPEN request per charge episode (DB partial-unique backs this).
  const existingOpen = await db.billingAdjustmentRequest.findFirst({
    where: { transactionId: params.transactionId, chargedAt, status: { in: ["pending", "info_requested"] } },
    select: { id: true },
  });
  if (existingOpen) return existingOpen.id;

  // Indicative display snapshot of the invoice state at request time (authoritative amounts are read
  // from the actual line at approval).
  const invoice = await db.invoice.findUnique({
    where: { agencyId_monthStart: { agencyId: txn.agencyId, monthStart } },
    select: { id: true, status: true },
  });

  const created = await db.billingAdjustmentRequest.create({
    data: {
      kind: "exchange_reversal",
      status: "pending",
      agencyId: txn.agencyId,
      transactionId: params.transactionId,
      milestoneCode: exchangeCode,
      chargedAt,
      billingMonthStart: monthStart,
      snapshotServiceType: txn.serviceTypeAtExchange ?? txn.serviceType,
      snapshotPriceAtExchange: txn.priceAtExchange,
      snapshotPricingVersion: txn.pricingVersion,
      snapshotFeeAmountPence: netPence,
      snapshotInvoiceId: invoice?.id ?? null,
      snapshotInvoiceStatus: invoice?.status ?? null,
      requestedByUserId: params.requestedByUserId,
      reason: params.reason,
    },
    select: { id: true },
  });
  return created.id;
}

export type ExchangeReversalDisclosure = {
  /** Does this sale carry a real >£0 agency charge that a reversal would raise a request for? */
  willRaiseRequest: boolean;
  /** Could THIS scope read the agency's billing config to state an amount? (permission-aware). */
  amountKnown: boolean;
  /** Net chargeable pence (0 when unknown / not chargeable). */
  amountPence: number;
  /** Plain-English consequence for the UI. */
  note: string;
};

/**
 * Permission-aware disclosure for the ordinary reversal UX (D-8 Slice B). Describes what reversing
 * exchange does to BILLING — WITHOUT recomputing authoritative amounts and WITHOUT leaking agency
 * billing config to a scope that cannot see it. Pass the SAME scoped read client the surface uses: a
 * scope that cannot read the Agency row gets `amountKnown:false` (we still disclose that a request
 * will be raised, just not the figure). Read-only; never mutates.
 */
export async function describeExchangeReversalBilling(
  db: Db,
  transactionId: string,
): Promise<ExchangeReversalDisclosure> {
  const txn = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      agencyId: true, billedAtExchange: true, priceAtExchange: true, serviceType: true,
      serviceTypeAtExchange: true, pricingVersion: true, firstOutsourcedFree: true,
    },
  });
  // Never billed (external ring-fence / self / trial / demo) → reversal has no billing effect.
  if (!txn || txn.billedAtExchange === null) {
    return { willRaiseRequest: false, amountKnown: true, amountPence: 0, note: "Reversing exchange won't change any billing on this sale." };
  }
  // Agency config is CONFIDENTIAL — read separately on the scoped client, tolerating null (a scope that
  // can't see the Agency row). findFirst, not the required relation, so a null never errors.
  const agency = await db.agency.findFirst({
    where: { id: txn.agencyId },
    select: { vatRegisteredAt: true, vatRateBps: true, feeTier: true, legacyOutsourcedFeePence: true },
  });
  if (!agency) {
    // Can't see the fee basis → disclose the consequence, not the figure.
    return { willRaiseRequest: true, amountKnown: false, amountPence: 0, note: "This sale was billed for exchange. Reversing exchange does not remove that charge. We'll send a billing adjustment request to TSP for review." };
  }
  const grossFee = computeFee(
    txn.serviceTypeAtExchange ?? txn.serviceType,
    txn.priceAtExchange,
    { vatRegisteredAt: agency.vatRegisteredAt, vatRateBps: agency.vatRateBps },
    { feeTier: agency.feeTier, legacyOutsourcedFeePence: agency.legacyOutsourcedFeePence },
    txn.pricingVersion,
  );
  const netPence = txn.firstOutsourcedFree ? 0 : grossFee.totalPence;
  if (netPence <= 0) {
    return { willRaiseRequest: false, amountKnown: true, amountPence: 0, note: "Reversing exchange won't change any billing on this sale (there's no net charge to adjust)." };
  }
  const pounds = `£${(netPence / 100).toFixed(2)}`;
  return {
    willRaiseRequest: true,
    amountKnown: true,
    amountPence: netPence,
    note: `This sale was billed ${pounds} for exchange. Reversing exchange does not remove that charge. We'll send a billing adjustment request to TSP for review.`,
  };
}

/**
 * Customer response to a TSP "request for further information" (D-8 Slice B). AGENCY-SCOPED: the caller
 * must pass the acting user's agencyId, and the request must belong to it — this never runs on commandDb
 * and can only move a request the agency owns. Records the response and re-enters the request into the
 * TSP queue (info_requested → pending). Idempotent via the status guard.
 */
type AdjustmentReply = { requestId: string; agencyId: string; userId: string; response: string };

export async function respondToInfoRequest(
  db: typeof prisma,
  params: AdjustmentReply,
): Promise<{ ok: true } | { ok: false; reason: "not_found" | "not_open" }> {
  if (!params.response.trim()) return { ok: false as const, reason: "not_open" };
  return db.$transaction(tx => respondToInfoRequestOnTx(tx, params));
}

// The connector calls this inside its serializable approval transaction.
// The original action keeps its own transaction and its existing status checks.
export async function respondToInfoRequestOnTx(tx: Prisma.TransactionClient, params: AdjustmentReply) {
  const response = params.response.trim();
  if (!response) return { ok: false as const, reason: "not_open" as const };
  const req = await tx.billingAdjustmentRequest.findFirst({
    where: { id: params.requestId, agencyId: params.agencyId },
    select: { id: true, status: true },
  });
  if (!req) return { ok: false as const, reason: "not_found" as const };
  if (req.status !== "info_requested") return { ok: false as const, reason: "not_open" as const };
  await tx.billingAdjustmentRequest.update({
    where: { id: req.id },
    data: { requesterResponse: response, requesterRespondedAt: new Date(), status: "pending", statusChangedAt: new Date(), statusChangedById: params.userId },
  });
  return { ok: true as const };
}

/**
 * A short, stable fingerprint of the DISCLOSED exchange-reversal billing consequence, for binding into
 * an MCP approval's stateVersion (D-8). If the financial position a user approved against changes
 * materially before execution — the net fee moves (e.g. a fee-tier / first-free / freeOnExchange flag
 * flips) or the charge is cleared so no request would be raised — the fingerprint changes and the bound
 * approval becomes stale (refused), exactly like a change to the milestone position. Computed from the
 * same describeExchangeReversalBilling the preview disclosed, so preview and execution agree byte-for-byte.
 */
export function exchangeReversalBillingFingerprint(d: ExchangeReversalDisclosure): string {
  return `${d.willRaiseRequest ? 1 : 0}:${d.amountKnown ? 1 : 0}:${d.amountPence}`;
}

/** Agency-scoped read: the billing-adjustment requests for an agency's own sales, newest first. */
export async function getBillingAdjustmentsForAgency(
  db: Db,
  agencyId: string,
  transactionId?: string,
) {
  return db.billingAdjustmentRequest.findMany({
    where: { agencyId, ...(transactionId ? { transactionId } : {}) },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, status: true, transactionId: true, milestoneCode: true, snapshotFeeAmountPence: true,
      reason: true, requesterResponse: true, decisionReason: true, createdAt: true, statusChangedAt: true,
      resultCreditNoteId: true,
    },
  });
}

/** D-8.2: withdraw any OPEN (pending/info_requested) exchange-reversal request for a transaction —
 *  called when the file is re-exchanged (the reason to adjust is gone). Audited by the caller. */
export async function withdrawOpenExchangeAdjustments(db: Db, transactionId: string, reason: string): Promise<number> {
  const res = await db.billingAdjustmentRequest.updateMany({
    where: { transactionId, status: { in: ["pending", "info_requested"] } },
    data: { status: "withdrawn", statusChangedAt: new Date(), decisionReason: reason },
  });
  return res.count;
}

export type AdjustmentDecisionResult =
  | { ok: true; outcome: "credited" | "cleared"; creditNoteId?: string; amountPence?: number }
  | { ok: false; reason: "not_open" | "stale" | "no_charge" };

/**
 * APPROVE — apply the canonical financial reversal, bound to the request's charge episode. Transactional
 * + idempotent. Branch decided NOW (safeguard 6): issued invoice → credit the ACTUAL frozen line amounts
 * (safeguard 2); uninvoiced → clear the stamp. Always clears billedAtExchange on success so a genuine
 * reconfirm re-charges (D-8.1). Superadmin authority enforced by the caller.
 */
export async function approveBillingAdjustment(
  db: typeof prisma,
  params: { requestId: string; adminUserId: string; decisionReason?: string },
): Promise<AdjustmentDecisionResult> {
  return db.$transaction(async (tx) => {
    const req = await tx.billingAdjustmentRequest.findUnique({ where: { id: params.requestId } });
    if (!req || (req.status !== "pending" && req.status !== "info_requested")) return { ok: false, reason: "not_open" as const };

    // Stale guard (safeguard 3): the charge episode must still be the one requested.
    const txn = await tx.propertyTransaction.findUnique({
      where: { id: req.transactionId },
      select: { agencyId: true, billedAtExchange: true },
    });
    if (!txn || txn.billedAtExchange === null || txn.billedAtExchange.getTime() !== req.chargedAt.getTime()) {
      // Episode changed (re-exchanged / already resolved) → do not touch billing; mark withdrawn stale.
      await tx.billingAdjustmentRequest.update({
        where: { id: req.id },
        data: { status: "withdrawn", statusChangedAt: new Date(), statusChangedById: params.adminUserId, decisionReason: "Stale: the exchange charge changed since the request was raised." },
      });
      return { ok: false, reason: "stale" as const };
    }

    // Concurrency lock (safeguard 5): flip open→approved CONDITIONALLY. This row-locks the request, so
    // two concurrent approves serialise — the loser's updateMany matches 0 rows (status already
    // approved) and returns not_open BEFORE creating any credit. This replaces a transaction-wide
    // credit-reuse guard, which would have wrongly blocked a DIFFERENT episode's legitimate credit.
    const claimed = await tx.billingAdjustmentRequest.updateMany({
      where: { id: req.id, status: { in: ["pending", "info_requested"] } },
      data: { status: "approved", statusChangedAt: new Date(), statusChangedById: params.adminUserId, decisionReason: params.decisionReason ?? null, clearedBilling: true },
    });
    if (claimed.count === 0) return { ok: false, reason: "not_open" as const };

    // Branch AT APPROVAL: is the charge on an issued invoice now?
    const invoice = await tx.invoice.findUnique({
      where: { agencyId_monthStart: { agencyId: txn.agencyId, monthStart: req.billingMonthStart } },
      select: { id: true, status: true },
    });
    const issued = invoice !== null && invoice.status !== "building";

    let outcome: "credited" | "cleared" = "cleared";
    let creditNoteId: string | undefined;
    let amountPence: number | undefined;

    if (issued) {
      // Credit the ACTUAL issued fee line (never recompute — safeguard 2). One fee line per (invoice, tx).
      const line = await tx.invoiceLine.findFirst({
        where: { invoiceId: invoice!.id, transactionId: req.transactionId, kind: { in: [...FEE_LINE_KINDS] } },
        select: { totalPence: true },
      });
      if (line && line.totalPence > 0) {
        // We hold the approve-claim (only one approve reaches here per request), so create this
        // request's credit. Per-episode: distinct requests credit independently; the request status
        // guard (above) prevents a second credit for THIS request.
        const cn = await tx.creditNote.create({
          data: {
            agencyId: txn.agencyId,
            transactionId: req.transactionId,
            amountPence: line.totalPence,
            reason: `Exchange reversal approved — ${req.milestoneCode} on ${new Date().toISOString().slice(0, 10)} (credit of the invoiced exchange fee)`,
          },
          select: { id: true },
        });
        creditNoteId = cn.id;
        outcome = "credited";
        amountPence = line.totalPence;
      }
      // else: issued but no chargeable line (e.g. zeroed) → nothing to credit; still clear below.
    }

    // Always release the obligation so a genuine reconfirm re-charges (D-8.1). Guard on the episode so a
    // concurrent re-exchange cannot be clobbered.
    await tx.propertyTransaction.updateMany({
      where: { id: req.transactionId, billedAtExchange: req.chargedAt },
      data: { billedAtExchange: null, priceAtExchange: null },
    });

    // Record the credit outcome on the (already-approved) request.
    await tx.billingAdjustmentRequest.update({
      where: { id: req.id },
      data: { resultCreditNoteId: creditNoteId ?? null },
    });
    // Audit IN THE SAME TRANSACTION (financial decision + audit are atomic).
    await tx.adminAuditLog.create({
      data: {
        adminUserId: params.adminUserId,
        action: "billing_adjustment.approved",
        targetType: "BillingAdjustmentRequest",
        targetId: req.id,
        beforeValue: { status: req.status, transactionId: req.transactionId, chargedAt: req.chargedAt.toISOString() },
        afterValue: { status: "approved", outcome, creditNoteId: creditNoteId ?? null, amountPence: amountPence ?? 0 },
        reason: params.decisionReason ?? null,
      },
    });
    return { ok: true as const, outcome, creditNoteId, amountPence };
  });
}

/** DECLINE — the charge stands; no financial mutation. Idempotent via the status guard. */
export async function declineBillingAdjustment(
  db: typeof prisma,
  params: { requestId: string; adminUserId: string; decisionReason?: string },
): Promise<AdjustmentDecisionResult> {
  return db.$transaction(async (tx) => {
    const req = await tx.billingAdjustmentRequest.findUnique({ where: { id: params.requestId }, select: { status: true } });
    if (!req || (req.status !== "pending" && req.status !== "info_requested")) return { ok: false, reason: "not_open" as const };
    await tx.billingAdjustmentRequest.update({
      where: { id: params.requestId },
      data: { status: "declined", statusChangedAt: new Date(), statusChangedById: params.adminUserId, decisionReason: params.decisionReason ?? null },
    });
    await tx.adminAuditLog.create({
      data: { adminUserId: params.adminUserId, action: "billing_adjustment.declined", targetType: "BillingAdjustmentRequest", targetId: params.requestId, beforeValue: { status: req.status }, afterValue: { status: "declined" }, reason: params.decisionReason ?? null },
    });
    return { ok: true as const, outcome: "cleared" as const }; // no financial change; the charge stands
  });
}

/** REQUEST INFO — status only, no financial effect. */
export async function requestInfoBillingAdjustment(
  db: typeof prisma,
  params: { requestId: string; adminUserId: string; decisionReason?: string },
): Promise<AdjustmentDecisionResult> {
  return db.$transaction(async (tx) => {
    const req = await tx.billingAdjustmentRequest.findUnique({ where: { id: params.requestId }, select: { status: true } });
    if (!req || req.status !== "pending") return { ok: false, reason: "not_open" as const };
    await tx.billingAdjustmentRequest.update({
      where: { id: params.requestId },
      data: { status: "info_requested", statusChangedAt: new Date(), statusChangedById: params.adminUserId, decisionReason: params.decisionReason ?? null },
    });
    await tx.adminAuditLog.create({
      data: { adminUserId: params.adminUserId, action: "billing_adjustment.info_requested", targetType: "BillingAdjustmentRequest", targetId: params.requestId, beforeValue: { status: req.status }, afterValue: { status: "info_requested" }, reason: params.decisionReason ?? null },
    });
    return { ok: true as const, outcome: "cleared" as const };
  });
}

-- D-8 — exchange reversal → TSP-reviewed billing adjustment.
-- Additive: enums + table + ordinary indexes reach staging via `prisma db push`. The partial-unique
-- index at the end is RAW SQL and is NOT run by db push — it must be applied + validated MANUALLY on
-- staging (session pooler / DIRECT_URL) before relying on DB-level dedup (Law 3 / deploy mechanics).

CREATE TYPE "BillingAdjustmentStatus" AS ENUM ('pending', 'info_requested', 'approved', 'declined', 'withdrawn');
CREATE TYPE "BillingAdjustmentKind" AS ENUM ('exchange_reversal');

CREATE TABLE "BillingAdjustmentRequest" (
  "id" TEXT NOT NULL,
  "kind" "BillingAdjustmentKind" NOT NULL DEFAULT 'exchange_reversal',
  "status" "BillingAdjustmentStatus" NOT NULL DEFAULT 'pending',
  "agencyId" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "milestoneCode" TEXT NOT NULL,
  "chargedAt" TIMESTAMP(3) NOT NULL,
  "billingMonthStart" TIMESTAMP(3) NOT NULL,
  "snapshotServiceType" TEXT,
  "snapshotPriceAtExchange" INTEGER,
  "snapshotPricingVersion" TEXT,
  "snapshotFeeAmountPence" INTEGER NOT NULL,
  "snapshotInvoiceId" TEXT,
  "snapshotInvoiceStatus" TEXT,
  "requestedByUserId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "requesterResponse" TEXT,
  "requesterRespondedAt" TIMESTAMP(3),
  "statusChangedAt" TIMESTAMP(3),
  "statusChangedById" TEXT,
  "decisionReason" TEXT,
  "resultCreditNoteId" TEXT,
  "clearedBilling" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BillingAdjustmentRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BillingAdjustmentRequest_agencyId_idx" ON "BillingAdjustmentRequest"("agencyId");
CREATE INDEX "BillingAdjustmentRequest_transactionId_idx" ON "BillingAdjustmentRequest"("transactionId");
CREATE INDEX "BillingAdjustmentRequest_status_idx" ON "BillingAdjustmentRequest"("status");

ALTER TABLE "BillingAdjustmentRequest" ADD CONSTRAINT "BillingAdjustmentRequest_agencyId_fkey"
  FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillingAdjustmentRequest" ADD CONSTRAINT "BillingAdjustmentRequest_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "PropertyTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SAFEGUARD 4 (DB-level duplicate protection) — RAW SQL, manual staging apply + validation required:
-- at most ONE open request per charge episode (transactionId, chargedAt).
CREATE UNIQUE INDEX "BillingAdjustmentRequest_open_per_charge_uq"
  ON "BillingAdjustmentRequest"("transactionId", "chargedAt")
  WHERE "status" IN ('pending', 'info_requested');

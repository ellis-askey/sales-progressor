-- Raw-SQL constraints that Prisma's schema model CANNOT express (partial / WHERE-filtered indexes),
-- re-applied idempotently after every staging `prisma db push` (db push drops them as drift, and does
-- not recreate them). Production applies these via the migration files; this file keeps the DB-level
-- safeguards present on staging without weakening them. Keep in sync with the migration SQL.

-- D-8 safeguard 4: at most ONE open billing-adjustment request per charge episode (transactionId, chargedAt).
CREATE UNIQUE INDEX IF NOT EXISTS "BillingAdjustmentRequest_open_per_charge_uq"
  ON "BillingAdjustmentRequest" ("transactionId", "chargedAt")
  WHERE "status" IN ('pending', 'info_requested');

-- Preview uses schema push. Preserve the same protections as the allowance migration.
ALTER TABLE "AgencyExchangeOffer" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public."AgencyExchangeOffer"'::regclass AND conname = 'offer_dates') THEN
    ALTER TABLE "AgencyExchangeOffer" ADD CONSTRAINT "offer_dates"
      CHECK (("awardedSaleId" IS NULL) = ("awardedAt" IS NULL));
  END IF;
END $$;

-- New demo records opt in explicitly. Never infer from a name or retag an
-- existing person, firm, sale, referral or buyer history.
ALTER TABLE "BrokerFirm" ADD COLUMN IF NOT EXISTS "isDemo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "BrokerContact" ADD COLUMN IF NOT EXISTS "isDemo" BOOLEAN NOT NULL DEFAULT false;

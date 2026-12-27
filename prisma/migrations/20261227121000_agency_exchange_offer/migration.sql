-- No backfill. In-flight agreements and third-party progression books stay untouched.
CREATE TABLE "AgencyExchangeOffer" (
  "agencyId" TEXT NOT NULL PRIMARY KEY REFERENCES "Agency"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "awardedSaleId" TEXT UNIQUE,
  "awardedAt" TIMESTAMP(3),
  CONSTRAINT "offer_dates" CHECK (("awardedSaleId" IS NULL) = ("awardedAt" IS NULL))
);
ALTER TABLE "AgencyExchangeOffer" ENABLE ROW LEVEL SECURITY;

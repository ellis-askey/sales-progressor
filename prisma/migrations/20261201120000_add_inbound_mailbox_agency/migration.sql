-- Per-client inbound mailbox (progression business): tag a mailbox connection
-- with the client agency it reads for, so its auto-filing is narrowed to that one
-- agency. Null = the owner's existing user-level connection (unchanged behaviour).
-- Additive + nullable: existing rows stay NULL, no backfill needed.

ALTER TABLE "OutlookConnection" ADD COLUMN "agencyId" TEXT;
ALTER TABLE "ImapConnection" ADD COLUMN "agencyId" TEXT;

CREATE INDEX "OutlookConnection_agencyId_idx" ON "OutlookConnection"("agencyId");
CREATE INDEX "ImapConnection_agencyId_idx" ON "ImapConnection"("agencyId");

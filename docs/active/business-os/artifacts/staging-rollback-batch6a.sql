-- Batch 6A staging ROLLBACK (inverse DDL of the four BOS migrations).
-- Recovery artefact only — run ONLY if the staging release must be unwound.
-- Order: children before parents; column drops last. All objects are BOS-new;
-- nothing here touches pre-existing staging data.

-- 20261213180000_support_messenger_m2 (inverse)
DROP TABLE IF EXISTS "SupportPushSubscription";
ALTER TABLE "SupportMessage" DROP COLUMN IF EXISTS "pushDispatchedAt";

-- 20261213170000_support_messenger_m1 (inverse)
DROP TABLE IF EXISTS "SupportReadState";
DROP TABLE IF EXISTS "SupportMessage";
DROP TABLE IF EXISTS "SupportConversation";

-- 20261213150000_research_intake (inverse)
DROP TABLE IF EXISTS "ResearchContact";
DROP TABLE IF EXISTS "ResearchImportBatch";

-- 20261213130000_outreach_mailbox_foundations (inverse)
DROP TABLE IF EXISTS "OutreachMailboxMessage";
DROP INDEX IF EXISTS "OutlookConnection_purpose_idx";
ALTER TABLE "OutlookConnection" DROP COLUMN IF EXISTS "purpose";
ALTER TABLE "OutlookConnection" DROP COLUMN IF EXISTS "inboxDeltaLink";
ALTER TABLE "OutlookConnection" DROP COLUMN IF EXISTS "sentDeltaLink";
ALTER TABLE "OutlookConnection" DROP COLUMN IF EXISTS "lastInboxSyncAt";

-- Bookkeeping (only if the migrations were marked applied)
DELETE FROM "_prisma_migrations" WHERE "migration_name" IN (
  '20261213130000_outreach_mailbox_foundations',
  '20261213150000_research_intake',
  '20261213170000_support_messenger_m1',
  '20261213180000_support_messenger_m2'
);

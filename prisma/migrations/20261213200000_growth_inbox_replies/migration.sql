-- Business OS Batch 6C — Growth inbox response workflow (conversational replies).
-- Purely additive: two nullable columns on the OutreachMailboxMessage ledger.
-- respondedAt is the atomic duplicate-prevention claim for replying to an
-- inbound message (claimed before any Graph call, reverted only when the
-- attempt provably never reached the send call); respondedByEmailId is the
-- ProspectEmail row recording our reply (plain id, no FK — matching the
-- matchedProspectId / matchedProspectEmailId convention on this ledger).
-- No existing rows change behaviour (both columns null = not responded).
-- Law 3: staging first (db push on next staging deploy), production via
-- `prisma migrate deploy` only after separate approval. NOT applied to any
-- shared environment by the authoring batch.

-- AlterTable
ALTER TABLE "OutreachMailboxMessage" ADD COLUMN "respondedAt" TIMESTAMP(3);
ALTER TABLE "OutreachMailboxMessage" ADD COLUMN "respondedByEmailId" TEXT;

-- Batch 7 §2.2 correction A (same feature, migration still applied NOWHERE):
-- on-demand message-content cache. The ledger keeps storing metadata as its
-- source of truth; when the founder opens a conversation we fetch the body
-- from Graph ONCE, sanitise the HTML on the server (never cache raw), and
-- cache it here. bodyFetchedAt set = cache populated (both body columns may
-- still be null for an empty message).
ALTER TABLE "OutreachMailboxMessage" ADD COLUMN "bodyText" TEXT;
ALTER TABLE "OutreachMailboxMessage" ADD COLUMN "bodyHtmlSanitised" TEXT;
ALTER TABLE "OutreachMailboxMessage" ADD COLUMN "bodyFetchedAt" TIMESTAMP(3);

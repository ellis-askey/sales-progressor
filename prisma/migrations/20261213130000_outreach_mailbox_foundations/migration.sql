-- Business OS Batch 2B — dedicated outreach mailbox foundations.
-- Purely additive: a purpose discriminator + delta cursors on OutlookConnection,
-- and the OutreachMailboxMessage reconciliation ledger. No existing rows change
-- behaviour (purpose defaults to 'filing' = today's semantics).
-- Law 3: staging first (db push on next staging deploy), production via
-- `prisma migrate deploy` only after separate approval. NOT applied to any
-- shared environment by the authoring batch.

-- AlterTable
ALTER TABLE "OutlookConnection" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'filing';
ALTER TABLE "OutlookConnection" ADD COLUMN "inboxDeltaLink" TEXT;
ALTER TABLE "OutlookConnection" ADD COLUMN "sentDeltaLink" TEXT;
ALTER TABLE "OutlookConnection" ADD COLUMN "lastInboxSyncAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "OutlookConnection_purpose_idx" ON "OutlookConnection"("purpose");

-- CreateTable
CREATE TABLE "OutreachMailboxMessage" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "folder" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "internetMessageId" TEXT,
    "conversationId" TEXT,
    "fromEmail" TEXT NOT NULL,
    "toEmail" TEXT,
    "subject" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "classification" TEXT NOT NULL DEFAULT 'unmatched',
    "matchedProspectId" TEXT,
    "matchedProspectEmailId" TEXT,
    "processedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachMailboxMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OutreachMailboxMessage_connectionId_providerMessageId_key" ON "OutreachMailboxMessage"("connectionId", "providerMessageId");
CREATE INDEX "OutreachMailboxMessage_connectionId_folder_receivedAt_idx" ON "OutreachMailboxMessage"("connectionId", "folder", "receivedAt");
CREATE INDEX "OutreachMailboxMessage_internetMessageId_idx" ON "OutreachMailboxMessage"("internetMessageId");
CREATE INDEX "OutreachMailboxMessage_conversationId_idx" ON "OutreachMailboxMessage"("conversationId");
CREATE INDEX "OutreachMailboxMessage_classification_processedAt_idx" ON "OutreachMailboxMessage"("classification", "processedAt");

-- AddForeignKey
ALTER TABLE "OutreachMailboxMessage" ADD CONSTRAINT "OutreachMailboxMessage_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "OutlookConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

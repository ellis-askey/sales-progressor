-- Business OS Batch 7B — Support messenger (M4): attachments + classification.
-- Purely additive. SupportAttachment mirrors the house attachment shape
-- (storagePath object path + fileName/mimeType/sizeBytes, served only via
-- membership-checked per-request signed URLs). No scanStatus column: no
-- scanning pipeline exists in the codebase (MessageAttachment.scanStatus is
-- schema-only with zero readers/writers) — deliberately omitted rather than
-- half-built. SupportConversation.kind is the customer-chosen classification
-- (question | bug | suggestion), admin-editable; feedback/incident linking
-- reuses the EXISTING linkedFeedbackIds / linkedExceptionIds arrays — no new
-- tables for it. No changes to any non-Support table. Law 3: staging first;
-- production via migrate deploy after separate approval. NOT applied to any
-- shared environment by this batch.

-- AlterTable
ALTER TABLE "SupportConversation" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'question';

-- CreateTable
CREATE TABLE "SupportAttachment" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SupportAttachment_messageId_idx" ON "SupportAttachment"("messageId");

-- AddForeignKey
ALTER TABLE "SupportAttachment" ADD CONSTRAINT "SupportAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "SupportMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

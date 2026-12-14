-- Business OS Batch 6B — Support messenger (M3) AI-prepared replies.
-- Purely additive. One SupportDraft row per conversation (unique
-- conversationId): the AI-prepared suggested reply that is already waiting
-- when the founder opens the conversation (doc 07 §6 + Batch 4 founder
-- clarification). basedOnMessageId pins the draft to the newest customer
-- message it answers; claimedAt is the atomic concurrency claim. No changes
-- to any non-Support table. Law 3: staging first; production via migrate
-- deploy after separate approval. NOT applied to any shared environment by
-- this batch.

-- CreateTable
CREATE TABLE "SupportDraft" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "basedOnMessageId" TEXT NOT NULL,
    "model" TEXT,
    "inputChars" INTEGER NOT NULL DEFAULT 0,
    "outputChars" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "preparedAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupportDraft_conversationId_key" ON "SupportDraft"("conversationId");
CREATE INDEX "SupportDraft_preparedAt_idx" ON "SupportDraft"("preparedAt");

-- AddForeignKey
ALTER TABLE "SupportDraft" ADD CONSTRAINT "SupportDraft_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SupportConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

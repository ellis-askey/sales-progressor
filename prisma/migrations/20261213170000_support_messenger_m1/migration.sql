-- Business OS Batch 4C — Support messenger (M1) core tables.
-- Purely additive. Customer ↔ TSP support messaging, deliberately separate
-- from the transaction Conversation/Message system (doc 07 §1): a conversation
-- belongs to exactly one customer org (agency OR progression business, service-
-- enforced), with idempotent sends (clientMsgId) and per-side read state.
-- Attachments + AI-draft tables are deferred to M3/M4. No changes to existing
-- tables. Law 3: staging first; production via migrate deploy after separate
-- approval. NOT applied to any shared environment by this batch.

-- CreateTable
CREATE TABLE "SupportConversation" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT,
    "businessId" TEXT,
    "openedById" TEXT NOT NULL,
    "subject" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastPreview" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "linkedFeedbackIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "linkedExceptionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderKind" TEXT NOT NULL,
    "senderUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "clientMsgId" TEXT,
    "aiDraftId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportReadState" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadMessageId" TEXT,

    CONSTRAINT "SupportReadState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SupportConversation_status_lastMessageAt_idx" ON "SupportConversation"("status", "lastMessageAt");
CREATE INDEX "SupportConversation_agencyId_idx" ON "SupportConversation"("agencyId");
CREATE INDEX "SupportConversation_businessId_idx" ON "SupportConversation"("businessId");
CREATE UNIQUE INDEX "SupportMessage_conversationId_clientMsgId_key" ON "SupportMessage"("conversationId", "clientMsgId");
CREATE INDEX "SupportMessage_conversationId_createdAt_idx" ON "SupportMessage"("conversationId", "createdAt");
CREATE UNIQUE INDEX "SupportReadState_conversationId_side_key" ON "SupportReadState"("conversationId", "side");

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SupportConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupportReadState" ADD CONSTRAINT "SupportReadState_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "SupportConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

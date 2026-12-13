-- Business OS Batch 5 — Support messenger (M2) push tables.
-- Purely additive. Admin (TSP) web-push subscriptions for the Command Centre
-- support workspace (doc 07 §8), plus an atomic push-dedupe claim column on
-- SupportMessage so a retried/raced dispatch can never notify twice. No
-- changes to any non-Support table. Law 3: staging first; production via
-- migrate deploy after separate approval. NOT applied to any shared
-- environment by this batch.

-- AlterTable
ALTER TABLE "SupportMessage" ADD COLUMN "pushDispatchedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SupportPushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabledAt" TIMESTAMP(3),
    "lastNotifiedAt" TIMESTAMP(3),

    CONSTRAINT "SupportPushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupportPushSubscription_endpoint_key" ON "SupportPushSubscription"("endpoint");
CREATE INDEX "SupportPushSubscription_userId_idx" ON "SupportPushSubscription"("userId");

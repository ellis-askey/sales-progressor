-- Business OS Batch 8D — persistent operational exception lifecycle.
-- Purely additive: two new tables, no changes to any existing table.
-- OperationalExceptionRecord holds ONE row per stable collector exception id
-- (lib/command/exceptions.ts — e.g. "cron:signals:failed"), reconciled every
-- 5 minutes by /api/cron/exceptions-reconcile. recovered is SOURCE-derived
-- (the collector stopped reporting it); resolved is OPERATOR-confirmed with a
-- required note; a resolved record whose source reports the problem again is
-- reopened (resolution never suppresses a genuine recurrence). History is
-- append-only in OperationalExceptionEvent. Law 3: staging first; production
-- via migrate deploy after separate approval. NOT applied to any shared
-- environment by this batch.

-- CreateTable
CREATE TABLE "OperationalExceptionRecord" (
    "id" TEXT NOT NULL,
    "exceptionKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "source" TEXT NOT NULL,
    "lastSeverity" TEXT NOT NULL,
    "lastTitle" TEXT NOT NULL,
    "lastDetail" TEXT,
    "diagnosticRefs" JSONB,
    "firstSeenAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "occurrenceCount" INTEGER NOT NULL DEFAULT 1,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolutionNote" TEXT,
    "reopenCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperationalExceptionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationalExceptionEvent" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "actorUserId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperationalExceptionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OperationalExceptionRecord_exceptionKey_key" ON "OperationalExceptionRecord"("exceptionKey");

-- CreateIndex
CREATE INDEX "OperationalExceptionRecord_status_lastSeenAt_idx" ON "OperationalExceptionRecord"("status", "lastSeenAt");

-- CreateIndex
CREATE INDEX "OperationalExceptionRecord_lastSeenAt_idx" ON "OperationalExceptionRecord"("lastSeenAt");

-- CreateIndex
CREATE INDEX "OperationalExceptionEvent_recordId_at_idx" ON "OperationalExceptionEvent"("recordId", "at");

-- AddForeignKey
ALTER TABLE "OperationalExceptionEvent" ADD CONSTRAINT "OperationalExceptionEvent_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "OperationalExceptionRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

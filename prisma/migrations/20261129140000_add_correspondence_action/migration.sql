-- Connected Intelligence D4 — additive: the CorrespondenceAction attribution ledger.
--
-- Links an inbound email (OutboundMessage, type="inbound") to the evidence-backed action it
-- grounded (a chain check-in step/entry/readiness, or a milestone confirmation). ADDITIVE: one
-- new table + its indexes + one FK back-reference; no existing table or column is changed, no
-- backfill, no behaviour change to Outlook sync / the activity timeline / sales progression.
--
-- Law 3: staging first (via `prisma db push`), verify, then this FILE to production via
-- `prisma migrate deploy`. The restricted-role grant + RLS policy + the PARTIAL unique index
-- (idempotency on executed rows) are role-specific (tsp_mcp) and are applied SEPARATELY from the
-- Supabase SQL editor via the consolidated SQL (migrations/staging_mcp_consolidated.generated.sql),
-- exactly as the other MCP tables' grants/RLS are — they are intentionally NOT in this Prisma
-- migration file.

CREATE TABLE "CorrespondenceAction" (
    "id" TEXT NOT NULL,
    "correspondenceKey" TEXT NOT NULL,
    "correspondenceId" TEXT,
    "sourceSender" TEXT,
    "sourceReceivedAt" TIMESTAMP(3),
    "sourceSubject" TEXT,
    "agencyId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "targetKind" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "actionKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'proposed',
    "approvalRef" TEXT,
    "auditCorrelationId" TEXT,
    "resultRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CorrespondenceAction_pkey" PRIMARY KEY ("id")
);

-- Non-unique planner index on the dedup columns; the ACTION-LEVEL uniqueness is a PARTIAL unique
-- index (WHERE status='executed'), added by the consolidated SQL (not expressible in Prisma).
CREATE INDEX "corraction_dedup_idx" ON "CorrespondenceAction"("correspondenceKey", "agencyId", "targetKind", "targetId", "actionKey");
CREATE INDEX "corraction_agency_idx" ON "CorrespondenceAction"("agencyId", "createdAt");
CREATE INDEX "corraction_target_idx" ON "CorrespondenceAction"("targetKind", "targetId");
CREATE INDEX "corraction_approval_idx" ON "CorrespondenceAction"("approvalRef");
CREATE INDEX "corraction_correspondence_idx" ON "CorrespondenceAction"("correspondenceId");

-- SetNull on the email's retention-purge so the attribution audit survives without retaining the
-- personal correspondence (the dedup key correspondenceKey is a string snapshot, independent of this FK).
ALTER TABLE "CorrespondenceAction" ADD CONSTRAINT "CorrespondenceAction_correspondenceId_fkey" FOREIGN KEY ("correspondenceId") REFERENCES "OutboundMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

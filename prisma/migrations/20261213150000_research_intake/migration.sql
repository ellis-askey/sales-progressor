-- Business OS Batch 3A — Dot research intake staging models.
-- Purely additive. ResearchContact is the research UNIVERSE (researched ≠
-- prospect ≠ archived): rows become Prospects only on first confirmed outreach
-- or manual promotion, so active pipeline counts/metrics are never touched by
-- an import. Law 3: staging first; production via migrate deploy after
-- separate approval. NOT applied to any shared environment by this batch.

-- CreateTable
CREATE TABLE "ResearchImportBatch" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "importedById" TEXT,
    "totalRows" INTEGER NOT NULL,
    "importedRows" INTEGER NOT NULL,
    "skippedRows" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResearchImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchContact" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "agencyName" TEXT NOT NULL,
    "branch" TEXT,
    "legalName" TEXT,
    "entityType" TEXT NOT NULL DEFAULT 'unknown',
    "website" TEXT,
    "email" TEXT,
    "contactName" TEXT,
    "contactRole" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "town" TEXT,
    "postcode" TEXT,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "researchedAt" TIMESTAMP(3),
    "eligibilityEvidence" TEXT,
    "verificationStatus" TEXT NOT NULL DEFAULT 'unverified',
    "eligibility" TEXT NOT NULL DEFAULT 'unknown',
    "eligibilityReason" TEXT,
    "matchedProspectId" TEXT,
    "matchedAgencyId" TEXT,
    "suppressedReason" TEXT,
    "duplicateOfId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'researched',
    "promotedProspectId" TEXT,
    "promotedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResearchContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResearchImportBatch_contentHash_key" ON "ResearchImportBatch"("contentHash");
CREATE UNIQUE INDEX "ResearchContact_batchId_rowIndex_key" ON "ResearchContact"("batchId", "rowIndex");
CREATE INDEX "ResearchImportBatch_createdAt_idx" ON "ResearchImportBatch"("createdAt");
CREATE INDEX "ResearchContact_batchId_idx" ON "ResearchContact"("batchId");
CREATE INDEX "ResearchContact_email_idx" ON "ResearchContact"("email");
CREATE INDEX "ResearchContact_agencyName_postcode_idx" ON "ResearchContact"("agencyName", "postcode");
CREATE INDEX "ResearchContact_status_eligibility_idx" ON "ResearchContact"("status", "eligibility");

-- AddForeignKey
ALTER TABLE "ResearchContact" ADD CONSTRAINT "ResearchContact_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ResearchImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

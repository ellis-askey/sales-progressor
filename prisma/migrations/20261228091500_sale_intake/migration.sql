-- Private pre-transaction drafts and retry receipts. Drafts never enter queues or billing.
CREATE TABLE "SaleIntake" (
  "id" TEXT PRIMARY KEY,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "workspace" TEXT NOT NULL,
  "agencyId" TEXT NOT NULL REFERENCES "Agency"("id") ON DELETE CASCADE,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "payload" JSONB NOT NULL,
  "saleId" TEXT UNIQUE REFERENCES "PropertyTransaction"("id") ON DELETE CASCADE,
  "outcome" JSONB,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SaleIntake_authorId_workspace_updatedAt_idx" ON "SaleIntake" ("authorId","workspace","updatedAt");
ALTER TABLE "SaleIntake" ENABLE ROW LEVEL SECURITY;

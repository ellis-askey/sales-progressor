CREATE TABLE "ClientCarePlan" (
  "sideKey" TEXT PRIMARY KEY,
  "transactionId" TEXT NOT NULL REFERENCES "PropertyTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "plan" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX "ClientCarePlan_transactionId_idx" ON "ClientCarePlan" ("transactionId");
ALTER TABLE "ClientCarePlan" ENABLE ROW LEVEL SECURITY;

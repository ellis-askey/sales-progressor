-- CreateEnum
CREATE TYPE "ExpenseCostType" AS ENUM ('fixed', 'variable');

-- CreateEnum
CREATE TYPE "ExpenseFrequency" AS ENUM ('one_off', 'monthly', 'quarterly', 'annual');

-- CreateEnum
CREATE TYPE "MeasureSource" AS ENUM ('manual', 'auto');

-- CreateEnum
CREATE TYPE "ExpenseBasis" AS ENUM ('actual', 'estimated');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "VatTreatment" AS ENUM ('standard', 'reduced', 'zero', 'exempt', 'reverse_charge', 'none');

-- CreateEnum
CREATE TYPE "RoadmapCategory" AS ENUM ('product', 'infrastructure', 'onboarding', 'revenue', 'marketing', 'partnerships', 'recruitment', 'legal', 'operations', 'connected_intelligence', 'crm', 'progressor_network', 'other');

-- CreateEnum
CREATE TYPE "RoadmapPriority" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "RoadmapStatus" AS ENUM ('planned', 'in_progress', 'blocked', 'done', 'cancelled');

-- CreateEnum
CREATE TYPE "ObjectiveCategory" AS ENUM ('revenue', 'growth', 'product', 'operations', 'financial', 'marketing', 'retention', 'infrastructure', 'other');

-- CreateEnum
CREATE TYPE "ObjectiveDirection" AS ENUM ('increase', 'decrease');

-- CreateEnum
CREATE TYPE "ObjectiveProgressMode" AS ENUM ('auto', 'manual');

-- CreateEnum
CREATE TYPE "ObjectivePriority" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "ObjectiveStatus" AS ENUM ('not_started', 'on_track', 'at_risk', 'behind', 'completed');

-- CreateEnum
CREATE TYPE "ForecastKind" AS ENUM ('conservative', 'expected', 'optimistic', 'custom');

-- CreateTable
CREATE TABLE "ExpenseCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseSupplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "website" TEXT,
    "accountRef" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseSupplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" TEXT,
    "supplierId" TEXT,
    "costType" "ExpenseCostType" NOT NULL DEFAULT 'fixed',
    "frequency" "ExpenseFrequency" NOT NULL DEFAULT 'monthly',
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "amountGbpPence" INTEGER NOT NULL,
    "fxRate" DECIMAL(14,6),
    "vatTreatment" "VatTreatment" NOT NULL DEFAULT 'none',
    "amountIncludesVat" BOOLEAN NOT NULL DEFAULT true,
    "source" "MeasureSource" NOT NULL DEFAULT 'manual',
    "basis" "ExpenseBasis" NOT NULL DEFAULT 'actual',
    "autoKey" TEXT,
    "startDate" TIMESTAMP(3),
    "cancellationDate" TIMESTAMP(3),
    "nextDueDate" TIMESTAMP(3),
    "scalesWithVolume" BOOLEAN NOT NULL DEFAULT false,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpensePriceEntry" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "amountGbpPence" INTEGER NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpensePriceEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpensePayment" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "paidOn" TIMESTAMP(3) NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "amountGbpPence" INTEGER NOT NULL,
    "basis" "ExpenseBasis" NOT NULL DEFAULT 'actual',
    "source" "MeasureSource" NOT NULL DEFAULT 'manual',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpensePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseBudget" (
    "id" TEXT NOT NULL,
    "month" TIMESTAMP(3) NOT NULL,
    "categoryId" TEXT,
    "amountPence" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseDocument" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "sizeBytes" INTEGER,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetricSnapshot" (
    "id" TEXT NOT NULL,
    "metricKey" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "value" DECIMAL(18,4) NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetricSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Objective" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" "ObjectiveCategory" NOT NULL DEFAULT 'other',
    "startDate" TIMESTAMP(3) NOT NULL,
    "targetDate" TIMESTAMP(3) NOT NULL,
    "baselineValue" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "targetValue" DECIMAL(18,4) NOT NULL,
    "currentValue" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT '',
    "unitKind" TEXT NOT NULL DEFAULT 'number',
    "direction" "ObjectiveDirection" NOT NULL DEFAULT 'increase',
    "progressMode" "ObjectiveProgressMode" NOT NULL DEFAULT 'manual',
    "metricKey" TEXT,
    "priority" "ObjectivePriority" NOT NULL DEFAULT 'medium',
    "status" "ObjectiveStatus" NOT NULL DEFAULT 'not_started',
    "notes" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Objective_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObjectiveProgress" (
    "id" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "value" DECIMAL(18,4) NOT NULL,
    "note" TEXT,
    "source" "MeasureSource" NOT NULL DEFAULT 'manual',

    CONSTRAINT "ObjectiveProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadmapInitiative" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" "RoadmapCategory" NOT NULL DEFAULT 'other',
    "priority" "RoadmapPriority" NOT NULL DEFAULT 'medium',
    "status" "RoadmapStatus" NOT NULL DEFAULT 'planned',
    "startDate" TIMESTAMP(3),
    "targetDate" TIMESTAMP(3),
    "progressPct" INTEGER NOT NULL DEFAULT 0,
    "metricKey" TEXT,
    "metricBaseline" DECIMAL(18,4),
    "metricTarget" DECIMAL(18,4),
    "successCriteria" TEXT,
    "notes" TEXT,
    "linkedCommandHref" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadmapInitiative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadmapSubtask" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "isMilestone" BOOLEAN NOT NULL DEFAULT false,
    "dueDate" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RoadmapSubtask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadmapDependency" (
    "id" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,
    "dependsOnId" TEXT NOT NULL,

    CONSTRAINT "RoadmapDependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObjectiveInitiativeLink" (
    "id" TEXT NOT NULL,
    "objectiveId" TEXT NOT NULL,
    "initiativeId" TEXT NOT NULL,

    CONSTRAINT "ObjectiveInitiativeLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForecastScenario" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" "ForecastKind" NOT NULL DEFAULT 'expected',
    "startMonth" TIMESTAMP(3) NOT NULL,
    "horizonMonths" INTEGER NOT NULL DEFAULT 24,
    "openingCashPence" INTEGER NOT NULL DEFAULT 0,
    "assumptions" JSONB NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ForecastScenario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpenseCategory_archived_idx" ON "ExpenseCategory"("archived");

-- CreateIndex
CREATE INDEX "ExpenseSupplier_name_idx" ON "ExpenseSupplier"("name");

-- CreateIndex
CREATE INDEX "Expense_status_idx" ON "Expense"("status");

-- CreateIndex
CREATE INDEX "Expense_categoryId_idx" ON "Expense"("categoryId");

-- CreateIndex
CREATE INDEX "Expense_frequency_idx" ON "Expense"("frequency");

-- CreateIndex
CREATE INDEX "Expense_autoKey_idx" ON "Expense"("autoKey");

-- CreateIndex
CREATE INDEX "ExpensePriceEntry_expenseId_effectiveFrom_idx" ON "ExpensePriceEntry"("expenseId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "ExpensePayment_expenseId_paidOn_idx" ON "ExpensePayment"("expenseId", "paidOn");

-- CreateIndex
CREATE INDEX "ExpensePayment_paidOn_idx" ON "ExpensePayment"("paidOn");

-- CreateIndex
CREATE INDEX "ExpenseBudget_month_idx" ON "ExpenseBudget"("month");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseBudget_month_categoryId_key" ON "ExpenseBudget"("month", "categoryId");

-- CreateIndex
CREATE INDEX "ExpenseDocument_expenseId_idx" ON "ExpenseDocument"("expenseId");

-- CreateIndex
CREATE INDEX "MetricSnapshot_metricKey_periodStart_idx" ON "MetricSnapshot"("metricKey", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "MetricSnapshot_metricKey_periodStart_key" ON "MetricSnapshot"("metricKey", "periodStart");

-- CreateIndex
CREATE INDEX "Objective_archived_idx" ON "Objective"("archived");

-- CreateIndex
CREATE INDEX "Objective_category_idx" ON "Objective"("category");

-- CreateIndex
CREATE INDEX "ObjectiveProgress_objectiveId_recordedAt_idx" ON "ObjectiveProgress"("objectiveId", "recordedAt");

-- CreateIndex
CREATE INDEX "RoadmapInitiative_archived_idx" ON "RoadmapInitiative"("archived");

-- CreateIndex
CREATE INDEX "RoadmapInitiative_category_idx" ON "RoadmapInitiative"("category");

-- CreateIndex
CREATE INDEX "RoadmapInitiative_status_idx" ON "RoadmapInitiative"("status");

-- CreateIndex
CREATE INDEX "RoadmapSubtask_initiativeId_idx" ON "RoadmapSubtask"("initiativeId");

-- CreateIndex
CREATE INDEX "RoadmapDependency_dependsOnId_idx" ON "RoadmapDependency"("dependsOnId");

-- CreateIndex
CREATE UNIQUE INDEX "RoadmapDependency_initiativeId_dependsOnId_key" ON "RoadmapDependency"("initiativeId", "dependsOnId");

-- CreateIndex
CREATE INDEX "ObjectiveInitiativeLink_initiativeId_idx" ON "ObjectiveInitiativeLink"("initiativeId");

-- CreateIndex
CREATE UNIQUE INDEX "ObjectiveInitiativeLink_objectiveId_initiativeId_key" ON "ObjectiveInitiativeLink"("objectiveId", "initiativeId");

-- CreateIndex
CREATE INDEX "ForecastScenario_archived_idx" ON "ForecastScenario"("archived");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "ExpenseSupplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpensePriceEntry" ADD CONSTRAINT "ExpensePriceEntry_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpensePayment" ADD CONSTRAINT "ExpensePayment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseBudget" ADD CONSTRAINT "ExpenseBudget_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseDocument" ADD CONSTRAINT "ExpenseDocument_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjectiveProgress" ADD CONSTRAINT "ObjectiveProgress_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "Objective"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapSubtask" ADD CONSTRAINT "RoadmapSubtask_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "RoadmapInitiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapDependency" ADD CONSTRAINT "RoadmapDependency_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "RoadmapInitiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapDependency" ADD CONSTRAINT "RoadmapDependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "RoadmapInitiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjectiveInitiativeLink" ADD CONSTRAINT "ObjectiveInitiativeLink_objectiveId_fkey" FOREIGN KEY ("objectiveId") REFERENCES "Objective"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjectiveInitiativeLink" ADD CONSTRAINT "ObjectiveInitiativeLink_initiativeId_fkey" FOREIGN KEY ("initiativeId") REFERENCES "RoadmapInitiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;


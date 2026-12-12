-- CreateTable
CREATE TABLE "BankHoliday" (
    "id" TEXT NOT NULL,
    "division" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'https://www.gov.uk/bank-holidays.json',
    "fetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bankholiday_division_date_key" ON "BankHoliday"("division", "date");

-- CreateIndex
CREATE INDEX "bankholiday_division_date_idx" ON "BankHoliday"("division", "date");

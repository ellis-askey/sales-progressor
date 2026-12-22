-- Progression-business toggle: hide the "Time on file" effort figure from the
-- agencies the business progresses for. Additive, nullable-free with a default,
-- zero backfill, zero downtime. Default TRUE preserves current behaviour.
ALTER TABLE "ProgressionBusiness" ADD COLUMN "showTimeOnFileToAgents" BOOLEAN NOT NULL DEFAULT true;

-- Marks a system-generated audit/change-log line (e.g. "Purchase price updated…",
-- "{name} removed from the file.") as distinct from a written note. Drives the
-- Activity feed filter's "Audit trail" vs "File notes" split. Defaults false so
-- existing rows (and all written notes) stay File notes; set true by
-- lib/services/activity.ts logActivity + the direct change-log writers.
ALTER TABLE "OutboundMessage" ADD COLUMN "isAuditNote" BOOLEAN NOT NULL DEFAULT false;

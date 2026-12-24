-- Preview schema sync already added these fields. Existing rows keep legacy behaviour.
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE "OutboundMessage" ADD COLUMN IF NOT EXISTS "externalHandoff" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "EnquiryTracker" ADD COLUMN IF NOT EXISTS "snoozeKind" TEXT;
COMMIT;

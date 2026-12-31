BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE "AppointmentConnection" (
  "id" TEXT PRIMARY KEY,
  "hostUserId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "provider" TEXT NOT NULL CHECK ("provider" IN ('outlook','google','zoom')),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "state" TEXT NOT NULL CHECK ("state" IN ('ready','expired','disconnected')),
  "settings" JSONB NOT NULL,
  "credentials" BYTEA,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CHECK (("state" = 'ready') = ("credentials" IS NOT NULL)),
  UNIQUE ("hostUserId","provider")
);
CREATE TABLE "AppointmentSync" (
  "occurrenceId" TEXT PRIMARY KEY REFERENCES "AppointmentOccurrence"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "operationKey" TEXT NOT NULL UNIQUE,
  "provider" TEXT NOT NULL,
  "destination" TEXT,
  "calendarEventId" TEXT,
  "meetingId" TEXT,
  "state" TEXT NOT NULL CHECK ("state" IN ('pending','confirmed','review','superseded','cancelled','failed')),
  "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" > 0),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "AppointmentSync_state_updatedAt_idx" ON "AppointmentSync"("state","updatedAt");

CREATE TABLE "AppointmentJob" (
  "id" TEXT PRIMARY KEY,
  "appointmentId" TEXT NOT NULL REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL UNIQUE,
  "dueAt" TIMESTAMPTZ(3) NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'waiting' CHECK ("state" IN ('waiting','running','captured','cancelled','review','done')),
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "payload" BYTEA,
  "leaseUntil" TIMESTAMPTZ(3),
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CHECK (("state" = 'running') = ("leaseUntil" IS NOT NULL))
);
CREATE INDEX "AppointmentJob_state_dueAt_idx" ON "AppointmentJob"("state","dueAt");
CREATE INDEX "AppointmentJob_appointmentId_kind_idx" ON "AppointmentJob"("appointmentId","kind");
ALTER TABLE "AppointmentConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppointmentSync" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppointmentJob" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AppointmentConnection","AppointmentSync","AppointmentJob" FROM PUBLIC,anon,authenticated;
COMMIT;

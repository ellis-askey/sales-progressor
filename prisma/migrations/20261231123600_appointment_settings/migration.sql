-- No default rows or backfill. The server validates the closed JSON shape on
-- read and write. Neither the client role nor authenticated API roles may read.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE "AppointmentPolicy" (
  "id" text PRIMARY KEY,
  "operator" "AppointmentOperator" NOT NULL,
  "agencyId" text REFERENCES "Agency"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "businessId" text REFERENCES "ProgressionBusiness"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "version" integer NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "settings" jsonb NOT NULL CHECK (jsonb_typeof("settings") = 'object'),
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "appointment_policy_owner" CHECK (
    ("operator" = 'agency' AND "agencyId" IS NOT NULL AND "businessId" IS NULL)
    OR ("operator" = 'independent' AND "agencyId" IS NULL AND "businessId" IS NOT NULL)
    OR ("operator" = 'tsp' AND "agencyId" IS NULL AND "businessId" IS NULL)
  )
);
CREATE UNIQUE INDEX "AppointmentPolicy_agencyId_key" ON "AppointmentPolicy"("agencyId");
CREATE UNIQUE INDEX "AppointmentPolicy_businessId_key" ON "AppointmentPolicy"("businessId");
CREATE UNIQUE INDEX "appointment_policy_tsp" ON "AppointmentPolicy"("operator") WHERE "operator" = 'tsp';

CREATE TABLE "AppointmentAvailability" (
  "hostUserId" text PRIMARY KEY REFERENCES "User"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "version" integer NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "zone" text NOT NULL DEFAULT 'Europe/London' CHECK ("zone" = 'Europe/London'),
  "schedule" jsonb NOT NULL CHECK (jsonb_typeof("schedule") = 'object'),
  "updatedAt" timestamptz(3) NOT NULL
);

ALTER TABLE "AppointmentPolicy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppointmentAvailability" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AppointmentPolicy", "AppointmentAvailability" FROM PUBLIC, anon, authenticated;
COMMIT;

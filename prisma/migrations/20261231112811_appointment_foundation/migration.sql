-- Video follow-up appointments. Empty on installation. No historical updates.
-- Pre-provision btree_gist in public or extensions. Do not silently alter a shared extension.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public, extensions;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON e.extnamespace = n.oid
      WHERE e.extname = 'btree_gist' AND n.nspname IN ('public','extensions')) THEN
    RAISE EXCEPTION 'Approval and provisioning of btree_gist required before migration';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "AppointmentKind" AS ENUM ('follow_up_video');

-- CreateEnum
CREATE TYPE "AppointmentOperator" AS ENUM ('agency', 'tsp', 'independent');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('invited', 'reserving', 'booked', 'completed', 'no_show', 'cancelled', 'not_required', 'withdrawn', 'abandoned');

-- CreateEnum
CREATE TYPE "AppointmentSlotState" AS ENUM ('held', 'confirmed', 'releasing', 'superseded', 'cancelled', 'expired', 'failed', 'closed');

-- CreateEnum
CREATE TYPE "AppointmentPlatform" AS ENUM ('manual', 'teams', 'meet', 'zoom');

-- CreateEnum
CREATE TYPE "AppointmentGrantPurpose" AS ENUM ('book', 'manage');

-- CreateEnum
CREATE TYPE "AppointmentActor" AS ENUM ('staff', 'client', 'system');

-- CreateEnum
CREATE TYPE "AppointmentSource" AS ENUM ('sale', 'introduction', 'hub', 'portal', 'booking_link', 'worker', 'lifecycle');

-- CreateEnum
CREATE TYPE "AppointmentAction" AS ENUM ('intro_skipped', 'intro_restored', 'round_notes_updated', 'invitation_created', 'invitation_reissued', 'invitation_withdrawn', 'invitation_expired', 'delivery_accepted', 'delivery_failed', 'hold_placed', 'hold_expired', 'hold_failed', 'booked', 'rescheduled', 'cancelled', 'release_completed', 'completed', 'no_show', 'outcome_corrected', 'video_skipped', 'video_restored', 'access_revoked', 'review_required');

-- CreateTable
CREATE TABLE "IntroductionSideState" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "side" "MilestoneSide" NOT NULL,
    "buyerRoundId" TEXT,
    "skippedAt" TIMESTAMPTZ(3),
    "roundNotesCiphertext" BYTEA,
    "roundNotesUpdatedAt" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "IntroductionSideState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "side" "MilestoneSide" NOT NULL,
    "buyerRoundId" TEXT,
    "kind" "AppointmentKind" NOT NULL,
    "operator" "AppointmentOperator" NOT NULL,
    "operatorAgencyId" TEXT,
    "operatorBusinessId" TEXT,
    "contactId" TEXT,
    "hostUserId" TEXT,
    "status" "AppointmentStatus" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "policySnapshot" JSONB,
    "questionCiphertext" BYTEA,
    "reviewRequiredAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentOccurrence" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "hostUserId" TEXT,
    "state" "AppointmentSlotState" NOT NULL,
    "platform" "AppointmentPlatform" NOT NULL,
    "zone" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "bufferBeforeMin" INTEGER NOT NULL,
    "bufferAfterMin" INTEGER NOT NULL,
    "blockedFrom" TIMESTAMPTZ(3) NOT NULL,
    "blockedUntil" TIMESTAMPTZ(3) NOT NULL,
    "holdExpiresAt" TIMESTAMPTZ(3) NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3),
    "attendedOn" DATE,
    "actualStartAt" TIMESTAMPTZ(3),
    "outcomeRecordedAt" TIMESTAMPTZ(3),
    "joinLinkCiphertext" BYTEA,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppointmentOccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentGrant" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "purpose" "AppointmentGrantPurpose" NOT NULL,
    "generation" INTEGER NOT NULL,
    "tokenDigest" BYTEA NOT NULL,
    "issuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "firstSentAt" TIMESTAMPTZ(3),
    "consumedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AppointmentGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentEvent" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT,
    "introStateId" TEXT,
    "occurrenceId" TEXT,
    "grantId" TEXT,
    "revision" INTEGER NOT NULL,
    "requestKey" TEXT NOT NULL,
    "requestDigest" BYTEA NOT NULL,
    "actor" "AppointmentActor" NOT NULL,
    "source" "AppointmentSource" NOT NULL,
    "actorUserId" TEXT,
    "action" "AppointmentAction" NOT NULL,
    "statusAfter" "AppointmentStatus",
    "attendedOn" DATE,
    "actualStartAt" TIMESTAMPTZ(3),
    "reasonCode" VARCHAR(48),
    "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IntroductionSideState_buyerRoundId_idx" ON "IntroductionSideState"("buyerRoundId");

-- CreateIndex
CREATE INDEX "Appointment_transactionId_side_buyerRoundId_kind_createdAt_idx" ON "Appointment"("transactionId", "side", "buyerRoundId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "Appointment_buyerRoundId_idx" ON "Appointment"("buyerRoundId");

-- CreateIndex
CREATE INDEX "Appointment_contactId_idx" ON "Appointment"("contactId");

-- CreateIndex
CREATE INDEX "Appointment_hostUserId_status_idx" ON "Appointment"("hostUserId", "status");

-- CreateIndex
CREATE INDEX "Appointment_operatorAgencyId_idx" ON "Appointment"("operatorAgencyId");

-- CreateIndex
CREATE INDEX "Appointment_operatorBusinessId_idx" ON "Appointment"("operatorBusinessId");

-- CreateIndex
CREATE INDEX "AppointmentOccurrence_hostUserId_startsAt_idx" ON "AppointmentOccurrence"("hostUserId", "startsAt");

-- CreateIndex
CREATE INDEX "AppointmentOccurrence_state_holdExpiresAt_idx" ON "AppointmentOccurrence"("state", "holdExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentOccurrence_appointmentId_sequence_key" ON "AppointmentOccurrence"("appointmentId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentGrant_tokenDigest_key" ON "AppointmentGrant"("tokenDigest");

-- CreateIndex
CREATE INDEX "AppointmentGrant_expiresAt_idx" ON "AppointmentGrant"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentGrant_appointmentId_purpose_generation_key" ON "AppointmentGrant"("appointmentId", "purpose", "generation");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentEvent_requestKey_key" ON "AppointmentEvent"("requestKey");

-- CreateIndex
CREATE INDEX "AppointmentEvent_occurrenceId_idx" ON "AppointmentEvent"("occurrenceId");

-- CreateIndex
CREATE INDEX "AppointmentEvent_grantId_idx" ON "AppointmentEvent"("grantId");

-- CreateIndex
CREATE INDEX "AppointmentEvent_actorUserId_idx" ON "AppointmentEvent"("actorUserId");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentEvent_appointmentId_revision_key" ON "AppointmentEvent"("appointmentId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentEvent_introStateId_revision_key" ON "AppointmentEvent"("introStateId", "revision");

-- AddForeignKey
ALTER TABLE "IntroductionSideState" ADD CONSTRAINT "IntroductionSideState_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PropertyTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntroductionSideState" ADD CONSTRAINT "IntroductionSideState_buyerRoundId_fkey" FOREIGN KEY ("buyerRoundId") REFERENCES "BuyerRound"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "PropertyTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_buyerRoundId_fkey" FOREIGN KEY ("buyerRoundId") REFERENCES "BuyerRound"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_operatorAgencyId_fkey" FOREIGN KEY ("operatorAgencyId") REFERENCES "Agency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_operatorBusinessId_fkey" FOREIGN KEY ("operatorBusinessId") REFERENCES "ProgressionBusiness"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_hostUserId_fkey" FOREIGN KEY ("hostUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentOccurrence" ADD CONSTRAINT "AppointmentOccurrence_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentOccurrence" ADD CONSTRAINT "AppointmentOccurrence_hostUserId_fkey" FOREIGN KEY ("hostUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentGrant" ADD CONSTRAINT "AppointmentGrant_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentEvent" ADD CONSTRAINT "AppointmentEvent_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentEvent" ADD CONSTRAINT "AppointmentEvent_introStateId_fkey" FOREIGN KEY ("introStateId") REFERENCES "IntroductionSideState"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentEvent" ADD CONSTRAINT "AppointmentEvent_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "AppointmentOccurrence"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentEvent" ADD CONSTRAINT "AppointmentEvent_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "AppointmentGrant"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentEvent" ADD CONSTRAINT "AppointmentEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IntroductionSideState"
  ADD CHECK (("side" = 'vendor' AND "buyerRoundId" IS NULL)
          OR ("side" = 'purchaser' AND "buyerRoundId" IS NOT NULL)),
  ADD CHECK ("version" > 0),
  ADD CHECK ("roundNotesUpdatedAt" IS NULL OR "side" = 'purchaser'),
  ADD CHECK ("roundNotesCiphertext" IS NULL OR "roundNotesUpdatedAt" IS NOT NULL);

CREATE UNIQUE INDEX intro_vendor_scope ON "IntroductionSideState" ("transactionId")
  WHERE "side" = 'vendor';
CREATE UNIQUE INDEX intro_purchaser_scope
  ON "IntroductionSideState" ("transactionId", "buyerRoundId")
  WHERE "side" = 'purchaser';

ALTER TABLE "Appointment"
  ADD CHECK (("side" = 'vendor' AND "buyerRoundId" IS NULL)
          OR ("side" = 'purchaser' AND "buyerRoundId" IS NOT NULL)),
  ADD CHECK ("version" > 0),
  ADD CHECK ("operator" = 'agency' OR "operatorAgencyId" IS NULL),
  ADD CHECK ("operator" = 'independent' OR "operatorBusinessId" IS NULL),
  ADD CHECK ("status" NOT IN ('invited', 'reserving', 'booked')
          OR ("contactId" IS NOT NULL AND "hostUserId" IS NOT NULL)),
  ADD CHECK ("status" NOT IN ('invited', 'reserving', 'booked', 'not_required')
          OR ("operator" = 'agency' AND "operatorAgencyId" IS NOT NULL)
          OR ("operator" = 'independent' AND "operatorBusinessId" IS NOT NULL)
          OR "operator" = 'tsp');

CREATE UNIQUE INDEX appointment_vendor_open ON "Appointment" ("transactionId", "kind")
  WHERE "side" = 'vendor' AND "status" IN ('invited','reserving','booked','not_required');
CREATE UNIQUE INDEX appointment_purchaser_open
  ON "Appointment" ("transactionId", "buyerRoundId", "kind")
  WHERE "side" = 'purchaser' AND "status" IN ('invited','reserving','booked','not_required');

ALTER TABLE "AppointmentOccurrence"
  ADD CHECK ("sequence" > 0 AND "startsAt" < "endsAt"),
  ADD CHECK ("bufferBeforeMin" >= 0 AND "bufferAfterMin" >= 0),
  ADD CHECK ("blockedFrom" = "startsAt" - "bufferBeforeMin" * INTERVAL '1 minute'),
  ADD CHECK ("blockedUntil" = "endsAt" + "bufferAfterMin" * INTERVAL '1 minute'),
  ADD CHECK ("holdExpiresAt" > "createdAt"),
  ADD CHECK ("state" NOT IN ('held','confirmed','releasing') OR "hostUserId" IS NOT NULL),
  ADD CHECK ("state" NOT IN ('confirmed','superseded','closed') OR "confirmedAt" IS NOT NULL),
  ADD CHECK ("state" <> 'held' OR "confirmedAt" IS NULL),
  ADD CHECK (("state" = 'closed') = ("outcomeRecordedAt" IS NOT NULL)),
  ADD CHECK ("attendedOn" IS NULL OR "state" = 'closed'),
  ADD CHECK ("actualStartAt" IS NULL OR "attendedOn" IS NOT NULL);

CREATE UNIQUE INDEX appointment_one_candidate ON "AppointmentOccurrence" ("appointmentId")
  WHERE "state" = 'held';
CREATE UNIQUE INDEX appointment_one_current ON "AppointmentOccurrence" ("appointmentId")
  WHERE "state" = 'confirmed';

-- Allow a single pending move to intersect its own current interval only.
ALTER TABLE "AppointmentOccurrence"
  ADD CONSTRAINT appointment_host_time EXCLUDE USING gist (
    "hostUserId" WITH =,
    tstzrange("blockedFrom", "blockedUntil", '[)') WITH &&,
    "appointmentId" WITH <>
  ) WHERE ("state" IN ('held','confirmed','releasing'));

ALTER TABLE "AppointmentGrant"
  ADD CHECK ("generation" > 0 AND "expiresAt" > "issuedAt"),
  ADD CHECK ("firstSentAt" IS NULL OR "firstSentAt" >= "issuedAt"),
  ADD CHECK ("revokedAt" IS NULL OR "revokedAt" >= "issuedAt"),
  ADD CHECK ("consumedAt" IS NULL OR "consumedAt" >= "issuedAt");
CREATE UNIQUE INDEX appointment_one_live_grant ON "AppointmentGrant" ("appointmentId", "purpose")
  WHERE "revokedAt" IS NULL AND "consumedAt" IS NULL;

ALTER TABLE "AppointmentEvent"
  ADD CHECK (num_nonnulls("appointmentId","introStateId") = 1),
  ADD CHECK ("revision" > 0),
  ADD CHECK ("actor" = 'staff' OR "actorUserId" IS NULL),
  ADD CHECK (("introStateId" IS NOT NULL) =
             ("action" IN ('intro_skipped','intro_restored','round_notes_updated'))),
  ADD CHECK ("introStateId" IS NULL OR
             ("occurrenceId" IS NULL AND "grantId" IS NULL AND "statusAfter" IS NULL)),
  ADD CHECK ("actualStartAt" IS NULL OR "attendedOn" IS NOT NULL);

CREATE UNIQUE INDEX appointment_one_outcome ON "AppointmentOccurrence" ("appointmentId")
  WHERE state = 'closed';
ALTER TABLE "AppointmentGrant" ADD CHECK (octet_length("tokenDigest") = 32);
ALTER TABLE "AppointmentEvent"
  ADD CHECK (octet_length("requestDigest") = 32),
  ADD CHECK ("reasonCode" IS NULL OR "reasonCode" ~ '^[a-z_]{1,48}$');

-- Cross-row invariants are checked at commit so that a move can retire its old
-- slot and a sale purge can cascade through several foreign keys in one statement.
CREATE FUNCTION public.appointment_scope_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  aid text;
  a "Appointment"%ROWTYPE;
  s "IntroductionSideState"%ROWTYPE;
  f "PropertyTransaction"%ROWTYPE;
  active_offer boolean;
BEGIN
  IF TG_TABLE_NAME = 'IntroductionSideState' THEN
    SELECT * INTO s FROM "IntroductionSideState" WHERE id = NEW.id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF s."buyerRoundId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "BuyerRound" r JOIN "PropertyTransaction" t ON t.id = r."transactionId"
        WHERE r.id = s."buyerRoundId" AND t.id = s."transactionId" AND r.status = 'active'
          AND t."activeBuyerRoundId" = r.id
          AND (s."roundNotesUpdatedAt" IS NULL OR r."roundNumber" > 1)
    ) THEN RAISE EXCEPTION 'Invalid introduction round' USING ERRCODE = '23514'; END IF;
    IF NOT EXISTS (SELECT 1 FROM "AppointmentEvent" WHERE "introStateId" = s.id AND revision = s.version)
      THEN RAISE EXCEPTION 'Missing introduction revision' USING ERRCODE = '23514'; END IF;
    RETURN NULL;
  ELSIF TG_TABLE_NAME = 'AppointmentEvent' THEN
    IF NOT EXISTS (SELECT 1 FROM "AppointmentEvent" WHERE id = NEW.id) THEN RETURN NULL; END IF;
    IF (NEW."occurrenceId" IS NOT NULL AND NOT EXISTS
       (SELECT 1 FROM "AppointmentOccurrence" WHERE id = NEW."occurrenceId" AND "appointmentId" = NEW."appointmentId"))
       OR (NEW."grantId" IS NOT NULL AND NOT EXISTS
       (SELECT 1 FROM "AppointmentGrant" WHERE id = NEW."grantId" AND "appointmentId" = NEW."appointmentId"))
       OR (NEW."appointmentId" IS NOT NULL AND NEW.revision > (SELECT version FROM "Appointment" WHERE id = NEW."appointmentId"))
       OR (NEW."introStateId" IS NOT NULL AND NEW.revision > (SELECT version FROM "IntroductionSideState" WHERE id = NEW."introStateId"))
      THEN RAISE EXCEPTION 'Invalid appointment history' USING ERRCODE = '23514'; END IF;
    RETURN NULL;
  ELSIF TG_TABLE_NAME = 'Appointment' THEN aid := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN aid := OLD."appointmentId";
  ELSE aid := NEW."appointmentId";
  END IF;
  SELECT * INTO a FROM "Appointment" WHERE id = aid;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO STRICT f FROM "PropertyTransaction" WHERE id = a."transactionId";
  active_offer := a.status IN ('invited','reserving','booked','not_required') AND a."reviewRequiredAt" IS NULL;
  IF a."buyerRoundId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "BuyerRound" r WHERE r.id = a."buyerRoundId" AND r."transactionId" = f.id
        AND (NOT active_offer OR (f."activeBuyerRoundId" = r.id AND r.status = 'active'))
    ) THEN RAISE EXCEPTION 'Invalid appointment round' USING ERRCODE = '23514'; END IF;
  IF a."contactId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Contact" c WHERE c.id = a."contactId" AND c."propertyTransactionId" = f.id
      AND c."roleType"::text = a.side::text AND c."buyerRoundId" IS NOT DISTINCT FROM a."buyerRoundId"
      AND (NOT active_offer OR c."isPrincipal")
    ) THEN RAISE EXCEPTION 'Invalid appointment recipient' USING ERRCODE = '23514'; END IF;
  IF active_offer AND (
    f.status <> 'active' OR f."isDemo" OR f."heldPendingCardAt" IS NOT NULL OR
    (a.operator = 'agency') <> (f."progressedBy" = 'agent') OR
    CASE a.operator
      WHEN 'agency' THEN f."serviceType" <> 'self_managed' OR a."operatorAgencyId" IS DISTINCT FROM f."agencyId"
      WHEN 'independent' THEN f."serviceType" <> 'outsourced' OR f."progressionBusinessId" IS DISTINCT FROM a."operatorBusinessId"
        OR NOT EXISTS (SELECT 1 FROM "ProgressionBusiness" b WHERE b.id = a."operatorBusinessId" AND NOT b."isTsp")
      WHEN 'tsp' THEN f."serviceType" <> 'outsourced' OR (f."progressionBusinessId" IS NOT NULL AND NOT EXISTS
        (SELECT 1 FROM "ProgressionBusiness" b WHERE b.id = f."progressionBusinessId" AND b."isTsp"))
    END
    OR (a.status <> 'not_required' AND (
      a."hostUserId" IS DISTINCT FROM coalesce(f."assignedUserId", CASE WHEN a.operator = 'agency' THEN f."agentUserId" END)
      OR NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = a."hostUserId" AND u."deactivatedAt" IS NULL
        AND NOT u."isDemo" AND u."agencyId" IS NOT DISTINCT FROM a."operatorAgencyId"
        AND u."progressionBusinessId" IS NOT DISTINCT FROM a."operatorBusinessId"
        AND ((a.operator = 'agency' AND u.role IN ('director','negotiator')
              AND (f."assignedUserId" IS NULL OR (u."isInHouseProgressor" AND EXISTS (
                SELECT 1 FROM "Agency" ag WHERE ag.id = f."agencyId" AND ag."inHouseProgressionEnabled"))))
          OR (a.operator <> 'agency' AND u.role = 'sales_progressor')))
    ))
  ) THEN RAISE EXCEPTION 'Invalid appointment operator or host' USING ERRCODE = '23514'; END IF;

  IF NOT EXISTS (SELECT 1 FROM "AppointmentEvent" e WHERE e."appointmentId" = aid
        AND e.revision = a.version AND e."statusAfter" = a.status)
    OR (a.status = 'invited' AND NOT EXISTS (SELECT 1 FROM "AppointmentGrant"
        WHERE "appointmentId" = aid AND purpose = 'book' AND "revokedAt" IS NULL AND "consumedAt" IS NULL))
    OR (a.status = 'booked') <> EXISTS (SELECT 1 FROM "AppointmentOccurrence" WHERE "appointmentId" = aid AND state = 'confirmed')
    OR (a.status IN ('completed','no_show')) <> EXISTS (SELECT 1 FROM "AppointmentOccurrence" WHERE "appointmentId" = aid AND state = 'closed')
    OR (a.status = 'reserving' AND NOT EXISTS (SELECT 1 FROM "AppointmentOccurrence" WHERE "appointmentId" = aid AND state = 'held'))
    OR EXISTS (SELECT 1 FROM "AppointmentOccurrence" o WHERE o."appointmentId" = aid AND (
      (o.state = 'held' AND a.status NOT IN ('reserving','booked'))
      OR (o.state IN ('confirmed','held','releasing') AND o."hostUserId" IS DISTINCT FROM a."hostUserId")
      OR (o.state = 'closed' AND ((a.status = 'completed') <> (o."attendedOn" IS NOT NULL)))))
    OR EXISTS (SELECT 1 FROM "AppointmentGrant" g WHERE g."appointmentId" = aid
      AND g."revokedAt" IS NULL AND g."consumedAt" IS NULL AND
      (a."reviewRequiredAt" IS NOT NULL OR (g.purpose = 'book' AND a.status NOT IN ('invited','reserving'))
       OR (g.purpose = 'manage' AND a.status <> 'booked')))
    THEN RAISE EXCEPTION 'Inconsistent booking, grant or revision' USING ERRCODE = '23514'; END IF;
  RETURN NULL;
END $$;

-- Identity and historical times cannot be repurposed. Allow FK cleanup of
-- removed users and contacts, and deletion only with the owning sale.
CREATE FUNCTION public.appointment_identity_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME IN ('Appointment','IntroductionSideState') THEN
      IF NOT EXISTS (SELECT 1 FROM "PropertyTransaction" WHERE id = OLD."transactionId") THEN RETURN OLD; END IF;
    ELSIF TG_TABLE_NAME = 'AppointmentEvent' THEN
      IF NOT EXISTS (SELECT 1 FROM "Appointment" WHERE id = OLD."appointmentId")
        AND NOT EXISTS (SELECT 1 FROM "IntroductionSideState" WHERE id = OLD."introStateId") THEN RETURN OLD; END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM "Appointment" WHERE id = OLD."appointmentId") THEN RETURN OLD;
    END IF;
    RAISE EXCEPTION 'Appointment history is retained' USING ERRCODE = '23514';
  END IF;
  IF OLD.id IS DISTINCT FROM NEW.id THEN RAISE EXCEPTION 'Immutable appointment id' USING ERRCODE = '23514'; END IF;
  CASE TG_TABLE_NAME
    WHEN 'AppointmentEvent' THEN
      IF NEW."actorUserId" IS NULL AND OLD."actorUserId" IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM "User" WHERE id = OLD."actorUserId")
         AND (to_jsonb(NEW) - 'actorUserId') = (to_jsonb(OLD) - 'actorUserId') THEN RETURN NEW; END IF;
    WHEN 'IntroductionSideState' THEN
      IF (NEW."transactionId", NEW.side, NEW."buyerRoundId") IS NOT DISTINCT FROM
         (OLD."transactionId", OLD.side, OLD."buyerRoundId") AND NEW.version = OLD.version + 1 THEN RETURN NEW; END IF;
    WHEN 'Appointment' THEN
      IF (NEW."transactionId", NEW.side, NEW."buyerRoundId", NEW.kind, NEW.operator) IS NOT DISTINCT FROM
         (OLD."transactionId", OLD.side, OLD."buyerRoundId", OLD.kind, OLD.operator)
         AND (NEW."hostUserId" IS NULL OR NEW."hostUserId" = OLD."hostUserId")
         AND (NEW."contactId" IS NULL OR NEW."contactId" = OLD."contactId")
         AND (NEW."operatorAgencyId" IS NULL OR NEW."operatorAgencyId" = OLD."operatorAgencyId")
         AND (NEW."operatorBusinessId" IS NULL OR NEW."operatorBusinessId" = OLD."operatorBusinessId")
         AND (NEW.version = OLD.version + 1 OR
           (to_jsonb(NEW) - ARRAY['hostUserId','contactId','operatorAgencyId','operatorBusinessId']) =
           (to_jsonb(OLD) - ARRAY['hostUserId','contactId','operatorAgencyId','operatorBusinessId'])) THEN RETURN NEW; END IF;
    WHEN 'AppointmentGrant' THEN
      IF (NEW."appointmentId", NEW."tokenDigest", NEW.purpose, NEW.generation, NEW."expiresAt", NEW."issuedAt") =
         (OLD."appointmentId", OLD."tokenDigest", OLD.purpose, OLD.generation, OLD."expiresAt", OLD."issuedAt")
         AND (OLD."consumedAt" IS NULL OR NEW."consumedAt" = OLD."consumedAt")
         AND (OLD."revokedAt" IS NULL OR NEW."revokedAt" = OLD."revokedAt")
         AND (OLD."firstSentAt" IS NULL OR NEW."firstSentAt" = OLD."firstSentAt") THEN RETURN NEW; END IF;
    WHEN 'AppointmentOccurrence' THEN
      IF (NEW."appointmentId", NEW.sequence, NEW."startsAt", NEW."endsAt", NEW."blockedFrom", NEW."blockedUntil",
          NEW.zone, NEW.platform, NEW."holdExpiresAt") =
         (OLD."appointmentId", OLD.sequence, OLD."startsAt", OLD."endsAt", OLD."blockedFrom", OLD."blockedUntil",
          OLD.zone, OLD.platform, OLD."holdExpiresAt")
         AND (OLD."confirmedAt" IS NULL OR NEW."confirmedAt" = OLD."confirmedAt")
         AND (NEW."hostUserId" IS NULL OR NEW."hostUserId" = OLD."hostUserId")
         AND (OLD.state = NEW.state OR (OLD.state = 'held' AND NEW.state IN ('confirmed','expired','failed','cancelled','releasing'))
           OR (OLD.state = 'confirmed' AND NEW.state IN ('superseded','closed','releasing','cancelled'))
           OR (OLD.state = 'releasing' AND NEW.state = 'cancelled')) THEN RETURN NEW; END IF;
  END CASE;
  RAISE EXCEPTION 'Immutable appointment history or stale revision' USING ERRCODE = '23514';
END $$;

REVOKE ALL ON FUNCTION public.appointment_scope_guard(), public.appointment_identity_guard() FROM PUBLIC, anon, authenticated;

ALTER TABLE "IntroductionSideState" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "IntroductionSideState" FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE ON "IntroductionSideState"
  FOR EACH ROW EXECUTE FUNCTION public.appointment_identity_guard();
CREATE CONSTRAINT TRIGGER validate_scope AFTER INSERT OR UPDATE ON "IntroductionSideState"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.appointment_scope_guard();

ALTER TABLE "Appointment" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "Appointment" FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE ON "Appointment"
  FOR EACH ROW EXECUTE FUNCTION public.appointment_identity_guard();
CREATE CONSTRAINT TRIGGER validate_scope AFTER INSERT OR UPDATE ON "Appointment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.appointment_scope_guard();

ALTER TABLE "AppointmentOccurrence" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AppointmentOccurrence" FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE ON "AppointmentOccurrence"
  FOR EACH ROW EXECUTE FUNCTION public.appointment_identity_guard();
CREATE CONSTRAINT TRIGGER validate_scope AFTER INSERT OR UPDATE ON "AppointmentOccurrence"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.appointment_scope_guard();

ALTER TABLE "AppointmentGrant" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AppointmentGrant" FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE ON "AppointmentGrant"
  FOR EACH ROW EXECUTE FUNCTION public.appointment_identity_guard();
CREATE CONSTRAINT TRIGGER validate_scope AFTER INSERT OR UPDATE ON "AppointmentGrant"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.appointment_scope_guard();

ALTER TABLE "AppointmentEvent" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AppointmentEvent" FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE ON "AppointmentEvent"
  FOR EACH ROW EXECUTE FUNCTION public.appointment_identity_guard();
CREATE CONSTRAINT TRIGGER validate_scope AFTER INSERT OR UPDATE ON "AppointmentEvent"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.appointment_scope_guard();

COMMIT;

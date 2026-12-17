BEGIN;
ALTER TABLE "PropertyTransaction" ADD COLUMN IF NOT EXISTS "clientFeeTerms" JSONB;

-- Cover creation, import and handover, including non-UI writers. Never infer terms on ordinary updates.
CREATE OR REPLACE FUNCTION capture_client_fee_terms() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."progressionBusinessId" IS NOT DISTINCT FROM OLD."progressionBusinessId"
       AND NEW."agencyId" IS NOT DISTINCT FROM OLD."agencyId" THEN
      NEW."clientFeeTerms" := OLD."clientFeeTerms";
      RETURN NEW;
    END IF;
  END IF;
  NEW."clientFeeTerms" := NULL;
  IF NEW."progressionBusinessId" IS NOT NULL THEN
    SELECT link."feeModel" INTO NEW."clientFeeTerms"
    FROM "ProgressionBusinessClient" link
    WHERE link."progressionBusinessId" = NEW."progressionBusinessId"
      AND link."agencyId" = NEW."agencyId" FOR SHARE;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS transaction_client_fee_assignment ON "PropertyTransaction";
CREATE TRIGGER transaction_client_fee_assignment
BEFORE INSERT OR UPDATE OF "progressionBusinessId", "agencyId", "clientFeeTerms"
ON "PropertyTransaction" FOR EACH ROW EXECUTE FUNCTION capture_client_fee_terms();
COMMIT;

-- Explicit post-sync verification: fail the staging deploy LOUDLY if a required table or its raw-SQL
-- financial constraint is missing after the schema sync — so a stale/subset schema can never silently
-- ship a database that has dropped required tables (the 8-table-drop incident, 2026-12-13). Extend the
-- lists below as new raw-SQL-guarded or financially-critical tables are added.
DO $$
DECLARE
  required_tables text[] := ARRAY['BillingAdjustmentRequest'];
  required_indexes text[] := ARRAY['BillingAdjustmentRequest_open_per_charge_uq'];
  t text;
  i text;
BEGIN
  FOREACH t IN ARRAY required_tables LOOP
    IF to_regclass('public.' || quote_ident(t)) IS NULL THEN
      RAISE EXCEPTION 'Schema verification FAILED: required table "%" is missing after deploy', t;
    END IF;
  END LOOP;
  FOREACH i IN ARRAY required_indexes LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = i) THEN
      RAISE EXCEPTION 'Schema verification FAILED: required index "%" is missing after deploy', i;
    END IF;
  END LOOP;
  RAISE NOTICE 'Schema verification passed: all required tables and raw-SQL constraints present.';
END $$;

-- Explicit post-sync verification: fail the staging deploy LOUDLY if a required table or its raw-SQL
-- financial constraint is missing after the schema sync — so a stale/subset schema can never silently
-- ship a database that has dropped required tables (the 8-table-drop incident, 2026-12-13). Extend the
-- lists below as new raw-SQL-guarded or financially-critical tables are added.
DO $$
DECLARE
  required_tables text[] := ARRAY['BillingAdjustmentRequest', 'AgencyExchangeOffer', 'BuyerRoundIntroArchive', 'ManualTask'];
  required_indexes text[] := ARRAY['BillingAdjustmentRequest_open_per_charge_uq', 'AgencyExchangeOffer_awardedSaleId_key'];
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
  IF NOT EXISTS (
    SELECT 1 FROM pg_class t JOIN pg_constraint c ON c.conrelid = t.oid
    WHERE t.oid = 'public."AgencyExchangeOffer"'::regclass AND t.relrowsecurity
      AND c.conname = 'offer_dates' AND c.convalidated
  ) THEN
    RAISE EXCEPTION 'Schema verification FAILED: missing first exchange protections';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class WHERE oid = 'public."BuyerRoundIntroArchive"'::regclass AND relrowsecurity
  ) OR EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'tsp_mcp')
      AND (has_any_column_privilege(oid, 'public."BuyerRoundIntroArchive"', 'SELECT,INSERT,UPDATE,REFERENCES')
        OR has_table_privilege(oid, 'public."BuyerRoundIntroArchive"', 'DELETE,TRUNCATE,TRIGGER'))
  ) THEN
    RAISE EXCEPTION 'Schema verification FAILED: buyer introduction archive is not private';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles r WHERE r.rolname = 'tsp_mcp'
      AND has_table_privilege(r.oid, 'public."PropertyTransaction"', 'SELECT')
      AND (NOT EXISTS (
        SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
        WHERE p.polrelid='public."PropertyTransaction"'::regclass AND p.polname='mcp_live_file'
          AND c.relrowsecurity AND NOT p.polpermissive AND r.oid=ANY(p.polroles)
          AND pg_get_expr(p.polqual,p.polrelid) LIKE '%mcp_file_permitted%'
      ) OR NOT EXISTS (
        SELECT 1 FROM pg_policy p WHERE p.polrelid='public."Notification"'::regclass
          AND p.polname='mcp_live_notification' AND NOT p.polpermissive AND r.oid=ANY(p.polroles)
      ))
  ) THEN
    RAISE EXCEPTION 'Schema verification FAILED: missing MCP live file boundary';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles r WHERE r.rolname = 'tsp_mcp'
      AND has_table_privilege(r.oid, 'public."ManualTask"', 'SELECT,INSERT,UPDATE')
      AND NOT EXISTS (
        SELECT 1 FROM pg_policy p JOIN pg_class t ON t.oid = p.polrelid
        WHERE t.oid = 'public."ManualTask"'::regclass AND t.relrowsecurity
          AND p.polname = 'mcp_manualtask_audience' AND NOT p.polpermissive
          AND p.polcmd = '*' AND r.oid = ANY(p.polroles)
      )
  ) THEN
    RAISE EXCEPTION 'Schema verification FAILED: missing MCP task audience policy';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles r WHERE r.rolname = 'tsp_mcp'
      AND has_table_privilege(r.oid, 'public."OutboundMessage"', 'SELECT')
      AND NOT EXISTS (
        SELECT 1 FROM pg_policy p JOIN pg_class t ON t.oid = p.polrelid
        WHERE t.oid = 'public."OutboundMessage"'::regclass AND t.relrowsecurity
          AND p.polname = 'mcp_activity_audience' AND NOT p.polpermissive
          AND p.polcmd = 'r' AND r.oid = ANY(p.polroles)
          AND pg_get_expr(p.polqual,p.polrelid) LIKE '%businessOnly%'
          AND pg_get_expr(p.polqual,p.polrelid) LIKE '%scope_kind%'
          AND pg_get_expr(p.polqual,p.polrelid) LIKE '%whatsapp%'
      )
  ) THEN
    RAISE EXCEPTION 'Schema verification FAILED: missing MCP activity audience policy';
  END IF;
  RAISE NOTICE 'Schema verification passed: all required tables and raw-SQL constraints present.';
END $$;

-- Read-only checks for the integrated appointment and MCP staging candidate.
DO $mcp_checks$
DECLARE missing text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tsp_mcp' AND rolcanlogin
    AND NOT rolsuper AND NOT rolbypassrls AND NOT rolinherit) THEN
    RAISE EXCEPTION 'Restricted MCP role is missing or unsafe';
  END IF;
  IF NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
      AND table_name='ChainNeighbourUpdate' AND column_name='sourceFingerprint' AND data_type='text')
    OR NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
      AND table_name='McpOAuthGrant' AND column_name='accountBinding' AND data_type='text') THEN
    RAISE EXCEPTION 'MCP schema is incomplete';
  END IF;
  IF has_table_privilege('tsp_mcp', 'public."BuyerRoundIntroArchive"', 'SELECT')
    OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public."BuyerRoundIntroArchive"'::regclass)
    OR position('mcp_file_permitted' in pg_get_viewdef('public.mcp_chain_shared'::regclass)) = 0 THEN
    RAISE EXCEPTION 'MCP archive or chain visibility check failed';
  END IF;
  SELECT string_agg(expected, ', ') INTO missing
  FROM unnest(ARRAY['mcp_live_file','mcp_live_notification','mcp_manualtask_audience','mcp_activity_audience']) AS expected
  WHERE NOT EXISTS (
    SELECT FROM pg_policies p JOIN pg_class c ON c.relname=p.tablename AND c.relnamespace='public'::regnamespace
    WHERE p.schemaname='public' AND p.policyname=expected AND p.permissive='RESTRICTIVE'
      AND 'tsp_mcp'=ANY(p.roles) AND c.relrowsecurity);
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'MCP access checks missing: %', missing; END IF;
END
$mcp_checks$;

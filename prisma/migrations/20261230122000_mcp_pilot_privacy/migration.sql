-- Also applied after schema push on staging. This narrows existing access only.
-- Prisma models do not carry row security, policies or grants.
ALTER TABLE "BuyerRoundIntroArchive" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "BuyerRoundIntroArchive" FROM PUBLIC;
DO $$
DECLARE audience text;
BEGIN
  FOREACH audience IN ARRAY ARRAY['anon','authenticated','tsp_mcp'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=audience) THEN
      EXECUTE format('REVOKE ALL ON "BuyerRoundIntroArchive" FROM %I', audience);
    END IF;
  END LOOP;
END $$;

-- When the MCP role has not been provisioned the initial role installation
-- uses the same policy in CANONICAL_RLS_SQL. Do not create roles or grant
-- access as part of a schema sync.
DO $pilot$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='tsp_mcp') THEN
    IF has_table_privilege('tsp_mcp', '"ManualTask"', 'SELECT,INSERT,UPDATE') THEN
      ALTER TABLE "ManualTask" ENABLE ROW LEVEL SECURITY;
    END IF;
    DROP POLICY IF EXISTS mcp_manualtask_audience ON "ManualTask";
    CREATE POLICY mcp_manualtask_audience ON "ManualTask" AS RESTRICTIVE FOR ALL TO tsp_mcp
    USING (
      NOT "isPossible" AND (
        (current_setting('app.scope_kind', true) = 'agency'
          AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ','))
          AND NOT "isInternalSelfAssigned")
        OR (current_setting('app.scope_kind', true) IN ('business', 'assigned')
          AND ("isInternalSelfAssigned" OR "isReview" OR "isAgentRequest"))
      )
    );
  END IF;
END
$pilot$;

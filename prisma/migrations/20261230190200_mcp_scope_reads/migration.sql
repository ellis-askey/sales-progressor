-- Continue using the same live membership function and the restrictive policy.
-- The two uncorrelated tests are true only for organisation-wide access:
-- an agency user who can open a sale with no owner or assignee can open
-- every live sale in that agency. Business-wide access is independent of
-- owner and assignee. Everyone else still needs the row-specific decision.
-- Each test is local to this SQL statement, never cached across requests.
DO $scope$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    ALTER POLICY mcp_live_file ON public."PropertyTransaction"
    USING (NOT "isDemo" AND status::text <> 'draft' AND
      CASE
        WHEN "agencyId" = (SELECT CASE
          WHEN current_setting('app.scope_kind', true) = 'agency'
            AND public.mcp_file_permitted(current_setting('app.agency_ids', true), NULL, NULL, NULL)
          THEN current_setting('app.agency_ids', true) END) THEN true
        WHEN "progressionBusinessId" = (SELECT CASE
          WHEN current_setting('app.scope_kind', true) = 'business'
            AND public.mcp_file_permitted(NULL, NULL, NULL, current_setting('app.business_id', true))
          THEN current_setting('app.business_id', true) END) THEN true
        ELSE public.mcp_file_permitted("agencyId","agentUserId","assignedUserId","progressionBusinessId")
      END);
  END IF;
END
$scope$;

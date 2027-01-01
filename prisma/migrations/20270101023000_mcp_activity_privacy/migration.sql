-- A visible parent sale does not make a private progression-team
-- communication visible to the agency. Apply this even to projections
-- (latest activity, email evidence and counts) that do not fetch the flag.
-- The existing parent policy checks live membership and assignment.
DO $audience$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    ALTER TABLE public."OutboundMessage" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS mcp_activity_audience ON public."OutboundMessage";
    CREATE POLICY mcp_activity_audience ON public."OutboundMessage" AS RESTRICTIVE FOR SELECT TO tsp_mcp
      USING (
        current_setting('app.mcp', true) = '1'
        AND CASE current_setting('app.scope_kind', true)
          WHEN 'agency' THEN NOT "businessOnly"
          WHEN 'business' THEN true
          WHEN 'assigned' THEN true
          ELSE false
        END
        AND method IS DISTINCT FROM 'whatsapp'
        AND channel <> 'whatsapp'
      );
  END IF;
END
$audience$;

-- The normal app continues to use its session and file page guard. These
-- predicates only narrow the restricted MCP role. Also replayed after db push.
-- Do not expose the firm's name or grant new access to User columns.
CREATE OR REPLACE FUNCTION public.mcp_visible_owners() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $scope$
  SELECT CASE
    WHEN u.role::text <> 'negotiator' THEN NULL::text[]
    WHEN NOT u."canViewAllFiles" THEN ARRAY[]::text[]
    WHEN NULLIF(u."firmName",'') IS NULL THEN NULL::text[]
    ELSE ARRAY(SELECT colleague.id FROM public."User" colleague
               WHERE colleague."agencyId" = u."agencyId" AND colleague."firmName" = u."firmName")
  END
  FROM public."User" u
  WHERE current_setting('app.mcp', true) = '1' AND u.id = current_setting('app.user_id', true)
    AND u."deactivatedAt" IS NULL
$scope$;
REVOKE ALL ON FUNCTION public.mcp_visible_owners() FROM PUBLIC;

-- The parent policy and shared-chain anchor both need live User and firm
-- checks. A direct User subquery in the policy would recurse through the
-- sender policy. Never use an owner, firm or business supplied by a tool.
CREATE OR REPLACE FUNCTION public.mcp_file_permitted(agency text, owner_id text, assigned_id text, business text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $scope$
  SELECT EXISTS (
    SELECT 1 FROM public."User" u
    WHERE current_setting('app.mcp', true) = '1'
      AND u.id = NULLIF(current_setting('app.file_actor', true), '')
      AND u."deactivatedAt" IS NULL AND NOT u."isDemo"
      AND (NULLIF(current_setting('app.user_id', true), '') IS NULL OR u.id = current_setting('app.user_id', true))
      AND CASE current_setting('app.scope_kind', true)
        WHEN 'agency' THEN u."agencyId" = agency AND
          (u.role::text = 'director' OR (u.role::text = 'negotiator' AND (
            u.id = owner_id OR u.id = assigned_id OR (u."canViewAllFiles" AND
              (NULLIF(u."firmName",'') IS NULL OR EXISTS (
                SELECT 1 FROM public."User" colleague WHERE colleague.id = owner_id
                  AND colleague."agencyId" = agency AND colleague."firmName" = u."firmName"
              )))
          )))
        WHEN 'business' THEN u.role::text = 'sales_progressor' AND u."progressionBusinessId" = business
          AND (u."progressionBusinessRole"::text = 'owner' OR u."canViewAllFiles")
        WHEN 'assigned' THEN u.role::text = 'sales_progressor' AND u.id = assigned_id
          AND (u."progressionBusinessId" = business OR
            (u."progressionBusinessId" IS NULL AND (business IS NULL OR EXISTS (
              SELECT 1 FROM public."ProgressionBusiness" b WHERE b.id = business AND b."isTsp"
            ))))
        ELSE false
      END
  )
$scope$;
REVOKE ALL ON FUNCTION public.mcp_file_permitted(text,text,text,text) FROM PUBLIC;

DO $install$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    GRANT EXECUTE ON FUNCTION public.mcp_visible_owners() TO tsp_mcp;
    GRANT EXECUTE ON FUNCTION public.mcp_file_permitted(text,text,text,text) TO tsp_mcp;
    ALTER TABLE public."PropertyTransaction" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS mcp_live_file ON public."PropertyTransaction";
    CREATE POLICY mcp_live_file ON public."PropertyTransaction" AS RESTRICTIVE FOR ALL TO tsp_mcp
    USING (NOT "isDemo" AND status::text <> 'draft' AND
      public.mcp_file_permitted("agencyId","agentUserId","assignedUserId","progressionBusinessId"));
    ALTER TABLE public."Notification" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS mcp_live_notification ON public."Notification";
    CREATE POLICY mcp_live_notification ON public."Notification" AS RESTRICTIVE FOR SELECT TO tsp_mcp
    USING ("transactionId" IS NULL OR EXISTS (
      SELECT 1 FROM public."PropertyTransaction" t WHERE t.id = "Notification"."transactionId"
    ));

    -- Owner-executed view. Only chains with a live file the actor can open
    -- may expose the existing shared fields. Never use drafts as neighbours.
    IF to_regclass('public.mcp_chain_shared') IS NOT NULL THEN
      CREATE OR REPLACE VIEW public.mcp_chain_shared AS
      SELECT t.id, t."propertyAddress", t.status, cl."chainId", cl.position
      FROM public."PropertyTransaction" t
      JOIN public."ChainLink" cl ON cl."transactionId" = t.id
      WHERE current_setting('app.mcp', true) = '1' AND t.status::text <> 'draft' AND NOT t."isDemo"
        AND EXISTS (
          SELECT 1 FROM public."ChainLink" own_cl
          JOIN public."PropertyTransaction" own_t ON own_t.id = own_cl."transactionId"
          WHERE own_cl."chainId" = cl."chainId" AND NOT own_t."isDemo" AND own_t.status::text <> 'draft'
            AND public.mcp_file_permitted(own_t."agencyId", own_t."agentUserId", own_t."assignedUserId", own_t."progressionBusinessId")
            AND CASE current_setting('app.scope_kind', true)
              WHEN 'agency' THEN own_t."agencyId" = ANY(string_to_array(current_setting('app.agency_ids', true), ','))
              WHEN 'business' THEN own_t."progressionBusinessId" = current_setting('app.business_id', true)
              WHEN 'assigned' THEN own_t."assignedUserId" = current_setting('app.user_id', true)
              ELSE false
            END
        );
    END IF;
  END IF;
END
$install$;

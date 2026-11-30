-- Corrective follow-up to 20261129130000_add_provisioned_by_business.
--
-- That migration's backfill used a heuristic (provisioned = no accepted connection
-- request) which left BOARDWALK and the Moves By Wright -> Knights link MANAGED:
-- Boardwalk was onboarded directly (no connection request, source null), so in the
-- data it looked identical to an invited client. Verified against production and
-- confirmed with the founder (2026-11-30), the genuinely INDEPENDENT agencies are
-- Boardwalk and Knights Residential (a real agency whose sales are split across
-- both progression businesses). They run their own accounts, so a progression
-- business must not edit their brand or manage their roster.
--
-- We cannot amend the already-applied migration (its checksum is recorded and it
-- never re-runs), so this is a separate, idempotent corrective migration. It is
-- safe to run on any environment: it simply ensures those two agencies' links are
-- marked independent, leaving every other client managed.
UPDATE "ProgressionBusinessClient" c
SET "provisionedByBusiness" = false
FROM "Agency" a
WHERE a.id = c."agencyId"
  AND a.name IN ('Boardwalk Property Co', 'Knights Residential');

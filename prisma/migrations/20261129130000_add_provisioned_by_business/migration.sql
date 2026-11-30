-- Marketplace guard: distinguish a client agency a progression business set up
-- itself (invited: addClientAgency) from an INDEPENDENT agency that runs its own
-- account. The client workspace may manage a provisioned agency's brand + roster,
-- but must not touch an independent agency's logo/brand or people.

ALTER TABLE "ProgressionBusinessClient"
  ADD COLUMN "provisionedByBusiness" BOOLEAN NOT NULL DEFAULT false;

-- Backfill, confirmed against real production data with the founder (2026-11-30).
-- An automatic rule is not safe here: Boardwalk was onboarded directly (no
-- connection request, source null) so it looks identical to an invited client in
-- the data, yet it is a real independent agency. So we classify explicitly.

-- 1) Every EXISTING link starts MANAGED (provisioned). All current clients of the
--    two progression businesses were invited/set up by them, so this preserves
--    today's behaviour exactly — zero regression. (The column default is false, so
--    only the forward case — a new link that nobody provisions — stays independent;
--    that is the correct default for marketplace self-connections.)
UPDATE "ProgressionBusinessClient" SET "provisionedByBusiness" = true;

-- 2) LOCK the genuinely independent agencies: real agencies that run their own
--    account (own staff, own book), not ones a progression business provisioned.
--    Boardwalk (onboarded directly; 24 staff + ~100 of its own files) and Knights
--    Residential (a real agency whose sales are split across BOTH progression
--    businesses). Matched by name — a one-off historical classification; the
--    forward signal is provisionedByBusiness, set true only on the invite path.
UPDATE "ProgressionBusinessClient" c
SET "provisionedByBusiness" = false
FROM "Agency" a
WHERE a.id = c."agencyId"
  AND a.name IN ('Boardwalk Property Co', 'Knights Residential');

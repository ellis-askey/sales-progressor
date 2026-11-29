-- Marketplace guard: distinguish a client agency the business PROVISIONED itself
-- (addClientAgency) from an INDEPENDENT agency that pre-existed and was linked via
-- a connection request (network / business-initiated connect). The client
-- workspace may manage a provisioned agency's brand + roster, but must not touch
-- an independent agency's logo/brand or people.

ALTER TABLE "ProgressionBusinessClient"
  ADD COLUMN "provisionedByBusiness" BOOLEAN NOT NULL DEFAULT false;

-- Backfill. Before the connect/network feature, EVERY client was provisioned by
-- its business (the old V1 invariant forbade linking a pre-existing agency), so an
-- existing link is "provisioned" UNLESS the agency was linked through a connection
-- request. "network" source is always independent; an accepted request for the
-- pair means the agency's own director consented to the link (independent). Links
-- with neither were built by the business itself.
UPDATE "ProgressionBusinessClient" c
SET "provisionedByBusiness" = true
WHERE c."source" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "ProgressionConnectionRequest" r
    WHERE r."progressionBusinessId" = c."progressionBusinessId"
      AND r."agencyId" = c."agencyId"
      AND r."status" = 'accepted'
  );

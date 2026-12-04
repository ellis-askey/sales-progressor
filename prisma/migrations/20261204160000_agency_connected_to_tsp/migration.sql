-- Per-agency "connected to TSP" flag — the explicit marker for the legacy
-- "send to us" relationship, replacing the hardcoded agency-name list.
--
-- Additive + safe: a NOT NULL boolean defaulting false, so every existing agency
-- starts "not connected" and no row is rewritten with data.
ALTER TABLE "Agency" ADD COLUMN "connectedToTsp" BOOLEAN NOT NULL DEFAULT false;

-- One-time backfill: flip it on for the agencies that have always used TSP's own
-- team, matched by name at this known-good moment (punctuation/spacing-insensitive,
-- mirroring the app's normalisation). After this the flag is the source of truth
-- and a rename no longer matters. Deliberately NOT the broader progressor_managed
-- set — those are external-progressor clients who route to their own company.
-- On staging only the subset that exists there is flipped; on prod, all five.
UPDATE "Agency"
SET "connectedToTsp" = true
WHERE btrim(regexp_replace(lower("name"), '[^a-z0-9]+', ' ', 'g')) = ANY (ARRAY[
  'meldone estates',
  'oplah ltd',
  'akeman residential',
  'via properties',
  'danny bailey a bespoke personal estate agent'
]);

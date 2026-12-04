-- Searching-party placeholder fields on a chain link (2026-12-04). A "looking for
-- a property" node records where the buyer is up to in their search and a light
-- brief of what they're after. Additive + nullable: every existing link gets NULL
-- and no row is rewritten with data.
ALTER TABLE "ChainLink" ADD COLUMN "stubSearchStatus" TEXT;
ALTER TABLE "ChainLink" ADD COLUMN "stubSearchBrief" TEXT;

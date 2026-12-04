-- Own-side node tags on a chain link (2026-12-04). Short private labels the
-- owning agency / internal team add to a chain node ("Chain-free", "Cash buyer",
-- "Mortgage approved", "FTB"). Same trust tier as the existing node intel —
-- surfaced + editable own-side only, never another agency in the chain.
--
-- Additive + safe: a NOT NULL text[] with an empty-array default, so every
-- existing link gets `{}` and no row is rewritten with data.
ALTER TABLE "ChainLink" ADD COLUMN "nodeTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Private archive. The application owner writes it in the relist transaction.
-- Never place the notes in a portal event or the generally readable round row.
CREATE TABLE "BuyerRoundIntroArchive" (
    "buyerRoundId" TEXT NOT NULL,
    "notes" TEXT,
    "notesAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BuyerRoundIntroArchive_pkey" PRIMARY KEY ("buyerRoundId"),
    CONSTRAINT "BuyerRoundIntroArchive_buyerRoundId_fkey" FOREIGN KEY ("buyerRoundId")
      REFERENCES "BuyerRound"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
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

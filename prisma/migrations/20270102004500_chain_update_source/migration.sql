-- Do not infer a historic recipient or confirmed step from current data.
ALTER TABLE "ChainNeighbourUpdate" ADD COLUMN IF NOT EXISTS "sourceFingerprint" TEXT;

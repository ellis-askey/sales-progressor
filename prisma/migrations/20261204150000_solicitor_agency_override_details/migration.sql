-- Per-agency solicitor handler override: extend the CC-only override table to
-- also carry the handler's name / phone / email. A per-agency variation of the
-- shared SolicitorContact details, private to the owning agency. All nullable;
-- NULL = fall back to the shared SolicitorContact value.
ALTER TABLE "SolicitorContactAgencyOverride" ADD COLUMN "name" TEXT;
ALTER TABLE "SolicitorContactAgencyOverride" ADD COLUMN "phone" TEXT;
ALTER TABLE "SolicitorContactAgencyOverride" ADD COLUMN "email" TEXT;

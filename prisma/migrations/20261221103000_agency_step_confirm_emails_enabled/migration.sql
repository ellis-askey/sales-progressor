-- Agency-wide master for buyer/seller "step confirmed" update emails. On by
-- default (no behaviour change). When a director turns it off, no step-confirm
-- email sends on any of the agency's files (hard off over per-file/per-contact).
ALTER TABLE "Agency" ADD COLUMN "stepConfirmEmailsEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Audit B+D (Enquiries reliability): claim markers for the enquiry chasing engine.
-- Two nullable claim slots kept SEPARATE from the success fields (lastChasedAt /
-- chaseCount, lastNudgedAt / nudgeCount) so a pending/failed/uncertain claim is
-- never read as a successful chase. Purely additive — no backfill, no default,
-- no data change — so it is safe to apply with zero downtime.

ALTER TABLE "EnquiryTracker" ADD COLUMN "chaseClaimedAt" TIMESTAMP(3);
ALTER TABLE "EnquiryRaiseChase" ADD COLUMN "nudgeClaimedAt" TIMESTAMP(3);

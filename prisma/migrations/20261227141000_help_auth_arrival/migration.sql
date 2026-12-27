-- Keep the sign-in guidance private while the new transition is reviewed.
INSERT INTO "HelpRevision" ("guide", "version", "decision", "copy", "reason", "source", "fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy,
       'Checked password, provider and two-step sign-in after the welcome transition. The steps are unchanged.',
       r.source, ('a09d8e34' || 'a6781f9f' || 'a7dbe735' || 'e27acc42' || 'd453d1ea' || '49f43b9d' || 'adb5d7e6' || '49b63023')
FROM "HelpRevision" r
WHERE r.guide = 'help.w002' AND r.version = 2 AND r.decision = 'draft'
  AND r.actor IS NULL AND r.source = 'd94e4ab8'
  AND r.fingerprint = ('1e49c326' || 'ebfa78ae' || '546372a2' || '1d044538' || '6f535945' || 'ca8fda0d' || 'b974d3e9' || '3196998c')
  AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide = r.guide AND later.version > r.version)
ON CONFLICT ("guide","version") DO NOTHING;

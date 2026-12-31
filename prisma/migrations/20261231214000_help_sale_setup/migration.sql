-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-sale-setup', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w023', 4, 'd94e4ab8', 'finish',
    'Save each correction and complete any separate confirmation shown. Return to the checklist to see what remains.',
    'Ask your assistant to check File setup on the existing sale. The percentage shows how much information is on file. Check milestone progress separately. If tenure or the purchase method is missing, supply one detail and check the sale in TSP before approving. When both details are present, TSP can set up missing steps and check reminders. Open File setup again to see what remains. Check the email history separately before assuming an invitation was sent.',
    'Professionals with the current file. Compare setup with progress, previous buyers, partial entry, last missing detail, exchange lock and separate consent. A portal access check does not prove a sent invitation.',
    ('24be139a' || '380b7f77' || '11b94975' || 'c329ac2c' || 'b8b58c7f' || '1eac1eb8' || '26ee48ab' || 'a8eec5c1'),
    ('48ff16f8' || 'caa20d48' || '9d5f4b38' || 'bbcad230' || '4115910a' || '86739579' || '08575231' || '0ee59227'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

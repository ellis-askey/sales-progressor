-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-completion-diary', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w043', 1, 'd94e4ab8', 'finish',
    'Compare the date range on the performance card with the actual completion dates on your files.',
    'Compare the date range on the performance card with the actual completion dates on your files. A connected assistant can show the completion diary, completed sales and performance separately. Give the dates you want for the diary or completed list. Check the sample size before comparing speed or targets.',
    'Eligible professionals. Use current file permissions, viewer fee and actual dates for the diary. Keep completed sales separate. Report the 30-day count and 180-day samples for speed and targets.',
    ('691a2916' || '83aa3789' || 'e10709fa' || '046925a5' || '7c573c9a' || '2c30eb51' || '7546109e' || 'bb11a549'),
    ('9c521e0c' || '81b21db3' || '9cb5770e' || 'db51a8eb' || 'bb8df7f7' || '2ce512d7' || 'c2924d00' || '78ecf311'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

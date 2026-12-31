-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-enquiry-queue', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w054', 2, 'd94e4ab8', 'finish',
    'Check the latest update and any expected date before deciding who to contact.',
    'Check the latest update and any expected date before deciding who to contact. In a connected assistant, ask for the Enquiries queue. Filter by side or ask which files need checking, are awaiting replies, have a date set or are on hold. Check whether a date is a personal reminder or an expected reply.',
    'Eligible professionals only. Use the same queue, personal view, file permissions and attention rules as Enquiries. Distinguish a personal snooze from an agreed reply date. No messages are sent.',
    ('b7a9aaee' || 'ff960d2b' || '3982284f' || '616ca7ac' || '987bdf67' || '308ee303' || 'c7f764bc' || 'bd5042f3'),
    ('73eef696' || '81a45d65' || 'f7b34b42' || '0c995d58' || 'c62735f7' || '4aadbec0' || '32bf01af' || '9b820d08'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

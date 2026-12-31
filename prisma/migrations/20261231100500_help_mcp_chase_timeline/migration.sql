-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chase-timeline', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w053', 1, 'd94e4ab8', 'finish',
    'Compare the last recorded action with the next planned chase. A planned item is not evidence of delivery.',
    'On a self-managed sale, an agency user with file access can ask a connected assistant for the Chase timeline. Compare recorded actions with planned chases. A manual record does not prove that an email went out. Check correspondence for delivery evidence.',
    'W053. Agency directors and negotiators with file access can compare recorded activity with upcoming actions on eligible files. The assistant omits email text and shows only the current buyer round.',
    ('dd8a9985' || '961e9982' || 'f8d92666' || 'd2731f4c' || '2a3e53e6' || '0dcfcc91' || '8c341085' || '6a8de5e3'),
    ('e92f2dd4' || '0e49d330' || '5da4ccc5' || 'cdd497ce' || '5f632a75' || 'efe53635' || '29eaab42' || '56609eab'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

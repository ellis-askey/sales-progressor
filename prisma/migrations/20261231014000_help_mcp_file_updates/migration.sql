-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-updates', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w066', 2, 'd94e4ab8', 'finish',
    'Open the file to see the surrounding activity before replying or recording the next step.',
    'You can also ask a connected assistant for recent Updates by day, file, type, side or stage. It checks the recent activity you can see and leaves your bell alone. For older activity or more context, open the file before you reply or record a step.',
    'Professionals with current file access. Distinguish the bounded Updates list from product news and unread bell alerts. Document contents need separate approval.',
    ('773b1656' || '5c3d84c7' || '05ea42dd' || '75dbb1fb' || '951567b0' || 'cf8f3a74' || '8705540e' || '310550dd'),
    ('c45f593f' || '75460686' || '81cff706' || '5496f11f' || '28c1aa8c' || '533aacc5' || 'd45c687a' || 'ad74e3f0'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

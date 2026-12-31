-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-bell-clear', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w013', 3, 'jan04-file-alert-privacy', 'answer',
    'The bell counts new updates since you last opened it. You only see alerts for files in your current view. Losing access hides past alerts for that sale. Your own confirmations can appear without adding to the badge. Asking a connected assistant leaves the bell unread. Numbers beside pages can represent unfinished work.',
    'The bell counts new alerts you can see. Your own confirmations do not add to the number. Asking an assistant leaves alerts unread. Ask for page counts separately to check work, today’s completions or What’s new. To mark the whole bell as read, ask and approve in TSP with Personal settings access. This keeps your history and leaves your work and What’s new alone.',
    'Eligible professionals. Distinguish reading from a separately approved clear across devices, preserve history, roles and file access. Check newer items cannot be cleared by an earlier review. Check page counts against current file assignments without creating reminders.',
    ('e843456a' || 'ac6ba44c' || '420b79da' || '1acaa0c1' || '70dad394' || '4572f5ca' || 'fb9da81f' || '2eef21b8'),
    ('360f5a49' || '0b71d1a8' || '9f77cc64' || 'f3516929' || '00fec705' || '5eac3d35' || '04a14096' || '00cf4577'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

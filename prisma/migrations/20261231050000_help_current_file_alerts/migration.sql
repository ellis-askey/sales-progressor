-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-alert-privacy', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w013', 2, 'jan04-bell', 'answer',
    'The bell counts new updates since you last opened it. Your own confirmations can appear without adding to the badge. A connected assistant can read the bell for files you can access without clearing it. Numbers beside pages can represent work still to do.',
    'The bell counts new updates since you last opened it. You only see alerts for files in your current view. Losing access hides past alerts for that sale. Your own confirmations can appear without adding to the badge. Asking a connected assistant leaves the bell unread. Numbers beside pages can represent unfinished work.',
    'Professionals. Apply current visibility before fetching file alerts or counting them. Retain personal tasks and the alert history.',
    ('e5c9e4d2' || '23556eb8' || 'c41f22e8' || 'fa04d7c5' || '67d9546e' || '366643b9' || '47bc7175' || 'd1ef147b'),
    ('e843456a' || 'ac6ba44c' || '420b79da' || '1acaa0c1' || '70dad394' || '4572f5ca' || 'fb9da81f' || '2eef21b8')),
  ('help.w066', 3, 'jan04-file-updates', 'finish',
    'You can also ask a connected assistant for recent Updates by day, file, type, side or stage. It checks the recent activity you can see and leaves your bell alone. For older activity or more context, open the file before you reply or record a step.',
    'Updates shows activity for files in your current view. If a sale moves out of your book, its earlier alerts disappear from this list too. For older activity on an accessible sale, open the file. You can also ask a connected assistant for recent Updates by day, file, type, side or stage without clearing the bell.',
    'Professionals. Apply the same file visibility to linked notifications as to other file activity. Keep document approval separate.',
    ('c45f593f' || '75460686' || '81cff706' || '5496f11f' || '28c1aa8c' || '533aacc5' || 'd45c687a' || 'ad74e3f0'),
    ('29de6470' || '0169fb95' || 'f0cb59b0' || '90e3adfe' || '7745b775' || 'e2489ad0' || 'f625f8b0' || '5c932046'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

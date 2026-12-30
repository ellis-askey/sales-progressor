-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-bell', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w013', 1, 'd94e4ab8', 'answer',
    'The bell counts notifications. A number next to a page can represent outstanding work.',
    'The bell counts new updates since you last opened it. Your own confirmations can appear without adding to the badge. A connected assistant can read the bell for files you can access without clearing it. Numbers beside pages can represent work still to do.',
    'January MCP. All eligible professional accounts. Compare the badge with the menu and keep opening the bell separate from asking in chat.',
    ('57704061' || '0267a90c' || '455ff1a3' || '28c2d066' || 'ce2e9926' || '316b077d' || 'b2abc031' || '71f6f84b'),
    ('e5c9e4d2' || '23556eb8' || 'c41f22e8' || 'fa04d7c5' || '67d9546e' || '366643b9' || '47bc7175' || 'd1ef147b'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

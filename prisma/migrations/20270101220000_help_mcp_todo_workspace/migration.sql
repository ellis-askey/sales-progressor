-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-todo-workspace', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w065', 5, 'jan04-task-requests', 'start',
    'Open To Do, clear the search and filters and check completed tasks. Look for the title and due date.',
    'Open To Do, clear the search and filters and check completed tasks. Look for the title and due date. In a connected assistant, ask for open or finished to-dos on your files. Check reviews separately, including sales on hold with a return date. For a task on a sale, ask who is responsible and check the task history when available. You can ask for personal tasks and general requests separately with Personal settings and drafts. Reading a task leaves its status alone.',
    'W065 start. Explain the linked workspace, open and finished reviews, current recipient and timeline. Only items available to the connected person can be returned. Personal tasks and general requests remain behind separate consent.',
    ('3236c389' || 'b5fcdc0a' || 'b91ec9a7' || '8cab0472' || '69f96413' || '9f992c2c' || '3b75909e' || 'f94c097c'),
    ('dac60aea' || '5fb904b7' || 'fab675be' || '32c82813' || 'd0756005' || 'ff55d807' || 'e7333129' || '61a2e8b2'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

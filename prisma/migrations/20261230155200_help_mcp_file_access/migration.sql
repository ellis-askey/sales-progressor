-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-access', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w010', 1, 'd94e4ab8', 'finish',
    'If the file will not open, ask your director to check your assignment and whether your access covers that firm.',
    'A connected assistant can only find live files you can open. If the file will not open, ask your director to check your assignment and whether your access covers that firm.',
    'January MCP. Directors and negotiators. Check ownership, assignment, wider access, firm changes and drafts in the file access pilot.',
    ('1b5e782f' || '7fb16cc1' || '4c6901f8' || 'f5d4ff09' || 'd694bb6a' || '1c63c3cf' || '9fb68700' || 'c9be521e'),
    ('a7f1746d' || '4446b44a' || '889ed0c5' || 'b2148a6c' || '9b8ebd03' || '2802d08f' || '063494a2' || '4ffadc47')),
  ('help.w114', 6, 'jan04-file-stickies', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once. Use the connection that requested the change. If you lose file access, an earlier link cannot give you access again.',
    'January MCP. All enabled professionals. Check linked notifications, proposals and signed-in review when access changes.',
    ('8d89999d' || 'cbfcc7c7' || '852608da' || '55918eec' || '86edf0f7' || '3e490d60' || 'bf855274' || '9adac746'),
    ('90d5d232' || 'cd77c844' || 'bd190b85' || 'afa5d379' || '459a7bdd' || '390d9757' || '42202b4b' || 'f10b04ce'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

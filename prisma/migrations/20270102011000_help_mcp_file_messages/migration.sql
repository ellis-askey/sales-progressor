-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-messages', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w034', 2, 'jan04-file-sections', 'start',
    'Open the property and choose Messages if shown. If you ask a connected assistant for the file sections, it can link to Messages only when you and the sale are both in the pilot. Open the conversation in TSP and check the people in it before replying.',
    'Open the property and choose Messages if shown. You and the sale must both be in the staff pilot. Ask a connected assistant for the buyer or seller conversation on that file. Check the side and names. Reading in chat leaves your unread count alone. For a permitted change, review the people and wording in TSP. Approve each reply or request to mark a conversation as read separately. A reply saves the message in the staff pilot and marks that side read for you. It sends no client notification or chase. Check again if the buyer or conversation changes. Open attachments and private links in TSP.',
    'W034 start. Use the current buyer or the file-level seller thread. Respect the staff pilot and file access on each request. Separate reading, clearing and posting. No client activation.',
    ('a72247b9' || 'aecc0a0c' || '55f1a507' || 'd1cfd116' || '1078cae6' || '665bf98d' || 'f46820ee' || 'a70082e1'),
    ('951b7cc3' || 'c73a3b5b' || '5b6fa902' || 'f7d13e3d' || 'b1f8b1e5' || 'fe008e94' || '1712197c' || 'a8c9539a'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-welcome-call', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w030', 3, 'jan04-file-handover', 'retry',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the client. With a connected assistant, check the side and approve each change separately. Saving notes or move details leaves the call open. Record completion only after the call. If the file changed, read it again first.',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the client. Check the side and approve each assistant change in TSP. Personal settings access lets you edit your own welcome call script or reset it to the team or TSP default. Saving talking points, notes or move details leaves the call open. Record completion only after the call. If the file changed, read it again first.',
    'January MCP. Professionals with file access. Check personal script changes separately from recording calls and changing notes.',
    ('36636c38' || 'f39e5adb' || 'a659e91c' || 'ab7fb366' || '01dbffad' || 'd4b7e252' || '18d7925c' || '8d37780e'),
    ('242ed12e' || 'a7f73e63' || '2692a0dc' || '22544d61' || '1a920306' || '2addc4d8' || 'a035af6a' || '940f2930')),
  ('help.w091', 2, 'd94e4ab8', 'finish',
    'Save and open an introductory call on a sale to check the wording. Team members can also tailor their own copy.',
    'Save and open an introductory call on a sale to check the wording. With Business administration access a connected assistant can prepare the team script or reset it to TSP’s version. Check each point and approve in TSP. Personal copies stay in place. With Personal settings access you can also change your own copy or reset it to the team script.',
    'January MCP. Agency directors. Check team defaults, personal overrides and separate signed-in decisions.',
    ('593ba7d3' || 'aad3ab76' || '35a32993' || '8249891c' || 'a4b78766' || 'b4d21923' || '3b463d07' || 'd5eb064c'),
    ('884227e6' || 'fd45aa73' || '907879b7' || '531531be' || '60d53e14' || '7fabaf11' || '2195dce3' || 'fea89a1b')),
  ('help.w114', 10, 'jan04-opt-ins', 'finish',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile and alerts. Business administration covers settings and team access for eligible directors and owners. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders and welcome call script. Business administration covers settings and team access for eligible directors and owners. Agency directors can change the team script. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Verify renewed consent before reading personal or agency talking points and approval for each edit or reset.',
    ('eb75f4b9' || '916c60e5' || 'bb448ed7' || '2773fcd9' || 'c923fb81' || '95c15c2c' || 'ff55e5c2' || '2bf1e3ac'),
    ('3a992cf6' || 'd13c9a11' || '2ac65789' || 'e11027ff' || '88911dc4' || 'e5b649ff' || 'efa864bb' || '3e57ce89'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

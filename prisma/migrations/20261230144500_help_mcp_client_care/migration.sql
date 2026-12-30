-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-client-care', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w057', 1, 'd94e4ab8', 'finish',
    'Open a client to see the last personal contact and next date. Check Upcoming for dates further ahead.',
    'Open a client to see the last personal contact and next date. Check Upcoming for dates further ahead. You can also ask a connected assistant which buyers and sellers are due an update. Check the side and date before acting.',
    'January MCP Client Care. Professionals with Client Care access. Check working days, personal visibility and separate buyer and seller dates.',
    ('7c6eb851' || 'c3cd2f0c' || '8fda797f' || 'fdbdb78c' || 'ac1516e4' || '34456d78' || 'aac03b4d' || '49049f90'),
    ('30a6053b' || '3b705136' || '65e8ea0d' || 'a9e62c5b' || '98133c98' || 'e251d0e5' || '5983c9f9' || '2921c9c8')),
  ('help.w058', 1, 'd94e4ab8', 'finish',
    'An outbound voicemail recorded as personal contact counts. An internal note recording an attempted call does not. Check the selected people too.',
    'An outbound voicemail recorded as personal contact counts. An internal note recording an attempted call does not. Check the selected people too. Ask a connected assistant to compare the last personal and automated contacts. Check the full history in Client care.',
    'January MCP Client Care. Professionals with Client Care access. Check attempts, failures and automation remain distinct from personal contact.',
    ('ba73412f' || 'e166e843' || '0522a6ad' || '5be63abc' || '4e38e19f' || '48b62b22' || 'eac5eb4d' || '23ef9577'),
    ('330a270b' || 'f45a90fb' || '63e2ceed' || '1dc04130' || 'b037d0ca' || 'b40da821' || '825c2110' || 'dfa19073')),
  ('help.w059', 1, 'd94e4ab8', 'finish',
    'Choose a working day for a later update. To pause indefinitely, choose the pause option and give a reason. Resume from Paused.',
    'Choose a working day for a later update. To pause indefinitely, choose the pause option and give a reason. Resume from Paused. A connected assistant can prepare a change for one side. Check the client and approve it in Sales Progressor. A pause here leaves automated emails unchanged.',
    'January MCP Client Care. Professionals with Client Care access. Check working days, pauses, stale plans and separate personal defaults.',
    ('4510b2d4' || '3d0e3f4b' || 'af3c014f' || '1e09f393' || '286001d6' || 'e3e865cc' || '6ce979d6' || '5764bb68'),
    ('573d99c5' || 'a0f7e4db' || '0dff4d6f' || '972afdb0' || '5f686b27' || '6144134e' || 'a3b2dba8' || '05bb85aa')),
  ('help.w060', 1, 'd94e4ab8', 'finish',
    'Choose a future working day, describe what you promised and save. Check To Do for the callback.',
    'Choose a future working day, describe what you promised and save. Check To Do for the callback. With a connected assistant, check the people, date and phone note before approving in Sales Progressor. Only record a conversation that took place.',
    'January MCP Client Care. Professionals with Client Care access. Check current clients and one linked task per approved phone record.',
    ('5bf6633e' || 'ac2367b1' || 'ac6d0d82' || '68683c7e' || '88047a28' || '6fe9bdce' || 'e9af8151' || '7bdf022e'),
    ('ef207364' || '289e5683' || '05592e17' || '66714d0d' || '7178bd33' || '125d41f2' || 'f2015dc5' || 'd7fe3d2c')),
  ('help.w114', 4, 'jan04-pending-mail', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve sending or changing queued email, sharing documents, updating introductions and recording key collection separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'January MCP Client Care. Enabled professionals. Check independent approval for schedule changes and callbacks.',
    ('6269d03a' || 'c8a48442' || '3303233f' || '76d29f87' || 'fe82a5f2' || 'fb5bfb7f' || '4c6162fd' || '1220974f'),
    ('de08e100' || '59a21323' || '1d4fcd91' || '2618dc2a' || '24091544' || '4b142956' || '4ef62918' || '70ff7782'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

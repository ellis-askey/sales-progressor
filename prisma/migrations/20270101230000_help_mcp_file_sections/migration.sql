-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-sections', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w022', 10, 'jan04-property-information', 'retry',
    'On a small screen, check the additional tabs. If an action is missing, confirm you have the right sale and access.',
    'On a small screen, scroll across the file tabs. File setup moves after Documents once a file is over two weeks old. A connected assistant can list your sections and link to them in TSP. Activity includes the steps. The counts show missing setup items, reminders needing attention and open tasks you can see. A sale on hold shows no reminders needing attention. The Client portal link opens your staff view. Use TSP to invite a client separately.',
    'W022 retry. File readers can find the available sections and counts in chat. Counts follow the current sale, buyer and file permissions. The links require sign-in.',
    ('b75755d9' || '47be9013' || 'd2ab1d43' || '50ceed55' || 'a721e7ea' || '49084a08' || '7f0973be' || '4065e37f'),
    ('7e7c777e' || 'b92e0e23' || 'a4705e0c' || '965d033a' || '78fdb795' || 'af35e134' || 'c2d20d09' || '1dca54cb')),
  ('help.w034', 1, 'd94e4ab8', 'start',
    'Open the property and choose Messages if shown. Check the people in the conversation before replying.',
    'Open the property and choose Messages if shown. If you ask a connected assistant for the file sections, it can link to Messages only when you and the sale are both in the pilot. Open the conversation in TSP and check the people in it before replying.',
    'W034 start. Keep the pilot restriction. Only show the signed-in link after checking both the person and the file. The assistant does not read or reply to these messages.',
    ('318ce95f' || '2c16dc00' || 'b3f0f539' || '3b330a13' || 'a8b293b9' || '8c4879be' || '7dfd7ff1' || 'c832fba8'),
    ('a72247b9' || 'aecc0a0c' || '55f1a507' || 'd1cfd116' || '1078cae6' || '665bf98d' || 'f46820ee' || 'a70082e1'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

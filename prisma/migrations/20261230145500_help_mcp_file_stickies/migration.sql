-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-stickies', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w031', 2, 'bcb841e2a505', 'start',
    'Use a note for information you want on the file. To record a conversation, select the people involved and log the contact with the correct direction.',
    'Use an activity note to keep information on the file. Professionals with file access can read and edit sticky notes. Clients cannot see them in the portal. When using a connected assistant, check the property and approve each sticky note change in Sales Progressor. Removal there is permanent. To record a conversation, select the people involved and log the contact with the correct direction.',
    'January MCP file notes. Professionals with file access. Check visibility, separate confirmation and permanent removal.',
    ('82e168b8' || '3bb1c858' || 'b4257eec' || 'cebbdf91' || 'b8cf618e' || 'aa469846' || 'ddb1ab45' || '95c4bcf2'),
    ('73485e6a' || '5218433c' || '5ad9be7f' || 'cf724eec' || 'dbbe2549' || '1414da64' || 'bf0f7764' || 'a46ffa23')),
  ('help.w114', 5, 'jan04-client-care', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'January MCP file notes. Enabled professionals. Distinguish direct activity notes from approved shared sticky notes.',
    ('de08e100' || '59a21323' || '1d4fcd91' || '2618dc2a' || '24091544' || '4b142956' || '4ef62918' || '70ff7782'),
    ('8d89999d' || 'cbfcc7c7' || '852608da' || '55918eec' || '86edf0f7' || '3e490d60' || 'bf855274' || '9adac746'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

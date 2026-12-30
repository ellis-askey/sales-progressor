-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-client-agencies', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w093', 1, 'd94e4ab8', 'finish',
    'Read the confirmation before removing it. To work with a former client again, check for the reinstatement option first.',
    'Check the agency before removing it. Active and on-hold sales must finish first. Removal keeps rates and sale history. Choose Reinstate to work together again. With Business administration access, a connected assistant can also prepare these changes or correct a name while the agency you set up is still pending. Approve each change in TSP.',
    'January MCP. External progression owners. Test active and on-hold sales, setup completion and restoring the existing link.',
    ('8bd1dcb3' || 'dda590e7' || '7a8b0b87' || '4751a412' || 'd2037c56' || '316b4166' || '74d4e8bd' || '28a304ed'),
    ('5b35abaa' || 'ef38ed94' || 'cb3aba6c' || '6e5605ea' || 'b6c3b449' || '03c93c8d' || '431af8d4' || '217f09af')),
  ('help.w094', 2, 'd94e4ab8', 'finish',
    'Review the main contact and check Access for who can see the agency’s sales. Confirm responsibilities before removing or reinstating anyone.',
    'Review the main contact and check Access for who can see the agency’s sales. Independent agencies manage their own staff. For an agency your business set up, a connected assistant with Business administration access can prepare changes to names and file access. You can change a pending main contact, remove a pending colleague or reinstate a removed colleague. Check the person and approve each change in TSP.',
    'January MCP. External progression owners. Check independent contact visibility, pending setup, sign-in and access changes.',
    ('b93be1a7' || 'cfbc9ed1' || '3c0bb691' || '74c84dff' || 'd9f35922' || '13623815' || '45496db3' || 'c76bb0df'),
    ('f593aee7' || 'e33cc788' || 'ab4b545f' || '58a73e4b' || 'b0822804' || '3c303d2c' || 'd71c96ce' || 'd63ac556')),
  ('help.w095', 2, 'd94e4ab8', 'finish',
    'Save and review the client’s service options. Check the setup link and incoming email settings separately if you use them.',
    'Save the rate for new assignments. Existing sales keep their agreed terms. With Business administration access a connected assistant can prepare a rate change. Check the agency and every amount before approving in TSP. Keep setup links and mailbox sign-in in TSP.',
    'January MCP. External progression owners. Check all four rates, simultaneous edits and unchanged assigned terms.',
    ('7806e8c5' || '8abf5531' || 'cf914b59' || '7b50a970' || '6911af0c' || 'e17634aa' || 'd785f2e9' || '33a42edd'),
    ('a49d88fa' || '5353157e' || '14cdbd1a' || '9b32726d' || '7880486a' || 'b0f3d819' || '40f789d7' || '2b02f4b9')),
  ('help.w114', 13, 'jan04-composer-templates', 'finish',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Reconnect for the owner client list and review each decision separately.',
    ('0f304664' || '15812c99' || 'e8844e97' || '24026783' || '70a65e31' || 'd7e9d36c' || '864d77a8' || '864f2f85'),
    ('f9a52aa3' || '295115c4' || '9cba2faa' || '37fc376c' || 'd88822a9' || '033cd618' || '0f970c4b' || '46dd9d89'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-composer-templates', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w088', 1, 'd94e4ab8', 'finish',
    'Edit the message and save. Check that the copy is personal before using it. To update the shared version, ask the director who manages it.',
    'Edit the message and save. Check that the copy is personal before using it. With Personal settings access a connected assistant can prepare a private copy. Check its name, wording and visibility before approving in TSP. Ask a director to update the shared version.',
    'January MCP. Agency directors and negotiators. Check private copies, current buyer previews, individual approvals and the unchanged shared original.',
    ('352b703a' || 'f2b6dcad' || 'd6e0138a' || '4b7355bf' || '4b6f6d7e' || '56871876' || 'b22aec80' || '087fa025'),
    ('8f6cf40c' || 'edefe56a' || '4ced8b98' || '1484f4a7' || '2e14b8e4' || '124d063f' || 'b652636a' || '7368c5f4')),
  ('templates.share', 2, 'd94e4ab8', 'answer',
    'Personal templates are just for you. A shared template is available to the whole company.',
    'Personal templates are just for the creator. Shared templates are available to the whole company. With Personal settings access a connected assistant can show both and prepare your own copy. Directors and owners can use Business administration for shared changes. Switching visibility needs both permissions. Approve each change in TSP. A saved template sends no email.',
    'January MCP. Agency and progression professionals. Verify ownership and shared template editing for each role. Keep personal and shared access separate.',
    ('c168b5d0' || '7e4ff42e' || '127af32f' || '6e1c036a' || '340a4977' || '1c9731e7' || '3cb003fd' || 'ab5cda73'),
    ('300f2ff2' || 'b909a9f0' || '8063568f' || '896f63fe' || '2af1eb45' || 'a11a9efb' || '36887f99' || 'dc970982')),
  ('help.w114', 12, 'jan04-hub-settings', 'finish',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders, welcome call script and Hub weather postcode. Business administration covers settings and team access for eligible directors and owners. Agency directors can change the team script. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Reconnect for reusable template access. Approve changes separately and check the audience.',
    ('f26c5cc3' || '35e429bc' || '13ec2898' || '0fa2eb64' || '0b6ac957' || '99888dcf' || '5939db62' || 'd04bd614'),
    ('0f304664' || '15812c99' || 'e8844e97' || '24026783' || '70a65e31' || 'd7e9d36c' || '864d77a8' || '864f2f85'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

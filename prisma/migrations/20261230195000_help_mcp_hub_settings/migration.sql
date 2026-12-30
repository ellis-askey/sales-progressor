-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-hub-settings', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w014', 1, 'd94e4ab8', 'finish',
    'Check the location shown when you return to the Hub.',
    'Check the location on the Hub. If you choose Personal settings when connecting an assistant, it can read your saved weather postcode and forecast when you ask. To change or clear the postcode, check the proposed location and approve in TSP. Other people’s settings stay the same.',
    'January MCP. Eligible professionals. Check consent, individual location, clearing, unavailable forecast and postcode validation.',
    ('e6574d40' || 'cdccd265' || '035db088' || '249ca784' || '14f3f943' || 'e1f82949' || 'cebf9d4b' || '52e684b1'),
    ('1153cc7c' || 'cfb56779' || '55ebb3b0' || '50da5532' || '35a83313' || '45d69f8d' || 'a2946101' || 'b5af949f')),
  ('help.w015', 3, 'jan04-guidance', 'finish',
    'You can also ask a connected assistant for recent product updates available to your account. For changes to a particular sale, open Updates instead.',
    'You can ask a connected assistant for recent product updates available to your account. Reading them there leaves the dot alone. With Personal settings access, you can separately approve marking What’s new as seen in TSP. This leaves your bell and work list alone. For changes to a sale, open Updates.',
    'January MCP. Eligible professionals with visible product updates. Distinguish reading from marking seen. Check the audience and a newer announcement.',
    ('0713aae4' || '98316761' || '80fe58cb' || 'b4948c7e' || '99b93661' || '79f574c0' || 'fd939ffc' || 'adca496c'),
    ('e728c9ad' || 'c99fa5de' || '5e588dad' || 'c601cf9d' || '1ddccfb6' || '6ceb7b4b' || 'd28f8a92' || '5bfb50db')),
  ('help.w114', 11, 'jan04-welcome-call', 'finish',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders and welcome call script. Business administration covers settings and team access for eligible directors and owners. Agency directors can change the team script. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders, welcome call script and Hub weather postcode. Business administration covers settings and team access for eligible directors and owners. Agency directors can change the team script. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Renew consent before reading the weather location. Check the weather and product update permissions independently of sales.',
    ('3a992cf6' || 'd13c9a11' || '2ac65789' || 'e11027ff' || '88911dc4' || 'e5b649ff' || 'efa864bb' || '3e57ce89'),
    ('f26c5cc3' || '35e429bc' || '13ec2898' || '0fa2eb64' || '0b6ac957' || '99888dcf' || '5939db62' || 'd04bd614'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

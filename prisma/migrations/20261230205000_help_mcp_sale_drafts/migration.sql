-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-sale-drafts', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w018', 5, 'd94e4ab8', 'answer',
    'You can save an unfinished sale privately, including the chain and attached documents. Saving a draft doesn’t contact anyone.',
    'You can save an unfinished sale privately, including the chain and attached documents. Saving a draft doesn’t contact anyone. With Personal settings and drafts access, a connected assistant can list your own New sale drafts and prepare property and contact changes. Approve each change separately in TSP. Keep documents, older drafts and the final sale checks in TSP. You can approve permanent removal of a draft without attachments.',
    'January MCP. Eligible agency creators and progression business members and owners. Check the original author, current agency, latest revision, file limits and separate approval.',
    ('9651df53' || '21e71194' || '30d5cc5c' || 'a982d004' || '1108b1ce' || '970556a2' || 'fc2d3e36' || '34e4de13'),
    ('7a96cf66' || 'b20e23cd' || '4c3b1f66' || 'e84c2c3e' || '538b65e1' || 'be219e5c' || 'd297f5eb' || '632f9472')),
  ('help.w114', 14, 'jan04-client-agencies', 'finish',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings covers your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Reconnect to share property and people on your own New sale drafts. Check no attachment contents appear.',
    ('f9a52aa3' || '295115c4' || '9cba2faa' || '37fc376c' || 'd88822a9' || '033cd618' || '0f970c4b' || '46dd9d89'),
    ('b5cdc6ca' || 'e812cba3' || 'fa677f89' || '93d153a5' || '995aa595' || 'fab8bc99' || '33abf956' || 'b9685559'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

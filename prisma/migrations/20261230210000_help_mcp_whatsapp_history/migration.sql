-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-whatsapp-history', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w035', 2, 'd94e4ab8', 'start',
    'Open the sale and choose WhatsApp. Check the group and the date of the latest message before following up.',
    'Open the sale and choose WhatsApp. Check the group and the date of the latest message before following up. A connected assistant with access to this sale can show linked messages without clearing the unread count. Open photos and documents in TSP.',
    'January MCP. Professionals who can open the file. Check mapped WhatsApp text, unread count and removal of access. Keep pairing and media in the app.',
    ('e92e0863' || '27e1206d' || '93a081a7' || '4eb7f329' || '74c6dcdf' || '00de191a' || 'ada488dd' || '4a00b1a2'),
    ('8b00487e' || '72e889e7' || '734c2369' || 'f2df9a4c' || '0877e44b' || '7451e6e6' || '03a06da9' || '2c8b3572')),
  ('help.w114', 15, 'jan04-sale-drafts', 'finish',
    'Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Show linked WhatsApp text within current sale access. Confirm no sending, pairing or media.',
    ('b5cdc6ca' || 'e812cba3' || 'fa677f89' || '93d153a5' || '995aa595' || 'fab8bc99' || '33abf956' || 'b9685559'),
    ('55263730' || '0b7b724b' || '8c5dd2ba' || '1c4ff6ee' || '340c4a0e' || 'a9ac90c9' || '611675de' || 'b1cabf8d'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-agency-requests', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w081', 1, 'd94e4ab8', 'start',
    'Open the connection request in the agency’s Team area. Verify the business name and check what the connection allows.',
    'On the Hub, open the connection request and check the business name. A connected assistant with Business administration access can also show pending requests. Check the business and any proposed rates, then confirm each acceptance or decline separately in TSP. Sales are assigned individually.',
    'January MCP. Agency directors. The Hub receives requests and the director decides for this agency. An accepted relationship is separate from assigning a sale.',
    ('c4baec8a' || 'b3c66d8d' || '7c783e2b' || '95fa64b2' || 'a2e2c6e2' || '6b5f73a2' || 'b28c5592' || '3706eeee'),
    ('ccc2bb1b' || 'a86cd400' || 'e203ead7' || '422ff4c9' || '28bd3d36' || '93f633e7' || '206f3b16' || 'e4d66be7')),
  ('help.w086', 1, 'd94e4ab8', 'finish',
    'Submit once and check the confirmation. Keep using your usual sale entry process until the connection is confirmed.',
    'Submit once and check the confirmation. With Support access, an assistant can show CRM choices and prepare your request. Confirm the product and agency in TSP. A second request for the same product keeps the original. Keep entering sales as usual.',
    'January MCP. Agency director or negotiator. Record interest without importing sales or collecting login details.',
    ('f32ecb8f' || 'b5fe3805' || '8bc369b7' || '6538ed9f' || 'baa06699' || '972d02db' || '2139269c' || '6a767bf2'),
    ('69173c3a' || 'b842f556' || 'de50f79e' || '03d772d7' || 'b45d764e' || '37b486bf' || '2b902bd6' || 'd5f70717')),
  ('help.w114', 18, 'jan04-sender-status', 'finish',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes and the team welcome call script. Owners also share client agencies, eligible contacts, rates and sending addresses. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes, incoming business requests and the team welcome call script. Owners also share client agencies, eligible contacts, rates and sending addresses. Support includes conversations shared by your organisation and agency CRM requests. Confirm each CRM request or business response separately in TSP. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Check separate consent for business requests and CRM interest and require fresh approval for each decision.',
    ('270c869c' || 'af3daa48' || '5aa83713' || 'fc134071' || 'dbf4e83b' || '994b023d' || '9077e616' || '7be95173'),
    ('a3a05480' || '79531afb' || 'e131e1b4' || '5fbc47f4' || '4ac68ece' || 'a82f7546' || '955228ce' || '2187ae31'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

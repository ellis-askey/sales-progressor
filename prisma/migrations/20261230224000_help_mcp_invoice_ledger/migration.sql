-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-invoice-ledger', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w099', 1, 'd94e4ab8', 'start',
    'Open Invoices in Settings and check the client, invoice number, period and amount. Review the issue or sending details.',
    'Open Invoices in Settings and check the client, invoice number, period and amount. Review the issue or sending details. Owners can also use Business administration to check the invoice list, totals and schedule in a connected assistant. Keep bank and card details in TSP.',
    'January MCP. Progression business owners only. Check total amounts and dates without handing over PDFs, design data, payment credentials or invoice contents.',
    ('5cd6ef80' || '7b41bcef' || 'ae5c159a' || 'f7cbf2ef' || '61e93cb0' || 'a9c568b4' || 'beae7bb4' || '85a51209'),
    ('93c5aba7' || '1e4d6c8f' || '01aa004b' || 'd3c8b0dc' || 'a324bc70' || '870e10bd' || '79a25dcf' || '7c110520')),
  ('help.w114', 19, 'jan04-agency-requests', 'finish',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes, incoming business requests and the team welcome call script. Owners also share client agencies, eligible contacts, rates and sending addresses. Support includes conversations shared by your organisation and agency CRM requests. Confirm each CRM request or business response separately in TSP. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes, incoming business requests and the team welcome call script. Owners also share client agencies, eligible contacts, rates, sending addresses, invoice totals, status and schedules. Support includes conversations shared by your organisation and agency CRM requests. Confirm each CRM request or business response separately in TSP. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Check updated owner access to invoices on a fresh Business administration connection. Payment details stay in TSP.',
    ('a3a05480' || '79531afb' || 'e131e1b4' || '5fbc47f4' || '4ac68ece' || 'a82f7546' || '955228ce' || '2187ae31'),
    ('da9d31bb' || '42f02f9d' || '87927b48' || '0f9ffaf3' || '24d5308c' || 'c08022cf' || '842a04a8' || '21ec725b'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-preferred-partners', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w075', 2, 'd94e4ab8', 'finish',
    'Review the contact and referral fee in the preferred section. For a history of sales with a firm, choose View firm in All firms.',
    'Review the contact and referral fee in the preferred section. For a history of sales with a firm, choose View firm in All firms. With Business administration access, a connected assistant can show your preferred partners and linked sales. Review each change in TSP. A new solicitor contact is shared with other agencies. Your firm note and fee stay private. New defaults leave agreed fees on existing sales alone.',
    'January MCP. Agency directors. Compare shared contacts with private fees and notes, and verify access to linked sales.',
    ('db34d9f9' || '2a9ee383' || '8baa4776' || '8d66f6db' || 'cbfa1644' || '977ba798' || 'e30b5cc4' || '69714626'),
    ('9790a820' || '1318eb00' || 'ca30d563' || '7a9bab0d' || '29295ec1' || 'aebd956f' || '40aee5d1' || 'b462de3d')),
  ('help.w114', 16, 'jan04-whatsapp-history', 'finish',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors can change the team script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes and the team welcome call script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Check renewed consent, director-only partner records and fresh approval before each change.',
    ('55263730' || '0b7b724b' || '8c5dd2ba' || '1c4ff6ee' || '340c4a0e' || 'a9ac90c9' || '611675de' || 'b1cabf8d'),
    ('52577adf' || '6e3e6de5' || '9daceb74' || '245423ca' || 'e11b60ab' || 'a46e4abb' || 'b1723c6a' || '66a39ace'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

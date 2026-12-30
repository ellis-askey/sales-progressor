-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || CASE p.id
         WHEN 'help.w087' THEN '{"title":"How do I check my sending address?","answer":"TSP shows your personal addresses and their verification status. The sender can vary by sale and type of message.","start":"Open Account, choose Connections and find Sending addresses. Check which address is listed and whether TSP already recognises your agency’s domain.","finish":"Follow the verification steps in TSP. With Personal settings and drafts access, a connected assistant can check your own addresses and their status. Keep codes and verification links in TSP."}'::jsonb
         ELSE jsonb_build_object(p.part, p.proposed) END,
       p.reason, 'jan04-sender-status', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w087', 1, 'd94e4ab8', 'start',
    'Open Account and choose Emails. Check the current sender. Follow the verification option for an individual address or the agency domain.',
    'Open Account, choose Connections and find Sending addresses. Check which address is listed and whether TSP already recognises your agency’s domain.',
    'January MCP. Individual professionals. Check Account, Connections and Sending addresses. The personal read excludes provider setup and all verification material.',
    ('7b265d58' || 'a0488fdd' || '391dc58e' || 'f9209b30' || '5d93b3d2' || 'c5238315' || 'f4da6720' || '468abd2f'),
    ('8f56b9ac' || '1a09d49c' || '4704d8eb' || '08d96c4b' || 'c168c93f' || '3801b422' || '1696dfba' || '08feb23e')),
  ('help.w102', 2, 'd94e4ab8', 'start',
    'Open Settings › Emails and choose Sender. Check whether you’re verifying an individual email address or a domain.',
    'Open Settings › Emails and choose Sender. Check whether you’re verifying an individual email address or a domain. A connected assistant with Business administration access can check the saved sender and domain status for your business or an active client. Complete verification in TSP.',
    'January MCP. Business owners. Keep setup, codes and provider records in TSP. Check the default separately from each active client.',
    ('59f2d535' || 'd5deee1f' || '571d8768' || 'ed129068' || '344ed0dc' || '572a66fe' || '7878f336' || '64f3b72a'),
    ('5002ee86' || '7d0a270d' || '2fb2d6f6' || 'c9f3cdbe' || 'ec834b9d' || 'c5d3e2e5' || '257d25aa' || 'de2407dc')),
  ('help.w114', 17, 'jan04-preferred-partners', 'finish',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes and the team welcome call script. Owners also share client agencies, eligible contacts and rates. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes and the team welcome call script. Owners also share client agencies, eligible contacts, rates and sending addresses. Support includes conversations shared by your organisation. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'January MCP. Enabled professionals. Reconnect for sender checks. Keep mailbox credentials, verification and provider setup in TSP.',
    ('52577adf' || '6e3e6de5' || '9daceb74' || '245423ca' || 'e11b60ab' || 'a46e4abb' || 'b1723c6a' || '66a39ace'),
    ('270c869c' || 'af3daa48' || '5aa83713' || 'fc134071' || 'dbf4e83b' || '994b023d' || '9077e616' || '7be95173'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND (p.id<>'help.w087' OR r.copy @> '{"title":"How do I change the sender of agency emails?","answer":"A sender needs to be verified before it can be used where verification is required.","start":"Open Account and choose Emails. Check the current sender. Follow the verification option for an individual address or the agency domain.","finish":"Complete the verification instructions, return to check the status and confirm the sender shown for the relevant emails."}'::jsonb)
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

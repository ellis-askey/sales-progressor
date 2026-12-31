-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-withdraw-whatsapp', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w114', 23, 'jan04-unfiled-mail', 'finish',
    'Sales access includes linked WhatsApp messages. Tick only the extra areas you want to share, then choose Allow access. Personal settings and drafts covers your own personal to-dos, notes and progress, your own New sale drafts where available, your profile, alerts, Client Care reminders, welcome call script, Hub weather postcode, sending addresses and the personal and shared email templates you can use. Reconnect to share subjects, names, dates and suggested sales from your Needs filing list. Check the details in TSP before filing or dismissing mail. Sharing a memorandum from your draft needs a separate approval every time. Business administration covers settings, shared email templates and team access for eligible directors and owners. Agency directors also share preferred partners, referral fees, private firm notes, incoming business requests and the team welcome call script. Owners also share client agencies, eligible contacts, rates, sending addresses, invoice totals, status and schedules. Support includes conversations shared by your organisation and agency CRM requests. Confirm each CRM request or business response separately in TSP. Reconnect to add access. With permission to make changes, the assistant can add activity notes and change file tasks directly. Approve each change in the extra areas separately in TSP. Buyer replacement, email, sticky notes, introductions, keys, Client Care and sharing each document also need approval. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once on the same connection while you still have access. Keep passwords and payment details in TSP.',
    'Choose only the extras you need and allow access. Personal settings and drafts includes private tasks, sale drafts, preferences, templates, sending addresses and mail awaiting filing. Business administration can share team settings, partners, private notes, fees, clients and invoices, depending on your role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. With write access an assistant can add activity notes and change file tasks directly. Check each sensitive change in TSP, including emails, replacing a buyer, filing mail and changes in the extra areas. Every document, including a draft memorandum, needs separate approval. Check the file and connection first. The provider may retain a copy. Approvals work once while you have access. Keep passwords and payment details in TSP.',
    'All professional connections. The chat integration was retired. Remove the linked message claim and shorten the connection instructions to meet the 900 character limit. Withdraw W035 separately, keep historical records and check old clients cannot invoke the former read.',
    ('ba306e28' || '97d53dbb' || 'f891a7aa' || '91dd0ae6' || '7dea3947' || 'f794ba41' || 'e04c5c07' || 'ca77a8df'),
    ('a0476592' || '50dfcde5' || '1596180f' || '9df8a1fb' || '130942b8' || '051c36dc' || '24f1e6e3' || '2bdd7dfd'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

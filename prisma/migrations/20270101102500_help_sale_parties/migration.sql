-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-sale-parties', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w024', 5, 'jan04-property-edits', 'finish',
    'Read the impact before saving and check the required steps afterwards. When using a connected assistant, check the whole address, including the flat, town and postcode. Approve an address correction separately in TSP.',
    'Read the impact before saving and check the required steps afterwards. When using a connected assistant, check the whole address, including the flat, town and postcode. Approve an address correction separately in TSP. On shared ownership files, ask your connected assistant to check the housing association. If you can edit the details, review each change in TSP. No invitation is sent.',
    'Review the shared ownership contact separately from a property correction.',
    ('5ae53631' || 'fcb4363a' || 'a9097d48' || 'd862ad48' || '7c4740ea' || 'c02465d3' || '61e87de4' || '1b3fb509'),
    ('1d38f811' || 'd6da0d9b' || '607a20e0' || '5cc43764' || '0864a33b' || 'bffa7fde' || '247ba55b' || '835f920e')),
  ('help.w025', 7, 'jan04-linked-people', 'start',
    'Open the file and choose the current buyer or seller. Check joint clients separately. When matching a buyer to a seller on a linked file, check both addresses, names and email addresses in TSP. The person may be able to see and confirm steps on both properties. Leave the records separate if you are unsure.',
    'Open the file and choose the current buyer or seller. Check joint clients separately. When matching a buyer to a seller on a linked file, check both addresses, names and email addresses in TSP. The person may be able to see and confirm steps on both properties. Leave the records separate if you are unsure. If you added someone by mistake, ask your connected assistant to remove the unused contact. Check the file, name and role in TSP and approve each removal separately. Removal is permanent. The assistant protects linked people, file history and the last principal buyer or seller. If the buyer has changed, use buyer replacement instead.',
    'Explain permanent removal and when the assistant protects prior records.',
    ('f86dc5b1' || '9bb38db8' || '1479b197' || '03db4cf5' || '1b2c981c' || '91094ee5' || '86294474' || '9bc6e7bb'),
    ('d827f891' || '1efece3c' || 'e48d0f1b' || 'e1277452' || '6a4facaa' || '926af7d0' || '9346cfff' || '3972a1e7')),
  ('help.w030', 4, 'jan04-welcome-call', 'retry',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the client. Check the side and approve each assistant change in TSP. Personal settings access lets you edit your own welcome call script or reset it to the team or TSP default. Saving talking points, notes or move details leaves the call open. Record completion only after the call. If the file changed, read it again first.',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the client. Check the side and approve each assistant change in TSP. Personal settings access lets you edit your own welcome call script or reset it to the team or TSP default. Saving talking points, notes or move details leaves the call open. Record completion only after the call. If the file changed, read it again first. Where you can make the introduction, your assistant can also record whether the current buyers are first-time buyers and whether they will own another property afterwards. Review their names and answers in TSP. Keep costs and payment details in TSP.',
    'Record the two buyer answers separately from completing the call. Exclude financial details.',
    ('242ed12e' || 'a7f73e63' || '2692a0dc' || '22544d61' || '1a920306' || '2addc4d8' || 'a035af6a' || '940f2930'),
    ('d98af7af' || 'a5a3ccce' || '5058b19b' || '88ad0261' || '088532c0' || '21ee4453' || 'db97cd45' || '5691aaa9')),
  ('help.w114', 50, 'jan04-service-handover', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team, invites, email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, transfers, handovers, routes, notices, group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memos and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing tips and writing style. Business administration spans team, invites, email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team chats, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, transfers, handovers, routes, notices, group mail, Hub actions, sharing, edits, permanent contact removal, replies, email suggestions, tests, new clients, buyer changes and auto invoice emails in TSP. Refresh replaces File Summary. Give separate approval per document, even memos and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Include buyer and contact reviews and explain that removing a contact is permanent.',
    ('6d5d2e8a' || '963bbff8' || '68dced7b' || '876ae30b' || 'f0d95964' || 'e8bfe4c3' || 'bba3cf51' || '45ed3251'),
    ('cbbe83db' || 'd8fa1a5f' || '8b091426' || '769c75c0' || '25824cc1' || '11d1e09c' || 'a45fe4fd' || '36c5ab60'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-service-handover', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w027', 6, 'jan04-team-assignments', 'finish',
    'Choose an eligible colleague and save. Check the name on the sale afterwards. Changing the assigned progressor is separate from changing the agent or the progression service. Ask a connected assistant who can take over this sale. Choose the file owner or the progressor. Check the name and work email in TSP before approving each change. Moving the sale can change who can see it. Clearing the progressor leaves the owner in place.',
    'Choose an eligible colleague and save. Check the name on the sale afterwards. Changing the assigned progressor is separate from changing the agent or the progression service. Ask a connected assistant who can take over this sale. Choose the file owner or the progressor. Check the name and work email in TSP before approving each change. Moving the sale can change who can see it. Clearing the progressor leaves the owner in place. To hand over an active sale, a director can ask for available companies. Check the current buyer, both solicitors, the fee and who will manage the file. Clear any in-house assignment separately first. A progression company’s owner can return a sale to the agency and lose file access. Approve each handover in TSP. TSP applies the new service’s chase settings.',
    'W027 finish covers a change of company, the active sale and separate handback. Tested current contact readiness, rates, billing checks, fee capture and return of access to the agency.',
    ('406d1561' || 'be4a9c9f' || '2e3a02bd' || 'c1700aad' || '77b2b979' || '1f4505fe' || '4e59678c' || '821cc095'),
    ('97f25fbf' || '27e2905d' || 'ec950e52' || '2e1dce29' || 'a5594800' || '4285842d' || '0b976fac' || '3a42f049')),
  ('help.w114', 49, 'jan04-team-assignments', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team, invites, automatic email text, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, transfers, routes, notices, group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memos and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team, invites, email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, transfers, handovers, routes, notices, group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memos and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'W114 finish names handovers. Agency directors and the current progression owner review a service change separately from assigning a colleague.',
    ('09f8083f' || 'e06f3fcb' || 'eea6ff54' || 'e61efd46' || '6690c14c' || '55f9c94c' || 'e3238cbc' || '1b23fead'),
    ('6d5d2e8a' || '963bbff8' || '68dced7b' || '876ae30b' || 'f0d95964' || 'e8bfe4c3' || 'bba3cf51' || '45ed3251'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

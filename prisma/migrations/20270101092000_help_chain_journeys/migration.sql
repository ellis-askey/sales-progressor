-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-journeys', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w044', 4, 'jan04-chain-choices', 'finish',
    'If there’s no chain set up yet, check Needs chain setup. Open the sale and choose Create chain. Check where your sale sits before adding neighbours. After checking the file, you can ask a connected assistant to clear one setup or reconnect reminder. Approve it separately in TSP. This clears the reminder for everyone on the file. The chain itself stays as it was. To link a sale you manage, search by address and check what else would move. For a new chain, choose above or below first. A sale on the wrong end may work in the other direction. You need access to each sale that would move.',
    'If there’s no chain set up yet, check Needs chain setup. Open the sale and choose Create chain. Check where your sale sits before adding neighbours. After checking the file, you can ask a connected assistant to clear one setup or reconnect reminder. Approve it separately in TSP. This clears the reminder for everyone on the file. The chain itself stays as it was. To link a sale you manage, search by address and check what else would move. For a new chain, choose above or below first. A sale on the wrong end may work in the other direction. You need access to each sale that would move. Ask for the map journeys on a sale. Positions count from the bottom. Saved routes need no new lookup. For missing routes, review which postcodes go to postcodes.io and which locations go to OpenRouteService before approving in TSP. Check whether the estimate is for driving or a straight line.',
    'Chain viewers can ask for saved estimates. An authorised writer reviews sharing the missing postcodes and coordinates separately. W044 finish covers map order and estimates. Tested fictitious routes and access refusals.',
    ('f51f4095' || '3f2cbab6' || '20209e32' || '1b99f6d0' || '2f53d8da' || '63d2bd24' || '4120e255' || 'daf42157'),
    ('65147f25' || '19d2f0e1' || 'bc39bfc9' || '2aec12f2' || 'bc07f23c' || '53cdb0a0' || '60b1fed6' || 'cac0fa4f')),
  ('help.w114', 47, 'jan04-chain-composer', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, chain notices and group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, routes, notices and group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Professionals with file access may ask for saved journeys. A fresh approval is required before using map services. W114 finish lists this review with other changes.',
    ('1dd96789' || 'd0410265' || '9f02e449' || 'a5d74b9a' || '7fa54e23' || '0a050fc5' || 'b960f72a' || 'dd3df873'),
    ('9bb58ebe' || 'f66b4a1e' || 'c6ba33af' || 'ba728bef' || 'df78c932' || '41d9fc7e' || '0c66c407' || 'd56f6a68'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

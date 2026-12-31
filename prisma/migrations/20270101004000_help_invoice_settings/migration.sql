-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-invoice-settings', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w097', 2, 'jan04-opt-ins', 'finish',
    'Review billing and VAT separately in TSP. With Business administration access a connected assistant can propose changes to the business name, short name or whether agents see time on file. Approve each change in TSP and check what clients see.',
    'With Business administration, ask a connected assistant to propose changes to the business name, short name, time shown to agents or the month used for client invoices. Choose exchange or completion for the billing point. Check sales where the dates are in different months. Approve each change in TSP. Review VAT and enter tax information in TSP.',
    'Owner. Review exchange or completion as the billing point. No VAT input, fees or payment credentials in the assistant.',
    ('1a48c221' || '00975131' || 'cbbd5e7b' || '0e6949bb' || 'a0104286' || 'a02b956c' || '102ad1ca' || 'c33874fc'),
    ('d8e1e392' || '47f514ac' || '672e0898' || 'f4deb12c' || '84d78217' || 'f3db8484' || '3753ef63' || '3a73f034')),
  ('help.w099', 3, 'jan04-invoice-status', 'start',
    'Open Invoices in Settings and check the client, invoice number, period and amount. Review the issue or sending details. Owners can also use Business administration to check the invoice list, totals and schedule in a connected assistant. Keep bank and card details in TSP.',
    'Open Invoices in Settings and check the client, invoice number, period and amount. With Business administration an owner can ask a connected assistant to check the list, totals and schedule or prepare a change. Automatic monthly sending can issue and email the previous month’s invoices on the first. Completion reminders are a separate choice. For the layout you can choose a template, font, colour, logo visibility and sale price or exchange date columns. Review and approve each change separately in TSP. Preview the result there. Keep logo uploads, wording and all payment details in TSP.',
    'Progression business owners can separately approve either schedule or one layout choice. A schedule can trigger later client emails. No PDF, bank details or free text available.',
    ('10adce7e' || 'a1fe1a37' || '05af8578' || '8dba01d6' || 'faa23f53' || '933c4b85' || '71d23b5e' || 'c0be169e'),
    ('e0d4d7bb' || '8f74fa3a' || 'dc2d4564' || '4dc8ef6e' || '83df888b' || '1f585f78' || '0514eb65' || '806415d0')),
  ('help.w114', 29, 'jan04-client-onboarding', 'finish',
    'Personal settings covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connection requests, invoices, agency totals, credits and terms status, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including creating clients and replacing a buyer. Check the file and connection. Every document needs separate approval, including draft memoranda. The provider may keep a copy. Use each approval once. Ask where to finish account and device steps in TSP. Use invitations in email. Never paste a private link, password or payment details in chat.',
    'Personal settings covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connection requests, invoices, layout options, schedules, credits and billing totals by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Check the file and connection. Every document needs separate approval, including memoranda. Providers may keep copies. Use each approval once. Finish account and device steps in TSP. Open invitations in email. Never paste a private link, password or payment details in chat.',
    'Owners can now see layout choices and approve each change. Explicit schedule approval allows recurring client mail. VAT, bank and card details remain in TSP.',
    ('f2c6f9ab' || '464a3348' || 'c153586f' || '63d04c47' || '724c9c28' || 'fb108a4b' || '747d48d4' || 'e3794f9e'),
    ('045ba5af' || '4da054e2' || '22126e49' || 'a8042972' || '7a9e333f' || '682227b3' || 'e84a542b' || '5628b86f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

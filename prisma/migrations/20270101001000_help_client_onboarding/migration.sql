-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-client-onboarding', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('clients.first', 1, 'd94e4ab8', 'answer',
    'First check whether the agency already uses Sales Progressor. If it does, request a connection so you don’t create a second account.',
    'Check whether the agency already uses TSP. An owner who allows Business administration can ask the assistant to check Clients and pending requests. If the agency uses TSP, request a connection with its email. Its director decides whether to accept. You can withdraw an unanswered request. If the agency is new, check its name, the new director, email and fee in TSP before approving. This creates a managed agency and can send a setup email. Check Clients before trying again. Each action needs a separate decision. No sales are shared.',
    'Only the current owner of an enabled progression business. Match new agency, existing agency and pending request paths. Separate approval for each change. A pending account may exist after an unsuccessful email. Keep credentials, personal setup links and payment details in TSP.',
    ('6bae503a' || 'bd3b9b42' || 'c5461002' || '402ef8f2' || 'ec385191' || '2b3c6ce0' || 'f120651c' || '62f02d77'),
    ('050d3c46' || 'cdb07c0a' || 'd137f799' || 'cf1787e2' || 'c5e742a4' || 'c045bf7a' || '389ef12b' || '1b1c5d02')),
  ('help.w114', 28, 'jan04-account-destinations', 'finish',
    'Personal settings and drafts covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, invoices, agency totals, credits and terms status, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review emails, replacing a buyer, filing and other sensitive changes in TSP. Check the file and connection. Every document needs separate approval, including draft memoranda. The provider may keep a copy. Use each approval once. Ask where to continue in TSP for account and device steps. Use invitations in email. Never paste a private link, password or payment details in chat.',
    'Personal settings covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connection requests, invoices, agency totals, credits and terms status, by role. Support shares team conversations and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including creating clients and replacing a buyer. Check the file and connection. Every document needs separate approval, including draft memoranda. The provider may keep a copy. Use each approval once. Ask where to finish account and device steps in TSP. Use invitations in email. Never paste a private link, password or payment details in chat.',
    'Business owners who opt in can check outgoing requests. Creating an agency and director can invite that person. A separate approval is required. Invitations and credentials stay outside chat.',
    ('6b754a1a' || 'b2c32324' || '8a6d3326' || 'a0d98866' || 'c7b9e4c8' || 'bd4d14ca' || 'e342ff96' || '00460271'),
    ('f2c6f9ab' || '464a3348' || 'c153586f' || '63d04c47' || '724c9c28' || 'fb108a4b' || '747d48d4' || 'e3794f9e'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

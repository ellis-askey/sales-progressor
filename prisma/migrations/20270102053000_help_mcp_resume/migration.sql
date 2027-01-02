-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-review-resume', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w114', 58, 'jan04-invoice-consent', 'finish',
    'Sales access includes your bell alerts, including names and titles on to-dos without a sale. Choose Personal settings for tasks, drafts, preferences, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect for removed members and negotiator details. Owners reconnect for team invitations. Extra seats can cost money immediately. Review each change in TSP. Support shares chats, attachment names and CRM requests. Approve feedback, notes, tasks, transfers, handovers, group mail, sharing, contacts, tests, imports, new clients, buyer changes and invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, including memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'Sales access includes your bell alerts, including names and titles on to-dos without a sale. Choose Personal settings for tasks, drafts, preferences, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect for removed members and negotiator details. Owners reconnect for team invitations. Extra seats can cost money immediately. Sign in from the review link to return to your request. Check it before approving. Signing in alone gives no approval. Support shares chats, attachment names and CRM requests. Approve feedback, notes, tasks, transfers, handovers, group mail, sharing, contacts, tests, imports, new clients, buyer changes and invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, including memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'W114 finish. Enabled professional accounts. Opening a connection or action link while signed out returns to that review after normal sign-in.',
    ('9929baef' || 'ded313fc' || '22fb02c6' || 'f0856fa4' || 'c1da270e' || 'b3eeedd1' || 'd8a30b56' || 'ac06d830'),
    ('b25edb2f' || 'd35a0e44' || '82ebd59b' || 'ba2bcc47' || '73c52139' || 'ec903e4b' || '128a57b8' || '4c2d576f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-progression-team', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w096', 4, 'jan04-team-assignments', 'finish',
    'Choose Own files for assigned work or All sales for wider access. With Business administration access an assistant can show the team and propose a change to a member’s file access. Check the person and approve each change in TSP. Arrange cover before removing someone in TSP. Ask who can take over a particular sale. Check that person’s name and work address, then approve the transfer in TSP. A colleague with Own files can lose access when the sale moves.',
    'Choose Own files for assigned work or All sales for wider access. With Business administration you can review a progressor, invite them, resend or cancel an outstanding invitation, change file access, remove them or restore access. Reconnect first and approve each action in TSP. Check the name, email and seat price. An invitation counts immediately. Setup stays in TSP. Check Team and Billing before trying again. Arrange cover before removal. It ends access and releases their assigned sales, tasks and chases. Restoring access uses the previous visibility without reassigning released work. Ask who can take over a sale and approve that transfer separately.',
    'W096 finish. Owners can manage progressors with the price, pending state, handover and access checked separately. No payment details or setup links in chat.',
    ('b2adeb20' || '5db5024c' || '3b841d1f' || '9fed97b8' || '5c9e59a5' || 'c8a13bb9' || '0d3d97af' || '850ab271'),
    ('7b961473' || 'a43ada9c' || '037df99d' || '84a9e8b0' || '94c44f0d' || 'ae307661' || '26950688' || '7080da6a')),
  ('help.w114', 56, 'jan04-agency-member', 'finish',
    'Personal settings shares drafts, tasks, requests, preferences, alert status, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect to see removed colleagues and negotiator contact details. Review edits, removal and restored access separately. Support covers chats, attachment names and CRM requests. Approve ratings and feedback. Review notes, tasks, transfers, handovers, group mail, sharing, contact changes, tests, imports, new clients, buyer changes and automatic invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, even memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares drafts, tasks, preferences, alerts, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect for removed members and negotiator details. Owners reconnect for team invitations. Extra seats can cost money immediately. Review each change in TSP. Support shares chats, attachment names and CRM requests. Approve feedback, notes, tasks, transfers, handovers, group mail, sharing, contacts, tests, imports, new clients, buyer changes and invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, including memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'W114 finish. The new owner consent covers team invitation status and the effect on paid seats. Previous optional access needs reconnection.',
    ('7f967e9d' || '1f8e166b' || '5cc1d5df' || 'f03955cf' || 'a015eb4d' || '729d4f09' || '5d893706' || 'b20bad7c'),
    ('57b8c052' || '3f711a57' || '59bd6e46' || '752d445e' || '9e2f0545' || '8ee9042a' || '35bd1dc1' || 'be9d8402'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

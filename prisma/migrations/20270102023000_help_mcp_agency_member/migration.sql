-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-agency-member', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w080', 4, 'jan04-team-assignments', 'finish',
    'Check the colleague’s work details before sending an invitation in TSP. With Business administration access you can ask an assistant about your team, rename the agency or review a negotiator’s file access. Check the person and the effect on file visibility before approving in TSP. Ask which invitations are outstanding and check the role and expiry date. An expired invitation can still appear here. Send, resend or cancel from Team in TSP.',
    'With Business administration, ask about current or removed colleagues, a negotiator’s work details or an outstanding invitation. Check role and expiry. Send, resend or cancel invitations in TSP. Directors can review an agency rename, a change of file access, name, job title or direct mobile, or a photo reset. Upload photos in TSP. Removing a negotiator ends access and keeps history. Reinstating restores their previous file access. Check the person and access before approving each change in TSP.',
    'W080 finish. Agency directors can see removed members, update negotiators and separately approve removal or reinstatement. Credentials and uploads stay in TSP.',
    ('699010ba' || 'd8d93701' || 'f4ea1558' || '9aa56d9e' || 'f33d433a' || '8c27a8f1' || '14e4d9c0' || '889fca45'),
    ('88fed7c1' || '0654b7ce' || 'eb898685' || 'dca2e2a1' || '8cd4f4cb' || '896ab390' || '96f6d668' || '114fd711')),
  ('help.w114', 55, 'jan04-alert-status', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, push registration count and last send, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, notes, fees, clients, signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support covers chats, attachment names and CRM requests. Approve feedback and ratings. Reconnect to change. Review notes, tasks, transfers, handovers, routes, lookups, group mail, Hub actions, sharing, edits, contact deletion, replies, email suggestions, tests, imports, new clients, buyer changes and auto invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, even memos and support files. Check delivery. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares drafts, tasks, requests, preferences, alert status, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, fees, clients, signatures, requests, invoices, schedules and credits by role. Directors reconnect to see removed colleagues and negotiator contact details. Review edits, removal and restored access separately. Support covers chats, attachment names and CRM requests. Approve ratings and feedback. Review notes, tasks, transfers, handovers, group mail, sharing, contact changes, tests, imports, new clients, buyer changes and automatic invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, even memos and support files. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'W114 finish. A director must reconnect before using existing optional grants. Business administration covers removed colleagues, contact details and reviewing access changes.',
    ('4fec45b6' || '0e91c6ee' || '50b8b7f4' || 'f1386bc0' || 'f1aa1871' || 'cb71089f' || 'eaad377c' || '95b4b533'),
    ('7f967e9d' || '1f8e166b' || '5cc1d5df' || 'f03955cf' || 'a015eb4d' || '729d4f09' || '5d893706' || 'b20bad7c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

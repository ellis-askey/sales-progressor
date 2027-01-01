-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-earlier-drafts', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w018', 7, 'jan04-property-information', 'answer',
    'You can save an unfinished sale privately, including the chain and attached documents. Saving a draft doesn’t contact anyone. With Personal settings and drafts access, a connected assistant can list your own New sale drafts and prepare property and contact changes. Approve each change separately in TSP. Keep documents, older drafts and the final sale checks in TSP. You can approve permanent removal of a draft without attachments. To check past prices and energy certificates on a saved draft, approve the building and postcode separately in TSP. Verify the match, especially for flats. Looking up records leaves the draft unchanged.',
    'You can save an unfinished sale privately, including the chain and attached documents. Saving a draft doesn’t contact anyone. With Personal settings and drafts access, a connected assistant can list your own New sale drafts and prepare property and contact changes. Approve each change separately in TSP. Keep documents and the final sale checks in TSP. For older agency drafts, ask separately for earlier drafts. Only your ten most recent are checked. If you have resumed one and saved a new copy, work from that copy. Check the address and people. You can approve permanent removal only where offered. Linked activity or documents can prevent removal. To check past prices and energy certificates on a saved draft, approve the building and postcode separately in TSP. Verify the match, especially for flats. Looking up records leaves the draft unchanged.',
    'Describe access to an author’s earlier New sale entries. Explain the ten draft limit, newer copy priority and permanent removal restrictions.',
    ('515333a5' || '446a6ff9' || '9d2856a7' || '58e68c4a' || 'afb193a9' || '3402e455' || '90849690' || '58214fff'),
    ('4f9d4c74' || '51abbbc3' || '35d08ff3' || 'f9899a43' || '94e3a923' || '7f249bce' || 'de05708d' || 'dcaeacfb')),
  ('help.w114', 52, 'jan04-property-information', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing tips and writing style. Business administration covers team, invites, email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team chats, attachment names and CRM requests. Approve feedback and ratings. Reconnect to change. Review notes, tasks, transfers, handovers, routes, lookups, notices, group mail, Hub actions, sharing, edits, permanent contact removal, replies, email suggestions, tests, new clients, buyer changes and auto invoice emails in TSP. Refresh replaces the summary. Give separate approval per document, even memos and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, your drafts, preferences, templates, signatures, sending addresses, inbox status, filing tips and writing style. Business administration spans team, invites, email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support covers chats, attachment names and CRM requests. Approve feedback and ratings. Reconnect to change. Review notes, tasks, transfers, handovers, routes, lookups, notices, group mail, Hub actions, sharing, edits, permanent contact removal, replies, email suggestions, tests, new clients, buyer changes and auto invoice emails in TSP. Refresh replaces the summary. Give separate approval per document, even memos and support files. Updates cannot prove delivery. Providers may keep data. Keep private links, passwords and payment details in TSP.',
    'Clarify creator-only access for both current and earlier New sale drafts.',
    ('535c42d6' || '10c5dd96' || 'a8096211' || 'b1dc5068' || '66e200c9' || 'e46b9a26' || 'e7c26cb3' || 'f9b817ef'),
    ('75c5a066' || '29e0c56d' || 'ac46eaed' || '824b0866' || 'bdf3ab55' || '01bd5e4f' || 'a05cd1e1' || 'f976c4df'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

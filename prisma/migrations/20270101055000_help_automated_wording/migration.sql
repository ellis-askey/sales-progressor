-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-automated-wording', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w089', 9, 'jan04-chasing', 'finish',
    'Review enquiry chasing and weekly updates separately. With Business administration access you can ask a connected assistant to propose a switch or reminder schedule for sales your agency progresses. Approve the exact change in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules.',
    'Review enquiry chasing and weekly updates separately. With Business administration access you can ask a connected assistant to propose a switch or reminder schedule for sales your agency progresses. Approve the exact change in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules. For automated client emails you can also review the wording in Account › Emails or ask your assistant to prepare an edit or reset. Saving a step update for buyers or sellers can affect different tenures and funding methods. A more specific version still takes priority. Check every affected case and approve each change in TSP. This sends no email.',
    'Show the separate wording controls, affected client cases, precedence and one approval per change for directors.',
    ('63674840' || '7ee0e660' || '1554bb54' || '7dcf2460' || '872f11a7' || '49bd55db' || 'de548178' || '977234b8'),
    ('be381d6f' || '391e3b5e' || '6d142521' || 'e990d723' || '6405c8aa' || '01d4d786' || '20e3d877' || '4184f0dd')),
  ('help.w100', 9, 'jan04-chasing', 'finish',
    'Check an affected sale for holds or different arrangements. With Business administration access you can ask a connected assistant to propose a switch, a hand-back limit or reminder timings for your business. Check the affected steps and approve in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules.',
    'Check an affected sale for holds or different arrangements. With Business administration access you can ask a connected assistant to propose a switch, a hand-back limit or reminder timings for your business. Check the affected steps and approve in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules. For automated client emails you can also review the wording in Settings › Emails or ask your assistant to prepare an edit or reset. Saving a step update for buyers or sellers can affect different tenures and funding methods. A more specific version still takes priority. Check every affected case and approve each change in TSP. This sends no email.',
    'Show the separate wording controls, affected client cases, precedence and one approval per change for owners.',
    ('fc26aeaa' || 'b5458bff' || '3677de70' || '7086ea4d' || 'e4e3aea2' || 'a972f1a0' || 'c0643220' || '1ce96488'),
    ('efbe013d' || '59e02ab3' || '7a85d918' || 'a8eb91d4' || '1a4945d2' || 'c5fe9994' || 'e84633f2' || '9ad5bf13')),
  ('help.w114', 40, 'jan04-email-signatures', 'finish',
    'Personal settings shares tasks, requests, progress, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Write access allows basic notes and task edits. Review sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. An AI refresh replaces the shared File Summary. Each document needs separate approval, including memoranda and support attachments. Saved updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, progress, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Write access covers notes and tasks. Review sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. A refresh replaces the shared File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Disclose the expanded optional scope and renewed consent for client email wording.',
    ('eb451e2e' || 'bca1870b' || 'c1e7fc28' || 'd779d541' || '7dad192f' || 'e5e261f3' || '9f9358c1' || 'f5ff186b'),
    ('016c3b61' || 'b7d5a027' || 'e61e300c' || 'b6797c29' || '9a8b1cee' || 'd47caa32' || '0d580b65' || '5125ec7c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

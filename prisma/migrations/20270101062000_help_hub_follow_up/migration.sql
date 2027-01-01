-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-hub-follow-up', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w012', 6, 'd94e4ab8', 'finish',
    'Check Operational checks for gaps on files, then Client care and your to-dos for personal follow-ups.',
    'Check Operational checks for gaps on files, then Client care and your to-dos for personal follow-ups. Ask a connected assistant for Hub items on your sales. Reading leaves them in place. With permission to make changes, review each decision in TSP. Snoozing a quiet file, mortgage expiry or stalled exchange hides that warning for everyone on the file for 14 days. It leaves chases and reminders alone. Progressors can acknowledge a replacement buyer. Check the name and sale before you approve.',
    'Show the shared snooze, relist and visibility boundaries for professionals using a connected assistant.',
    ('cbbd6d76' || '9cd15d73' || '43073505' || '1b371c09' || 'fd1ed827' || 'c49c0a72' || '3618ee5d' || '4b9089a3'),
    ('85c45879' || 'f2a352ba' || 'a4738042' || 'b3405515' || 'fe1ec10e' || '76fbb842' || 'ba896ca1' || '9d4a19a4')),
  ('help.w044', 2, 'd94e4ab8', 'finish',
    'If there’s no chain set up yet, check Needs chain setup. Open the sale and choose Create chain. Check where your sale sits before adding neighbours.',
    'If there’s no chain set up yet, check Needs chain setup. Open the sale and choose Create chain. Check where your sale sits before adding neighbours. After checking the file, you can ask a connected assistant to clear one setup or reconnect reminder. Approve it separately in TSP. This clears the reminder for everyone on the file. The chain itself stays as it was.',
    'Explain the separate approval and outcome for clearing setup and reconnection prompts.',
    ('f7a0e8fc' || 'b238a27a' || '6420a1cb' || 'c6afa7bf' || '1ccd90bf' || '89da7866' || '42f9594f' || '68caeebd'),
    ('42b5e290' || 'f04fbd9a' || '3b4f5467' || '1c63905d' || '88bd1e37' || '1a4fb8a5' || '9b068bf6' || 'cf5b6cf2')),
  ('help.w114', 41, 'jan04-automated-wording', 'finish',
    'Personal settings shares tasks, requests, progress, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Write access covers notes and tasks. Review sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. A refresh replaces the shared File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Write access covers notes and tasks. Review Hub actions, sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Explain approval of individual Hub decisions. Preserve separate business, support and file access choices.',
    ('016c3b61' || 'b7d5a027' || 'e61e300c' || 'b6797c29' || '9a8b1cee' || 'd47caa32' || '0d580b65' || '5125ec7c'),
    ('dc57474f' || 'cbb556c6' || '3897fc1e' || 'a3433162' || '40fb93fe' || 'd2d4aaa9' || '6760760e' || '8ebea98f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

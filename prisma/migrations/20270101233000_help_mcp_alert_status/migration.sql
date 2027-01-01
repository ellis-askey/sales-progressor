-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-alert-status', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w083', 4, 'jan04-alerts', 'finish',
    'If a client misses updates, check Paused files separately. With Personal settings access, a connected assistant can show your choices and prepare a change to one email or phone alert. Check the alert and approve in TSP. Your other choices stay the same. Check your device permissions separately.',
    'With Personal settings access, ask the assistant to check your email and phone choices. It can count phone alert registrations and show when a service last accepted an alert. A phone may be registered twice. Acceptance cannot confirm that you saw it. Open Notifications in TSP to check permission on this device or send a test. Review and approve one alert change at a time in TSP. Your other choices stay the same. Paused files lists sales where automated client emails are paused. Directors see their agency’s paused self-managed sales. Negotiators see only their own or assigned sales.',
    'W083 finish. Agency directors and negotiators. Distinguish saved choices and registrations from receiving an alert. Use the separate agency file restrictions. Existing optional grants require reconnection.',
    ('5982fd6a' || '31514348' || 'e4c620ae' || '57465a83' || 'd9b77e7d' || 'e5050ccc' || '81cceb94' || '152b1df4'),
    ('df21f000' || 'd5d432d5' || 'e1d68967' || '7b6fc50d' || 'ac1c92b1' || '625cb9d6' || 'a12880c5' || 'df7c98dd')),
  ('help.w107', 4, 'jan04-alerts', 'finish',
    'With Personal settings access, a connected assistant can show your choices and prepare a change to one email or phone alert. Check the alert and approve in TSP. Other choices stay as you set them. Use Devices in TSP to enable notifications or send a test. The bell still shows updates when email alerts are off.',
    'With Personal settings access, ask the assistant to check your email and phone choices. It can count phone alert registrations and show when a service last accepted an alert. This cannot confirm receipt. Check each device in TSP or send a test there. Review and approve one change at a time in TSP. Your other choices stay the same. Check the bell even if emails are off. Paused files covers automatic client emails only and respects your business file access.',
    'W107 finish. Business members can check their own registrations and see when a notification service last accepted an alert. Keep device actions in TSP. Require the feature and current file access.',
    ('a75891f3' || '2990d781' || '252c9eed' || '5a392f0a' || 'dc69b45d' || '68976850' || '7ba30b1f' || '96b4ef63'),
    ('ae70a204' || '035aa4c2' || 'd55d5fdf' || 'b3e43624' || '368326b0' || 'd5361656' || 'e57b20cc' || '692c0e6a')),
  ('help.w114', 54, 'jan04-client-import', 'finish',
    'Personal settings shares tasks, requests, your drafts, preferences, templates, signatures, sending addresses, inbox status, filing tips and writing style. Business administration covers team, invites, email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support covers chats, attachment names and CRM requests. Approve feedback and ratings. Reconnect to change. Review notes, tasks, transfers, handovers, routes, lookups, group mail, Hub actions, sharing, edits, contact deletion, replies, email suggestions, tests, client imports, new clients, buyer changes and auto invoice emails in TSP. Refresh replaces the summary. Give separate approval per document, even memos and support files. Updates cannot prove delivery. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, push registration count and last send, templates, signatures, senders, inbox status, filing tips and writing style. Business administration covers teams, invites, email wording, partners, notes, fees, clients, signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support covers chats, attachment names and CRM requests. Approve feedback and ratings. Reconnect to change. Review notes, tasks, transfers, handovers, routes, lookups, group mail, Hub actions, sharing, edits, contact deletion, replies, email suggestions, tests, imports, new clients, buyer changes and auto invoice emails in TSP. Refresh replaces the summary. Each document needs separate approval, even memos and support files. Check delivery. Providers may retain data. Keep private links, passwords and payment details in TSP.',
    'W114 finish. Reconnect to opt into the new personal alert registration count and last acceptance time. No device addresses, credentials or actions.',
    ('78a3373c' || '88a14bba' || '535f99c2' || '6217bac3' || 'da5c8bd6' || 'ca8230ce' || '440c1763' || '548a9043'),
    ('4fec45b6' || '0e91c6ee' || '50b8b7f4' || 'f1386bc0' || 'f1aa1871' || 'cb71089f' || 'eaad377c' || '95b4b533'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

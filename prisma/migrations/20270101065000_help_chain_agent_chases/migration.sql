-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-agent-chases', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w048', 3, 'jan04-linked-sales', 'finish',
    'Check which side reported the step and the event date. Confirming a linked step can update its chain check-in and readiness. Undoing the report can clear that check-in. Check dependencies and approve each change separately in TSP. A ready link does not exchange your sale. Check who will receive any neighbouring updates.',
    'Check the side and event date. Confirming or undoing a linked step can change its check-in and readiness. Marking a link chased records contact. To email the agent, ask for an update from the unclaimed sale immediately above or below yours. When your buyer and seller are ready, you can also ask another agent in the chain about exchange. Check the property, agent and any clients you want to copy. Approve a TSP draft and the finished email separately. A repeat within six hours needs a new review. A held email leaves the chase time alone. If delivery is uncertain, check before trying again. Open your own email app from TSP. A ready link does not exchange your sale.',
    'W048 chain editors. The two requests have different eligible sales and recipients. Separate drafting, manual contact, a held message and acceptance by the provider.',
    ('de66d6dc' || '674f00db' || '5d3fbc94' || '71204b38' || 'c76b78b3' || 'f9b4616e' || '97945920' || 'c27eb2fd'),
    ('ddcbfb7d' || 'c847b5fa' || '00f04fbf' || 'b32b709c' || 'b9f8fd89' || '9af52f33' || '9dda5f35' || '3cba9b74')),
  ('help.w114', 42, 'jan04-hub-follow-up', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Write access covers notes and tasks. Review Hub actions, sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, chain drafts and sends, Hub actions, sharing, replies, alerts, email suggestions, test emails, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'W114 enabled professionals. Review each TSP draft separately from sending to an agent and named current clients. No change to account access, credentials or documents.',
    ('dc57474f' || 'cbb556c6' || '3897fc1e' || 'a3433162' || '40fb93fe' || 'd2d4aaa9' || '6760760e' || '8ebea98f'),
    ('ec44b3f2' || 'b3ab932d' || 'fe5a5f8f' || '15ff4cf7' || 'c6a17da2' || '60b7ddb5' || '237afdb4' || '22129ab2'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

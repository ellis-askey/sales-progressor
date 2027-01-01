-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-help-feedback', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w109', 8, 'd94e4ab8', 'finish',
    'Describe what happened or what you would change. Check any attachment before sending and wait for confirmation.',
    'Describe what happened or what you would change. Check any attachment before sending and wait for confirmation. With Support access and permission to make changes, a connected assistant can prepare a text report or suggestion. Check your name, email address and exact words in TSP before approving. This goes to TSP feedback. It does not start a shared conversation or include a screenshot. Add screenshots in Help & feedback.',
    'Report an issue or Suggest an improvement without a browser capture. The report includes the signed-in reporter and stays separate from shared support messages.',
    ('3813b984' || '9cfa1f72' || '59910659' || 'c42ed33a' || '2e772021' || 'f2becb98' || 'f06950dc' || '3580fb8f'),
    ('f97b3730' || 'bc0854f9' || 'c4ed7f4c' || 'cdfd24c9' || '2645fd9c' || 'a39daeb4' || '22f20cf4' || '049bdc20')),
  ('help.w111', 13, 'jan04-guidance', 'answer',
    'Open Help & feedback on the page where you need assistance. Guides depend on your account and available tools. Replay welcome shows the introduction again without changing any settings. A connected assistant can also search published guides available to you. Use Help & feedback to contact support.',
    'Open Help & feedback where you need help. Replay welcome shows the introduction without changing any settings. A connected assistant can search published guides available to you. With Support access and permission to make changes, ask it to record whether a guide helped. Check the title and your answer in TSP. The daily count contains no name. Your approval is recorded against your account. To contact support, choose Message us or ask the assistant to prepare a new conversation.',
    'Eligible professional readers can rate a current guide once per decision. The metric contains only the guide, version, day, choice and count. Optional browser analytics and referral cookies stay in TSP.',
    ('906ccbc4' || 'dc392556' || 'd0003e8e' || 'cd07c6eb' || 'e6b07910' || 'addfa182' || '6c67fb39' || '891ce533'),
    ('249b4244' || '4d5e7892' || '4db03d85' || '3a54a908' || 'cd0df9fe' || '9eba84b2' || '1df89e43' || '78bb08b6')),
  ('help.w114', 31, 'jan04-support-file', 'finish',
    'Personal settings covers private tasks, colleague requests, progress, sale drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connection requests, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file and connection. Providers may keep copies. Use each approval once. Finish account and device steps in TSP. Never paste private links, passwords or payment details in chat.',
    'Personal settings covers tasks, colleague requests, progress, drafts, preferences, templates, sending addresses, inbox status, filing suggestions and writing style. Business administration can share team settings, partners, notes, fees, clients, connections, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and agency CRM requests. You can also approve feedback and guide ratings. Reconnect to change permissions. Write access lets an assistant add activity notes and change file tasks directly. Review sensitive changes in TSP, including new clients, buyer changes and automatic invoice email. Every document needs separate approval, including memoranda and support attachments. Check the file and connection. Providers may keep copies. Use each approval once. Keep private links, passwords and payment details in TSP.',
    'Describe the separate report, suggestion and guide rating. No automatic tracking or screenshot. Each choice needs new approval.',
    ('2420b19d' || 'a8d5c5b9' || '8188fa20' || 'a6ec3d70' || '3b2fdefe' || 'f1935b39' || '765e8449' || 'e6a0b4b2'),
    ('5a99ed26' || '715a9ffd' || '67f38576' || '06152777' || '47275dae' || '31086139' || 'bb69af82' || 'e4f09d09'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

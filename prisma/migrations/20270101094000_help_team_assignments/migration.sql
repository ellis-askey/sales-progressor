-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-team-assignments', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w027', 5, 'd94e4ab8', 'finish',
    'Choose an eligible colleague and save. Check the name on the sale afterwards. Changing the assigned progressor is separate from changing the agent or the progression service.',
    'Choose an eligible colleague and save. Check the name on the sale afterwards. Changing the assigned progressor is separate from changing the agent or the progression service. Ask a connected assistant who can take over this sale. Choose the file owner or the progressor. Check the name and work email in TSP before approving each change. Moving the sale can change who can see it. Clearing the progressor leaves the owner in place.',
    'W027 finish for permitted file assigners. File choices and individual approvals use the current sale, team and assignment. Tested loss of eligibility, a second attempt, agency staff and external owners.',
    ('4cffffb9' || '3b783202' || '88b8dd5b' || 'c11b30c4' || '869b224b' || '79c71ab0' || '2331da6b' || '24e207d5'),
    ('406d1561' || 'be4a9c9f' || '2e3a02bd' || 'c1700aad' || '77b2b979' || '1f4505fe' || '4e59678c' || '821cc095')),
  ('help.w080', 3, 'jan04-opt-ins', 'finish',
    'Check the colleague’s work details before sending an invitation in TSP. With Business administration access you can ask an assistant about your team, rename the agency or review a negotiator’s file access. Check the person and the effect on file visibility before approving in TSP.',
    'Check the colleague’s work details before sending an invitation in TSP. With Business administration access you can ask an assistant about your team, rename the agency or review a negotiator’s file access. Check the person and the effect on file visibility before approving in TSP. Ask which invitations are outstanding and check the role and expiry date. An expired invitation can still appear here. Send, resend or cancel from Team in TSP.',
    'W080 finish for agency directors. Matches Team pending, including expired records and both roles. The assistant reads invitation status without private links.',
    ('96ea6fe8' || '3e456109' || 'b1cb79cd' || '0272b720' || 'abcd21c3' || '5d263659' || 'f7620e59' || 'ad41c880'),
    ('699010ba' || 'd8d93701' || 'f4ea1558' || '9aa56d9e' || 'f33d433a' || '8c27a8f1' || '14e4d9c0' || '889fca45')),
  ('help.w096', 3, 'jan04-opt-ins', 'finish',
    'Choose Own files for assigned work or All sales for wider access. With Business administration access an assistant can show the team and propose a change to a member’s file access. Check the person and approve each change in TSP. Arrange cover before removing someone in TSP.',
    'Choose Own files for assigned work or All sales for wider access. With Business administration access an assistant can show the team and propose a change to a member’s file access. Check the person and approve each change in TSP. Arrange cover before removing someone in TSP. Ask who can take over a particular sale. Check that person’s name and work address, then approve the transfer in TSP. A colleague with Own files can lose access when the sale moves.',
    'W096 finish for progression business owners. A separate file approval transfers responsibility within the same business. No change to the wider team permission or the service.',
    ('ba445eba' || 'cd89d8d5' || 'cf14e5ff' || 'dfb09bc0' || '705d7cc0' || 'd9102ea3' || '3dc260db' || 'e337c65d'),
    ('b2adeb20' || '5db5024c' || '3b841d1f' || '9fed97b8' || '5c9e59a5' || 'c8a13bb9' || '0d3d97af' || '850ab271')),
  ('help.w114', 48, 'jan04-chain-journeys', 'finish',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team settings, automated email wording, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, routes, notices and group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memoranda and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'Personal settings shares tasks, requests, drafts, preferences, templates, signatures, sending addresses, inbox status, filing suggestions and writing style. Business administration covers team, invites, automatic email text, partners, notes, fees, clients, client signatures, requests, introductions, invoices, layout, schedules, credits and totals by role. Support shares team conversations, attachment names and CRM requests. Approve feedback and ratings. Reconnect for changes. Review notes, tasks, transfers, routes, notices, group mail, Hub actions, sharing, edits, replies, email suggestions, tests, new clients, buyer changes and automatic invoice emails in TSP. Refreshing replaces the File Summary. Give separate approval per document, including memos and support files. Updates cannot prove delivery. Providers may keep copies. Keep private links, passwords and payment details in TSP.',
    'W114 finish distinguishes director access to outstanding invitations from separate approval to change the file owner or progressor. Business administration alone does not authorise an assignment.',
    ('9bb58ebe' || 'f66b4a1e' || 'c6ba33af' || 'ba728bef' || 'df78c932' || '41d9fc7e' || '0c66c407' || 'd56f6a68'),
    ('09f8083f' || 'e06f3fcb' || 'eea6ff54' || 'e61efd46' || '6690c14c' || '55f9c94c' || 'e3238cbc' || '1b23fead'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

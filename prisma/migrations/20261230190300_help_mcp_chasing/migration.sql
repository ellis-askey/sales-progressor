-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chasing', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w059', 2, 'jan04-client-care', 'finish',
    'Choose a working day for a later update. To pause indefinitely, choose the pause option and give a reason. Resume from Paused. A connected assistant can prepare a change for one side. Check the client and approve it in Sales Progressor. A pause here leaves automated emails unchanged.',
    'Choose a working day to defer contact. To pause, give a reason. Resume from Paused. A connected assistant can propose a change for one side. With Personal settings access it can also propose a new default for your own reminders. Check the number of working days and approve in TSP. Your default leaves individual plans and automated emails unchanged.',
    'January MCP. Professionals with Client Care access. Check the separate personal default, newer edits and named side overrides.',
    ('573d99c5' || 'a0f7e4db' || '0dff4d6f' || '972afdb0' || '5f686b27' || '6144134e' || 'a3b2dba8' || '05bb85aa'),
    ('72b48a7a' || 'f6393933' || '174bb79d' || '882e9a3c' || '4d57fb9d' || '1e140425' || 'f0a18740' || '5725416c')),
  ('help.w089', 8, 'd94e4ab8', 'finish',
    'Review any specific rule, including enquiry chasing or weekly updates where relevant. Save and check an affected file.',
    'Review enquiry chasing and weekly updates separately. With Business administration access you can ask a connected assistant to propose a switch or reminder schedule for sales your agency progresses. Approve the exact change in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules.',
    'January MCP. Directors of the agency only. Check individual reminders, enquiry streams, step confirmation and scope before saving.',
    ('19a046cb' || '939070f0' || '980fb1ef' || '9def1049' || 'f3720683' || '3a26ec59' || '95286fc9' || '9f14eec9'),
    ('63674840' || '7ee0e660' || '1554bb54' || '7dcf2460' || '872f11a7' || '49bd55db' || 'de548178' || '977234b8')),
  ('help.w100', 8, 'jan04-opt-ins', 'finish',
    'Check an affected sale for holds or different arrangements. With Business administration access you can ask an assistant to review your business rules and propose one switch at a time. Check the effect on future chases, updates or invitations before approving in TSP.',
    'Check an affected sale for holds or different arrangements. With Business administration access you can ask a connected assistant to propose a switch, a hand-back limit or reminder timings for your business. Check the affected steps and approve in TSP. A preset replaces individual timings and switches eligible steps back on. New timings apply to new sales. Existing sales keep their saved schedules.',
    'January MCP. Enabled progression owners only. Check rule overrides against a new sale and confirm existing schedules are unchanged.',
    ('c596acc5' || 'a7fafca1' || '42343e67' || 'eedb1987' || '4fe8193c' || 'bace1391' || 'a1542d90' || '8f7eb929'),
    ('fc26aeaa' || 'b5458bff' || '3677de70' || '7086ea4d' || 'e4e3aea2' || 'a972f1a0' || 'c0643220' || '1ce96488'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

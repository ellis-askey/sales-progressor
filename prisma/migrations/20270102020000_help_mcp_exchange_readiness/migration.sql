-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-exchange-readiness', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w040', 4, 'jan04-exchange-schedule', 'retry',
    'A target date is a plan. Never confirm exchange to clear reminders. Speak to both parties before revising an overdue date. Check business days, linked sales and portal messages in TSP. Clear affects this file only. A Hub snooze delays the reminder. Recalculating can move linked sales to the latest estimate. Approve each change separately. Ask a connected assistant if Exchange Day is active. Start or cancel it in TSP. Clients give their own authority. TSP checks the current recipients before each scheduled email. It processes each time slot once per activation. A slot alone cannot prove delivery. Reversing exchange leaves the fee for separate review. Agency staff can check the request in Steps. Review your reply in TSP. Only TSP can change the charge. Keep payment details out of chat.',
    'Keep a target date as a plan. Speak to both parties before revising an overdue date. Check working days, linked sales and portal messages. Clearing affects one file. A Hub snooze delays the reminder. Recalculation can move linked sales to the latest estimate. Approve each change separately. Ask your assistant whether Exchange Day is active, which side is ready and whether a completion date is needed. The control can unlock when enquiries are satisfied or one side is ready. A step marked not required also counts. Start or cancel in TSP. Clients give their own authority. TSP checks current recipients at each scheduled slot once per activation. This does not confirm delivery. Reversing exchange leaves the fee for separate review. Agency staff can review and reply to a request in Steps. Only TSP can change the charge. Keep payment details out of chat.',
    'W040 retry. The file control uses current buyer progress. Read readiness separately from exchange, authority and scheduled email.',
    ('65cca89b' || 'b4efef9e' || 'acd03072' || '9c13ff29' || '203f55c0' || 'a8af877e' || '288d52a8' || '6a7b0303'),
    ('dfc9ec3f' || 'efd1184a' || 'c213eb8c' || 'ad4d3ac2' || 'f2ec78b5' || 'bb529de0' || 'f0eb740a' || '57bd8a28'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

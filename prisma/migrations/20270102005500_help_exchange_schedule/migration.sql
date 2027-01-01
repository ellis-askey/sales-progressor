-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-exchange-schedule', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w040', 3, 'jan04-expected-exchange', 'retry',
    'Keep a target date as a plan. Never confirm exchange just to clear reminders. For an overdue date, speak to both parties before revising it. In a connected assistant, review any date moved to a business day, the other sales affected and the portal messages in TSP. Clearing an override applies only to the selected file. On the Hub you can snooze an overdue reminder. Recalculation, when available, uses current progress and can move linked sales to the latest estimate. Approve each change separately. Reversing exchange leaves the fee for separate review. Agency staff can check the fee request in Steps. If TSP asks for more information, you can ask an assistant to prepare a reply. Review the property, question and exact words in TSP before approving. Your reply sends the request back for review. Only TSP can change the charge. Keep payment details out of the reply.',
    'A target date is a plan. Never confirm exchange to clear reminders. Speak to both parties before revising an overdue date. Check business days, linked sales and portal messages in TSP. Clear affects this file only. A Hub snooze delays the reminder. Recalculating can move linked sales to the latest estimate. Approve each change separately. Ask a connected assistant if Exchange Day is active. Start or cancel it in TSP. Clients give their own authority. TSP checks the current recipients before each scheduled email. It processes each time slot once per activation. A slot alone cannot prove delivery. Reversing exchange leaves the fee for separate review. Agency staff can check the request in Steps. Review your reply in TSP. Only TSP can change the charge. Keep payment details out of chat.',
    'W040 retry. Keep Exchange Day activation and client authority in TSP. Read the file state separately. Recheck active recipients and take a scheduled slot once.',
    ('b1ac3db7' || 'd4f4eb36' || '371475a5' || '224d73c2' || 'c440e010' || '681992b5' || '6c65a95c' || 'ce58630a'),
    ('65cca89b' || 'b4efef9e' || 'acd03072' || '9c13ff29' || '203f55c0' || 'a8af877e' || '288d52a8' || '6a7b0303'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

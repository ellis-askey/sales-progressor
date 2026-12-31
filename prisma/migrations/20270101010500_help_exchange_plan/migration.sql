-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-expected-exchange', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w040', 2, 'jan04-exchange-fees', 'retry',
    'If you only have a target date, keep it as a plan. Don’t confirm exchange to clear reminders. Reversing exchange leaves the fee for separate review. If you work at the agency, check the exchange fee request in Steps. If TSP asks for more information, you can ask an assistant to prepare a reply. Review the property, question and exact words in TSP before approving. Your reply sends the request back for review. Only TSP can change the charge. Keep payment details out of the reply.',
    'Keep a target date as a plan. Never confirm exchange just to clear reminders. For an overdue date, speak to both parties before revising it. In a connected assistant, review any date moved to a business day, the other sales affected and the portal messages in TSP. Clearing an override applies only to the selected file. On the Hub you can snooze an overdue reminder. Recalculation, when available, uses current progress and can move linked sales to the latest estimate. Approve each change separately. Reversing exchange leaves the fee for separate review. Agency staff can check the fee request in Steps. If TSP asks for more information, you can ask an assistant to prepare a reply. Review the property, question and exact words in TSP before approving. Your reply sends the request back for review. Only TSP can change the charge. Keep payment details out of the reply.',
    'File editors. Same-agency managed sales only. Recheck the current buyer, portal visibility and date at review and execution. The expected date does not confirm exchange.',
    ('5790bb13' || '57786ccf' || '28dbbd66' || 'f38e20f0' || 'b68e85d1' || '7392a812' || '8b15e8a7' || '8ec949e8'),
    ('b1ac3db7' || 'd4f4eb36' || '371475a5' || '224d73c2' || 'c440e010' || '681992b5' || '6c65a95c' || 'ce58630a'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-exchange-fees', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w040', 1, 'd94e4ab8', 'retry',
    'If you only have a target date, keep it as a plan. Don’t confirm exchange to clear reminders.',
    'If you only have a target date, keep it as a plan. Don’t confirm exchange to clear reminders. Reversing exchange leaves the fee for separate review. If you work at the agency, check the exchange fee request in Steps. If TSP asks for more information, you can ask an assistant to prepare a reply. Review the property, question and exact words in TSP before approving. Your reply sends the request back for review. Only TSP can change the charge. Keep payment details out of the reply.',
    'Professionals with the file. Only an agency director or negotiator on a permitted file can answer an open request. A response returns the request to TSP. Only the platform decision can clear or credit the charge.',
    ('d709ca44' || 'a2e9a49c' || 'd888c3a7' || 'e438eca1' || '50666f69' || '19af49fe' || '54f96e69' || '1a8928c4'),
    ('5790bb13' || '57786ccf' || '28dbbd66' || 'f38e20f0' || 'b68e85d1' || '7392a812' || '8b15e8a7' || '8ec949e8'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

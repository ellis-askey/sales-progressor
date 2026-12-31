-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-manual-chases', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w052', 3, 'jan04-email-forecast', 'finish',
    'On an active sale, ask for automatic reminders and open one preview. Several steps for a client can share one email. The final wording can change. If you’ve already made contact, record the chase. “Manual chase recorded” means you logged contact without sending an email. To email someone, check the recipient, send once and check the history.',
    'Check a reminder’s chase history first. A draft does not confirm a send. Ask to preview automatic reminders on an active sale. Several steps may share an email. You can start an early task without contacting anyone. “I chased them” logs contact privately. Mark chased moves the reminder and can alert clients through their portals on the first chase. Check the names and words in TSP. After your manual check-in, mark just the steps you chased to move their reminders without another message. Send emails separately.',
    'Professionals with file access. Compare the Hub task, Mark chased on selected reminders, a manual log and marking selected steps. Verify the first signed portal update and phone notification separately from email and check the current buyer.',
    ('be54485f' || 'aa4ab4c9' || '389362d0' || 'f1d014d4' || '6837518c' || '7febb11d' || '11ecd180' || '28b90881'),
    ('dac594f5' || 'f5deb2db' || '65918d4f' || '24051ae3' || 'b51d6e0b' || 'a4e7b425' || '41ee3584' || '769537f6'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

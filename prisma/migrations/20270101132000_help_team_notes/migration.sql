-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-team-notes', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w063', 4, 'jan04-task-requests', 'finish',
    'Only the creator can reassign a named task. Reopen it first if it is complete. Where requests are available, choose a progressor from the list. An open request on a sale follows the file. A general request stays with the named person. Check the name in TSP before approving. Only the creator can remind that person, once in 24 hours.',
    'Only the creator can reassign a named task. Reopen it first if it is complete. Where requests are available, choose a progressor from the list. An open request on a sale follows the file. A general request stays with the named person. Check the name in TSP before approving. Only the creator can remind that person, once in 24 hours. For Send a note, a director or negotiator can ask a connected assistant with Personal settings to check the team and recipient. Approve the exact words and name in TSP. This creates one general to-do without a sale, email or in-app alert. If more than one team is linked or the destination is unclear, check Files and the current assignment. Use a separate request for work on a sale.',
    'The general Files button creates one to-do without an alert. Require a single valid, reachable recipient before approval and when saving.',
    ('a4dda33e' || '27cfaeee' || '80e82c88' || '5836ab46' || 'fb809c81' || 'bf1f4e20' || '85e99b06' || '0e94e561'),
    ('e394af55' || '8574e331' || '2ccbbba5' || '6a3a1a70' || '09ed645d' || '9d9cbaab' || '15e0c866' || '7337efc6'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

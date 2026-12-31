-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-reminder-completion', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w050', 1, 'd94e4ab8', 'finish',
    'Enter any required date and details. Check the effect on the file before confirming.',
    'Check the step and when you confirmed it. Enter a separate event date if asked. If you use an assistant, check the file, reminder, dates and possible client updates in TSP before approving. Refresh the reminder list if anything has changed.',
    'People with reminder access. Select one pending chase for an available step. Keep the usual prerequisite and date rules. Approval applies to that reminder and those dates.',
    ('f50b0281' || '3ff62eb7' || 'cadaad28' || '460a91ca' || '6f55d0a2' || '8bd2a663' || '7862ac44' || '4049d24a'),
    ('def04ce3' || '55776b98' || '5a3fc512' || '10275b17' || '948f72bc' || 'c4794b2d' || '2fc2c356' || '3063f654')),
  ('help.w036', 2, 'd94e4ab8', 'finish',
    'Enter the actual date and requested details. Review related steps and any updates before confirming.',
    'Enter the actual date and requested details. If you’re clearing a reminder through an assistant, check which task will be marked done. Check any related steps and possible client updates before approving in TSP.',
    'People with file access. The preview distinguishes the selected task from other pending chases for the same step. A chase count alone does not tell you an email went out.',
    ('37c25608' || 'de9084f8' || 'b532c4a5' || '56ea3260' || '68b13329' || '67ffdfaf' || '8d81df40' || 'ca601b3a'),
    ('9d8aa2f7' || '27ecfcc9' || '07fe8814' || '24ffee7c' || 'a8133cf8' || '58a2f431' || '84e93d44' || '5d7ed602'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-manual-chase', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w052', 1, 'd94e4ab8', 'finish',
    'If you’ve already made contact, record what happened instead of sending again. Otherwise send once and check the updated history.',
    'If you’ve already made contact, record the chase. The timeline will show “Manual chase recorded”. This records your action without sending an email. To email someone, check the recipient and preview first. Send once and check the history.',
    'People with reminder access. The timeline displays a manual record without an email badge. Actual emails and counts stay unchanged.',
    ('4125d8d3' || '2db606b3' || '042e4d7e' || 'f504b8b5' || '48f4fc94' || 'c6d5c74f' || '8393c7c1' || '78976ce0'),
    ('28eed65e' || 'c400b309' || '13ada075' || 'a9ad8d4b' || 'ded97246' || '15d311d6' || 'ae963913' || '48a38cac')),
  ('help.w053', 2, 'jan04-chase-timeline', 'finish',
    'On a self-managed sale, an agency user with file access can ask a connected assistant for the Chase timeline. Compare recorded actions with planned chases. A manual record does not prove that an email went out. Check correspondence for delivery evidence.',
    'On a self-managed sale, agency users with file access can ask a connected assistant for the Chase timeline. Compare recorded actions with planned chases. “Manual chase recorded” means someone logged contact. It does not send an email. Check correspondence for delivery evidence.',
    'Eligible file users. Distinguish manually recorded contact from an email with a delivery receipt. The founder approved correcting the label in TSP.',
    ('e92f2dd4' || '0e49d330' || '5da4ccc5' || 'cdd497ce' || '5f632a75' || 'efe53635' || '29eaab42' || '56609eab'),
    ('966f2fab' || '70ff019c' || '6ca52d83' || 'f15ccc52' || '59901271' || 'd9e6180c' || '0c19cbab' || '44f066c1')),
  ('help.w051', 3, 'jan04-reminder-due', 'retry',
    'If a reminder seems missing, check the return date and whether a colleague already confirmed the step.',
    'If a reminder seems missing, check the return date and whether a colleague confirmed the step. The file count covers reminders with a pending chase. After waking, a due reminder may wait for the next run before it has a pending chase again.',
    'Queue users. Match the pending reminder count and UK due time on a sale. A delayed chase and an overdue reminder are distinct.',
    ('81bd1286' || 'b28906a7' || 'c45aea79' || 'ceb3b12a' || '3f5e073c' || 'e6a4dde0' || 'af4c7beb' || 'c0b20d0d'),
    ('52ff2f31' || '44600975' || '2b0c9a74' || '1ffc9aef' || '82b61df7' || '6e888b51' || '826afb0b' || 'd2a5e772'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-reminder-due', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w051', 2, 'd94e4ab8', 'finish',
    'Find the snoozed reminder and bring it back or extend the date. If the return date falls outside working days, check the date shown after saving.',
    'Pick reminders on one sale and check which ones changed. A new snooze adds one team note. To change the return date, choose a reminder that is still snoozed. Returns move to the next working day if needed. Waking ends the snooze now. An active reminder is due from 6 am UK time today. Waking it sends nothing.',
    'Queue users. Check selected tasks and the saved UK date in TSP or a connected assistant with write access. Distinguish removing a snooze from sending a chase.',
    ('a963a240' || '5f985b1e' || '103c02c1' || 'af003ae1' || '730253d4' || '6c4e49fb' || 'a69d1151' || '7b1d4ce1'),
    ('81bd1286' || 'b28906a7' || 'c45aea79' || 'ceb3b12a' || '3f5e073c' || 'e6a4dde0' || 'af4c7beb' || 'c0b20d0d'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

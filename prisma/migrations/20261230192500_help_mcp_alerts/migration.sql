-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-alerts', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w083', 3, 'jan04-opt-ins', 'finish',
    'Check Paused files separately if a client is missing updates. With Personal settings access a connected assistant can show your own email and mobile alert choices. Check device permissions in TSP.',
    'If a client misses updates, check Paused files separately. With Personal settings access, a connected assistant can show your choices and prepare a change to one email or phone alert. Check the alert and approve in TSP. Your other choices stay the same. Check your device permissions separately.',
    'January MCP. Agency directors and negotiators. Check personal consent, a separate review for each alert, unchanged sibling choices and device permissions.',
    ('0eb51367' || '3a9689b0' || '4465622c' || '5f87e4c9' || 'ff44e8b0' || 'eba2cee9' || 'b218b3ba' || '50665e14'),
    ('5982fd6a' || '31514348' || 'e4c620ae' || '57465a83' || 'd9b77e7d' || 'e5050ccc' || '81cceb94' || '152b1df4')),
  ('help.w107', 3, 'jan04-opt-ins', 'finish',
    'With Personal settings access, a connected assistant can show your own email and mobile alert choices. Check Devices in TSP to enable notifications or send a test push. The bell still shows updates when email alerts are off.',
    'With Personal settings access, a connected assistant can show your choices and prepare a change to one email or phone alert. Check the alert and approve in TSP. Other choices stay as you set them. Use Devices in TSP to enable notifications or send a test. The bell still shows updates when email alerts are off.',
    'January MCP. Progression owners and members. Check personal consent, a separate review for each alert, unchanged sibling choices and device permissions.',
    ('a6942b70' || '8535c647' || '51a1921e' || 'dec43b03' || 'c8772390' || '1fb4b7f3' || 'bd126318' || 'd56601ce'),
    ('a75891f3' || '2990d781' || '252c9eed' || '5a392f0a' || 'dc69b45d' || '68976850' || '7ba30b1f' || '96b4ef63'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

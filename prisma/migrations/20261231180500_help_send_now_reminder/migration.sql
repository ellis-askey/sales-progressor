-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chase-count', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w070', 6, 'jan04-immediate-mail', 'finish',
    'Review the latest status and any delivery problem. A sent status alone does not confirm that someone read it.',
    'Check the latest status. When the email provider accepts a client chase, TSP counts it and updates the matching reminder just as it would for a scheduled send. A failed or blocked attempt leaves the reminder alone. Sent does not confirm delivery or that someone read it.',
    'Authorised senders. TSP and assistant Send now apply the same working-day rule as scheduled client chases. Count the shared task once per UK day. No changes to the 6am schedule or previous sales.',
    ('e94f3eeb' || '4da4690b' || 'a87a081b' || '2da1f128' || '3a8a8ffe' || '55714f3b' || '1953fe0b' || 'f01db423'),
    ('7d81afe5' || 'e8d8a596' || '5b60bb1f' || '58247e6a' || 'a899817e' || 'c7672400' || 'c93d5b0c' || '34bd8bd1'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

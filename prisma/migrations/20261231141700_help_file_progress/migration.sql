-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-progress', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w038', 2, 'jan04-search-dates', 'finish',
    'Check for outstanding confirmations and changes to which steps are required, especially after the purchase type changes.',
    'Ask for the overall percentage and each side’s progress. TSP weights the applicable steps and leaves out those recorded as not required. A side with no remaining applicable weight can show 100%. Several stages may be active together. Check the recorded exchange and completion steps separately. A forecast is only an estimate.',
    'File readers. Explain the file’s weighted percentage, simultaneous stages and the difference between a progress figure, a forecast and an actual event.',
    ('cacc0bdc' || 'd70f62f7' || '0aa7af5d' || '8e460efc' || 'c3db9c2f' || 'cba3457c' || '321f9efc' || '520430db'),
    ('673e34ea' || 'ca26f2c5' || '237b1ceb' || 'c382d76d' || 'd41afb84' || '3a23fcd7' || '7dd390c0' || '1d758fe3'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

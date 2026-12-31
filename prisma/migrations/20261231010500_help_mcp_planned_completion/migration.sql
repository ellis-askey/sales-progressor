-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-planned-completion', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w041', 6, 'd94e4ab8', 'finish',
    'Enter the revised date and save. Check the new day in the schedule. Recording a planned date leaves the sale open until you confirm completion.',
    'Enter the revised date and save. In a connected assistant, review the property, old date, new date and any reason in TSP each time. The reason appears in file history. Check the diary afterwards. The sale stays open until you confirm actual completion.',
    'File editors on active exchanged sales. Use the existing date rule and distinguish a change of plan from confirmed completion.',
    ('b1637566' || '31724fab' || '8a478118' || 'a3d390e1' || 'b1b36cdf' || '73f446c4' || '2bd77450' || '4db21e5c'),
    ('65470ca8' || '6a52e484' || '025db0e6' || 'cb78755b' || '1add9c00' || 'e7cfc229' || 'e3c1a438' || 'ce003c12'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

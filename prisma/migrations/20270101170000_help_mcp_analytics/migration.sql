-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-analytics', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w076', 2, 'jan04-forecast-target', 'start',
    'Check the reporting period and whether you are viewing personal or team figures. Compare the same measure for the same period.',
    'In Analytics or through your assistant, check which files you can see. Compare the same period. This week looks back seven days. Sales performance follows files submitted in that period and their status today. Average time to exchange uses the exchange date instead. A December sale exchanged in January can contribute to January’s speed without counting as a January submission. A missing value differs from a recorded zero. The team boards have a separate period. Sales credits the person who agreed the file. Progression credits the person assigned to it. Live totals on the board cover all dates. Only directors can check referral income or use Export CSV in Analytics. Referral totals in chat cover permitted files across all dates and exclude VAT. Keep downloads in TSP.',
    'Professional Analytics. Explain the date and audience of each result. Compare the signed-in export as a director. Keep referral totals and export restricted. Existing forecast and target instructions stay in place.',
    ('d1630cce' || '8dc5677c' || 'd7347b83' || 'f358e54d' || '9217190f' || '93126faf' || '0d359af4' || '1436be99'),
    ('03a69a88' || '9fdd244a' || '83501fc3' || '16123ed4' || '3040aec7' || '79e26041' || '0f765994' || '2ebd690c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

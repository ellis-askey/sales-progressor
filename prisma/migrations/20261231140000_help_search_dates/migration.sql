-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-search-dates', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w036', 3, 'jan04-reminder-completion', 'start',
    'Open Activity and select the step on the correct side. Check the requirements shown and record any earlier event you can verify.',
    'Open Activity, select the step on the correct side and check earlier steps. On the open buyer search results step you can enter or clear the date results are expected. With a connected assistant, review that date in TSP. It appears in the client portal and can change when TSP follows up. Confirm receipt separately when the results arrive.',
    'File editors. Distinguish an expected date from a completed search step. Check the current buyer, visible date and reminder after approval.',
    ('9d8aa2f7' || '27ecfcc9' || '07fe8814' || '24ffee7c' || 'a8133cf8' || '58a2f431' || '84e93d44' || '5d7ed602'),
    ('00492347' || '257550d4' || '0b720887' || '2e1e2aa1' || '14b9337c' || 'bfae644b' || '34979682' || '38908d6a')),
  ('help.w038', 1, 'd94e4ab8', 'start',
    'Open Activity and compare the buyer and seller sections. Expand the stage with work remaining.',
    'Open Activity and compare both sides. Expand the stage with work remaining. If you ask an assistant about search results, check whether it is showing an expected date or a confirmed result. Entering an expected date leaves the step open.',
    'File readers. The assistant distinguishes an expected return date from actual receipt and shows whether the date control is available.',
    ('81c11438' || 'f5c00060' || '0236ce7d' || 'cad2bb8d' || '95c44035' || 'a6486c3d' || 'b40d6cb4' || 'cc67da4d'),
    ('cacc0bdc' || 'd70f62f7' || '0aa7af5d' || '8e460efc' || 'c3db9c2f' || 'cba3457c' || '321f9efc' || '520430db'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-automation-overview', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w073', 1, 'd94e4ab8', 'finish',
    'Review the next planned action, any hold and the latest recorded result. Allow for working days where applicable.',
    'Ask for Auto emails activity for the last 7, 30 or 90 days. Check active files, missing information, opt-outs, pauses and the pending queue. Your Outbox may show the next configured chase times. A schedule does not prove that anything ran. Check the file’s history and problems for a recorded outcome. A queued email or planned chase does not confirm delivery. Only administrators can see the latest platform runs.',
    'Professionals eligible for Auto emails. Check the current book against the file, assignment and active buyer. The Outbox has optional configured times. Run records are for administrators. Keep file outcomes distinct from delivery, projections and platform status.',
    ('0699ed10' || '327d93e8' || '53903494' || 'a75e714e' || 'b9f1a184' || 'efed6924' || 'b92d33a1' || '6fd02fff'),
    ('d79bc2cd' || '8a603ade' || '4b3c479b' || '88947814' || '6e185a3e' || '385cc2fb' || '7786baea' || 'e6e6ce97'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

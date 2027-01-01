-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mcp-insights', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w068', 8, 'jan04-update-tray', 'start',
    'Open Auto emails. Check Schedule for pending messages, History for recent sends or Problems for issues. Clear filters and check the property and recipient.',
    'Open Auto emails. Check pending messages, History for recent sends or Problems for issues. Clear filters and check the property and recipient. In Insights, check coverage for each active file, client chase results and email delivery. Ask your connected assistant for a property by address, its next queued time and any problems. Check opt-outs and pauses separately. An email in the queue can still be held. Keep CSV downloads in TSP.',
    'Eligible Auto emails readers can find an active file’s coverage and current events through chat. No property photo, download link, private job history or additional file access.',
    ('055a0021' || '635bfbe6' || '81d23083' || 'c1d884f3' || '1a27671d' || '3ab399d2' || 'ba4ba005' || '7c4027e8'),
    ('a27bb517' || 'c090e466' || '7cd80882' || '7e9a2ad7' || '4656c873' || '7d7dd375' || '1bf9b454' || 'a9805d63')),
  ('help.w073', 2, 'jan04-automation-overview', 'finish',
    'Ask for Auto emails activity for the last 7, 30 or 90 days. Check active files, missing information, opt-outs, pauses and the pending queue. Your Outbox may show the next configured chase times. A schedule does not prove that anything ran. Check the file’s history and problems for a recorded outcome. A queued email or planned chase does not confirm delivery. Only administrators can see the latest platform runs.',
    'Ask for Auto emails activity for the last 7, 30 or 90 days. Check active files, missing information, opt-outs, pauses and the pending queue. Your Outbox may show the next configured chase times. A schedule does not prove that anything ran. Check the file’s history and problems for a recorded outcome. In Insights, the period applies to delivery figures and the number of chase emails sent. The results of client chases cover all dates for the current sale. A missing receipt leaves delivery unknown. A queued email or planned chase does not confirm delivery. Only administrators can see the latest platform runs.',
    'Professional Auto emails and Hub. Separate client chase outcomes from recent delivery events and possible future sends. Keep the administration ledger restricted.',
    ('d79bc2cd' || '8a603ade' || '4b3c479b' || '88947814' || '6e185a3e' || '385cc2fb' || '7786baea' || 'e6e6ce97'),
    ('fbf43582' || '77378956' || 'd8dea2b4' || '4f3cd407' || '03e30bd7' || '3db8fa2e' || '36d6ef72' || '7ac81f46'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

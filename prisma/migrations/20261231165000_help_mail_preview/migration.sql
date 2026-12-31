-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mail-preview', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w068', 5, 'jan04-mail-history', 'finish',
    'Open an entry for details. A predicted chase can still change. In a connected assistant ask for pending client emails, History from the last 30 days or Problems. Search by property or recipient and check solicitor chases separately. Several steps can share one digest. A withheld email is not a send.',
    'Ask a connected assistant for pending client emails, History for the last 30 days or Problems. Open one message by property and recipient. Check whether you’re reading an older summary or one update in a digest. For an editable client chase, review the new wording and recipient in TSP before you approve. It stays scheduled and keeps its secure links. Withheld emails do not count as sends.',
    'Eligible Auto emails users. Distinguish lists from a single permitted preview. A named agency negotiator, director or assigned progressor can review an eligible future client chase. Editing preserves the schedule and uses the same branded HTML as TSP.',
    ('8e17ef50' || '99a128fe' || '33a331fc' || '3211864c' || 'fbdbe2fc' || '7600f56d' || 'a57911be' || 'b4bffc0c'),
    ('3ba93493' || '8d3069f2' || '2fd78641' || 'dcae842d' || 'e38442e0' || '8a455dad' || '93ab923e' || '844fda38'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

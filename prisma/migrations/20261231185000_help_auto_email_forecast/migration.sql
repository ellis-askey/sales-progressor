-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-email-forecast', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w068', 6, 'jan04-mail-preview', 'finish',
    'Ask a connected assistant for pending client emails, History for the last 30 days or Problems. Open one message by property and recipient. Check whether you’re reading an older summary or one update in a digest. For an editable client chase, review the new wording and recipient in TSP before you approve. It stays scheduled and keeps its secure links. Withheld emails do not count as sends.',
    'Ask for pending emails, estimates, History for the last 30 days or Problems. An estimate can change. Several steps can share an email. A step that reaches its chase limit needs your team. Open a message by sale and recipient. Check for an older summary or part of a digest. For an editable client chase, approve the wording and recipient in TSP. It stays scheduled and keeps its secure links. Withheld emails do not count as sends.',
    'Eligible Auto emails users. Compare the Outbox estimates, handovers and single preview with the permitted book. Keep predictions separate from delivery and respect each current buyer.',
    ('3ba93493' || '8d3069f2' || '2fd78641' || 'dcae842d' || 'e38442e0' || '8a455dad' || '93ab923e' || '844fda38'),
    ('145ebb0d' || 'bb437d7e' || '8db0dabe' || '18972e1d' || 'eb32ee5a' || '446f2812' || '297e2c12' || 'f3a465a2')),
  ('help.w052', 2, 'jan04-manual-chase', 'finish',
    'If you’ve already made contact, record the chase. The timeline will show “Manual chase recorded”. This records your action without sending an email. To email someone, check the recipient and preview first. Send once and check the history.',
    'On an active sale, ask for automatic reminders and open one preview. Several steps for a client can share one email. The final wording can change. If you’ve already made contact, record the chase. “Manual chase recorded” means you logged contact without sending an email. To email someone, check the recipient, send once and check the history.',
    'Professionals with file access. Compare the automatic reminder preview, grouping and paused or completed steps. Opening a preview in chat never creates a chase task or sends an update.',
    ('28eed65e' || 'c400b309' || '13ada075' || 'a9ad8d4b' || 'ded97246' || '15d311d6' || 'ae963913' || '48a38cac'),
    ('be54485f' || 'aa4ab4c9' || '389362d0' || 'f1d014d4' || '6837518c' || '7febb11d' || '11ecd180' || '28b90881'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

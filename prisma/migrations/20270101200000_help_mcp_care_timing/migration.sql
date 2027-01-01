-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-care-timing', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w058', 2, 'jan04-client-care', 'finish',
    'An outbound voicemail recorded as personal contact counts. An internal note recording an attempted call does not. Check the selected people too. Ask a connected assistant to compare the last personal and automated contacts. Check the full history in Client care.',
    'Ask your connected assistant why the buyer or seller is due a call on a particular sale. It can show the last personal contact and explain the next date, including a pause or a separate date. A voicemail you left counts as personal contact. An unanswered call recorded as an attempt can have a retry date but leaves the last personal contact unchanged. Incoming messages, automated updates and failed emails also leave it unchanged. If an email later fails, check the date again. A logged email alone does not prove delivery. Check the selected people and the history in Client care.',
    'Professionals with access can check the reason for a deadline on each side. Keep recorded outcomes separate from delivery, personal details and private text.',
    ('330a270b' || 'f45a90fb' || '63e2ceed' || '1dc04130' || 'b037d0ca' || 'b40da821' || '825c2110' || 'dfa19073'),
    ('9fccaa75' || 'b52bb77c' || '35b95513' || '8fd83a4a' || '773c9eef' || '9002875b' || '8f5e16d0' || '72510163'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

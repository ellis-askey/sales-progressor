-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-immediate-mail', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w070', 5, 'jan04-mail-retry', 'start',
    'In Auto emails, open the pending message and check the current client and address. Use Send now once.',
    'In Auto emails, check the current recipient and address. Choose Send now once. In a connected assistant, select one queued client email and approve that message in TSP. A changed address or a pause can stop the send. You cannot edit, move or cancel once sending starts.',
    'Authorised senders. Separate approval for each immediate handoff. Check concurrent claims, current recipient, previous buyers, file and contact pauses, and no second attempt from a held review.',
    ('27493202' || 'f1b191ab' || '30de8c0c' || 'fbd396cc' || 'eebf635e' || 'b6be789c' || '0b567fb7' || '1674aa6e'),
    ('e94f3eeb' || '4da4690b' || 'a87a081b' || '2da1f128' || '3a8a8ffe' || '55714f3b' || '1953fe0b' || 'f01db423')),
  ('mail.pending.move', 2, 'jan04-pending-mail', 'retry',
    'If the email has been sent or cancelled, you cannot move it. With a connected assistant, pick a future pending email and check the new working day before approving. Check messages that are due or held in Auto emails.',
    'Once sending starts you cannot move the email. Check Auto emails for messages already due, held or cancelled. In a connected assistant choose a future pending email and check the new working day before approving.',
    'Eligible queue users. Moving cannot release or reschedule a message already being sent.',
    ('102f4ae0' || 'df114158' || '835e84d7' || '89e8d42e' || '48089681' || '65176897' || 'be3a5ebd' || 'eec7f6e8'),
    ('3185927f' || 'b618f2c6' || 'e52276c1' || '87a8fc57' || '7a8c2b29' || 'afb28ae1' || 'ff872a24' || '921f24fe')),
  ('help.w113', 3, 'jan04-compose-mail', 'retry',
    'If the message has left the queue, check History. You cannot recall an email already sent. With a connected assistant, check the property, recipient and schedule before approving cancellation. Check held messages in Auto emails.',
    'Once sending starts you cannot cancel or recall the email. Check History for its status. In a connected assistant, check the property, recipient and schedule before approving cancellation. Check held messages in Auto emails.',
    'Eligible senders. Cancellation can no longer succeed during provider handoff. Existing scheduled composer and delivery hold rules are unchanged.',
    ('f3916aaf' || '8b5fa0e5' || 'f3ec8b4a' || 'ee713bcb' || '76641dde' || '00b984a1' || '308adfce' || '545cd8d2'),
    ('8b99480e' || '6ad84f8b' || '97ab315c' || '28b0b6e8' || '8161e270' || 'df2aa742' || '2a24fb7d' || '5a379023'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

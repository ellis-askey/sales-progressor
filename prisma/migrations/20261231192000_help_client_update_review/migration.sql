-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-update-tray', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w070', 7, 'jan04-chase-count', 'start',
    'In Auto emails, check the current recipient and address. Choose Send now once. In a connected assistant, select one queued client email and approve that message in TSP. A changed address or a pause can stop the send. You cannot edit, move or cancel once sending starts.',
    'For one queued email, check the recipient and address in Auto emails. Choose Send now once. For all pending step updates on one sale, open Review before send. Each client may receive several updates in one email. In a connected assistant, review every recipient and message together in TSP before approving the batch. A changed address or pause can stop a send. You cannot edit, move or cancel once sending starts.',
    'Authorised senders on the current sale. Compare the reviewed batch with the file tray. A new update, changed recipient, withdrawal of access or a competing send must invalidate the relevant review. Each send requires its own decision.',
    ('7d81afe5' || 'e8d8a596' || '5b60bb1f' || '58247e6a' || 'a899817e' || 'c7672400' || 'c93d5b0c' || '34bd8bd1'),
    ('8308b559' || 'da6399fa' || 'ea1f604c' || '7a70e833' || 'd5033613' || '179c5689' || '55072180' || '89cbfd16')),
  ('help.w113', 4, 'jan04-immediate-mail', 'retry',
    'Once sending starts you cannot cancel or recall the email. Check History for its status. In a connected assistant, check the property, recipient and schedule before approving cancellation. Check held messages in Auto emails.',
    'Once sending starts you cannot cancel or recall an email. Check History. For pending step updates you can cancel one recipient or all, or remove a line from a combined email. A paused email can still be cancelled. Removing a line restores the automatic wording. The steps stay confirmed. In a connected assistant check the sale, recipients, wording and timing in TSP before approving.',
    'File users with access to the review tray. Check removing a paired update, resetting the edited combined email, cancelling a recipient or the whole batch and retaining the private note. Existing scheduled mail and hold controls stay separate.',
    ('8b99480e' || '6ad84f8b' || '97ab315c' || '28b0b6e8' || '8161e270' || 'df2aa742' || '2a24fb7d' || '5a379023'),
    ('a15fe026' || '5ad8a8f3' || '1b210e0c' || '949cf6f8' || 'ded33944' || '024137af' || '1d15c958' || '335c71e0')),
  ('help.w068', 7, 'jan04-email-forecast', 'finish',
    'Ask for pending emails, estimates, History for the last 30 days or Problems. An estimate can change. Several steps can share an email. A step that reaches its chase limit needs your team. Open a message by sale and recipient. Check for an older summary or part of a digest. For an editable client chase, approve the wording and recipient in TSP. It stays scheduled and keeps its secure links. Withheld emails do not count as sends.',
    'Ask for pending mail, estimates, 30 days of History or Problems. Check older summaries. Withheld emails do not count as sends. A prediction can change. Your team takes over at the chase limit. Several steps may share one email. For pending step updates, ask for the sale’s Review before send. Check each recipient’s wording. For an editable message, approve the new words in TSP. It stays scheduled with its secure link. The timer continues while you review.',
    'Eligible users of a sale’s Review before send tray and of individual Auto emails. Compare the combined and single previews, their edit permissions and actual rendered wording. Keep the portal link and schedule private to the original message.',
    ('145ebb0d' || 'bb437d7e' || '8db0dabe' || '18972e1d' || 'eb32ee5a' || '446f2812' || '297e2c12' || 'f3a465a2'),
    ('055a0021' || '635bfbe6' || '81d23083' || 'c1d884f3' || '1a27671d' || '3ab399d2' || 'ba4ba005' || '7c4027e8'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

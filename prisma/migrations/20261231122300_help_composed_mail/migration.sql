-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-compose-mail', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w067', 1, 'd94e4ab8', 'finish',
    'Check all recipients, the subject and attachments. Send now or choose a future time if scheduling is available.',
    'Check To, Cc and Bcc, the message and the UK send time. With a connected assistant, select the people on the sale and choose the earlier conversation if TSP offers it. Check the addresses in TSP before approving. Scheduled mail waits for a delivery run. Add attachments in TSP.',
    'Eligible senders. The assistant uses the composer’s current recipients, the agency threading setting and a separate signed-in approval. Check the scheduled list before retrying.',
    ('d5f1f296' || 'f27aa474' || '5741dfaf' || 'b0aaedcf' || 'bbd0a5fc' || '697868b6' || '51258e2d' || 'e04bd5c5'),
    ('0182fcaf' || 'fbb58df9' || '069030c5' || 'dd756cdf' || '77592a2f' || 'f3436185' || '0acd2230' || '3070a9a7')),
  ('help.w031', 3, 'jan04-file-stickies', 'finish',
    'To write to someone, choose New email, check the file and recipients and review the message before sending.',
    'To write to someone, choose New email and check the sale and recipients. If you use a connected assistant, review the sender, message and any linked step in TSP before approving. A scheduled message waits in your list until it is processed.',
    'Eligible file users. Show which milestone is linked to a one-contact email and distinguish scheduling from a sent communication. Note visibility is unchanged.',
    ('73485e6a' || '5218433c' || '5ad9be7f' || 'cf724eec' || 'dbbe2549' || '1414da64' || 'bf0f7764' || 'a46ffa23'),
    ('91839bad' || '88ac3ef1' || '2a684cd7' || '20d22656' || '1df3b14d' || 'eae24c70' || '86e3573b' || '494ecad1')),
  ('help.w113', 2, 'jan04-pending-mail', 'finish',
    'Choose Cancel send. Check the result before leaving the page. This action concerns that message only.',
    'Choose Cancel send for an automatic email. For an email you scheduled yourself, ask for your scheduled messages on the sale. Check the subject, recipients and time in TSP. Approve cancellation separately and check that the message leaves your list.',
    'The original sender can review their own pending composer messages for a visible sale. Automatic mail has its own eligibility checks.',
    ('ee16e8d4' || 'e0af86db' || '39f75e6d' || '673bd7cb' || '1ba6690e' || '9373f262' || '2a9aca6b' || '5ce5ce27'),
    ('f3916aaf' || '8b5fa0e5' || 'f3ec8b4a' || 'ee713bcb' || '76641dde' || '00b984a1' || '308adfce' || '545cd8d2'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

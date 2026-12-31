-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mail-retry', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w070', 4, 'jan04-mail-history', 'retry',
    'Check the recipient and latest status before following up. Ask a connected assistant for Problems in the last 7, 30 or 90 days. To check withheld client emails, ask about the individual sale. Respect opt-outs and pauses. Only Delivered confirms delivery. It cannot tell you whether someone read the email.',
    'Ask for Problems in the last 7, 30 or 90 days. Check withheld messages on the individual sale. If a queued client email failed before sending, review the original recipient and message in TSP before approving a retry. It goes back into the working window. Respect pauses and opt-outs. Only Delivered confirms delivery.',
    'Eligible senders. Explain separate approval to queue a failed, unsent client email again. Retries stay blocked for cancelled and withheld messages, changed recipients and prior handoffs.',
    ('1e59ef5b' || '8e3b4364' || '8f52492e' || 'f9c1f255' || '9662c2a0' || 'a35ae211' || '491a4874' || '0b25be2b'),
    ('27493202' || 'f1b191ab' || '30de8c0c' || 'fbd396cc' || 'eebf635e' || 'b6be789c' || '0b567fb7' || '1674aa6e'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

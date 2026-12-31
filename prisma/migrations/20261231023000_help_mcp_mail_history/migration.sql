-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mail-history', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w068', 4, 'jan04-email-outcomes', 'finish',
    'Open an entry for details. A predicted chase can still change. Ask a connected assistant about pending emails or recent client emails for a sale. Withheld emails do not count as sends. Several updates may share one email.',
    'Open an entry for details. A predicted chase can still change. In a connected assistant ask for pending client emails, History from the last 30 days or Problems. Search by property or recipient and check solicitor chases separately. Several steps can share one digest. A withheld email is not a send.',
    'Eligible Auto emails users. History and Problems use the same filters as TSP on accessible files. Keep signed links, bodies, forecasts and export in TSP.',
    ('f74567d0' || '6dd8d591' || '9269398d' || 'df4d2b47' || '9215e786' || 'dc284b0c' || '26471c1e' || 'ab7d41db'),
    ('8e17ef50' || '99a128fe' || '33a331fc' || '3211864c' || 'fbdbe2fc' || '7600f56d' || 'a57911be' || 'b4bffc0c')),
  ('help.w070', 3, 'jan04-email-outcomes', 'retry',
    'Check the recipient and the latest status before following up. Ask a connected assistant about withheld client emails on this sale. Respect opt-outs and pauses. Only Delivered confirms delivery. It cannot tell you whether someone read the email.',
    'Check the recipient and latest status before following up. Ask a connected assistant for Problems in the last 7, 30 or 90 days. To check withheld client emails, ask about the individual sale. Respect opt-outs and pauses. Only Delivered confirms delivery. It cannot tell you whether someone read the email.',
    'Eligible senders can check failures and repeated deferrals. Keep provider details and resend controls in TSP.',
    ('a5f4c5da' || '48325842' || 'ebbc5e09' || 'ba6bfbdc' || '7e5f9c23' || 'a1a47ffa' || '20615598' || '21ac9ef0'),
    ('1e59ef5b' || '8e3b4364' || '8f52492e' || 'f9c1f255' || '9662c2a0' || 'a35ae211' || '491a4874' || '0b25be2b'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

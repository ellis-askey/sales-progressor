-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-email-outcomes', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w068', 3, 'jan04-pending-mail', 'finish',
    'Open an entry for details. A predicted chase can still change. A connected assistant can list pending emails in your Auto emails view. Check History separately to find past sends.',
    'Open an entry for details. A predicted chase can still change. Ask a connected assistant about pending emails or recent client emails for a sale. Withheld emails do not count as sends. Several updates may share one email.',
    'January MCP. Professionals with Auto emails access. Compare queue history, suppression and totals on an eligible sale.',
    ('72c38e4a' || '7c558873' || '7e94fd8d' || '22622c3b' || '7b61104b' || '5f90060d' || '07497a95' || '369cd53b'),
    ('f74567d0' || '6dd8d591' || '9269398d' || 'df4d2b47' || '9215e786' || 'dc284b0c' || '26471c1e' || 'ab7d41db')),
  ('help.w070', 2, 'd94e4ab8', 'retry',
    'If the message was already sent or cancelled, check its history before writing a replacement. If delivery failed, check the recipient and the error first.',
    'Check the recipient and the latest status before following up. Ask a connected assistant about withheld client emails on this sale. Respect opt-outs and pauses. Only Delivered confirms delivery. It cannot tell you whether someone read the email.',
    'January MCP. Eligible senders can distinguish a withheld entry from a send. Check opt-out, pause and delivery confirmation.',
    ('2b2a7180' || '752b9edd' || '2515e8dd' || '81642932' || '0869345c' || '5d107d95' || '01b08851' || '2b03178a'),
    ('a5f4c5da' || '48325842' || 'ebbc5e09' || 'ba6bfbdc' || '7e5f9c23' || 'a1a47ffa' || '20615598' || '21ac9ef0'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

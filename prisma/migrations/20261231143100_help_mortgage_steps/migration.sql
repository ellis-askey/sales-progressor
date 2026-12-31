-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-mortgage-steps', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w037', 1, 'd94e4ab8', 'finish',
    'Check the other side of the sale and any mortgage steps that now need reinstating.',
    'Check both sides of the sale. If a cash buyer needs a mortgage, reinstate a skipped mortgage step and check whether the offer has arrived. Without an offer, follow application, valuation and offer in order. If you have the offer, TSP records missing steps as already done and keeps existing confirmations. The switch sends no client email. Review these details in TSP before approving an assistant request.',
    'File editors. Explain which mortgage steps apply when funding changes, how an existing offer is recorded and why the switch does not send confirmation emails.',
    ('e4a347b0' || '22854c7d' || '0847c8da' || 'a36bb26e' || 'd6a424b3' || '23dac2d2' || '5baec16d' || '45abd28e'),
    ('291a22be' || 'af0143bb' || 'de8dce06' || '953d7148' || 'cdb63d13' || '6f244b0b' || '980d2eb8' || 'f55ef142'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

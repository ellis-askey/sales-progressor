-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-forecast-target', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w076', 1, 'd94e4ab8', 'finish',
    'Check the files behind the total and whether the measure uses agreed, exchanged or completed sales.',
    'In Files, Forecast groups active sales by predicted exchange month. Ask your assistant to compare the next 12 months for the files you can see. Agencies see commission and referral fees. Progression companies see their client rates. Only an agency director with Business administration can set or remove the monthly target through chat. Review each change in TSP. This leaves invoices unchanged.',
    'Professional readers. Explain monthly predicted exchanges and the agency target. Restricted colleagues keep their own file scope and only directors can change targets.',
    ('7f459a59' || '36b331d8' || 'e7b82a03' || '3f729c5b' || '6bd809aa' || '0966adfe' || '41274b1f' || '33711263'),
    ('d1630cce' || '8dc5677c' || 'd7347b83' || 'f358e54d' || '9217190f' || '93126faf' || '0d359af4' || '1436be99'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

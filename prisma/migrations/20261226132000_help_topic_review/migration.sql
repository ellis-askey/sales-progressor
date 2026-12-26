-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w109','{}'::jsonb,'Checked the compact topic list and anonymous no-result counts. No search text is collected. Existing guidance remains applicable.','b516102d3d7dea63a157c3a64fce33afe5bafff7e13d5aab97baeb2e9578a6a3','fab94a3f3bf722c074c608346eccede4dd2837e3270d8fff2c7cc7aca6757924'),
('help.w110','{}'::jsonb,'Checked the compact topic list and anonymous no-result counts. No search text is collected. Existing guidance remains applicable.','c050250726d37a9a2ee942fbbd3814b2af35dae04fc329142d408853f9e8034d','746486955f347674accb53b4fed2916acf8db6b9862e210c604a0de496b236e3'),
('help.w111','{}'::jsonb,'Checked the compact topic list and anonymous no-result counts. No search text is collected. Existing guidance remains applicable.','e169e9d4ed36d3d767e8102aa2d809084c5ce2035472ef2ea84289afb67d08f4','b55ce590d23eaad3c5fa4f98a78368f793dde2e19ed683dbd51889831c9d6e7e')
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

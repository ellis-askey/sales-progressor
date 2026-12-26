-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w001','{}'::jsonb,'Private review for the matching registration or invitation screen. Excluded from general search.','9e3480f5251f9bf61d032a62a2522cfc62ad3786657dd18d5d72ab294ab714ef','14e1fd2af98dc794508f6a698476ccf7decee85f08e72b89d62e56f22424a45a'),
('help.w004','{}'::jsonb,'Private review for the matching registration or invitation screen. Excluded from general search.','461214da62c50bb84bffed2e05d0ae8ea24b129d83ece19a4faf99dc615a8ca7','bdd2c4eaa3adc94addd9f9850294c3869e8dae0c59cedc1d5dbc7fd2c34ed620'),
('help.w005','{}'::jsonb,'Private review for the matching registration or invitation screen. Excluded from general search.','506d5f86be1d48c2184e7c67a4eba4a4e5b312584fef865135c421edff43957d','4b96d0ffbabb652d247418e47420df6551f2cd262fbe8f941da74abba07f51e4'),
('help.w006','{}'::jsonb,'Private review for the matching registration or invitation screen. Excluded from general search.','47c9134ee114a0bc5e69f6b046d32753485c364c2aa9a236d8b52abc06fb8064','31640f2d08e858a974887048fddb224e5c85eac806799e957e8ca527f3128d9a'),
('help.w007','{}'::jsonb,'Private review for the matching registration or invitation screen. Excluded from general search.','9678be5e475002732c89339ee2a0f6577cf375277f5ad3eca04f76b643f2de4d','9eeb3ca6d26be25a4022e7f9ad0cfa53ace7d75f54fa858d6876c517725669fb'),
('help.w047','{}'::jsonb,'Private review for the matching registration or invitation screen. Excluded from general search.','f35ef1cb269028bfe48dbb75759cc6999dee833538c967101c1fb1359f32b0af','490669b4ef79dfb0ff773217fc6e5f7da76874d12054266d26bb220dc7ac14d7'),
('help.w109','{}'::jsonb,'Updated Help Centre navigation, related results and reader controls. Existing instructions still apply.','b4fba01f89752f40dfbae47f07b84603bb47e369cf52bf946f8895628fa42c66','b516102d3d7dea63a157c3a64fce33afe5bafff7e13d5aab97baeb2e9578a6a3'),
('help.w110','{}'::jsonb,'Updated Help Centre navigation, related results and reader controls. Existing instructions still apply.','12b1ae469fdfe26d874d4f5a77d97f3e7d1b1176d8847654a2f9fcb8249da7b8','c050250726d37a9a2ee942fbbd3814b2af35dae04fc329142d408853f9e8034d'),
('help.w111','{}'::jsonb,'Updated Help Centre navigation, related results and reader controls. Existing instructions still apply.','35db2cd96a054808cb150be71e5ac75ef8785aafb2db7e54d265865474460da6','e169e9d4ed36d3d767e8102aa2d809084c5ce2035472ef2ea84289afb67d08f4')
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w001','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','14e1fd2af98dc794508f6a698476ccf7decee85f08e72b89d62e56f22424a45a','ff7bd4697b73dac23c38effe76aeff0f320c06f61dd8b3a6a1fab896b173e9ef'),
('help.w004','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','bdd2c4eaa3adc94addd9f9850294c3869e8dae0c59cedc1d5dbc7fd2c34ed620','10ebf6b8905e32fe6362f8382aa7075d7daec2a23798da74ad1a53a30d157e9f'),
('help.w005','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','4b96d0ffbabb652d247418e47420df6551f2cd262fbe8f941da74abba07f51e4','4051029332aa1281a55dceced8da61d3f50911968f97410f554bf2ec82b18a64'),
('help.w006','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','31640f2d08e858a974887048fddb224e5c85eac806799e957e8ca527f3128d9a','ddd48e21c2ea587f4f9a8dd4fc577641a35375b9449bf3e0d6e0a0ab03b068fa'),
('help.w007','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','9eeb3ca6d26be25a4022e7f9ad0cfa53ace7d75f54fa858d6876c517725669fb','4896b24fc46208b6926b497684f5bda0635420e3bfc7f547d60b99c30cf1f1a5'),
('help.w047','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','490669b4ef79dfb0ff773217fc6e5f7da76874d12054266d26bb220dc7ac14d7','2389fcc60fa78a24ee2dd733013f4a7c70711794e19b2df767713b1891d208eb'),
('help.w108','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','c2cb9d6097539d9e6cc57776074fa59bf3c662ce6a535c89068ac37fbeaf096d','8323cfb559f8063d64f827f3fe1393ad31a978fae73356f0a63ae3cfed9cf3bc'),
('help.w111','{}'::jsonb,'Staging review only. Same guide text and audience checks for the in-app Help Centre and entry pages. No approval or publication.','eba3c3003c714054a2455aae66ad7fed96fa23999069bb66963cf1c2680d0244','20bf852b3ff99eee8f5a758522b469530659fc92f6d247b277d8899fbc8a5b61')
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

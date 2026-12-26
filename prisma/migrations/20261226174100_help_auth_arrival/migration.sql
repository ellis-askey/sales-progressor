-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w001','{"answer":"Use your invitation email. If you haven’t received one, ask your administrator to invite you.","start":"Choose Director to manage the agency and oversee your team, or Negotiator to work on your own sales.","finish":"Choose Set up a progression business on the first screen, even if you work alone.","retry":"If you’re unsure, check with support before creating an account."}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('ff7bd469' || '7b73dac2' || '3c38effe' || '76aeff0f' || '320c06f6' || '1dd8b3a6' || 'a1fab896' || 'b173e9ef'),('fb2260e6' || '1dd6b6af' || '655226ca' || 'f32dabdf' || '7cc41bbd' || '7d17aaf5' || '10983ebe' || 'b20389b4')),
('help.w002','{}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('ea35ba33' || '8e3b53f5' || 'c166bce5' || '0688f3f2' || 'acaf325e' || '6397a16f' || 'ca2cd2bc' || '4b947336'),('1e49c326' || 'ebfa78ae' || '546372a2' || '1d044538' || '6f535945' || 'ca8fda0d' || 'b974d3e9' || '3196998c')),
('help.w004','{}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('10ebf6b8' || '905e32fe' || '6362f838' || '2aa7075d' || '7daec2a2' || '3798da74' || 'ad1a53a3' || '0d157e9f'),('e59eed45' || '43252128' || '0407b997' || '849509dd' || '61d1a05c' || 'b5d973ec' || 'c21f51a6' || 'bc25093d')),
('help.w005','{}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('40510293' || '32aa1281' || 'a55dcece' || 'd8da61d3' || 'f5091196' || '8f97410f' || '554bf2ec' || '82b18a64'),('d9d8f371' || 'c34e8170' || '82cf9741' || 'e7ae0023' || 'c234d62b' || 'fec39635' || '3f376193' || 'ab3a52e7')),
('help.w006','{}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('ddd48e21' || 'c2ea587f' || '4f9a8dd4' || 'fc577641' || 'a35375b9' || '449bf3e0' || 'd6e0a0ab' || '03b068fa'),('839aec79' || '1016010a' || '733b0a05' || 'c1d8b398' || '40975958' || '5dc9bd3e' || '90c5d8d5' || '7aedd9ab')),
('help.w007','{}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('4896b24f' || 'c46208b6' || '926b4976' || '84f5bda0' || '635420e3' || 'bfc7f547' || 'd60b99c3' || '0cf1f1a5'),('17d0444e' || 'a9d44df8' || '29cb3038' || '9e37c479' || '93c1282c' || '5b15fe30' || '1a572620' || 'ec4c8ec9')),
('help.w047','{}'::jsonb,'Reviewed account guidance, sign-in confirmation and recovery. Account choices and invitation access are unchanged.',
 ('2389fcc6' || '0fa78a24' || 'ee2dd733' || '013f4a7c' || '70711794' || 'e19b2df7' || '67713b18' || '91d208eb'),('6a7950ff' || '93ade3b0' || 'b8bcf849' || 'f99d0de8' || 'c2ab524d' || '025563bd' || 'b238c1ad' || '6260d40f'))
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

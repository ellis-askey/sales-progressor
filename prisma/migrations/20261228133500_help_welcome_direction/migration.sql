-- Retain only untouched private drafts checked against the prior revision.
-- Never advance an edited, approved or released guide.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy, p.reason,
  r.source, p.new_hash
FROM "HelpRevision" r JOIN (VALUES
('help.w002','Only the main Sign in button has an entrance sweep. The sign-in and recovery steps are unchanged.',4,('da3e765e' || '1b767f05' || '2a58be49' || 'c307e9a0' || '20bc0e79' || '71e1cf0c' || '4818f830' || 'cd35d9cb'),('ec643bc9' || 'd77eb903' || '6b2227b8' || '068d6189' || 'be886269' || '4abe992c' || '611ebf76' || 'eed6c602')),
('help.w012','Checked the overdue handover and return to the Hub. Continue your welcome and the Hub actions are unchanged.',3,('2987984c' || '79d85bc5' || '4dbe1446' || '6a2911ba' || '4c5d635b' || '5d4568c2' || 'd4de4887' || 'a0d8ac6d'),('5e0725e5' || 'bf681626' || 'c1d60993' || '0d59b660' || '9c1fdf25' || 'bc1356d8' || '79fdaecd' || '82dd2406')),
('help.w017','Agency artwork is scoped to the sender. Client choice, access, draft and fee checks are unchanged.',5,('557c7030' || 'c10f5a97' || 'e98513a7' || 'efd45b1d' || '6a815b24' || 'b7939b6a' || '2c496434' || '5976ae4b'),('8471d1e8' || '210020c7' || 'b2adb543' || '893bc81d' || 'e4935517' || 'eef1e93a' || 'b41b659b' || '8e67d25b')),
('help.w019','Checked that the Welcome changes leave memorandum selection and independent receipt choices unchanged.',6,('4b2204e9' || '2cc4f4f9' || '2b7b0d85' || 'bf3791c9' || '77e5c034' || 'dda8bad8' || '709f87ed' || '550bc8d1'),('af2fcf2f' || '487226d4' || 'e29bdf2e' || '0656a7ae' || '393542e2' || '19f2da31' || 'aabe7459' || '688f8201')),
('help.w089','Checked the sender preview and theme change. The preview, test and confirmation controls remain the same.',4,('97688a44' || 'dac4d142' || '226fa148' || 'a100aa26' || '20a2bcc7' || 'e0681644' || 'cf1d1251' || 'e603653d'),('6dd7a85e' || '9a61c759' || '0a2fa06a' || '0b3d3832' || 'd3fdafe8' || 'ddf6a152' || '9f69d390' || 'b5052e88')),
('help.w100','The example uses a distinct progression sender. Business follow-up settings and who can change them are unchanged.',3,('655e9871' || '41cd558c' || '33616d6f' || '25f5428b' || 'cd00842f' || 'a691a876' || '534e5f33' || '527f1868'),('8f96ef0f' || '6fe60dcc' || '9cfdc4dc' || '6c53a9e1' || 'f77f524c' || 'f6efe726' || '3cb8025a' || '7585ac06')),
('help.w111','Replay welcome remains in Help and still replays just the introduction. The redundant in-film control is gone.',10,('9e7fce26' || '96f5468f' || '46ea0e9e' || '1822df26' || '38c8cd91' || 'cd8a2076' || '4433e18a' || '0aafe6be'),('c4a1ba79' || '30cba812' || '76dee090' || 'f5a21327' || '0edc1a99' || 'ce254e89' || 'da95898a' || '36b97612'))
) AS p(id,reason,old_version,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Recheck the eight unchanged drafts against the mobile welcome.
-- Preserve owner edits, decisions, previous revisions and releases.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w001',6,'Checked the provider fade and the sign-in confirmation. Access and recovery steps are unchanged.',
 ('0d37be52' || '932a76e5' || '9719d2ec' || '39f3cb99' || 'bdc92817' || 'd16cfadc' || '77bf5ebf' || '93cfa4a9'),('33387464' || '71177294' || 'e3d865c3' || '4e4c26b7' || '9841ddba' || 'c0635d5f' || '2a03af06' || '704828e4')),
('help.w002',3,'Checked the provider fade and the sign-in confirmation. Access and recovery steps are unchanged.',
 ('a09d8e34' || 'a6781f9f' || 'a7dbe735' || 'e27acc42' || 'd453d1ea' || '49f43b9d' || 'adb5d7e6' || '49b63023'),('da3e765e' || '1b767f05' || '2a58be49' || 'c307e9a0' || '20bc0e79' || '71e1cf0c' || '4818f830' || 'cd35d9cb')),
('help.w004',6,'Checked the provider fade and the sign-in confirmation. Access and recovery steps are unchanged.',
 ('28276587' || '5df42a2b' || '6bbaacf8' || '03dfba3b' || '544c5be0' || 'f393e48b' || '08acd81e' || 'bcc360ae'),('f9772645' || '24cc5f7a' || '1832b55d' || '5bdc353c' || '10384cca' || '2fb598f8' || '13dd0c74' || 'c4bddca7')),
('help.w012',2,'Checked the transition from registration to the Hub. Resume and Finish later still follow the same steps.',
 ('6c4c9e40' || 'e9a58dd9' || '49bd788a' || '32dfeb7d' || '6c672aa6' || '5c2f3a88' || '3263116a' || '01629526'),('2987984c' || '79d85bc5' || '4dbe1446' || '6a2911ba' || '4c5d635b' || '5d4568c2' || 'd4de4887' || 'a0d8ac6d')),
('help.w019',3,'Upload memorandum of sale opens the picker directly. The guide already covers choosing the file and reviewing its details.',
 ('6150ed23' || '0b87d811' || '6d6080c6' || '9cdf12a5' || 'aab80a48' || '65f0291e' || 'e4a66422' || '31f51a44'),('03ab7a9b' || 'a834838c' || '7073899a' || '162f084d' || '32f611d0' || 'b1900dc4' || 'd72932d3' || '7bd18756')),
('help.w089',3,'Checked the spacing and descriptions of the email choices. Examples and confirmation still work separately.',
 ('f7002ba6' || '0e6887f9' || '5dbda024' || '8e2711c6' || '59d2abb8' || 'cfa4c4f3' || '74d46b05' || '2b7d076f'),('97688a44' || 'dac4d142' || '226fa148' || 'a100aa26' || '20a2bcc7' || 'e0681644' || 'cf1d1251' || 'e603653d')),
('help.w100',2,'Checked the mobile email switches. The settings still apply to the same people and require confirmation.',
 ('8597140f' || '871cd55f' || 'aa254e7b' || '453d5b41' || '3193b056' || '53884bec' || '8dab3ba5' || '7b481e3c'),('655e9871' || '41cd558c' || '33616d6f' || '25f5428b' || 'cd00842f' || 'a691a876' || '534e5f33' || '527f1868')),
('help.w111',9,'Checked the welcome handover. Help replay remains separate from account setup.',
 ('e3052ead' || '90287c3e' || '5e4d4d97' || 'c99caa3a' || '20bce32a' || '084c3e35' || '45d81d02' || '7b6ecc49'),('9e7fce26' || '96f5468f' || '46ea0e9e' || '1822df26' || '38c8cd91' || 'cd8a2076' || '4433e18a' || '0aafe6be'))
) AS p(id,old_version,why,old_hash,new_hash)
  ON r.guide=p.id AND r.version=p.old_version AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

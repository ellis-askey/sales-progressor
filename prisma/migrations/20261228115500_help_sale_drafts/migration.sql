-- Prepare reviewed workflow changes in Command. Never replace an owner edit or publish.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.edits, p.why, r.source, p.new_hash
FROM "HelpRevision" r JOIN (VALUES
('help.w016',4,'Verified that reopening a saved client sale resolves the current agency. The reviewed steps for this workflow are unchanged.',('3bcbf0f3' || '610cb03e' || '2416a1f9' || '8e8c1d4c' || 'fe78cea9' || '6ccbfc54' || '717a979d' || '460dd802'),('253283c0' || '838bf69a' || '7f16a10e' || '375b22e3' || 'ebf19aba' || '1899f06d' || '4692f406' || '29cfbeda'),'{}'::jsonb),
('help.w017',4,'Verified that reopening a saved client sale resolves the current agency. The reviewed steps for this workflow are unchanged.',('9d3eaee3' || '38d15ee9' || '2786a877' || 'fd4e57a1' || 'fada9a73' || 'cba77eaa' || '3c8667bb' || '3d6a85b7'),('557c7030' || 'c10f5a97' || 'e98513a7' || 'efd45b1d' || '6a815b24' || 'b7939b6a' || '2c496434' || '5976ae4b'),'{}'::jsonb),
('help.w018',3,'Verified that reopening a saved client sale resolves the current agency. The reviewed steps for this workflow are unchanged.',('43c9b358' || '69fc8a88' || 'a46037b1' || 'e5000ac7' || 'd9289f10' || '4ae893b1' || 'dc28533f' || 'd93d544f'),('20e5baf9' || '123370f2' || 'd9608c98' || '4f05bb6a' || '7884347f' || '0176547c' || '98ec5cbb' || '715a31fc'),'{}'::jsonb),
('help.w019',5,'Verified that reopening a saved client sale resolves the current agency. The reviewed steps for this workflow are unchanged.',('98117f93' || '0d8ab9e4' || 'a9bf17e8' || 'ebcf7550' || 'f196629f' || '1f651a3a' || '178190cc' || 'ae403b31'),('4b2204e9' || '2cc4f4f9' || '2b7b0d85' || 'bf3791c9' || '77e5c034' || 'dda8bad8' || '709f87ed' || '550bc8d1'),'{}'::jsonb)
) AS p(id,old_version,why,old_hash,new_hash,edits)
ON r.guide=p.id AND r.version=p.old_version AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

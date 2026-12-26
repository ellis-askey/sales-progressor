-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w112','{"start":"In Completions, check the address and confirm the buyer has collected the keys. If the sale is in Completing today, tick Keys released to buyer.","finish":"If the sale is already in Completed, open its details and choose Mark keys released to buyer. Check the tick afterwards."}'::jsonb,'The daily list and completed sale details both have a separate key collection control. Checked marking and undoing collection.','43046e3263e11f945f771581511091a45d584f46086a890339778dcfc90964d9','0406a9171d04030f1ad5aea2eeac3acda132351c036938858ce700359858e5ae')
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.version=1 AND r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

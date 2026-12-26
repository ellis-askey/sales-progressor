-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w109','{}'::jsonb,'Checked the older navigation. Help now stays available when the floating checklist is absent. The instructions for reporting an issue and managing cookies still apply.','e571a730f183a916b9cdd2590047096dfa20dc6e8af73ab74716ca4d3b07fc24','7b2ce44f84a55d5e8ce9048f9d2e7a843aad2eb6e08f09c90f6026f6a82d8aca'),
('help.w111','{}'::jsonb,'Checked the older navigation. Help now stays available when the floating checklist is absent. The instructions for reporting an issue and managing cookies still apply.','677b3c10b495694b973f6883517bf81086801406b33e361b52958c39f12e470e','eba3c3003c714054a2455aae66ad7fed96fa23999069bb66963cf1c2680d0244')
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private signed-in review drafts. Preserve every manual edit and decision.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || p.patch, p.why, r.source, p.new_hash
FROM "HelpRevision" r
JOIN (VALUES
('help.w108','{}'::jsonb,'Checked support and feedback instructions. Reporting now separates saved conversations from clicks. The steps for contacting support, reporting an issue and reviewing cookies are unchanged.','76273ef5a8105f9e106457e9794d407aed3af73e696085d006b6c234fb599bd2','c2cb9d6097539d9e6cc57776074fa59bf3c662ce6a535c89068ac37fbeaf096d'),
('help.w109','{}'::jsonb,'Checked support and feedback instructions. Reporting now separates saved conversations from clicks. The steps for contacting support, reporting an issue and reviewing cookies are unchanged.','fab94a3f3bf722c074c608346eccede4dd2837e3270d8fff2c7cc7aca6757924','e571a730f183a916b9cdd2590047096dfa20dc6e8af73ab74716ca4d3b07fc24'),
('help.w110','{}'::jsonb,'Checked support and feedback instructions. Reporting now separates saved conversations from clicks. The steps for contacting support, reporting an issue and reviewing cookies are unchanged.','746486955f347674accb53b4fed2916acf8db6b9862e210c604a0de496b236e3','9232d109548d154ec8e28b1b5090082962e206ee570e7ffdec336a618daa716b'),
('help.w111','{}'::jsonb,'Checked support and feedback instructions. Reporting now separates saved conversations from clicks. The steps for contacting support, reporting an issue and reviewing cookies are unchanged.','b55ce590d23eaad3c5fa4f98a78368f793dde2e19ed683dbd51889831c9d6e7e','677b3c10b495694b973f6883517bf81086801406b33e361b52958c39f12e470e')
) AS p(id,patch,why,old_hash,new_hash) ON r.guide=p.id AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
ON CONFLICT ("guide","version") DO NOTHING;

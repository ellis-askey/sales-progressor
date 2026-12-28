-- Keep both invitations available for private staging review. Reuse the exact
-- wording only if the original draft is still current and untouched by an editor.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy,
  'The invitation and password screens now share mobile spacing and scrolling. The steps, sign-in methods and permissions are unchanged.',
  r.source, p.new_hash
FROM "HelpRevision" r JOIN (VALUES
('help.w005',5,('d9d8f371' || 'c34e8170' || '82cf9741' || 'e7ae0023' || 'c234d62b' || 'fec39635' || '3f376193' || 'ab3a52e7'),('2eaa6453' || 'f26920eb' || 'ab4607c8' || '2b796f6f' || 'd6798e32' || '9bff1346' || '0b9bab0d' || '3330fdf3')),
('help.w006',5,('839aec79' || '1016010a' || '733b0a05' || 'c1d8b398' || '40975958' || '5dc9bd3e' || '90c5d8d5' || '7aedd9ab'),('34190427' || '74753d2e' || '85d99c81' || '95579ff2' || '8b8a2c7b' || 'a190a63f' || 'c48ecca4' || 'eae70846'))
) AS p(id,old_version,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.source='d94e4ab8'
AND NOT EXISTS (SELECT 1 FROM "HelpRevision" later WHERE later.guide=r.guide AND later.version>r.version)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

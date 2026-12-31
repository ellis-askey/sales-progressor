-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-directory-choices', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w025', 5, 'bcb841e2a505', 'retry',
    'If this is a replacement buyer, check whether to relist the property before changing any details. After a replacement, choose the current buyer again and check the recipient before sending anything.',
    'If this is a replacement buyer, check whether to relist the property before changing any details. After a replacement, choose the current buyer again and check the recipient before sending anything. For a new solicitor or broker, check the firm and the person before you approve. If the contact has moved, choose them again at their current firm.',
    'January pilot. File editors must check that a new contact still belongs to the named firm. Existing records stay as saved.',
    ('7568fbc8' || 'cd8da700' || '9fcbc902' || '228fbf04' || '84a5b6b4' || '5023722b' || 'd2ba534b' || 'd8a9e9e7'),
    ('a78ef3ec' || 'c483d80b' || '578f0855' || '89300324' || '0e8d6449' || '7feeb525' || 'fe69b8d7' || '99efdaf6')),
  ('help.w074', 1, 'd94e4ab8', 'finish',
    'Open the matching entry to check who to contact. Check the actual appointment on the sale separately.',
    'Open the matching entry and check the appointment on the sale separately. Demo firms and contacts are hidden from new selections on real sales. If you use a connected assistant, review the firm and the person by name in TSP.',
    'January pilot. Agency and progression staff choosing a new contact need a current match before saving.',
    ('482dca53' || 'd9051f7a' || 'c3d64fb5' || 'b3145069' || 'bfa9d56c' || '977b3dec' || '24d0a12d' || 'bb705441'),
    ('bd68b70c' || 'b3afb260' || '9bc725a5' || '41a7159c' || '6e349b4a' || 'b57cfaca' || '0c403673' || 'c0b0306f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

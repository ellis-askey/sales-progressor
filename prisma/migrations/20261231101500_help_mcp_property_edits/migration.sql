-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-property-edits', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w024', 4, 'd94e4ab8', 'finish',
    'Read any impact shown before saving. Review the purchase type, tenure and management pack requirements afterwards.',
    'Read the impact before saving and check the required steps afterwards. When using a connected assistant, check the whole address, including the flat, town and postcode. Approve an address correction separately in TSP.',
    'File editors. A full replacement address is reviewed separately from changes to tenure or purchase method.',
    ('8a942a49' || 'ec14bacb' || '3d25c10e' || 'a111ec60' || 'b31dfe5b' || 'c76094d0' || '6ddc21ac' || '6906dfa8'),
    ('5ae53631' || 'fcb4363a' || 'a9097d48' || 'd862ad48' || '7c4740ea' || 'c02465d3' || '61e87de4' || '1b3fb509')),
  ('help.w026', 4, 'd94e4ab8', 'finish',
    'Record a solicitor or broker referral against the relevant partner. Check any amount already recorded and the VAT treatment shown.',
    'Record each referral against the right partner. Check existing amounts and VAT. On an accessible file, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Check the amount and VAT in TSP before approving. Removing a fee also needs approval. This does not change invoices or referrals.',
    'Agency professionals. Keep the selling fee separate from the director-only referral process. Progression businesses cannot use this change.',
    ('ee62d0d2' || '1fe725a7' || 'dcddf10d' || 'c03b024d' || 'f65b46a0' || 'a1de0445' || 'efa4bc98' || 'c4a2a7ae'),
    ('75fd5046' || '1eed8003' || 'bcf5125f' || '79d26832' || 'd6f07d4d' || '227952bf' || '50f002dc' || '2b36740c'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

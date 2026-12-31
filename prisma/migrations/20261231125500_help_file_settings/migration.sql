-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-client-settings', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w071', 1, 'd94e4ab8', 'finish',
    'Adjust the relevant setting and review the pending messages in Auto emails. Check any existing queue separately.',
    'In Client settings, use Step confirmation emails for the sale or one person. The sale switch must be on to change a person. The agency can still block updates. Chasing is separate. In an assistant, check the property and who the change affects before approving in TSP. Check queued messages separately.',
    'Eligible agency staff on self-managed files and authorised progressors. The file, person and agency have separate controls. A saved setting alone cannot confirm delivery.',
    ('cd0b579b' || '47aeaedd' || '6cdd3884' || 'e94ef4a0' || '803e4e5f' || '44a7510e' || '6e3dd9e5' || '837ed9c3'),
    ('b2fc446b' || '9fef8b86' || '7d1ddf8a' || 'a76fbfa9' || '832fbe57' || '0d9c8a4f' || '7fdc40f7' || '356d8623')),
  ('help.w090', 2, 'jan04-opt-ins', 'finish',
    'With Business administration access a connected assistant can propose one agency portal default. Check how it affects clients and approve in TSP. Check file overrides and use the portal preview before inviting anyone.',
    'With Business administration access a connected assistant can propose one agency portal default. On a self-managed sale, Client settings lets you show or hide key dates for the buyer or seller, or follow the default. Check the side and approve each change in TSP. Preview the portal before inviting anyone.',
    'Agency directors. Show the difference between a general setting and changing just one side of one self-managed sale. Dates themselves are unchanged.',
    ('1ad25fdf' || 'c97a8801' || 'f4384409' || '17b02036' || '33d6ef67' || '23f670a0' || '11432739' || '76f2dc36'),
    ('cb135c08' || '391b0948' || 'd7240151' || 'eb6d65b8' || 'dbbdaf0f' || '00b23353' || '84381639' || 'f809c3b3'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

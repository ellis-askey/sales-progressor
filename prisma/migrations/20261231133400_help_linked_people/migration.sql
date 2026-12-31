-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-linked-people', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w025', 6, 'jan04-directory-choices', 'start',
    'Open the file, check the current buyer or seller and select the person to edit. For joint clients, check each name, number and email separately.',
    'Open the file and choose the current buyer or seller. Check joint clients separately. When matching a buyer to a seller on a linked file, check both addresses, names and email addresses in TSP. The person may be able to see and confirm steps on both properties. Leave the records separate if you are unsure.',
    'File editors with access to both sales. Explain how to check the two records and the portal effect of a permanent match.',
    ('a78ef3ec' || 'c483d80b' || '578f0855' || '89300324' || '0e8d6449' || '7feeb525' || 'fe69b8d7' || '99efdaf6'),
    ('f86dc5b1' || '9bb38db8' || '1479b197' || '03db4cf5' || '1b2c981c' || '91094ee5' || '86294474' || '9bc6e7bb')),
  ('help.w045', 2, 'jan04-chain-setup', 'start',
    'Open the chain on the file. Check the adjacent addresses, then add the missing link or move a misplaced one.',
    'Open the chain on the file and check the adjacent addresses before adding or moving a link. If both files are managed by your team, check any unmatched buyer and seller. With a connected assistant, review and approve each pair separately in TSP only when you know they are the same person. This can give them portal access on both files.',
    'Chain editors with current access to both sales. Distinguish the separate person match from linking the properties.',
    ('e63ed68e' || '14c9ad7f' || '89f4c768' || '563c4d97' || 'cb86934d' || '58fcd86d' || 'c17ce5e8' || '6678cbc4'),
    ('7ca3a5f6' || 'be66b824' || '07623c97' || '39a1acfc' || 'c4740f13' || '7fd4bdf8' || '97365548' || '51de24f4'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

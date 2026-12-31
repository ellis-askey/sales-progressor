-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-chain-setup', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w045', 1, 'd94e4ab8', 'finish',
    'Review the order after saving. If there is genuinely no chain, use the no-chain option where offered.',
    'Check both chains and the order of the links before approving a join. If either changes, review again. For an unlinked sale, confirm No chain only if neither side depends on another move. If you use a connected assistant, check the address and approve in TSP. Reopening setup needs a separate approval. Check the sale returns to Needs chain setup.',
    'Eligible chain editors. The assistant uses the current file and client answers. A related sale or onward purchase blocks confirmation.',
    ('072bde8b' || '3e862c91' || 'e0b0b79e' || 'd7553ad0' || '1d4b326f' || '6b18bf87' || '4e4f0d3b' || '0d128d3d'),
    ('e63ed68e' || '14c9ad7f' || '89f4c768' || '563c4d97' || 'cb86934d' || '58fcd86d' || 'c17ce5e8' || '6678cbc4')),
  ('help.w046', 2, 'd94e4ab8', 'start',
    'Select the neighbouring property. Check the agency and recipient address and review the information to be shared.',
    'Select the neighbouring property in this sale’s chain. Check the agency, recipient address and information to be shared. If your assistant asks you to choose the link again, open the current chain and check both addresses before requesting another preview.',
    'Eligible collaborators. A link from another sale’s chain cannot be used for an invitation or share review. Existing recipient checks still apply.',
    ('e6b5fc63' || 'df22133e' || '344a37e6' || '59f982ad' || '8691201a' || 'cebcfec0' || '0d734c42' || '9564c784'),
    ('a1138a70' || '065810bc' || 'd013144a' || '630fc471' || '334e2718' || 'b5a95189' || 'cf66029b' || '5f4d9ba9')),
  ('help.w048', 1, 'd94e4ab8', 'start',
    'Open the relevant link. Check the last contact and send the update request or record a chase you’ve already made.',
    'Open the link in the current sale’s chain. Check the last contact. Send a request or record a chase you’ve already made. Recording a chase in chat updates the date without sending an email. Use a separate note for the reply.',
    'Chain editors. The assistant checks the link belongs to the sale’s chain. A note and a recorded chase have separate effects.',
    ('77699e6f' || 'd260f24e' || 'd24eb911' || '5619a367' || '7812744f' || 'ddae0d74' || 'a6efd572' || 'a51b68e1'),
    ('e4ca1e58' || '020aee0f' || '5db00c97' || '1b6bd369' || '7144971e' || 'da961fc7' || '5f93ece2' || 'f4f5aa97'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-checks', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w010', 2, 'jan04-file-access', 'finish',
    'A connected assistant can only find live files you can open. If the file will not open, ask your director to check your assignment and whether your access covers that firm.',
    'A connected assistant can only find live files you can open. If the file will not open, ask your director to check your assignment and whether your access covers that firm. Once your access ends, a pending approval link cannot reopen the file.',
    'January MCP. Negotiators and directors. Check current assignment and signed-in grant at display and approval.',
    ('a7f1746d' || '4446b44a' || '889ed0c5' || 'b2148a6c' || '9b8ebd03' || '2802d08f' || '063494a2' || '4ffadc47'),
    ('56cd96f2' || 'b0758148' || 'e662f5be' || '9cacc04f' || 'e1a83193' || 'f8c7331f' || '63b17e9f' || 'f9229e1e')),
  ('help.w016', 9, 'bcb841e2a505', 'retry',
    'If the address matches an existing sale, open it and check the buyer first. Review every buyer, seller, phone number, fee and invitation before approving. If the details change, check the new review. If the file was saved but an invitation failed, check the file or chain and resend only the missing invitation.',
    'If the address matches an existing sale, open it and check the buyer first. Review every buyer, seller, phone number, fee and invitation before approving. If the details change, check the new review. If the file was saved but an invitation failed, check the file or chain and resend only the missing invitation. If you cannot find a file, ask a director to check your access before starting another sale.',
    'January MCP. Agency professionals. Search follows the file access ceiling. Review existing files before proceeding.',
    ('c2f006a5' || 'a695eefa' || 'bc55f06e' || '6f00decd' || '5d2cc97d' || '8bc5b305' || 'b9eb53ea' || '297d2c5f'),
    ('e60e30ea' || '94e26d23' || 'd149bc1b' || '2d6e2e0b' || 'deef1247' || '96127e74' || 'ddf5abfe' || '34ef702d')),
  ('help.w017', 9, 'bcb841e2a505', 'retry',
    'If an agency is missing, ask the owner to check its connection. If setup or payment is incomplete, save the draft and ask the owner to check fees and billing. Check all buyers, sellers, phone numbers and charges before approving. If a file was created, check it before trying again.',
    'If an agency is missing, ask the owner to check its connection. If setup or payment is incomplete, save the draft and ask the owner to check fees and billing. Check all buyers, sellers, phone numbers and charges before approving. If a file was created, check it before trying again. The agency must be an active client with a rate card before your assistant can prepare the sale.',
    'January MCP. Progression business owners. Confirm client status and rate card before showing the agency name in the review.',
    ('7110802b' || '8a752c6c' || '8c692b95' || '3e1924b9' || '760f76b2' || '3dded678' || '648defb0' || 'a96168e1'),
    ('69b45576' || 'f3c7b581' || '5e7b2328' || '3ceefec9' || '1522fd99' || '6b09529e' || 'd7b1198b' || '0dff0e2c')),
  ('help.w065', 2, 'bcb841e2a505', 'finish',
    'For a property task, check the to-dos on that sale and who is responsible now. Agencies can see a shared sale without seeing a progressor’s private tasks.',
    'For a property task, check the to-dos on that sale and who is responsible now. Agencies can see a shared sale without seeing a progressor’s private tasks. When you lose access to a file, the assistant also stops showing its linked alerts.',
    'January MCP. Eligible professionals. Check notification totals and removal of file-linked alerts on unassignment.',
    ('7d10d632' || '24eb5caf' || '241cf436' || 'ad6c4e13' || 'b484b298' || 'c914b32e' || 'f927c9c9' || 'b4d90edc'),
    ('c9b64086' || '720abfd7' || '04634f02' || 'bcca0ac8' || '49ebe158' || '6e527b06' || '21e8cded' || '05418c97'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-sale-privacy', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w016', 10, 'jan04-file-checks', 'retry',
    'If the address matches an existing sale, open it and check the buyer first. Review every buyer, seller, phone number, fee and invitation before approving. If the details change, check the new review. If the file was saved but an invitation failed, check the file or chain and resend only the missing invitation. If you cannot find a file, ask a director to check your access before starting another sale.',
    'If the address matches an existing sale, open it and check the buyer first. Review every buyer, seller, phone number, fee and invitation before approving. If the details change, check the new review. If the file was saved but an invitation failed, check the file or chain and resend only the missing invitation. If you cannot find a file, ask a director to check your access before starting another sale. Your assistant can only show a matching file you can open. If another sale appears after your review, check the address again before approving.',
    'January MCP, agency professionals. Review duplicate handling in canonical-sale and mcp-sale with a restricted colleague and a second matching address.',
    ('e60e30ea' || '94e26d23' || 'd149bc1b' || '2d6e2e0b' || 'deef1247' || '96127e74' || 'ddf5abfe' || '34ef702d'),
    ('b4c5f0c8' || 'fd651d69' || '8b049543' || 'c1566f46' || '55ba810f' || 'f274ee11' || '005967d0' || 'da08940c')),
  ('help.w017', 10, 'jan04-file-checks', 'retry',
    'If an agency is missing, ask the owner to check its connection. If setup or payment is incomplete, save the draft and ask the owner to check fees and billing. Check all buyers, sellers, phone numbers and charges before approving. If a file was created, check it before trying again. The agency must be an active client with a rate card before your assistant can prepare the sale.',
    'If an agency is missing, ask the owner to check its connection. If setup or payment is incomplete, save the draft and ask the owner to check fees and billing. Check all buyers, sellers, phone numbers and charges before approving. If a file was created, check it before trying again. The agency must be an active client with a rate card before your assistant can prepare the sale. Your assistant only shows matching sales you can open. If TSP asks you to check the details, speak to the agency before opening another file.',
    'January MCP, progression owners. Review duplicate handling in canonical-sale and mcp-sale with a restricted colleague and a second matching address.',
    ('69b45576' || 'f3c7b581' || '5e7b2328' || '3ceefec9' || '1522fd99' || '6b09529e' || 'd7b1198b' || '0dff0e2c'),
    ('9b53a5c2' || 'c3592451' || '88b88a1a' || '2ac450a6' || '7a7bb6e2' || '647dab80' || '55d0c81b' || '69f87897'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

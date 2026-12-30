-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-replacement', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w029', 6, 'bcb841e2a505', 'finish',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages.',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages. For a single replacement through an assistant, resolve outstanding buyer emails first. Check the old and new buyers, price, payment method, professionals and related sale. Approve this change in Sales Progressor. A later change needs a new approval. Use the app for joint buyers, transfers and documents.',
    'January MCP. Eligible professional editors. Check on hold and withdrawn files, pending mail, buyer separation, replay and reversal on failure.',
    ('377f82e3' || 'a4aa19a8' || '4d327da1' || '31980a6c' || '54e49e89' || '2ee4cb14' || '6915b27b' || '013c4f44'),
    ('3115b5d7' || 'e3f94b34' || 'a10e38c7' || '1ad6eca8' || 'add33467' || '97d57c7f' || 'ff7e2b83' || '79a88745')),
  ('help.w114', 7, 'jan04-file-access', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once. Use the connection that requested the change. If you lose file access, an earlier link cannot give you access again.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each buyer replacement separately. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once. Use the connection that requested the change. If you lose file access, an earlier link cannot give you access again.',
    'January MCP. Enabled professionals. Review each buyer change separately in the originating connection.',
    ('90d5d232' || 'cd77c844' || 'bd190b85' || 'afa5d379' || '459a7bdd' || '390d9757' || '42202b4b' || 'f10b04ce'),
    ('7fa62de4' || '8e6cfdbe' || 'a99c5241' || '2aeab9de' || '4b6a0be8' || 'be7c37d6' || 'c2ab1b8c' || '2c8b8019'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-guidance', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w015', 2, 'd94e4ab8', 'finish',
    'For changes to a particular sale, open Updates instead.',
    'You can also ask a connected assistant for recent product updates available to your account. For changes to a particular sale, open Updates instead.',
    'January MCP. Professional accounts with visible updates. Match the published audience and keep screenshots in the app.',
    ('df15d829' || 'e0a2a21e' || '2749cea3' || '8ee5acbb' || 'ef66516a' || '1809ee4a' || '41f86ba1' || 'f3b91fc3'),
    ('0713aae4' || '98316761' || '80fe58cb' || 'b4948c7e' || '99b93661' || '79f574c0' || 'fd939ffc' || 'adca496c')),
  ('help.w029', 7, 'jan04-replacement', 'finish',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages. For a single replacement through an assistant, resolve outstanding buyer emails first. Check the old and new buyers, price, payment method, professionals and related sale. Approve this change in Sales Progressor. A later change needs a new approval. Use the app for joint buyers, transfers and documents.',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages. For a single replacement through an assistant, resolve outstanding buyer emails first. Check the old and new buyers, price, payment method, professionals and related sale. Approve this change in Sales Progressor. A later change needs a new approval. Use the app for joint buyers, transfers and documents. Ask for the previous buyer history separately when you need to check an archived round.',
    'January MCP. File editors. Confirm the previous buyer is separate from current contacts. Check business-only notes and file access.',
    ('3115b5d7' || 'e3f94b34' || 'a10e38c7' || '1ad6eca8' || 'add33467' || '97d57c7f' || 'ff7e2b83' || '79a88745'),
    ('f8a8bca2' || 'c7b2bae1' || '54f5f85e' || '80972668' || '94af3329' || '778122ec' || '3e73134a' || 'db9713a2')),
  ('help.w111', 12, 'd94e4ab8', 'answer',
    'Open Help & feedback on the page where you need assistance. Guides depend on your account and available tools. Replay welcome shows the introduction again without changing any settings.',
    'Open Help & feedback on the page where you need assistance. Guides depend on your account and available tools. Replay welcome shows the introduction again without changing any settings. A connected assistant can also search published guides available to you. Use Help & feedback to contact support.',
    'January MCP. Professional Help readers. Check publication, release evidence, role and file visibility.',
    ('de8e8b37' || 'cd657037' || 'cf06a307' || 'ae54044b' || '853389d2' || '8776eb91' || '51524810' || 'b0dac7de'),
    ('906ccbc4' || 'dc392556' || 'd0003e8e' || 'cd07c6eb' || 'e6b07910' || 'addfa182' || '6c67fb39' || '891ce533')),
  ('help.w114', 8, 'jan04-replacement', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each buyer replacement separately. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once. Use the connection that requested the change. If you lose file access, an earlier link cannot give you access again.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add activity notes and change tasks directly. Approve each buyer replacement separately. Approve sticky note, email, document sharing, introduction, key collection and Client Care actions separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once. Use the connection that requested the change. If you lose file access, an earlier link cannot give you access again. You can ask for previous buyer rounds, published Help and product updates available to you.',
    'January MCP. Enabled professionals. Describe historical and published reads separately from file contents.',
    ('7fa62de4' || '8e6cfdbe' || 'a99c5241' || '2aeab9de' || '4b6a0be8' || 'be7c37d6' || 'c2ab1b8c' || '2c8b8019'),
    ('be677c7c' || 'db795536' || '728fb6eb' || '2fe3ab5b' || '86e77682' || '050e15eb' || 'ac698cb1' || 'c8229846'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

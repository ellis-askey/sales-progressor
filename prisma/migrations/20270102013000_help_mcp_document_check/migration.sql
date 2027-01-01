-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-document-check', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w033', 3, 'jan04-document-approval', 'finish',
    'Check who can see the file and upload it. Check it appears in Documents. If you use a connected assistant, you can separately approve sharing one supported file up to 3 MB. Open larger files in Sales Progressor.',
    'Check who can see the document. A connected assistant can check the category, type and size for a specific sale. Open Documents in TSP and choose Add document. Select the category, document type and file. Upload a PDF, image or Word document up to 25 MB. Check the list again. Matching details alone cannot confirm the contents. To share a supported file up to 3 MB with the assistant, approve that document separately in TSP. Open larger files in TSP.',
    'W033 finish. Match the file tab and explain the two size limits. Uploading a document and approving access to its contents are separate.',
    ('06174e0c' || '49a8659b' || 'b89cf4a4' || '67f82d85' || '96329fd0' || 'ac3c0363' || 'c3d5499f' || 'dc5154e3'),
    ('15e8a8dd' || '55cc645c' || '33a80ada' || '0bf7666d' || '1e8046ef' || '96cafbca' || '4bfb92f7' || '55d2ff13'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

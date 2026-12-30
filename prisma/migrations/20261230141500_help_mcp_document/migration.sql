-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-document-approval', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w033', 2, 'd94e4ab8', 'finish',
    'Check the intended audience and upload. Confirm that the new document appears in the list.',
    'Check who can see the file and upload it. Check it appears in Documents. If you use a connected assistant, you can separately approve sharing one supported file up to 3 MB. Open larger files in Sales Progressor.',
    'January MCP document review. Professionals with file access. Keep the 25 MB upload and 3 MB assistant limits distinct. Check agent and portal uploads and unavailable files.',
    ('b7c4beb6' || '4475430c' || 'd68f7070' || 'bd20cd6d' || 'a4ac603c' || '03fb6231' || '888ca3e6' || '077684f0'),
    ('06174e0c' || '49a8659b' || 'b89cf4a4' || '67f82d85' || '96329fd0' || 'ac3c0363' || 'c3d5499f' || 'dc5154e3')),
  ('help.w114', 1, 'bcb841e2a505', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Review significant actions such as sending an email separately in Sales Progressor.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve sending email or sharing a document separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'January MCP document review. Enabled professional accounts. Check independent approval, refused read-only requests, a changed buyer and permission loss in both assistants.',
    ('b305b158' || '0b958ea8' || 'ce93cc81' || '0d74c707' || '873c7b85' || '303386c2' || '426eab08' || 'b7cbdf35'),
    ('f34353c6' || 'c5b8eb2f' || '3f80a206' || '6469e9cf' || '75983ef8' || '6aa15350' || 'a5243bbb' || '6ca75f24'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

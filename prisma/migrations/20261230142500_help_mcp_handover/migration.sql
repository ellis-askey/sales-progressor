-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-file-handover', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w030', 2, 'bcb841e2a505', 'retry',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the current client before entering notes again. If the call still appears outstanding, check which side you recorded and whether you marked it complete.',
    'If you see Unsaved, keep a copy of your edit. Reopen the introduction and check the client. With a connected assistant, check the side and approve each change separately. Saving notes or move details leaves the call open. Record completion only after the call. If the file changed, read it again first.',
    'January MCP handover. Professionals with file access. Check side, replacement buyer, note conflicts, call completion, activity and move details.',
    ('72367bcf' || 'e31e7b03' || '313d1bf4' || '102703eb' || '54662497' || '5731b532' || '17b2d3db' || '20f93911'),
    ('36636c38' || 'f39e5adb' || 'a659e91c' || 'ab7fb366' || '01dbffad' || 'd4b7e252' || '18d7925c' || '8d37780e')),
  ('help.w112', 3, 'd94e4ab8', 'retry',
    'If the sale is no longer due today, check Completed. If it has not completed, check the exchange and planned date before recording collection.',
    'If the sale is no longer due today, check Completed. Otherwise check the exchange and planned date. With a connected assistant, check the property and buyer before approving collection or a correction. If the record changed, ask for a fresh check.',
    'January MCP handover. Professionals with file access. Check UK date, current exchange, correction and unchanged completion status.',
    ('8e7558bf' || '54a73ed8' || 'c7675978' || '76a8534d' || '5b17a511' || '67e6c734' || 'aa9f21d4' || '530fcc32'),
    ('111d004f' || '06fa789e' || 'c629a3d8' || 'd8100f88' || '572a1168' || 'a1e5ad5c' || 'ffaf231c' || '1977eb7f')),
  ('help.w114', 2, 'jan04-document-approval', 'finish',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve sending email or sharing a document separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'Choose Allow access to continue. With permission to make changes, the assistant can add notes and change tasks directly. Approve sending email, sharing documents, updating introductions and recording key collection separately in Sales Progressor. Check the connection, property and document before sharing. The provider may keep a copy. Each approval works once.',
    'January MCP handover. Enabled professionals. Each introduction or key change needs its own approval. Keep the document warning.',
    ('f34353c6' || 'c5b8eb2f' || '3f80a206' || '6469e9cf' || '75983ef8' || '6aa15350' || 'a5243bbb' || '6ca75f24'),
    ('291502ba' || '1ccdd518' || '7b3fa30c' || '7b0a6616' || '4683e147' || 'b76134fc' || '69842369' || '1a8caa6f'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

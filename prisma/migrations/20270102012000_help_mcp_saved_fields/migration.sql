-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-saved-fields', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w018', 9, 'jan04-replacement-draft', 'answer',
    'You can save an unfinished sale privately with its chain and attached documents. Saving a draft doesn’t contact anyone. With Personal settings and drafts access, a connected assistant can list your own New sale drafts and prepare property and contact changes. Approve each change separately in TSP. To replace a buyer, check the matching draft carefully. Approval uses up that draft. Only the listed buyers, attachments and memorandum receipts transfer. Finish other new sales in TSP. Ask separately for your ten most recent earlier agency drafts. If you saved a new copy, use that copy. Check the address and people. Linked activity or documents can prevent permanent removal. To check past prices and energy certificates, approve the building and postcode separately. Verify the match, especially for flats. Looking up records leaves the draft unchanged.',
    'Save an unfinished sale privately with its chain and papers. Saving sends no messages. With Personal settings and drafts access, a connected assistant can list your New sale drafts and show missing details and checks left on saved fields. Compare them with your paperwork. Approve each change separately in TSP. Discard only a draft without attachments in chat. For replacement, check the matching draft, buyers, attachments and memorandum receipts. Only the listed details transfer. Approval uses up that draft. Finish other sales in TSP. Ask separately for your ten most recent earlier agency drafts. Use the new copy if you saved one. Linked activity or documents can prevent removal. To check past prices and energy certificates, approve the building and postcode separately. Verify the match, especially for flats. Looking up records leaves the draft unchanged.',
    'W018 answer. Show unfinished checks on a saved draft and preserve the separate earlier draft view.',
    ('b086167a' || 'e923daad' || '3322c2b0' || 'd1ed381e' || '526070e7' || 'f8fe3053' || '73608070' || '87310c86'),
    ('7ac80283' || '77002361' || 'a671e9cf' || '30d3cfd5' || '188af9d6' || 'cc8a0a50' || '7a93593e' || 'd8eab9e7')),
  ('help.w019', 12, 'jan04-replacement-draft', 'answer',
    'Upload the memorandum in TSP and check the property and contacts. With Personal settings and drafts access and permission to make changes, you can share the memorandum from your own unfinished New sale draft. Choose a PDF or photo up to 3 MB. Check the connection and approve sharing each document separately in TSP. When replacing a buyer, you can move the listed attachments from a matching draft onto the property file without sharing their contents with the assistant. Check the document names, the sides that received the memorandum and any joint buyers. Approving the replacement uses up the draft. Review any suggested corrections separately and finish other new sales in TSP.',
    'Upload the memorandum in TSP and check the property and contacts. With Personal settings and drafts access and permission to make changes, ask a connected assistant which saved details need checking on your own New sale draft. Compare one value with the original. Review the value and any changes to invitations or tenure in TSP before approving. Checking a field leaves the document private. To share the document itself, choose a PDF or photo up to 3 MB. Check the connection and approve each document separately in TSP. When replacing a buyer, you can move listed attachments from a matching draft onto the property file without sharing their contents with the assistant. Check the names, which sides received the memorandum and any joint buyers. Approval uses up the draft. Finish other new sales in TSP.',
    'W019 answer. Confirm a single saved value after checking the original. File sharing remains a separate decision.',
    ('fb46ebe9' || '148db78c' || '14e5336a' || 'ded9e6ee' || '8dba1d7c' || 'e426a7ce' || 'bd12b582' || '26fce273'),
    ('55670e52' || '57496012' || '410db613' || 'b69694f3' || 'c5858c4b' || 'ac09f910' || '2cc937bd' || 'a1d45005'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

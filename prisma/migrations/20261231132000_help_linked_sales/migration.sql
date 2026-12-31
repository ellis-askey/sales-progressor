-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-linked-sales', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w022', 1, 'd94e4ab8', 'finish',
    'Open Activity for individual milestones. Use the other file tabs for documents, reminders and tasks where available.',
    'Open Activity for individual milestones. For a linked property, check whose purchase or sale you are tracking. With a connected assistant, review the property and side in TSP. Changing tenure affects both sides of that property. A change of details can remove steps that no longer apply. Check the address used for matching email.',
    'File readers. Separate current sale milestones from the four reported sides of linked properties. Confirm one change at a time and respect existing claims.',
    ('65d4e4b5' || '57b23fa3' || '127aae1c' || '17e2da2a' || '8b11c0a8' || 'bbf87259' || '916a2837' || '4c08a485'),
    ('f6aa3a40' || 'e5042dc8' || '5138dfee' || 'a8569bb7' || '0ee17777' || 'f7663c9d' || '0ff04017' || 'e9aef4a9')),
  ('help.w048', 2, 'jan04-chain-setup', 'finish',
    'When readiness is confirmed, mark that link ready for exchange. Review who will receive any neighbouring updates.',
    'Check which side reported the step and the event date. Confirming a linked step can update its chain check-in and readiness. Undoing the report can clear that check-in. Check dependencies and approve each change separately in TSP. A ready link does not exchange your sale. Check who will receive any neighbouring updates.',
    'Eligible chain editors. Link signed-in reported progress to the existing private check-in and explain the effect of undo. No automatic nudge.',
    ('e4ca1e58' || '020aee0f' || '5db00c97' || '1b6bd369' || '7144971e' || 'da961fc7' || '5f93ece2' || 'f4f5aa97'),
    ('de66d6dc' || '674f00db' || '5d3fbc94' || '71204b38' || 'c76b78b3' || 'f9b4616e' || '97945920' || 'c27eb2fd'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

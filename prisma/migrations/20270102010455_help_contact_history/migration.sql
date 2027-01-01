-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-contact-history', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w025', 10, 'jan04-mcp-professional-contacts', 'start',
    'Open the file and choose the current buyer or seller. Check joint clients separately. When matching a buyer to a seller on a linked file, check both addresses, names and email addresses in TSP. The person may be able to see and confirm steps on both properties. Leave the records separate if you are unsure. If you added someone by mistake, ask your connected assistant to remove the unused contact. Check the file, name and role in TSP and approve each removal separately. Removal is permanent. The assistant protects linked people, file history and the last principal buyer or seller. If the buyer has changed, use buyer replacement instead. Ask your assistant for the track record of a firm on this file. Figures cover the firm’s work across TSP. A fall-through rate needs at least five resolved sales. Stalled sales are shown separately.',
    'Open the file and choose the current buyer or seller. Check joint clients separately. When matching a buyer to a seller on a linked file, check both addresses, names and email addresses in TSP. The person may be able to see and confirm steps on both properties. Leave the records separate if you are unsure. Only remove someone you added by mistake. Removal is permanent. TSP keeps contacts with messages, file history or other linked records. In chat, check the name, file and role before approving each removal in TSP. Chat also protects the last principal buyer or seller. If the buyer has changed, use buyer replacement instead. Ask your assistant for the track record of a firm on this file. Figures cover the firm’s work across TSP. A fall-through rate needs at least five resolved sales. Stalled sales are shown separately.',
    'W025 start. Protect linked records and file history in TSP and chat. Preserve the existing chat rule for the last principal client.',
    ('e004787b' || 'f75d1ef2' || '12e005bd' || 'd9716b75' || 'c8395d3e' || '0ed5236c' || '91d98ddf' || '1f708e3e'),
    ('f4efbffa' || 'd62b588c' || 'ab92bbec' || '202ae12c' || '05479e71' || 'e4be08eb' || 'bbcc1c6c' || '1a888b34'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

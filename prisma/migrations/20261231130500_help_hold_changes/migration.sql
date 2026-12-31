-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-hold-details', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w028', 5, 'bcb841e2a505', 'finish',
    'Check the chain positions and reminders affected before approving. A hold date is a reminder to review the sale. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning. If the details change, review the new proposal before approving.',
    'Check the chain and reminders before approving. A hold date prompts a review. To change or clear the date or reason, ask your connected assistant to check the open hold. Review one change at a time in TSP. Check the On hold or Withdrawn list and any pending messages. Resume only when the same buyer is returning.',
    'Eligible professionals with file access. Open hold date and reason changes require separate confirmation and do not automatically resume the sale, change the buyer or send a message.',
    ('32fb218a' || '34434e93' || 'ac3a6492' || 'f5ffccbf' || '905b38ba' || '9f9b5f6e' || '0340ef3a' || 'ab43e3d5'),
    ('20e7220b' || '03cd8d83' || '4eb23e15' || 'a68c8a77' || 'f9857737' || '768be2b3' || 'ddc7bec9' || '43531bbe'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

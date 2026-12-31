-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-enquiry-actions', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w055', 2, 'd94e4ab8', 'retry',
    'If the file still shows outstanding enquiries, check what remains unanswered before confirming the entire step.',
    'Check what remains unanswered before confirming the whole step. A connected assistant can show the current buyer’s activity and prepare an edit to the outstanding note. Review the old and new text in TSP before saving. Changing this note leaves the step open.',
    'Eligible editors. Bound the history to the current buyer round. Require separate approval to change or clear the note. No milestone confirmation or automatic chase.',
    ('d610b833' || '955d80fa' || '2d0e7f0f' || 'ef7d9b2d' || '27e0a299' || '7ec5b1ba' || '52221b0a' || '8f6eb3a5'),
    ('fcbad463' || '42f5e9e8' || 'a786d7c2' || '3eb4d01c' || '2780f72c' || 'f9e1f4f4' || '61626542' || '97977b70')),
  ('help.w056', 2, 'd94e4ab8', 'retry',
    'If you see a recent chase, review its recipient and time before sending another.',
    'Check the last chase in TSP before trying again. A held or unconfirmed chase may still be waiting for a result. In a connected assistant, say whether you want to delay raising enquiries or reminding yourself about replies. Check the old and new dates in TSP and approve each change separately. A personal reminder can replace an agreed date.',
    'Eligible editors only. Personal delay, removal and the initial reminder use separate reviews. Distinguish a personal reminder from an agreed date. Check the actual send status first.',
    ('549831d4' || 'ebedae9f' || '268aa520' || 'aa2eeb4f' || '0757382d' || '9ab7dace' || '5da1fc5c' || '019fca0b'),
    ('297c89e4' || '2cb21643' || '8697b821' || '02449954' || '13ffb18a' || '9c52808c' || '54d94c03' || '4e389163'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

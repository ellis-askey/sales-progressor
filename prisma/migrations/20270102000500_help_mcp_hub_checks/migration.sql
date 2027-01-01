-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-hub-checks', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w012', 7, 'jan04-hub-follow-up', 'finish',
    'Check Operational checks for gaps on files, then Client care and your to-dos for personal follow-ups. Ask a connected assistant for Hub items on your sales. Reading leaves them in place. With permission to make changes, review each decision in TSP. Snoozing a quiet file, mortgage expiry or stalled exchange hides that warning for everyone on the file for 14 days. It leaves chases and reminders alone. Progressors can acknowledge a replacement buyer. Check the name and sale before you approve.',
    'Ask your connected assistant which Hub items need you. Gone quiet and Chase again point to different stages of an enquiry. Check who has it and whether a reply has arrived. On the new Hub, progressors can also check search results still outstanding after 21 days. The number shows how long you have waited since ordering. Check Client Care, your to-dos, reviews and email filing separately. An unavailable check tells you nothing about the work left. Reading leaves items in place. With permission to make changes, review each decision in TSP. Snoozing a quiet file, mortgage expiry or stalled exchange hides that warning for everyone on the file for 14 days. It leaves chases and reminders alone. Progressors can acknowledge a replacement buyer. Check the name and sale before you approve.',
    'W012 finish. Distinguish due enquiry follow-ups from an overdue search on an eligible progression Hub. Keep role, file, current round, consent and rollout restrictions. Do not claim a failed check means no work.',
    ('85c45879' || 'f2a352ba' || 'a4738042' || 'b3405515' || 'fe1ec10e' || '76fbb842' || 'ba896ca1' || '9d4a19a4'),
    ('ffb2a52b' || '2f127228' || '31f3a4b2' || '1ca4745c' || '07603f17' || 'e2d53c43' || '890fa0dd' || '5f0bfc1d'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

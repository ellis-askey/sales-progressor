-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-direct-bookings', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w039', 2, 'bcb841e2a505', 'finish',
    'Check the existing booking and date before confirming, rearranging or releasing it. If the step is no longer needed, give a reason. Check which messages are held. After the appointment, record the outcome supported by the update you received.',
    'For a new visit, check the date, firm and whether keys are collected. A desktop valuation has no visit. For a survey, check the level and which quotes will change. If the buyer changes, only the current buyer’s surveyor and mortgage offer count. A confirmed offer stops the valuation email. With an assistant, review the booking and any messages in TSP. Email the surveyor separately. For an existing booking, check the date before confirming, rearranging or releasing it. Explain why if it is no longer needed. Record the outcome after the visit.',
    'File editors. Explain new bookings, firm and quote choices, key collection, diary messages and which buyer receives an update after a replacement.',
    ('519478dd' || '6ed80822' || 'cd14d123' || 'fefdf47e' || 'f882d170' || '7f532150' || '0e2f22c4' || '05ae9225'),
    ('e729df02' || '39dca6df' || 'ef82eaa2' || '7ede68ee' || '87883fd3' || '6a6b7922' || '32fc5873' || '6403ca4a'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

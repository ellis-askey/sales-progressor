-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-survey-quote-link', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w039', 4, 'jan04-survey-access', 'start',
    'Open the survey or valuation from Needs your attention or the file. Check the property and date. For a confirmed survey, use Email the surveyor and choose seller, buyer, keys or other access. With a connected assistant, check the surveyor, the buyer copied in and any phone number in TSP before approving.',
    'Open the survey or valuation from Needs your attention or the file. Check the property and date. For a confirmed survey, use Email the surveyor and choose seller, buyer, keys or other access. With a connected assistant, check the surveyor, the buyer copied in and any phone number in TSP before approving. For a sale progressed by TSP with the survey quote action, ask your assistant to email the private quote form to the current buyer. Check the buyer, address, reply route and wording in TSP before you approve. If there is more than one possible recipient, check the people on the file first. The buyer chooses whether to get quotes. A held test sends nothing. Check delivery separately.',
    'For a file editor on an eligible TSP sale only. The private form link stays out of chat. Keep provider acceptance separate from delivery and survey bookings.',
    ('f3217ae0' || '16b4e243' || 'adeef613' || 'c72304d1' || '454766d6' || 'a10487af' || '2032f270' || '29e46997'),
    ('d0f65e25' || '14466937' || 'ab618e75' || '63aea3a3' || 'a19f1ef3' || '04724bad' || '65c2c6e2' || 'cf231459'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

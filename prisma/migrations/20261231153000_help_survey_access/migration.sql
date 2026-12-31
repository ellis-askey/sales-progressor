-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-survey-access', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w039', 3, 'jan04-direct-bookings', 'start',
    'Open the survey or valuation from Needs your attention or the relevant file. Check which appointment and property are shown.',
    'Open the survey or valuation from Needs your attention or the file. Check the property and date. For a confirmed survey, use Email the surveyor and choose seller, buyer, keys or other access. With a connected assistant, check the surveyor, the buyer copied in and any phone number in TSP before approving.',
    'File editors. Explain separate review of access instructions for the current buyer’s survey. The surveyor and buyer will both see any phone number included.',
    ('e729df02' || '39dca6df' || 'ef82eaa2' || '7ede68ee' || '87883fd3' || '6a6b7922' || '32fc5873' || '6403ca4a'),
    ('f3217ae0' || '16b4e243' || 'adeef613' || 'c72304d1' || '454766d6' || 'a10487af' || '2032f270' || '29e46997')),
  ('help.w067', 3, 'jan04-onward-mail', 'start',
    'Open the message and choose Reply if offered. For a separate conversation, choose New email and select the correct file.',
    'Open the message and choose Reply if offered. For a separate conversation, choose New email and select the correct file. To send access instructions for a survey, start from the confirmed booking. Check the firm, the buyer copied in, the visit date and any phone number before approving in TSP.',
    'Eligible senders. The survey email starts a new conversation. Review contact details for the current booking separately before sending or scheduling.',
    ('38179ea6' || '6cb3ccff' || '97e5dcbb' || '3359ba03' || '7f720167' || '04241ef0' || '3d44f90a' || 'cf71e11f'),
    ('dc60b90e' || '7951d821' || 'f39822bc' || '7a24568a' || '8223e77d' || 'dca5c361' || '02bce235' || '2273300d'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

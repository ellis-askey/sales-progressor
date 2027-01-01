-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-replacement-fees', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w026', 5, 'jan04-property-edits', 'finish',
    'Record each referral against the right partner. Check existing amounts and VAT. On an accessible file, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Check the amount and VAT in TSP before approving. Removing a fee also needs approval. This does not change invoices or referrals.',
    'Record each referral against the right partner. Check existing amounts and VAT. On an accessible file, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Check the amount and VAT in TSP before approving. Removing a fee also needs approval. This does not change invoices or referrals. When replacing a buyer, check the referral effects before approving. Earned and received buyer broker fees stay with the previous buyer’s record. Agency directors can check the amount and VAT treatment in the assistant’s preview and in previous buyer history. The seller’s referrals stay on the file.',
    'Distinguish an earned or received broker fee from a pending referral when the buyer changes. Limit commercial amounts to directors.',
    ('75fd5046' || '1eed8003' || 'bcf5125f' || '79d26832' || 'd6f07d4d' || '227952bf' || '50f002dc' || '2b36740c'),
    ('dc149378' || '744a8de0' || '603ca1c7' || '01f020be' || '0a85f280' || '5a68e099' || '39b2b2e6' || '0b3ea498')),
  ('help.w029', 8, 'jan04-guidance', 'finish',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages. For a single replacement through an assistant, resolve outstanding buyer emails first. Check the old and new buyers, price, payment method, professionals and related sale. Approve this change in Sales Progressor. A later change needs a new approval. Use the app for joint buyers, transfers and documents. Ask for the previous buyer history separately when you need to check an archived round.',
    'Use the existing file to record the new buyer, payment method and price. If you came from New sale, check the joint buyers and documents under From this draft. Check who received the memorandum. The previous buyer’s introduction notes are archived privately. The seller’s notes stay on the file. Review the new buyer’s email and key date settings, the chain, contacts and queued messages. For a single replacement through an assistant, resolve outstanding buyer emails first. Check the old and new buyers, price, payment method, professionals and related sale. Approve this change in Sales Progressor. A later change needs a new approval. Use the app for joint buyers, transfers and documents. Ask for the previous buyer history separately when you need to check an archived round. Earned broker fees stay on that record. Pending broker and buyer solicitor referrals end.',
    'Explain which referrals a buyer change keeps or removes. The replacement requires a fresh review if the fee or professional changes.',
    ('f8a8bca2' || 'c7b2bae1' || '54f5f85e' || '80972668' || '94af3329' || '778122ec' || '3e73134a' || 'db9713a2'),
    ('4cf53bc0' || '15efb06a' || 'b1f8ba70' || '74eb22f2' || 'e2dc2924' || '31897f28' || '915bdb67' || '7d50ffd4'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;

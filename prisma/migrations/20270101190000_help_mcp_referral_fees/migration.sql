-- Private Command proposals only. Never overwrite a manual edit, decision or release.
INSERT INTO "HelpRevision" ("guide","version","decision","copy","reason","source","fingerprint")
SELECT r.guide, r.version + 1, 'draft', r.copy || jsonb_build_object(p.part, p.proposed),
       p.reason, 'jan04-referral-fees', p.new_hash
FROM "HelpRevision" r JOIN (VALUES
  ('help.w026', 6, 'jan04-replacement-fees', 'finish',
    'Record each referral against the right partner. Check existing amounts and VAT. On an accessible file, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Check the amount and VAT in TSP before approving. Removing a fee also needs approval. This does not change invoices or referrals. When replacing a buyer, check the referral effects before approving. Earned and received buyer broker fees stay with the previous buyer’s record. Agency directors can check the amount and VAT treatment in the assistant’s preview and in previous buyer history. The seller’s referrals stay on the file.',
    'Record each referral against the right partner. On an accessible file, agency directors and negotiators can ask a connected assistant to record a fixed selling fee or percentage. Review the amount and VAT in TSP. Removing a fee also needs approval. This leaves invoices and referrals alone. Only agency directors can check or change a referral fee in chat. Choose the current solicitor, the buyer’s broker or the seller’s onward broker. Check the firm, amount, VAT and receipt in TSP and approve each change separately. Marking a fee received records it without moving money. When replacing a buyer, review the effects first. Earned and received broker fees stay with the previous buyer. Agency directors can check the amount and VAT in the preview and previous buyer history. Seller referrals stay on the file.',
    'Explain commercial access separately from selling fees. Review the existing firm, side, current buyer, saved VAT treatment and receipt status. Distinguish a recorded receipt from a transfer or invoice.',
    ('dc149378' || '744a8de0' || '603ca1c7' || '01f020be' || '0a85f280' || '5a68e099' || '39b2b2e6' || '0b3ea498'),
    ('ea1bb003' || 'f6eb7604' || '90e08a25' || '784a09ef' || 'c642ffd2' || 'fa7eb4a8' || '0009dc78' || '4ad9eb86'))
) AS p(id,old_version,old_source,part,prior,proposed,reason,old_hash,new_hash)
ON r.guide=p.id AND r.version=p.old_version AND r.source=p.old_source AND r.fingerprint=p.old_hash
WHERE r.decision='draft' AND r.actor IS NULL AND r.copy->>p.part=p.prior
AND NOT EXISTS (
  SELECT 1 FROM "HelpRevision" h WHERE h.guide=r.guide
    AND (h.version>r.version OR h.actor IS NOT NULL OR h.decision<>'draft')
)
AND NOT EXISTS (SELECT 1 FROM "HelpRelease" l WHERE l.guide=r.guide)
ON CONFLICT ("guide","version") DO NOTHING;
